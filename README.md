# Heaven Music

Heaven Music is a modern, high-performance streaming web application and Progressive Web App (PWA) built with React, Vite, Tailwind CSS, TypeScript, and Web Audio DSP — engineered for Desktop and Android multi-device playback.

## Key Features

- **Dual-Deck Audio Player & Background AutoMix**: Seamless equal-power crossfade, beatmatch EQ, echo, and quick-cut DSP transitions driven natively via `<audio>` events and `MediaSession` lock-screen/notification controls so background playback and transitions continue smoothly on Android.
- **Ultra-Viscous GPU Synced Lyrics**: Apple Music style word-by-word lyrics with heavy-spring viscous GPU `translate3d` cascade, progressive white neon glow, and instant tap-to-seek.
- **Lyrics Translation & Karaoke Reading**: On-demand EN/TH translations and Romaji/Thai phonetic karaoke readings.
- **Clean Idle & Minimal Mobile Player**: Automatically hides playback chrome when untouched, leaving Artwork, Title/Artist, and Synced Lyrics.
- **Adaptive Hardware / Chip Tiering**: Automatically detects device CPU cores, RAM, reduced-motion, and data-saver preferences (`High` / `Balanced` / `Lite`) or lets you pick manually in Settings.
- **GitHub & PWA In-App Updater**: Checks `/version.json` and your configured GitHub repository (`raw.githubusercontent.com/.../public/version.json`), shows an in-app update banner, purges old caches while preserving offline saved audio, activates the new Service Worker, and notifies on completion.

## Uploading to GitHub & Using In-App Updates

1. Push this project to a GitHub repository (`git init && git add . && git commit -m "Initial Heaven Music" && git push`).
   - `.gitignore` already excludes `node_modules/`, `dist/`, and `.env` secrets.
2. **(Optional) Link GitHub Repo for Direct Version Checks**:
   - Open **Settings → Check for App Updates (GitHub & PWA)** in the app and paste your GitHub repository URL (e.g., `https://github.com/yourname/heaven-music`), or set `VITE_GITHUB_VERSION_URL` before building.
3. **Publishing a New Update**:
   - Increment `"version"` and `"build"` in `/public/version.json` AND matching `APP_VERSION` / `APP_BUILD` in `/src/utils/appVersion.ts`.
   - Commit & push to GitHub (and deploy `npm run build` / `npm start`).
   - Users on Android or Desktop will see the in-app update banner with **"Update Now" / "อัปเดตเลย"** automatically (or when pressing Check Updates).

## Android & Multi-Device Installation

- Open the hosted HTTPS site in **Chrome for Android** (or Edge/Chrome on Desktop) and tap **Install app / Add to Home Screen** (or press **Install** in Settings).
- Complete PWA icon assets are included in `/public/` (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`, `icon.svg`, `favicon.ico`) with both `/public/manifest.json` and `/public/manifest.webmanifest`.

## Desktop Frameless Window & Custom Titlebar

- Includes a theme-adaptive frameless custom titlebar (`DesktopTitlebar`) with drag region (`WebkitAppRegion: 'drag'`, `pywebview-drag-region`, `data-tauri-drag-region`) and Minimize / Maximize / Close controls bridged via `/src/utils/windowBridge.ts`.
- Ready-to-use desktop wrapper templates are provided in `/desktop/`:
  - **Electron**: `/desktop/electron-main.cjs` & `/desktop/electron-preload.cjs`
  - **PyWebView**: `/desktop/pywebview_app.py`
  - **Tauri**: `/desktop/tauri.conf.json`
- Native Windows/browser scrollbars are hidden globally while preserving smooth mouse wheel, trackpad, and touch scrolling.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run development server:
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   ```
4. Start production server:
   ```bash
   npm start
   ```
