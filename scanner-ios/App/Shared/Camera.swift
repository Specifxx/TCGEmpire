import AVFoundation
import CoreImage
import ScanCore
import SwiftUI

/// The live scanner: reads frames until two in a row agree on a card, then hands it over once.
final class Camera: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
  enum State { case idle, running, denied, missing }
  @MainActor @Published var state = State.idle
  @MainActor @Published var corners: [CGPoint]?
  @MainActor @Published var torch = false
  /// The frame's width over its height, to place the outline over the preview.
  @MainActor @Published var frameAspect: CGFloat = 9.0 / 16.0

  let session = AVCaptureSession()
  let queue = DispatchQueue(label: "scan", qos: .userInitiated)
  private var device: AVCaptureDevice?
  private var ready = false
  // Only touched on `queue`.
  private var scanner: Scanner?
  private var paused = false
  private var votes: [(card: Int, sure: Bool)] = []
  private var lastGiven: Int?
  private var emptyFrames = 0
  var found: (@MainActor (Scanner.Scan) -> Void)?

  func use(_ s: Scanner?) { queue.async { self.scanner = s; self.votes = []; self.lastGiven = nil } }
  func pause(_ on: Bool) { queue.async { self.paused = on; self.votes = [] } }
  /// Lets the same card be read again at once.
  func forget() { queue.async { self.lastGiven = nil; self.votes = [] } }

  @MainActor func start() async {
    guard state != .running else { return }
    guard await AVCaptureDevice.requestAccess(for: .video) else { state = .denied; return }
    if !ready {
      guard let d = AVCaptureDevice.default(.builtInTripleCamera, for: .video, position: .back) ?? AVCaptureDevice.default(.builtInDualWideCamera, for: .video, position: .back) ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back), let input = try? AVCaptureDeviceInput(device: d) else { state = .missing; return }
      device = d
      session.beginConfiguration()
      session.sessionPreset = session.canSetSessionPreset(.hd1920x1080) ? .hd1920x1080 : .high
      if session.canAddInput(input) { session.addInput(input) }
      let out = AVCaptureVideoDataOutput()
      out.alwaysDiscardsLateVideoFrames = true
      out.setSampleBufferDelegate(self, queue: queue)
      if session.canAddOutput(out) { session.addOutput(out) }
      if let c = out.connection(with: .video), c.isVideoRotationAngleSupported(90) { c.videoRotationAngle = 90 }
      session.commitConfiguration()
      if (try? d.lockForConfiguration()) != nil {
        if d.isFocusModeSupported(.continuousAutoFocus) { d.focusMode = .continuousAutoFocus }
        if d.isAutoFocusRangeRestrictionSupported { d.autoFocusRangeRestriction = .near }
        // Start on the ordinary lens; the phone moves to the close-up one by itself.
        if let wide = d.virtualDeviceSwitchOverVideoZoomFactors.first { d.videoZoomFactor = CGFloat(truncating: wide) }
        d.unlockForConfiguration()
      }
      ready = true
    }
    let s = session
    await Task.detached { s.startRunning() }.value
    state = .running
  }

  @MainActor func stop() {
    let s = session
    Task.detached { s.stopRunning() }
    if state == .running { state = .idle }
    torch = false
  }

  @MainActor func toggleTorch() {
    guard let d = device, d.hasTorch, (try? d.lockForConfiguration()) != nil else { return }
    torch.toggle(); d.torchMode = torch ? .on : .off; d.unlockForConfiguration()
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    if let pixels = CMSampleBufferGetImageBuffer(buffer) { look(CIImage(cvPixelBuffer: pixels)) }
  }

  /// One frame, on `queue`.
  func look(_ image: CIImage) {
    guard !paused, let scanner else { return }
    let aspect = image.extent.width / image.extent.height
    let scan = scanner.quick(image, thorough: false)
    let corners = scan?.corners
    DispatchQueue.main.async { self.corners = corners; self.frameAspect = aspect }
    guard let scan, scan.result.certainty != .none, let top = scan.result.cards.first else {
      emptyFrames += 1
      if emptyFrames > 2 { votes = []; lastGiven = nil } // the card left: the same one may come back
      return
    }
    emptyFrames = 0
    if let last = lastGiven, last == top || scan.result.cards.prefix(12).contains(last) { return }
    votes.append((top, scan.result.certainty == .sure))
    votes = votes.suffix(5)
    let same = votes.filter { $0.card == top }
    // Two frames that agree and are sure, or four that agree and need the pictures looked at.
    guard same.filter(\.sure).count >= 2 || same.count >= 4 else { return }
    lastGiven = top; votes = []
    let give = found
    DispatchQueue.main.async { MainActor.assumeIsolated { give?(scan) } }
  }
}

struct Preview: UIViewRepresentable {
  let session: AVCaptureSession
  final class Layer: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    var video: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
  }
  func makeUIView(context: Context) -> Layer { let v = Layer(); v.video.session = session; v.video.videoGravity = .resizeAspectFill; return v }
  func updateUIView(_ v: Layer, context: Context) {}
}

/// The outline drawn round the card the scanner sees.
struct Outline: Shape {
  let corners: [CGPoint]
  let aspect: CGFloat
  func path(in r: CGRect) -> Path {
    // The preview fills the view and crops what does not fit; the outline follows the same crop.
    let viewAspect = r.width / max(1, r.height)
    let w = viewAspect > aspect ? r.width : r.height * aspect, h = viewAspect > aspect ? r.width / aspect : r.height
    let p = corners.map { CGPoint(x: r.midX + ($0.x - 0.5) * w, y: r.midY + ($0.y - 0.5) * h) }
    return Path { path in if p.count == 4 { path.addLines(p); path.closeSubpath() } }
  }
}
