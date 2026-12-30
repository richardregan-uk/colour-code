# Colour Code

**Colour Code** is a free, open-source, offline-capable **Code Breaker / Mastermind** style puzzle game built as a Progressive Web App (PWA) with zero external dependencies and no build step.

Play it directly in any modern browser, or install it to your phone, tablet, or desktop home screen for offline play.

## Play Online & Install

**Live app:** https://richardregan-uk.github.io/colour-code/

### Install as an App (PWA)
- **Android (Chrome):** Open the live link above and tap **Install** in the app header *(or **⋮ → Install app / Add to Home screen**)*.
- **iOS / iPadOS (Safari):** Open the live link, tap **Share**, and choose **Add to Home Screen**.
- **Desktop (Chrome / Edge):** Open the live link and click the **Install** icon in the address bar *(or the in-app **Install** button)*.

Once installed, the game caches all assets locally and runs fully offline.

---

## Features

- **3 Game Modes**
  - **Codebreaker** — crack the computer's hidden colour sequence.
  - **Codemaker** — choose a secret code and watch **Novice**, **Logical**, or **Master** (Knuth Minimax) AI solve it, with optional **Manual Feedback** peg placement.
  - **Pass & Play** — two players share one device with a privacy handoff screen.
- **Difficulty Presets + Custom Rules**
  - **Easy:** 4 pegs, 6 colours, no duplicates, 12 tries
  - **Classic:** 4 pegs, 6 colours, duplicates allowed, 10 tries
  - **Hard:** 5 pegs, 8 colours, duplicates allowed, 12 tries
  - **Custom:** 4–6 pegs, 6–8 colours, optional duplicates, 8–12 tries
- **Progressive Coach Suite (toggleable)**
  - Live count of remaining possible codes and real-time contradiction warnings.
  - **3-level hints** so you can get just enough help without spoiling the answer: **Nudge → Explain → Show Move / Reveal**.
  - Post-game elimination breakdown comparing your efficiency against the Master AI.
- **3 Visual Themes**
  - *Warm Tabletop* (wood & brass), *Dark Tabletop* (slate), and *Retro Arcade* (neon).
  - High-contrast **Exact (black)** feedback pegs with gold/brass rims and smaller empty pinholes so every clue stands out clearly.
- **Flexible Controls & Accessibility**
  - Tap-to-place, magnetic drag-and-drop (with a saved per-device **tap-only toggle**), and desktop keyboard shortcuts (`1–8`, `←/→`, `Backspace`, `Enter`, `H`).
  - Toggleable colourblind geometric symbols on pegs.
  - Synthesized Web Audio sound effects and optional haptic feedback (no external audio files).
  - Local statistics, win streaks, guess distribution, and recent game history.

---

## Privacy & Security

- **100% client-side:** No accounts, no backend, no analytics, and no third-party scripts or CDNs.
- **Local storage only:** Preferences and statistics stay strictly on your device inside browser `localStorage`, validated and bounds-checked on load.
- **Strict Content Security Policy (CSP):** Restricts script, network, worker, and resource loading to `'self'`, with `no-referrer` policy and scoped Service Worker caching.
- **Hardened container config:** The optional Docker image uses `nginxinc/nginx-unprivileged:alpine` with security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `CSP`).

---

## Run Locally

From a clone of this repository:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Then open:
- **App:** `http://127.0.0.1:8080/`
- **Unit Tests:** `http://127.0.0.1:8080/tests/test.html`

---

## Self-Hosting Options

Because **Colour Code** is pure static HTML, CSS, and ES Modules with relative paths, you can host it anywhere that serves HTTPS:

- **GitHub Pages:** Fork or push to a GitHub repository, open **Settings → Pages**, and deploy from `main` (`/ (root)`).
- **Cloudflare Pages:** Connect the repository in Cloudflare Pages (build command: *none*, output directory: `/`).
- **Firebase Hosting:** Run `firebase init hosting` (public directory: `.`, single-page rewrite: *No*) and `firebase deploy`.
- **Docker / Cloud Run:** A non-root `Dockerfile` and hardened `nginx.conf` listening on port `8080` are included:
  ```bash
  docker build -t colour-code .
  docker run -p 8080:8080 colour-code
  ```
  Or deploy to Cloud Run:
  ```bash
  gcloud run deploy colour-code --source . --region <region> --allow-unauthenticated
  ```

---

## Project Structure

- `index.html` — App shell & CSP policy
- `styles/themes.css` — Theme colour tokens (*Warm Tabletop*, *Dark Tabletop*, *Retro Arcade*)
- `styles/base.css` — Responsive layout, board sockets, pegs, modals, animations
- `js/config.js` — Colours, presets, modes, AI levels, themes
- `js/solver.js` — Bit-packed scorer, search space, Knuth Minimax AI, progressive Coach hints, post-game analysis
- `js/audio.js` — Synthesized Web Audio API sound effects & haptics
- `js/storage.js` — Schema-validated `localStorage` persistence for preferences & stats
- `js/drag.js` — Pointer Events drag-and-drop & tap controller
- `js/ui.js` — Peg rendering, feedback clusters, modals, HTML escaping
- `js/app.js` — Application state controller & event wiring
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA metadata, scoped offline Service Worker, and icons
- `tests/test.html` — Browser-runnable unit test suite
- `Dockerfile`, `nginx.conf` — Optional hardened static container configuration
