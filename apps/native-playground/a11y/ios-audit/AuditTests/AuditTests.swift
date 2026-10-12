import XCTest

// Audit-only evidence for rice-ui-v1 ticket 01: XCUITest performAccessibilityAudit over the playground screens.
// This is an automated audit, not a screen-reader run. Every audit issue is reported as a test failure whose
// message names the screen, the audit type and the element, so the xcodebuild output is the issue list.
// Environment (passed to the runner as TEST_RUNNER_<NAME>): APP_ID, defaults to the playground bundle id;
// AUDIT_LABEL, a suffix naming the device setting under test (for example the content size category).
final class AuditTests: XCTestCase {
  private var app: XCUIApplication!
  private let label = ProcessInfo.processInfo.environment["AUDIT_LABEL"] ?? "default"

  override func setUpWithError() throws {
    continueAfterFailure = true
    let id = ProcessInfo.processInfo.environment["APP_ID"] ?? "com.moabualruz.riceuiplayground"
    app = XCUIApplication(bundleIdentifier: id)
    app.launch()
    XCTAssertTrue(app.staticTexts["Rice UI playground"].waitForExistence(timeout: 20), "playground did not render")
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

  func testMainScreen() throws { try audit("main") }

  func testDialogOpen() throws {
    app.buttons["Open dialog"].tap()
    XCTAssertTrue(app.staticTexts["Delete the item"].waitForExistence(timeout: 10), "dialog did not open")
    try audit("dialog", behindModal: true)
  }
}
