# Strict Content Security Policy

Rice UI supports a **bounded web component subset** under this exact enforced response header:

```http
Content-Security-Policy: default-src 'self'
```

This is not a claim that every Rice UI component supports strict CSP. The contract is qualified
against packed `@moabualruz/rice-ui-web`, `rice-ui-tokens` and `rice-ui-core` 0.5.0 packages in Chromium.
The fixture records the tested versions, both tarball digests, npm integrity and browser version.
Future packed candidates must pass the same fixture before inheriting this qualification.

No nonce, style hash, `unsafe-inline`, `unsafe-eval`, CSP bypass or report-only policy is part of
this contract. UI14's Go embedded `default-src 'self'` fixture and the desktop template's existing
`defaultCSP` remain unchanged. This document does not redefine the complete security policy of a
product or claim native WebView, Firefox, Safari or physical-device coverage.

## Qualified components

Only these four component exports are qualified, subject to the composition restrictions below:

| Component | Qualified surface | Evidence |
| --- | --- | --- |
| `Button` (and its deprecated alias `ActionButton`) | `default`, `primary`, `ghost`, `danger`; normal and `small`; `isDisabled` or `disabled`; `isPending`; text and `Kbd` labels; `onPress` or `onClick` | Mouse and emulated touch activation; Tab order and disabled skip; Enter and Space; disabled does not activate; a pending button stays focusable, says `aria-disabled` and does not activate |
| `Kbd` | Text children; regular and `inButton` rendering | Extracted styles, text visibility and axe, including inside a native button |
| `Badge` | Text children; no `icon`; no tone or `success`, `info`, `warn`, `danger`, `neutral`, `stale`, `unknown`, `partial` | Tone glyph and text rendering in all themes and modes, axe and zero inline style producers |
| `Notice` | Text title/children; all four tones; default live region or `live={false}`; `Button` actions | Initial, newly mounted and dismissed notice states; action activation; axe and zero transient style producers |

`Button` is the one shared Button (docs/STANDARD.md): a plain HTML button on static StyleX classes with the React Aria
style props (`onPress`, `isDisabled`, `isPending`), still accepting `onClick` and `disabled`. It never uses React Aria
`usePress`, so it adds no runtime style. `ActionButton`, formerly a separate React Aria button, is now a deprecated alias
of `Button` and inherits this qualification. Overlays (`Dialog`, `Drawer`, `ConfirmDialog`, `Popover`, `Menu`,
`Tooltip`) render a `Button` trigger as an internal, unexported React Aria button, so an overlay trigger is a React Aria
pressable and stays outside this subset.

The subset is useful for strict local pages with ordinary actions, status chips and inline feedback.
It deliberately does not provide an approved modal, popup, form-control suite or application shell.

### Consumer requirements

1. Serve scripts, compiled styles and fonts from the document's own origin. Extract the package CSS
   into external files at build time. Import both `@moabualruz/rice-ui-tokens/themes.css` and
   `@moabualruz/rice-ui-web/stylex.css`. Do not use runtime StyleX injection, CSS-in-JS development
   servers, CDN assets, `data:` font URLs or inline boot scripts for this qualification.
2. Deliver the CSP as an enforced HTTP response header on the document. The fixture also checks the
   exact header and bytes on every generated asset. It uses relative hashed assets from a nested URL.
3. Do not supply `style`, `xstyle`, dynamic StyleX values, custom render functions, arbitrary component
   children or injected HTML. Use text, the qualified compositions in the table, and semantic HTML
   without inline styles, event-handler attributes, scripts or external resources. Consumer classes
   may refer to the consumer's extracted same-origin stylesheet.
4. Keep accessible names and native button semantics. In particular, label actions with visible text
   and avoid putting another interactive element inside a button. React event handlers are not inline
   HTML event-handler attributes.
5. Do not assume a component is qualified because a closed or empty state renders, no violation was
   logged on one visit, or a dependency is bundled but not mounted. Stateful and transient producers
   are part of the contract.

Example of a qualified composition, with the CSS imports extracted by a production bundler:

```tsx
import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
import { Badge, Button, Kbd, Notice } from '@moabualruz/rice-ui-web';

<Notice
  title="Export ready"
  tone="success"
  actions={<Button onClick={download}>Download <Kbd inButton>Enter</Kbd></Button>}
>
  <Badge tone="success">Verified</Badge>
</Notice>
```

## Excluded surfaces and transient producers

**Every other export is unqualified for this strict-CSP contract.** Exclusion is not a claim that
all of them fail in every state. The representative browser negatives establish actual failures for
a `Menu` trigger (a `Button` passed as an overlay trigger becomes the internal React Aria pressable), an open `Dialog`
opened from a `Button` trigger, and an open anchored `Popover`.

| Surface | Producer or qualification gap |
| --- | --- |
| Overlay triggers (a `Button` passed to `Dialog`, `Drawer`, `ConfirmDialog`, `Popover`, `Menu` or `Tooltip`) and React Aria pressables, including controls used by compound components | React Aria `usePress` inserts the inline `<style id="react-aria-pressable-style">` rule for `data-react-aria-pressable`, setting `touch-action: pan-x pan-y pinch-zoom`. The browser blocks the rule under the exact header. A button can still render and click while this required rule is missing. |
| `Dialog`, `Drawer`, `ConfirmDialog` | React Aria modal/overlay behavior and pressable actions, including a `Button` trigger rendered as the internal React Aria pressable. Modal viewport variables and scroll-lock updates are additional transient style producers. Open states, not just closed triggers, need a separate integration. |
| `Popover`, `Menu`, `Tooltip`, `Select`, `ComboBox` and floating surfaces | Runtime positioning and viewport style properties, sometimes hidden dismissal controls, plus pressable triggers/items. The open Popover negative observes these styles and a blocked pressable stylesheet. |
| `ToastRegion`, React Aria forms, config forms, data tables, shell and composite features | Internal controls, positioning, focus/scroll behavior or caller-defined children are not qualified by this fixture. Do not extend the four-component allowlist to an entire component family. |
| `IconSprite` and icon-dependent compositions such as `IconButton`, `Status`, `Empty` and `Failed` | The shipped sprite writes an inline positioning style. Alternative static sprite integration and its visual/behavior proof are outside this contract. `Icon` by itself is also not qualified here. |
| `Skeleton`, resizable or virtualized `DataTable`, dynamic dimensions and charts | Inline width/height/scroll styles or other unqualified rendering paths. UI14 separately proves its specific chart fixture; this document does not expand that proof to every chart/export. |

CSP enforcement is not a complete detector of inline styling. Some browser CSSOM property writes
can work without a `securitypolicyviolation` event. The positive fixture therefore also observes
transient `<style>` nodes and `style` attributes and rejects any such component producer, as well
as checking the final DOM. The overlay negatives report both observed producers and actual blocked
stylesheet events. No claim is made that every observed style property was blocked.

React Aria's installed `usePress` implementation has a nonce path, but this subset does not configure,
expose or qualify it. A nonce or a hash for the pressable rule alone would not prove that runtime
positioning, modal behavior and every other style producer have been integrated. Do not pre-seed the
stylesheet ID merely to suppress insertion or disable CSP to make a test pass.

## Packed browser proof

Canonical focused command, from this repository using Node 24 and npm:

```sh
node scripts/csp-fixture.mjs \
  --pack-dir "$RICE_UI_PACK_DIR" \
  --proof-dir "$RICE_UI_CSP_PROOF_DIR"
```

`RICE_UI_PACK_DIR` names an existing canonical pack output containing `pack-report.json` and the
three tarballs. `RICE_UI_CSP_PROOF_DIR` must name a **new** owned output directory outside the pack
output, for example a new child of `~/.local/state/rice-ui-proofs`. Flags take precedence over these
environment variables. The runner refuses an existing proof directory and never deletes or rewrites
packed inputs. It validates pack bytes before and after the browser check.

The runner copies only `fixtures/csp` into that output, creates a tarball-bound consumer manifest,
generates an independent lock, normalizes it with `scripts/portable-lock.mjs`, and runs `npm ci`
with an owned clean HOME/cache, empty user configuration and `replace-registry-host=always`.
Public dependencies default to `https://registry.npmjs.org/`; `RICE_UI_CSP_PUBLIC_REGISTRY` may
explicitly select a credential-free public-package HTTP(S) endpoint. Private Rice packages always
come from the local tarballs. No owner credentials or host npm scope configuration are required.
This CLI is intended for the repository's macOS/Linux Node 24 execution lanes.

Chromium must already be installed for pinned `playwright-core` 1.64.0. The gate owner supplies this
prerequisite. `PLAYWRIGHT_BROWSERS_PATH` is inherited; `RICE_UI_CHROMIUM_EXECUTABLE` may explicitly
select an existing compatible executable. The fixture does not install browsers or use a developer
Chrome profile. It owns and closes its HTTP listener and browser contexts.

The proof performs:

- Independent npm installation with no borrowed or symlinked dependency tree, one copy of each Rice
  package, exact installed versions and lock integrity matching the checked tarballs.
- Consumer TypeScript check and production Vite build with hashed relative JS/CSS/fonts; served bytes
  and exact enforced CSP checked for every asset. Probe and axe scripts are same-origin external
  hashed files, not injected inline scripts. Browser launch never uses `bypassCSP`.
- 12 desktop-pointer cases: three themes, two modes and 375/1280 CSS-pixel widths. Each exercises all
  qualified buttons and notice actions, the shared Button props (`onPress`, the `ActionButton` alias and a pending
  button that does not activate), disabled behavior, notice mount/dismiss, Tab traversal,
  Enter/Space activation, no horizontal overflow, loaded fonts, zero style producers, zero policy
  violations and axe 4.14.0 with zero violations.
- One Chromium emulated-touch case at 390 CSS pixels, tapping the same actions and dynamically
  mounting/dismissing notices, plus axe and the same CSP/style assertions. This is browser touch
  emulation, not physical touch hardware or a Safari qualification.
- Three fresh-document negative cases for a `Menu` trigger, open `Dialog` and open `Popover`. Each
  must contain `react-aria-pressable-style`, emit only the expected enforced `style-src-elem: inline`
  violations under the exact policy, and have zero applied rules in that blocked stylesheet.
- A separate policy-enforcement negative with inline CSS and inline JS. It requires both
  `style-src-elem` and `script-src-elem` violations and proves the inline JS did not execute.
- A transient-style observer negative that writes and removes a CSSOM style in the same JavaScript
  task. The positive contract validator must reject the observed producer even though the final
  DOM no longer has the style, without relying on a policy-violation event.

The output retains `csp-report.json`, generated manifest/lock, build assets, `proof-input.json` and
phase logs. The report binds package names/versions/SHA256/npm integrity, the pack-report SHA256,
fixture source, contract, browser-check, runner and portable-lock helper hashes, lock SHA256,
asset hashes, browser/axe/React Aria component
versions, each positive and negative result, observed negative styles and any failure. A successful
focused run is not the assembled delivery gate, a hosted CI result, or permission to publish.

Focused script contract tests:

```sh
node --test scripts/csp-contract.test.mjs
```

Set `RICE_UI_CSP_TEST_TMP` to an existing owned scratch directory when directing test temporary
files explicitly. The tests reject weakened/missing negative observations, transient positive
styles, unsafe HTML assets, corrupted tarballs, mismatched package versions and output paths inside
the frozen pack directory. The integration owner wires this focused proof and tests into the
assembled gate; the existing UI14 fixture runner is not modified by this contract.
