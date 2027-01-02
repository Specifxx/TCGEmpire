import XCTest
@testable import ScanCore

final class MatcherTests: XCTestCase {
  let dex = Matcher(pack: try! Pack(text: """
  V\t1\tdex\t2027-01-01
  K\tN\tNormal\tUSD
  K\tH\tHolofoil\tUSD
  S\tsv-151\tSV: Scarlet & Violet 151\tMEW\t2023-09-22
  S\tbase-set\tBase Set\tBS\t1999-01-09
  S\tsvp\tSV Promos\tSVP\t2023-03-31
  S\tlost-tg\tLost Origin Trainer Gallery\tLOR:TG\t2022-09-09
  C\t1\t0\tCharizard ex - 199/165\t199/165\tcharizard-ex\t\tSIR\tH:30000
  C\t2\t0\tCharizard ex - 006/165\t006/165\tcharizard-ex-006\t\tDR\tH:600
  C\t3\t1\tCharizard\t004/102\tcharizard\t\tR\tH:101967
  C\t4\t2\tPikachu\t045\tpikachu\t\tP\tH:900
  C\t5\t3\tPikachu V\tTG16/TG30\tpikachu-v\t\tR\tH:700
  C\t6\t0\tMew ex (Poke Ball Pattern)\t151/165\tmew-pb\t\tDR\tH:900
  C\t7\t0\tMew ex\t151/165\tmew\t\tDR\tH:500
  S\taq\tAquapolis\tAQ\t2003-01-15
  S\t30c\tME: 30th Celebration Classic Collection\t30C\t2026-09-16
  S\tho\tEX Holon Phantoms\tHP\t2006-05-01
  S\tswsh1\tSWSH01: Sword & Shield Base Set\tSSH\t2020-02-07
  S\tleague\tLeague & Championship Cards\tPR\t2016-06-01
  S\tsm6\tSM - Forbidden Light\tSM06\t2018-05-04
  C\t20\t4\tLugia\t149/147\tlugia\t\tR\tH:12000
  C\t21\t5\tLugia\t149/147\tlugia-30\t\tR\tH:13279
  C\t22\t6\tPsychic Energy\t109/110\tpsychic\t\tC\tN:10
  C\t23\t1\tJynx\t031/102\tjynx\t\tU\tN:100
  C\t24\t7\tFairy Energy\t\tfairy\t\tC\tN:10
  C\t25\t8\tMetal Frying Pan (Pokemon League)\t112a/131\tpan-league\t\tP\tR:74
  C\t26\t9\tMetal Frying Pan (Secret)\t144/131\tpan-secret\t\tSR\tH:1135
  C\t27\t7\tRillaboom VMAX\tSV106/SV122\trilla\t\tSR\tH:197
  C\t28\t7\tZoroark ex\t067/103\tzex\t\tDR\tH:56
  C\t29\t7\tZoroark\t143/086\tzor\t\tR\tH:900
  S\tmep\tME: Mega Evolution Promo\tMEP\t2025-09-26
  C\t30\t7\tReshiram & Charizard GX\t20/214\tresh\t\tUR\tH:5569
  C\t31\t10\tMega Charizard X ex\t029\tmega\t\tP\tH:530
  C\t32\t10\tMega Charizard X ex\t023\tmega-23\t\tP\tH:2561
  S\tme01\tME01: Mega Evolution\tMEG\t2025-09-26
  S\tsea\tSoutheast Asia Exclusives\tSEA\t2023-08-05
  C\t33\t11\tMega Signal\t121/132\tsignal\t\tU\tN:30
  C\t34\t12\tMega Signal (GYM)\t121/132\tsignal-gym\t\tP\tN:900
  """))
  let mtg = Matcher(pack: try! Pack(text: """
  V\t1\tmtg\t2027-01-01
  K\tN\tNormal\tUSD
  S\tbloomburrow\tBloomburrow\tBLB\t2024-08-02
  S\tmagic-2010\tMagic 2010\tM10\t2009-07-17
  S\tmagic-2011\tMagic 2011\tM11\t2010-07-16
  C\t1\t0\tForest\t277\tforest\t\tL\tN:20
  C\t2\t1\tLightning Bolt\t146\tbolt-m10\t\tC\tN:200
  C\t3\t2\tLightning Bolt\t149\tbolt-m11\t\tC\tN:180
  C\t4\t0\tFire // Ice\t12\tfire-ice\t\tU\tN:30
  S\tprerelease\tPrerelease Cards\tPRE\t2024-08-02
  S\tsecret-lair\tSecret Lair Drop Series\tSLD\t2024-08-02
  C\t5\t0\tSeason of Loss\t112\tloss\t\tM\tN:900
  C\t6\t3\tSeason of Loss\t112\tloss-pre\t\tM\tN:1200
  C\t7\t4\tOptimus Prime - Darksteel Colossus\t1081\toptimus\t\tM\tN:2000
  C\t8\t4\tDarksteel Colossus\t57\tcolossus\t\tM\tN:800
  S\tfallout\tUniverses Beyond: Fallout\tPIP\t2024-03-08
  C\t12\t5\tTainted Field\t298\tfield\t\tU\tN:100
  C\t13\t5\tTainted Isle\t299\tisle\t\tU\tN:100
  S\tvisions\tVisions\tVIS\t1997-02-03
  S\tportal\tPortal\tPOR\t1997-05-01
  S\tlist\tThe List Reprints\tLIST\t2020-09-25
  C\t9\t6\tMan-o'-War\t\tmow\t\tC\tN:100
  C\t10\t7\tMan-o'-War\t\tmow-por\t\tC\tN:100
  C\t11\t8\tMan-o'-War (VIS)\t\tmow-list\t\tC\tN:100
  """))
  let rift = Matcher(pack: try! Pack(text: """
  V\t1\trift\t2027-01-01
  K\tUS\tUnited States\tUSD
  S\togn\tOrigins\tOGN\t
  S\tsfd\tSpirit Forged\tSFD\t
  C\ta\t0\tJinx, Demolitionist\t030/298\tjinx\tx\tRare\tUS:10
  C\tb\t0\tJinx, Demolitionist\t030a/298\tjinx-a\tx\tShowcase\tUS:900
  C\tc\t1\tJinx, Rebel\t030/221\tjinx-r\tx\tRare\tUS:20
  C\te\t0\tJayce, Defender\t304/298\tjayce\tx\tShowcase\tUS:90
  C\tf\t0\tJayce, Defender\t304*/298\tjayce-s\tx\tShowcase\tUS:900
  C\td\t0\tOrder Rune\tR06a\trune\tx\tRare\tUS:20
  """))

  func id(_ m: Matcher, _ lines: [TextLine]) -> (String?, Certainty) {
    let r = m.decide(m.rank(lines).ranked)
    return (r.cards.first.map { m.pack.cards[$0].id }, r.certainty)
  }
  func at(_ t: String, _ x: Double, _ y: Double) -> TextLine { TextLine(t, x: x, y: y) }

  func testNumberAndName() {
    let r = id(dex, [at("STAGE 2 Charizard ex HP330", 0.05, 0.04), at("MEW EN 199/165 ★★", 0.05, 0.95)])
    XCTAssertEqual(r.0, "1"); XCTAssertEqual(r.1, .sure)
  }
  func testMisreadDigitsAndLetters() {
    let r = id(dex, [at("Charizand", 0.2, 0.05), at("4/l02", 0.8, 0.95)])
    XCTAssertEqual(r.0, "3"); XCTAssertEqual(r.1, .sure)
  }
  func testPromoPrefixAndGallery() {
    XCTAssertEqual(id(dex, [at("Pikachu", 0.2, 0.05), at("SVP EN 045", 0.05, 0.95)]).0, "4")
    XCTAssertEqual(id(dex, [at("Pikachu V", 0.2, 0.05), at("TG16/TG30", 0.05, 0.95)]).0, "5")
  }
  func testFoilPatternIsAVersionNotARival() {
    let r = dex.decide(dex.rank([at("Mew ex", 0.2, 0.05), at("151/165", 0.05, 0.95)]).ranked)
    XCTAssertEqual(r.certainty, .sure)
    XCTAssertEqual(r.cards.map { dex.pack.cards[$0].id }, ["7"])
    XCTAssertEqual(r.versions.map { dex.pack.cards[$0].id }, ["6"])
  }
  func testStampedReprintIsAVersionOfTheSameCard() {
    let r = mtg.decide(mtg.rank([at("Season of Loss", 0.1, 0.05), at("M 0112", 0.05, 0.93), at("BLB • EN", 0.05, 0.96)]).ranked)
    XCTAssertEqual(r.certainty, .sure)
    XCTAssertEqual(r.cards.map { mtg.pack.cards[$0].id }, ["5"])
    XCTAssertEqual(r.versions.map { mtg.pack.cards[$0].id }, ["6"])
  }
  func testCrossoverCardPrintsTwoNames() {
    XCTAssertEqual(id(mtg, [at("Optimus Prime", 0.1, 0.05), at("Darksteel Colossus", 0.1, 0.1)]).0, "7")
    XCTAssertEqual(id(mtg, [at("Darksteel Colossus", 0.1, 0.05)]).0, "8")
  }
  func testANumberThatDoesNotFitIsNeverSure() {
    XCTAssertNotEqual(id(mtg, [at("Darksteel Colossus", 0.1, 0.05), at("M 0244", 0.05, 0.93)]).1, .sure)
  }
  /// Accuracy run of 2 January: Magnemite 43/135 read as "4/135" was called 4/10 of another set, and sure of it.
  func testHalfANumberThatFitsIsNeverSure() {
    XCTAssertNotEqual(id(dex, [at("Charizard", 0.2, 0.05), at("4/135", 0.8, 0.95)]).1, .sure)
  }
  func testAStoreExclusiveStampIsAVersion() {
    let r = dex.decide(dex.rank([at("Mega Signal", 0.1, 0.08), at("121/132", 0.17, 0.95)]).ranked)
    XCTAssertEqual(r.cards.map { dex.pack.cards[$0].id }, ["33"])
    XCTAssertEqual(r.versions.map { dex.pack.cards[$0].id }, ["34"])
  }
  func testNameAloneWithTwoPrintingsAsks() {
    XCTAssertEqual(id(mtg, [at("Lightning Bolt", 0.1, 0.05)]).1, .check)
  }
  func testSetCodeAndYear() {
    XCTAssertEqual(id(mtg, [at("Forest", 0.1, 0.05), at("L 0277", 0.05, 0.93), at("BLB • EN Artist", 0.05, 0.96)]).0, "1")
    XCTAssertEqual(id(mtg, [at("Lightning Bolt", 0.1, 0.05), at("™ & © 1993-2009 Wizards of the Coast 146/249", 0.05, 0.95)]).0, "2")
  }
  func testPowerAndToughnessIsNotANumber() {
    XCTAssertTrue(mtg.read([at("12/12", 0.85, 0.9)]).numbers.isEmpty)
  }
  func testRiftNameInTwoPlacesAndAltArt() {
    XCTAssertEqual(id(rift, [at("JINX", 0.3, 0.6), at("DEMOLITIONIST", 0.3, 0.64), at("OGN • 030/298", 0.05, 0.96)]).0, "a")
    XCTAssertEqual(id(rift, [at("JINX", 0.3, 0.6), at("DEMOLITIONIST", 0.3, 0.64), at("OGN • 030a/298", 0.05, 0.96)]).0, "b")
    XCTAssertEqual(id(rift, [at("ORDER RUNE", 0.3, 0.6), at("OGN • R06a", 0.05, 0.96)]).0, "d")
  }
  func testNumberAndSetCodeWithoutAnEnglishName() {
    XCTAssertEqual(id(mtg, [at("M 0112", 0.05, 0.93), at("BLB • JP", 0.05, 0.96)]).0, "5")
  }
  func testNothing() { XCTAssertEqual(id(mtg, [at("Grocery list", 0.1, 0.05)]).1, .none) }
  func testSearch() {
    XCTAssertEqual(dex.search("charizard 199").map { dex.pack.cards[$0].id }, ["1"])
    XCTAssertEqual(dex.search("charizard").map { dex.pack.cards[$0].id }.first, "3")
  }
  func testDeckList() {
    let r = DeckList.check("Deck\n4x Lightning Bolt (M10) 146\n2 Forest\n\nSideboard\n1 Lightning Bolt\n1 Fire\n3 Made Up Card", matcher: mtg) { $0.id == "2" ? 3 : 0 }
    XCTAssertEqual(r.lines.map(\.name), ["Lightning Bolt", "Forest", "Fire // Ice"])
    XCTAssertEqual(r.lines.map(\.wanted), [5, 2, 1])
    XCTAssertEqual(r.lines[0].have, 3)
    XCTAssertEqual(r.lines[0].cents, 180)
    XCTAssertEqual(r.unknown, ["Made Up Card"])
  }
  func testMisreadLetterAfterTheNumberStaysPossible() {
    XCTAssertEqual(id(rift, [at("JINX", 0.3, 0.6), at("REBEL", 0.3, 0.64), at("SFD 030x/221", 0.05, 0.96)]).0, "c")
  }
  func testASmudgedMarkLeavesTheSignedPrintingInTheList() {
    let r = rift.decide(rift.rank([at("JAYCE", 0.3, 0.6), at("DEFENDER", 0.3, 0.64), at("OGN 304x/298", 0.05, 0.96)]).ranked)
    XCTAssertEqual(r.certainty, .check)
    XCTAssertEqual(r.cards.map { rift.pack.cards[$0].id }, ["e", "f"])
  }
  func testAnUnnumberedListCopyIsAVersionOfItsOwnPrintingOnly() {
    let at = { (id: String) in self.mtg.pack.cards.firstIndex { $0.id == id }! }
    XCTAssertTrue(mtg.sameCard(at("9"), at("11")))
    XCTAssertFalse(mtg.sameCard(at("10"), at("11")))
    XCTAssertFalse(mtg.sameCard(at("9"), at("10")))
  }
  func testAStarReadAsADegreeSign() {
    let r = id(rift, [at("JAYCE", 0.3, 0.6), at("DEFENDER", 0.3, 0.64), at("OGN 304°/298", 0.05, 0.96)])
    XCTAssertEqual(r.0, "f"); XCTAssertEqual(r.1, .sure)
  }
  func testAMisreadNumberNeverBeatsTheNameThatWasRead() {
    let ranked = mtg.rank([at("Tainted Field", 0.08, 0.06), at("U 0299", 0.06, 0.93), at("PIP • EN", 0.06, 0.95)]).ranked
    let r = mtg.decide(ranked)
    XCTAssertEqual(r.certainty, .check)
    XCTAssertTrue(mtg.pictureCandidates(ranked).contains { mtg.pack.cards[$0].id == "12" })
  }

  func testWhoeverIsQuotedUnderTheRulesIsNotTheCard() {
    let ranked = mtg.rank([at("Season of Loss", 0.1, 0.07), at("—Man-o'-War", 0.5, 0.8)]).ranked
    XCTAssertFalse(ranked.contains { mtg.pack.cards[$0.card].name.hasPrefix("Man-o") })
  }

  func testAMissingPictureNeverHandsTheScanToAnotherCard() {
    let ranked = mtg.rank([at("Lightning Bolt", 0.1, 0.07)]).ranked
    let other = ranked.first { mtg.pack.cards[$0.card].number != mtg.pack.cards[ranked[0].card].number }!
    let r = mtg.decide(ranked, pictures: [other.card: 0.9])
    XCTAssertEqual(r.cards.first, ranked[0].card)
    XCTAssertEqual(r.certainty, .check)
  }

  func testAReprintWithTheSameNumberIsOfferedBesideTheOriginal() {
    let r = dex.decide(dex.rank([at("Lugia", 0.15, 0.06), at("149/147", 0.73, 0.91), at("©2002 Pokémon", 0.17, 0.92)]).ranked)
    XCTAssertEqual(dex.pack.cards[r.cards[0]].id, "20")
    XCTAssertEqual(r.versions.map { dex.pack.cards[$0].id }, ["21"])
  }

  func testEnergyInTheRulesTextIsNotTheCard() {
    let ranked = dex.rank([at("Jynx", 0.3, 0.87), at("Psychic energy attock, LV. 23 #124", 0.2, 0.07), at("When storing thermal energy", 0.2, 0.1)]).ranked
    XCTAssertEqual(ranked.map { dex.pack.cards[$0.card].id }, ["23"])
    XCTAssertEqual(id(dex, [at("Basic Psychic Energy", 0.1, 0.05), at("109/110", 0.7, 0.93)]).0, "22")
  }

  func testTheWordEnergyAloneIsNeverSure() {
    let ranked = dex.rank([at("ENERGY", 0.05, 0.03)]).ranked
    let fairy = dex.pack.cards.firstIndex { $0.id == "24" }!
    XCTAssertTrue(ranked.contains { $0.card == fairy })
    XCTAssertEqual(dex.decide(ranked).certainty, .check)
    XCTAssertEqual(dex.decide(ranked, pictures: [fairy: 0.95, dex.pack.cards.firstIndex { $0.id == "22" }!: 0.3]).certainty, .check)
  }

  func testAMisreadYearNeverPicksThePrintingAlone() {
    let ranked = dex.rank([at("Metal Frying Pan", 0.07, 0.08), at("2015Potamon", 0.08, 0.95)]).ranked
    XCTAssertEqual(dex.decide(ranked).certainty, .check)
    XCTAssertEqual(dex.pictureCandidates(ranked).count, 2)
  }

  func testShinyVaultNumberWithAMisreadS() {
    XCTAssertEqual(id(dex, [at("Rillaboom Vuax", 0.23, 0.1), at("SV106/5V122", 0.2, 0.92)]).0, "27")
  }

  func testTheShorterNameInsideALongerOneIsNotTheCard() {
    let r = id(dex, [at("Zoroark eX", 0.23, 0.1)])
    XCTAssertEqual(r.0, "28"); XCTAssertEqual(r.1, .sure)
  }

  func testTheXOfAManaCostIsNotACardName() {
    XCTAssertTrue(mtg.rank([at("X", 0.85, 0.05)]).ranked.isEmpty)
  }

  func testANameInsideASentenceIsNotTheCard() {
    XCTAssertTrue(mtg.rank([at("struck lightning bolt into the hearts of even their foes", 0.2, 0.1)]).ranked.isEmpty)
  }

  func testTheRulesTextShowsWhichWayIsUp() {
    let duress = [at("Look at target opponent's hand and", 0.1, 0.65), at("choose a noncreature, nonland card", 0.1, 0.69), at("there. That player discards that card.", 0.1, 0.73), at("\u{201C}We decide who is worthy of our works.\u{201D}", 0.1, 0.79)]
    let turned = duress.map { TextLine($0.text, x: 1 - $0.x - $0.width, y: 1 - $0.y - $0.height) }
    XCTAssertEqual(Matcher.flow(duress), 2)
    XCTAssertLessThanOrEqual(Matcher.flow(turned), 0)
  }

  func testAPairOfPokemonPrintedOverTwoLines() {
    let r = id(dex, [at("Reshiram&", 0.19, 0.05), at("Charizard", 0.27, 0.07), at("20/214 *", 0.13, 0.93)])
    XCTAssertEqual(r.0, "30"); XCTAssertEqual(r.1, .sure)
  }

  func testALongNameOneLetterOffBeatsTheShortOneInTheSmallPrint() {
    let r = id(dex, [at("Mega Charzard X eX", 0.19, 0.04), at("Charizard", 0.63, 0.12), at("MEP EN", 0.11, 0.94), at("029", 0.17, 0.94)])
    XCTAssertEqual(r.0, "31"); XCTAssertEqual(r.1, .sure)
  }

  func testARuneWithoutItsNumberIsNeverSure() {
    let ranked = rift.rank([at("Order Rune", 0.3, 0.6)]).ranked
    XCTAssertEqual(rift.decide(ranked).certainty, .check)
    XCTAssertEqual(rift.decide(ranked, pictures: [ranked[0].card: 0.95]).certainty, .check)
    XCTAssertEqual(id(rift, [at("Order Rune", 0.3, 0.6), at("R06a", 0.05, 0.96)]).1, .sure)
  }

  func testOneNumberInOneRiftboundSetIsOneCard() {
    let pack = try! Pack(text: """
    V\t1\trift\t2027-01-01
    K\tN\tNormal\tUSD
    S\togs\tProving Grounds\tOGS\t2025-10-31
    C\ta\t0\tMaster, Wuju Bladesman - Starter\t019/024\ta\t\tR\tN:10
    C\tb\t0\tMaster Yi, Wuju Bladesman (Promo)\t019/024\tb\t\tR\tN:900
    C\tc\t0\tFury Rune\tNN1\tc\t\tC\tN:10
    C\td\t0\tMind Rune\tNN1\td\t\tC\tN:10
    """)
    let m = Matcher(pack: pack)
    XCTAssertTrue(m.sameCard(0, 1)); XCTAssertFalse(m.sameCard(2, 3)) // versions of one card, and "NN1" is no number
  }

  // MARK: the second look

  func testBothReadingsAgreeing() {
    let mine = mtg.rank([at("Lightning Bolt", 0.1, 0.05)]).ranked
    XCTAssertEqual(mtg.decide(mine).certainty, .check)
    let r = mtg.decide(mtg.merge(mine, SecondReading(name: "Lightning Bolt", setCode: "M11", collectorNumber: "149/249")))
    XCTAssertEqual(mtg.pack.cards[r.cards[0]].id, "3"); XCTAssertEqual(r.certainty, .sure)
  }

  func testACardOnlyTheReaderSawIsNeverSure() {
    let r = dex.decide(dex.merge([], SecondReading(name: "Zoroark ex", setCode: nil, collectorNumber: "067/103")))
    XCTAssertEqual(dex.pack.cards[r.cards[0]].id, "28"); XCTAssertEqual(r.certainty, .check)
  }

  func testANothingReadingChangesNothing() {
    let mine = mtg.rank([at("Lightning Bolt", 0.1, 0.05)]).ranked
    XCTAssertEqual(mtg.merge(mine, SecondReading(isTradingCard: false, name: "Forest")).map(\.card), mine.map(\.card))
    XCTAssertEqual(mtg.merge(mine, SecondReading(name: "Qwxyz")).map(\.card), mine.map(\.card))
  }
}
