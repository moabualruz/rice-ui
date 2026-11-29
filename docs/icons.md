# Icons

One typed icon registry serves the web and native renderers, so an icon name draws the same glyph on every platform
(`docs/STANDARD.md`, one contract: `IconProps` in `@moabualruz/rice-ui-core/contracts`).

| Piece | Where | What it does |
| --- | --- | --- |
| Glyph table and names | `@moabualruz/rice-ui-core/icons` (`kitGlyphs`, `IconName`, `KitIconName`, `IconGlyph`) | Path data only: no color, no platform module. Every path paints with the current color. |
| Resolution | `resolveIcon(name, direction)`, `iconGlyph`, `isIconName`, `mirrorTransform`, `pathPaint`, `iconSize` | Looks a name up (registered product glyphs first, then the kit set) and says whether it is mirrored. |
| Product glyphs | `registerIcons(glyphs)` plus an `IconRegistry` augmentation | Adds or replaces glyphs at run time; the augmentation makes the names type check. |
| Web renderer | `Icon` in `@moabualruz/rice-ui-web` | Inline SVG, `aria-hidden`, color from the `tone` token role (`current` inherits the text color). |
| Native renderer | `Icon` in `@moabualruz/rice-ui-native` | react-native-svg, hidden from VoiceOver and TalkBack, color from the theme. |

## Names

- The rice-ui sprite names keep working: status marks `s-success`, `s-info`, `s-warn`, `s-danger`, `s-neutral` (five
  distinct shapes, so color is never the only cue) and controls `i-chev`, `i-check`, `i-open`, `i-search`, `i-sun`,
  `i-moon`, `i-x`, `i-menu`, `i-empty`, `i-graph`, `i-order`, `i-activity`, `i-config`, `i-plus`, `i-copy`, `i-alert`,
  `i-link`, `i-external`. They are now path data, so they also draw on native.
- The general set: 64 hand-drawn single contours in a 24 unit box (`edit`, `filter`, `search`, `chevron-left`, `more`,
  `lock` and the rest; `Kit/Icon` `Gallery` story), moved from AirFVR's code icon set. They are drawn in code, not taken
  from a design file.
- Logical names: `back` and `previous` (toward the start of the line), `next` and `disclosure` (toward its end) and
  `forward` (the reading-order arrow).

## Right to left

A glyph is `physical` (drawn as it is) or `logical` (mirrored in right-to-left). The direction comes from the nearest
`I18nProvider`; outside one, the web reads the document `dir` and native reads `I18nManager.isRTL`. React Native flips
rows in right-to-left but not the drawing inside an SVG, so the native renderer mirrors the glyph itself. Physical names
never flip: use `back`, not `chevron-left`, for a control that goes back.

## Accessibility

An icon is decoration. The control or the text beside it carries the name. `IconButton` (web and native, one contract:
`IconButtonProps`) requires `label` by type; it takes `onPress` and `isDisabled` like `Button`, keeps the former web
`onClick` and `disabled` as deprecated aliases, reports `isPressed` as a toggle and `isExpanded` for a disclosure, and is
sized by the density tokens (`controlMd`, never below `targetMin`).

## Kit-internal names

The kit's own web components (`Badge`, `Empty`, `Status`, the rail) take any string through the internal
`IconGlyph`: a kit or registered name draws inline, and a name in no registry is drawn from the `IconSprite` symbol with
`<use href>`, so a product that only added sprite symbols keeps working. `IconSprite` now renders every kit glyph plus
the product's `symbols`.

## Free open source checked first

Versions and licenses read from the npm registry on 2026-11-28.

| Library | License | Platforms | Decision |
| --- | --- | --- | --- |
| lucide-react 1.83.0 and lucide-react-native 1.83.0 | ISC | web, native | Not adopted as the base: two packages with separate component sets per platform, one component per glyph, no logical (mirrored) names and no shared typed registry a product extends. Its glyph style matches the kit's (24 unit box, round 1.6 to 2 strokes), so a product can register Lucide paths through `registerIcons`. |
| @expo/vector-icons 15.1.1 | MIT | native (web through react-native-web) | Not adopted: icon fonts, no web renderer for the web package's StyleX and DOM path, no mirroring rule. |
| react-native-svg 15.15.4 | MIT | native | Adopted (already a native peer) as the native drawing layer. |
| Iconify (@iconify/react 6.0.4) | MIT (framework), per set licenses | web, native through adapters | Not adopted: runtime fetching or large per-set data, and mixed set licenses to audit per glyph. |

The owned part is the glyph table, the direction rule and two thin renderers.
