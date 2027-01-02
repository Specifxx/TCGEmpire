import XCTest
@testable import ScanCore

final class ExtrasTests: XCTestCase {
  func testOneMessageADip() {
    var w = Watch(card: "1", kind: "N", name: "Sol Ring", currency: "USD", start: 1000, percent: 10)
    XCTAssertEqual(w.target, 900)
    XCTAssertFalse(w.check(950))
    XCTAssertTrue(w.check(900))
    XCTAssertFalse(w.check(880), "told once already")
    XCTAssertFalse(w.check(990), "back up")
    XCTAssertTrue(w.check(890), "a new dip")
  }

  func testExtrasFile() {
    let json = #"{"site":"mtg","day":"2027-01-01","since":"2026-12-25","up":[{"id":"1","kind":"F","from":1000,"to":1500,"pct":50}],"down":[],"sealedDay":"2027-01-02","sealed":[{"name":"Box","type":"Booster Box","path":"p/box","image":"","prices":{"US":[9900,12]}}]}"#
    let e = Extras.read(Data(json.utf8), site: "mtg")
    XCTAssertEqual(e?.up.first?.pct, 50)
    XCTAssertEqual(e?.sealed.first?.price(in: "US")?.shops, 12)
    XCTAssertNil(e?.sealed.first?.price(in: "UK"))
    XCTAssertNil(Extras.read(Data(json.utf8), site: "dex"), "another site's file")
    XCTAssertNil(Extras.read(Data("{}".utf8), site: "mtg"))
  }
}
