import XCTest

// Audit-only evidence for rice-ui-v1 ticket 01: XCUITest performAccessibilityAudit over the playground screens.
// This is an automated audit, not a screen-reader run. Every audit issue is reported as a test failure whose
// message names the screen, the audit type and the element, so the xcodebuild output is the issue list.
// Environment (passed to the runner as TEST_RUNNER_<NAME>): APP_ID, defaults to the playground bundle id;
// AUDIT_LABEL, a suffix naming the device setting under test (for example the content size category).
final class AuditTests: XCTestCase {
  private var app: XCUIApplication!
  private let label = ProcessInfo.processInfo.environment["AUDIT_LABEL"] ?? "default"
  private let scene = ProcessInfo.processInfo.environment["CATALOG_SCENE"] ?? ""

  private struct CatalogCase: Decodable {
    let component: String
    let name: String
    let expected: [String]
  }

  private enum CatalogSetupError: Error {
    case invalidCases
    case unreachable(String)
  }

  override func setUpWithError() throws {
    continueAfterFailure = true
    let id = ProcessInfo.processInfo.environment["APP_ID"] ?? "com.moabualruz.riceuiplayground"
    app = XCUIApplication(bundleIdentifier: id)
    app.launch()
    let title = scene.isEmpty ? "Rice UI playground" : "Rice UI native \(scene)"
    guard app.staticTexts[title].waitForExistence(timeout: 20) else {
      XCTFail("intended playground scene did not render")
      throw CatalogSetupError.unreachable(title)
    }
  }

  // behindModal: with the dialog open, the playground screen is still drawn (dimmed) behind the scrim and is hidden from
  // the accessibility tree on purpose (accessibilityViewIsModal), so the audit's element detection reports that text as
  // "Potentially inaccessible text" without an element. That one kind of issue is counted separately and not failed:
  // control run with an opaque scrim (nothing drawn behind the card) reports 0 issues, see
  // docs/prototype-evidence/a11y-fixed/ios-audit-default-opaque-scrim-control.txt. Every other issue still fails.
  private func audit(_ screen: String, behindModal: Bool = false) throws {
    var count = 0
    var expected = 0
    try app.performAccessibilityAudit { issue in
      if behindModal && issue.auditType == .elementDetection && issue.element == nil {
        expected += 1
        return true
      }
      count += 1
      let element = issue.element.map { "type=\($0.elementType.rawValue) label='\($0.label)' frame=\($0.frame)" } ?? "none"
      XCTFail("AUDIT setting=\(self.label) screen=\(screen) auditType=\(issue.auditType.rawValue) summary='\(issue.compactDescription)' detail='\(issue.detailedDescription)' element=[\(element)]")
      return true
    }
    print("AUDIT-SUMMARY setting=\(self.label) screen=\(screen) issues=\(count) behindModalElementless=\(expected)")
  }

  func testMainScreen() throws {
    guard scene.isEmpty else { throw XCTSkip("catalog cases have their own audit") }
    try audit("main")
  }

  func testDialogOpen() throws {
    guard scene.isEmpty else { throw XCTSkip("catalog cases have their own audit") }
    app.buttons["Open dialog"].tap()
    XCTAssertTrue(app.staticTexts["Delete the item"].waitForExistence(timeout: 10), "dialog did not open")
    try audit("dialog", behindModal: true)
  }

  @discardableResult
  private func scrollTo(_ locate: @autoclosure () -> XCUIElement, up: Bool, missingIn: XCUIElement? = nil) throws -> XCUIElement {
    var element = locate()
    var nestedSearches = 0
    for _ in 0..<20 {
      element = locate()
      var container: XCUIElement = app
      var towardTop = up
      var alignmentTarget: CGRect?
      if element.exists {
        let identity = element.identifier.isEmpty
          ? NSPredicate(format: "label == %@", element.label)
          : NSPredicate(format: "identifier == %@", element.identifier)
        let ancestors = app.scrollViews.containing(identity).allElementsBoundByIndex
        let visible = ancestors.reduce(app.frame) { $0.intersection($1.frame) }
        if element.isHittable && visible.contains(element.frame) { return element }
        if let index = ancestors.indices.last(where: { index in
          let visible = ancestors.prefix(index).reduce(app.frame) { $0.intersection($1.frame) }
          return visible.contains(ancestors[index].frame)
        }) {
          container = ancestors[index]
          let target = index + 1 < ancestors.count ? ancestors[index + 1].frame : element.frame
          if !target.isEmpty {
            towardTop = target.midY < container.frame.intersection(app.frame).midY
            alignmentTarget = target
          }
        }
      } else if let nested = missingIn, nested.exists && nested.isHittable && app.frame.contains(nested.frame) {
        // Virtualized rows have no AX node through which to find their scroll ancestors.
        container = nested
        towardTop = nestedSearches < 10 ? up : !up
        nestedSearches += 1
        print("AUDIT-SEARCH missing-target nested=\(nested.frame) towardTop=\(towardTop) attempt=\(nestedSearches)")
      }
      print("AUDIT-SCROLL ownerType=\(container.elementType.rawValue) ownerFrame=\(container.frame) target=\(element.exists ? element.label : "missing") towardTop=\(towardTop)")
      let viewport = container.frame.intersection(app.frame)
      if let target = alignmentTarget, target.height > 0,
        target.height <= viewport.height, viewport.height * 0.2 >= 44, target.intersects(viewport) {
        let overflow = towardTop ? viewport.minY - target.minY : target.maxY - viewport.maxY
        if overflow > 0 {
          // Even a short partly visible target can be skipped by a full native swipe.
          let margin = min(8, (viewport.height - target.height) * 0.5)
          let distance = min(max(overflow + margin, 44), viewport.height * 0.2) * (towardTop ? 1 : -1)
          let start = container.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(
            CGVector(dx: viewport.minX + 8 - container.frame.minX, dy: viewport.midY - container.frame.minY))
          print("AUDIT-ALIGN targetFrame=\(target) viewport=\(viewport) distance=\(distance)")
          start.press(forDuration: 0.01, thenDragTo: start.withOffset(CGVector(dx: 0, dy: distance)),
            withVelocity: .slow, thenHoldForDuration: 0.1)
          continue
        }
      }
      if towardTop {
        container.swipeDown()
      } else {
        container.swipeUp()
      }
    }
    let name = element.exists ? element.label : "no matching accessibility element"
    let screenshot = XCTAttachment(screenshot: app.screenshot())
    screenshot.name = "catalog-unreachable"
    screenshot.lifetime = .keepAlways
    add(screenshot)
    let hierarchy = XCTAttachment(string: app.debugDescription)
    hierarchy.name = "catalog-unreachable-hierarchy"
    hierarchy.lifetime = .keepAlways
    add(hierarchy)
    XCTFail("catalog element is unreachable: \(name)")
    throw CatalogSetupError.unreachable(name)
  }

  private func catalogScrollView() -> XCUIElement? {
    let card = app.otherElements["catalog-case"].firstMatch
    guard card.exists else { return nil }
    let candidates = app.scrollViews.allElementsBoundByIndex.filter { card.frame.contains($0.frame) }
    return candidates.count == 1 ? candidates.first : nil
  }

  private func expectedElement(_ text: String) -> XCUIElement {
    let prefix = NSPredicate(format: "label BEGINSWITH[c] %@", text)
    let contains = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@ OR value == %@", text, text))
    let named = app.descendants(matching: .any).matching(prefix)
    if let visible = named.allElementsBoundByIndex.first(where: { $0.isHittable }) { return visible }
    return named.firstMatch.exists ? named.firstMatch : contains.firstMatch
  }

  func testCatalogCases() throws {
    guard !scene.isEmpty else { throw XCTSkip("original playground has its own audits") }
    guard ["catalog", "viewers", "graph", "federation"].contains(scene),
          let data = ProcessInfo.processInfo.environment["CATALOG_CASES"]?.data(using: .utf8) else {
      throw CatalogSetupError.invalidCases
    }
    let cases = try JSONDecoder().decode([CatalogCase].self, from: data)
    guard !cases.isEmpty && cases.allSatisfy({ !$0.component.isEmpty && !$0.name.isEmpty && !$0.expected.isEmpty }) else {
      throw CatalogSetupError.invalidCases
    }
    var selected = ""
    var audited = 0
    for item in cases {
      let modal = item.component == "Dialog"
      if item.component != selected {
        guard !modal || item.name == "open" else { throw CatalogSetupError.invalidCases }
        try scrollTo(app.staticTexts["Rice UI native \(scene)"].firstMatch, up: true)
        let picker = app.buttons[item.component == "Button" ? "Button component" : item.component].firstMatch
        try scrollTo(picker, up: false)
        picker.tap()
        selected = item.component
        let casePicker = app.buttons["case \(item.name)"].firstMatch
        if !modal && !app.staticTexts["Case: \(item.name)"].firstMatch.exists {
          try scrollTo(casePicker, up: false)
          casePicker.tap()
        }
      } else {
        let picker = app.buttons["case \(item.name)"].firstMatch
        try scrollTo(picker, up: true)
        picker.tap()
      }
      if !modal {
        try scrollTo(app.staticTexts["Component: \(item.component)"].firstMatch, up: false)
        try scrollTo(app.staticTexts["Case: \(item.name)"].firstMatch, up: false)
      }
      for (index, expected) in item.expected.enumerated() {
        if !modal {
          try scrollTo(app.staticTexts["Component: \(item.component)"].firstMatch, up: true)
        }
        let list = catalogScrollView()
        let element = try scrollTo(expectedElement(expected), up: false, missingIn: list)
        XCTAssertTrue(element.isHittable, "intended case content did not render")
        try audit("\(scene)/\(item.component)/\(item.name)/viewport-\(index)", behindModal: modal)
      }
      audited += 1
      if modal { app.buttons["Cancel"].tap() }
    }
    XCTAssertEqual(audited, cases.count)
    print("AUDIT-CATALOG scene=\(scene) expectedCases=\(cases.count) auditedCases=\(audited)")
  }
  @MainActor
  func testVoiceOverCatalogNames() throws {
    guard ProcessInfo.processInfo.environment["CATALOG_VOICEOVER"] == "1" else {
      throw XCTSkip("spoken output is an explicit native VoiceOver run")
    }
    guard #available(iOS 27.0, *) else {
      XCTFail("Native VoiceOver speech requires iOS 27")
      return
    }
    guard ["catalog", "viewers", "graph", "federation"].contains(scene),
          let data = ProcessInfo.processInfo.environment["CATALOG_CASES"]?.data(using: .utf8) else {
      throw CatalogSetupError.invalidCases
    }
    let cases = try JSONDecoder().decode([CatalogCase].self, from: data)
    guard !cases.isEmpty && cases.allSatisfy({ !$0.component.isEmpty && !$0.name.isEmpty && !$0.expected.isEmpty }) else {
      throw CatalogSetupError.invalidCases
    }
    let voiceOver = XCUIDevice.shared.voiceOverService
    guard !voiceOver.isEnabled else {
      XCTFail("VoiceOver baseline must be off")
      return
    }
    var selected = ""
    var spoken = 0
    for item in cases {
      let modal = item.component == "Dialog"
      if item.component != selected {
        guard !modal || item.name == "open" else { throw CatalogSetupError.invalidCases }
        try scrollTo(app.staticTexts["Rice UI native \(scene)"].firstMatch, up: true)
        let picker = app.buttons[item.component == "Button" ? "Button component" : item.component].firstMatch
        try scrollTo(picker, up: false)
        picker.tap()
        selected = item.component
        let casePicker = app.buttons["case \(item.name)"].firstMatch
        if !modal && !app.staticTexts["Case: \(item.name)"].firstMatch.exists {
          try scrollTo(casePicker, up: false)
          casePicker.tap()
        }
      } else {
        let picker = app.buttons["case \(item.name)"].firstMatch
        try scrollTo(picker, up: true)
        picker.tap()
      }
      if !modal {
        try scrollTo(app.staticTexts["Case: \(item.name)"].firstMatch, up: false)
      }
      var targets: [(label: String, enabled: Bool)] = []
      for expected in item.expected {
        if !modal {
          try scrollTo(app.staticTexts["Component: \(item.component)"].firstMatch, up: true)
        }
        let list = catalogScrollView()
        let element = try scrollTo(expectedElement(expected), up: false, missingIn: list)
        guard !element.label.isEmpty else {
          XCTFail("Expected native target has no accessible name: \(expected)")
          throw CatalogSetupError.unreachable(expected)
        }
        targets.append((element.label, element.isEnabled))
        let target: [String: Any] = ["scene": scene, "component": item.component, "case": item.name, "expected": expected, "nativeLabel": element.label, "nativeEnabled": element.isEnabled, "nativeType": element.elementType.rawValue]
        let bytes = try JSONSerialization.data(withJSONObject: target, options: [.sortedKeys])
        print("VOICEOVER-TARGET " + String(decoding: bytes, as: UTF8.self))
      }
      var unmatched = Set(targets.indices)
      func traverse() throws -> Bool {
        defer {
          do {
            try voiceOver.disable()
            XCTAssertFalse(voiceOver.isEnabled, "VoiceOver did not restore off")
            print("VOICEOVER-CLEANUP component=\(item.component) case=\(item.name) disabled=\(!voiceOver.isEnabled)")
          } catch {
            XCTFail("Native VoiceOver cleanup failed: \(error)")
          }
        }
        try voiceOver.enable()
        XCTAssertTrue(voiceOver.isEnabled, "Native VoiceOver service did not enable")
        for index in 0..<240 {
          let output: XCUIVoiceOverService.Output
          do {
            output = try index == 0 ? voiceOver.currentSpeech() : voiceOver.moveForward()
          } catch {
            let nativeError = error as NSError
            guard nativeError.domain == XCUIVoiceOverServiceErrorDomain,
                  nativeError.code == XCUIVoiceOverService.Error.Code.noSpeech.rawValue else { throw error }
            let empty: [String: Any] = ["scene": scene, "component": item.component, "case": item.name, "index": index, "domain": nativeError.domain, "code": nativeError.code]
            let bytes = try JSONSerialization.data(withJSONObject: empty, options: [.sortedKeys])
            print("VOICEOVER-NOSPEECH " + String(decoding: bytes, as: UTF8.self))
            continue
          }
          let event: [String: Any] = ["schema": "rice-ui/voiceover-spoken-output/v1", "channel": "XCUIVoiceOverService.Output.utterance", "scene": scene, "component": item.component, "case": item.name, "index": index, "utterance": output.utterance]
          let bytes = try JSONSerialization.data(withJSONObject: event, options: [.sortedKeys])
          print("VOICEOVER-SPOKEN " + String(decoding: bytes, as: UTF8.self))
          for targetIndex in Array(unmatched) {
            let target = targets[targetIndex]
            if output.utterance.localizedCaseInsensitiveContains(target.label) {
              if item.component == "Button" {
                XCTAssertTrue(output.utterance.localizedCaseInsensitiveContains("button"), "Button role was not spoken")
                if !target.enabled {
                  XCTAssertTrue(output.utterance.localizedCaseInsensitiveContains("dimmed") || output.utterance.localizedCaseInsensitiveContains("disabled"), "Disabled button state was not spoken")
                }
              }
              unmatched.remove(targetIndex)
            }
          }
          if unmatched.isEmpty { break }
        }
        XCTAssertTrue(unmatched.isEmpty, "VoiceOver did not speak native names: \(unmatched.sorted().map { targets[$0].label })")
        return unmatched.isEmpty
      }
      let namesComplete = try traverse()
      let result: [String: Any] = ["schema": "rice-ui/voiceover-case-names/v1", "scene": scene, "component": item.component, "case": item.name, "nativeNames": targets.map { $0.label }, "missingNames": unmatched.sorted().map { targets[$0].label }, "namesComplete": namesComplete]
      let resultBytes = try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
      print("VOICEOVER-CASE-RESULT " + String(decoding: resultBytes, as: UTF8.self))
      if namesComplete {
        spoken += 1
        print("VOICEOVER-CASE scene=\(scene) component=\(item.component) case=\(item.name) namedTargets=\(targets.count)")
      }
      if modal { app.buttons["Cancel"].tap() }
    }
    XCTAssertEqual(spoken, cases.count)
    print("VOICEOVER-CATALOG scene=\(scene) expectedCases=\(cases.count) spokenCases=\(spoken) components=\(Set(cases.map { $0.component }).count)")
  }

}
