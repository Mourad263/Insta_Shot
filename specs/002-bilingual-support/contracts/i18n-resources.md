# Contract: translation resources and language API (apps/mobile)

## Adding text to any feature (applies to every future feature)

1. Add the key to `src/i18n/locales/ar/<namespace>.ts` (Arabic is the source of the key set).
2. Add the same key to `src/i18n/locales/en/<namespace>.ts`; TypeScript fails if it is missing.
3. Use it with `const { t } = useTranslation('<namespace>')` → `t('key', { param })`.
4. Put bank-provided values through `isolate()` / `isolateLtr()` before interpolation.
5. `pnpm check:i18n` and `pnpm lint` must pass.

A new namespace is registered in `src/i18n/locales/index.ts` for both languages.

## Language API (`src/i18n`)

| Export | Meaning |
| --- | --- |
| `initI18n()` | Synchronous; reads the stored preference (default `ar`) and initializes i18next |
| `setLanguage(lang)` | Changes language immediately and persists it |
| `toggleLanguage()` | `ar → en`, `en → ar` |
| `useLanguage()` | `{ language, direction: 'rtl' \| 'ltr', isRTL, textAlign }` |
| `isolate(text)`, `isolateLtr(text)` | Bidi isolation for values shown as received |

## Header switch

`<LanguageSwitch />`: SVG globe + label (`EN` when Arabic is active, `عربي` when English is active),
min 48×48 touch target, `accessibilityRole="button"`, label from `common:switchLanguageA11y`.
