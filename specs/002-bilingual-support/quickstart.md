# Quickstart: validate bilingual support

```powershell
pnpm install
pnpm typecheck
pnpm lint            # includes react/jsx-no-literals
pnpm check:i18n      # key parity, empty values, placeholders
pnpm test            # app tests cover rendering, switching, persistence, RTL/LTR, integrity
```

On a device or emulator (development build):

1. Fresh install (or `node tools/emulator-demo.mjs --empty`): Home is Arabic, right-to-left, globe
   shows "EN".
2. Tap the globe: English, left-to-right, globe shows "عربي", same screen.
3. Open account setup, type digits, tap the globe: digits and screen kept.
4. Close the app fully and reopen: English on the first frame.
5. Run `node tools/emulator-demo.mjs`: one transfer of EGP 300 in both languages; the total value
   is unchanged by switching.

Screenshots: `node tools/emulator-demo.mjs` saves `artifacts/home-demo.png`; switch language and
capture again with `adb exec-out screencap -p > artifacts/home-demo-en.png`.
