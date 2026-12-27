# Windows packaging

`vclass.nsi` builds the per-user installer from `dist/V-Class` after the Windows workflow has
assembled `vclass-server.exe`, `web/` and `start.bat`.

```powershell
choco install nsis -y
makensis /DAPP_VERSION=0.1.9 packaging\windows\vclass.nsi
```

Output: `dist\V-Class-Setup-x64.exe`.

The installer:

- installs under `%LOCALAPPDATA%\V-Class` without administrator rights;
- creates Desktop and Start Menu shortcuts that run `vclass-server.exe --root web --app`;
- registers an uninstaller in Windows Settings;
- preserves `%USERPROFILE%\.vclass\classroom.sqlite` and `.shares.json` on uninstall.

It does **not** bundle Python/SymPy, speech/TTS models, a code-signing certificate or WebView2. The
server still opens the classroom in a Chromium-family app window when one is installed; otherwise it
falls back to the default browser.
