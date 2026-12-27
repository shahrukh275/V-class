# Third-party components

Everything shipped in `apps/web/dist` and in the installer, with the licence that governs redistribution.

| Component | Version | Licence | Shipped in |
|---|---|---|---|
| React, react-dom | 18 | MIT | classroom |
| KaTeX | 0.16 | MIT | classroom (formula rendering) |
| qrcode | 1 | MIT | classroom (share QR) |
| @fontsource/noto-sans-bengali | 5 | SIL OFL 1.1 | classroom (bundleable) |
| Vite, TypeScript, Vitest | 5 / 5 / 2 | MIT | build only |
| Electron | 33 | MIT | installer runtime |
| electron-builder | 25 | MIT | build only |
| rusqlite | 0.32 | MIT | classroom store |
| SQLite (bundled by rusqlite) | 3.4x | public domain | classroom store |
| serde, serde_json, sha2 | 1 / 1 / 0.10 | MIT or Apache-2.0 | classroom store |
| SymPy | 1.14 | BSD-3-Clause | optional maths service, **not bundled** |

## Deliberately absent

- **No bundled speech recognizer, offline TTS voice, or LLM weights.** ADR-011 rejects non-commercial voice weights; nothing
  is bundled until a licence-clear model is measured on the target hardware.
- **No textbook, image or avatar asset** from a third party.
- **No WebView2 redistribution to reason about**, because the shell is Electron.

## Rules for adding anything

1. Check the licence before the code, not after: redistribution must be allowed.
2. Record it in this table in the same commit.
3. Weights are not code: a model's licence decides whether it can ship in an installer or must be
   downloaded by the teacher.
