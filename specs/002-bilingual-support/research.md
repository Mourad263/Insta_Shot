# Research: Permanent bilingual support

Checked 2026-12-12 against the npm registry and the installed Expo SDK 58 / React Native 0.88.2.

## Localization library

- **Decision**: `i18next` 27.2.12 + `react-i18next` 18.0.3, pinned. Resources bundled as TypeScript
  modules, `initAsync: false` so initialization is synchronous.
- **Rationale**: Owner-mandated; MIT; peers `typescript ^5||^6||^7`, `react >=18`, `i18next
  >=27.0.1` all satisfied. Typed keys through `CustomTypeOptions` give compile-time key checking.
- **Plurals avoided**: Arabic has six plural forms and i18next relies on `Intl.PluralRules`; texts
  use count-neutral wording ("عدد التحويلات: ٣") so behaviour does not depend on the JS engine's
  Intl data.

## Layout direction without a native reload

- **Decision**: Disable native RTL (`expo-localization` plugin `supportsRTL: false`, `forcesRTL:
  false`, so `I18nManager.isRTL` is always false) and set the Yoga `direction` style (`'rtl'` /
  `'ltr'`) on the app root and on each modal's root. Text alignment uses explicit
  `textAlign: 'right' | 'left'` from the active direction.
- **Rationale**: React Native's `I18nManager.forceRTL` only applies after a full native restart,
  which would flash and lose state. In the New Architecture, Yoga props (including `direction`) are
  parsed in shared C++ (`ReactCommon/react/renderer/components/view/YogaStylableProps.cpp`), so the
  same behaviour applies on Android and iOS. `flexDirection: 'row'`, `start`/`end` margins and
  paddings mirror automatically under `direction: 'rtl'`.
- **Alternatives**: `I18nManager.forceRTL` + `expo-updates` reload (rejected: flash, state loss, new
  dependency); per-component `row-reverse` (rejected: error-prone, every future screen pays).

## Startup without a flash

- **Decision**: `expo-file-system` `File.textSync()` reads the preference before
  `registerRootComponent`; i18next is initialized synchronously with that language.
- **Rationale**: Already linked through `expo` (no new native code), synchronous API available in
  SDK 58 (`textSync`, `writeSync`, `exists`). AsyncStorage would add a native module and an async
  first render.

## Globe icon

- **Decision**: `react-native-svg` 15.16.0 (the SDK 58 bundled version), with an own-drawn globe
  (circle, meridian ellipse, latitude lines): a real vector, no icon-font loading delay, no
  third-party artwork license.
- **Alternatives**: `@expo/vector-icons` (font glyph, loads asynchronously); emoji (rejected by the
  owner).

## Financial data and bidi

- **Decision**: Values from the bank (payer names, account suffixes, references, SMS text) are never
  translated or digit-converted; when placed inside a translated sentence they are wrapped in
  Unicode First Strong Isolate (U+2068 … U+2069), and digit-only identifiers in Left-to-Right
  Isolate (U+2066 … U+2069).
- **Change from milestone 001**: account suffixes were shown in Arabic-Indic digits; they are now
  shown exactly as received (constitution XI 1.2.0). Amounts, counts, dates and times remain
  localized.

## Formatting

- **Decision**: Keep the deterministic piaster formatter (no floating point, no `Intl.NumberFormat`);
  dates and times use `Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo' })` parts only for
  the Cairo calendar conversion, then localized digits and month names from the translation
  resources.

## Hardcoded-string prevention

- **Decision**: ESLint `react/jsx-no-literals` (`noStrings: true`, `ignoreProps: true`) on app
  source, plus `tools/check-i18n.mjs` (key parity, empty values, `{{placeholder}}` parity) in
  `pnpm check:i18n`, run by CI.
- Accessibility labels must come from translations; test hooks use `testID`, never
  `accessibilityLabel`.
