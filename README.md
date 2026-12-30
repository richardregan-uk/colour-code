# Colour Code

An installable, offline-capable **Code Breaker / Mastermind** Progressive Web App (PWA) inspired by the John Lewis wooden Code Breaker board game. Built with zero-build vanilla HTML, CSS, and ES Modules.

## Features
- **3 Game Modes**
  - **Codebreaker** — crack the computer's hidden code.
  - **Codemaker** — choose a secret code and watch **Novice**, **Logical**, or **Master** (Knuth Minimax) AI crack it, with optional **Manual Feedback** peg placement.
  - **Pass & Play** — 2-player mode on one device with a privacy handoff screen.
- **Difficulty Presets + Custom Rules** — Easy (4/6, no duplicates, 12 tries), Classic (4/6, duplicates, 10 tries), Hard (5/8, duplicates, 12 tries), and Custom (4–6 pegs, 6–8 colours, 8–12 tries).
- **Coach Suite (toggleable)** — remaining possibilities counter, real-time contradiction warnings, optimal hints with plain-English deductions, and a post-game elimination breakdown vs the Master AI.
- **3 Selectable Themes** — *Warm Tabletop* (wood & brass), *Dark Tabletop* (slate), and *Retro Arcade* (glowing neon).
- **Accessibility & Polish** — tap, drag-and-drop, and keyboard shortcuts (`1–8`, `←/→`, `Backspace`, `Enter`, `H`), colourblind symbols, synthesized Web Audio sounds + Android haptics, and offline stats/history.
- **Full Offline PWA** — install directly onto your Chromebook, Android phone, or Android tablet from any HTTPS host.

---

## Run Locally (Chromebook / Desktop)

From this project folder:

```bash
python3 -m http.server 8080
```

Then open:
- App: http://localhost:8080/
- Solver Unit Tests: http://localhost:8080/tests/test.html

To test on your Android phone or tablet over the same Wi-Fi, visit `http://<your-computer-ip>:8080/` (note: full offline PWA install prompts require HTTPS or `localhost`).

---

## Hosting Options (Free HTTPS for Android PWA Install)

Because Colour Code is a pure static site with relative paths, you can deploy it anywhere:

### Option 1: GitHub Pages (Free & simplest)
1. Push this folder to a GitHub repository.
2. Open **Settings → Pages** and select the `main` branch (`/ (root)`).
3. Visit your `https://<user>.github.io/<repo>/` URL on Android Chrome and tap **Install App** (or **⋮ → Add to Home screen**).

### Option 2: Firebase Hosting (Free global CDN)
```bash
npm install -g firebase-tools
firebase login
firebase init hosting   # set public directory to "." and answer No to SPA overwrite
firebase deploy
```

### Option 3: Cloudflare Pages (Free global CDN)
Connect the GitHub repository in the Cloudflare dashboard (build command: *none*, output directory: `/`) and deploy.

### Option 4: Google Cloud Run (Optional container)
A lightweight `Dockerfile` and `nginx.conf` (port `8080`) are included if you prefer Cloud Run:
```bash
gcloud run deploy colour-code --source . --region europe-west2 --allow-unauthenticated
```

---

## Project Structure
- `index.html` — Responsive app shell
- `styles/themes.css` — Warm Tabletop, Dark Tabletop, and Retro Arcade themes
- `styles/base.css` — Layout, sockets, pegs, drag ghost, modals, animations
- `js/config.js` — Colours, presets, modes, AI levels, themes
- `js/solver.js` — Bit-packed scorer, search space, Knuth Minimax AI, Coach analytics
- `js/audio.js` — Web Audio API sound effects & haptics
- `js/storage.js` — `localStorage` preferences & statistics
- `js/drag.js` — Pointer Events drag-and-drop controller
- `js/ui.js` — Peg rendering, feedback clusters, modals
- `js/app.js` — State controller & event wiring
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA install & offline cache
- `tests/test.html` — Browser-runnable unit test suite
