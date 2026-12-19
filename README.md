# NOBI TV — Windows 10 & Windows 11 Desktop App

Standalone 64-bit Windows desktop application wrapping the **complete NOBI TV web application** (Movies, TV Shows, Anime, Listen Music, My Music local audio, Lossless FLAC / MP3 / WAV / AIFF / M4A downloads, Mood Matcher, YouTube UI, Windows XP Mode, Watch Party, Search, Profile, and Admin) together with its **embedded local Node server** (`/api/music`, `/api/scraper`, `/api/stream`).

## Output Executables (`release/`)
- **`NOBI-TV-Setup-1.0.0-Win10-11-x64.exe`** — Full Windows 10 / 11 Installer (NSIS). Creates Desktop & Start Menu shortcuts and supports custom install location.
- **`NOBI-TV-1.0.0-Portable-Win10-11-x64.exe`** — Standalone portable app. Double-click to run directly with zero installation required.

## Built-In Desktop Features
- **Windows 10 & 11 x64 Native Integration**: Taskbar grouping (`com.nobitv.desktop`), dark theme window (`#000000`), high-res app icon, and single-instance lock.
- **System Tray Icon**: Double-click to restore; right-click for **Open NOBI TV**, **Listen Music**, **Reload App**, **Toggle Fullscreen (F11)**, and **Quit**.
- **Embedded Local Proxy Server**: Runs automatically on `127.0.0.1:47820` (auto-falls back to a free port if busy) serving `app-dist/` and handling `/api/music/*`, `/api/scraper/*`, and `/api/stream/*` locally.
- **Persistent Window State**: Remembers window size, position, and maximized state across restarts.
- **Keyboard Shortcuts**:
  - `F11` — Toggle Fullscreen
  - `F5` / `Ctrl+R` — Reload App
  - `Alt+Left` / `Alt+Right` — Back / Forward
  - `Ctrl+Shift+I` — Toggle DevTools

## Run in Dev / Unpacked Mode
```powershell
cd R:\files\Projects\nobitv\winapp
npm start
```

## Rebuild After Updating Website Source
Run the included one-click PowerShell script to rebuild the website, re-sync `app-dist/`, re-bundle `electron/api-handlers.mjs`, and repackage the `.exe` files:
```powershell
cd R:\files\Projects\nobitv\winapp
.\build-app.ps1
```
