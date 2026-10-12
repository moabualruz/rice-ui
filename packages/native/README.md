# @moabualruz/rice-ui-native

Placeholder. This package holds no code yet.

Planned contents (decided by the Rice product family prototype, Wayfinder ticket 05, and the
client matrix ADR T3):

- React Native components for Expo (SDK 57, React Native 0.86): button, dialog, data table row
  and the status, empty and loading states that `@moabualruz/rice-ui-web` already has.
- Styles built from the plain token values exported by `@moabualruz/rice-ui-tokens` (`scales` and
  `themes`), so one token source drives web and native.
- Owned source components in the React Native Reusables style, FlashList for lists and
  Skia-based charts, if the prototype confirms them.
- Accessibility roles, labels and states asserted with React Native Testing Library.

Nothing here is published. Until the prototype lands, do not add dependencies or exports.
