# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## 1. Project Overview

**ARCANIS** is a lightweight, modular, privacy-first **Progressive Web App (PWA)** built by **Starless Studio** that combines real-time computer vision with an **Arcane Fantasy Technology** interface. Designed primarily for **Android smartphones** (and compatible with desktop browsers), ARCANIS brings face detection, 478-point landmark visualization, iris tracking, blink detection, approximate gaze estimation, interactive vision challenges, local analytics, and landmark-anchored AR filters directly into the browser with zero backend servers.

---

## 2. Official Project Identity

| Field | Specification |
| :--- | :--- |
| **Project Name** | ARCANIS |
| **Full Name** | ARCANIS — The Arcane Vision Engine |
| **Tagline** | *See Beyond the Visible.* |
| **Developer** | Starless Studio |
| **Project Category** | AI-Powered Camera & Vision Tracking Platform |
| **Application Format** | Progressive Web App (PWA) |
| **Primary Platform** | Android Smartphone (Android Chrome) |
| **Secondary Platform** | Desktop Browser |
| **Official Colour Palette** | Almost Black `#0B0B16` · Dark Panel `#1A1A2E` · Electric Cyan `#00E5FF` · Mystic Purple `#8B5CF6` · Arcane Gold `#D4AF37` · Main Text `#E6E6F0` |

---

## 3. Technology Stack

- **Core Web:** HTML5, CSS3, Vanilla JavaScript (**ES Modules**, zero heavy frontend frameworks)
- **Camera Capture:** WebRTC (`navigator.mediaDevices.getUserMedia`)
- **AI / Computer Vision:** MediaPipe Tasks Vision (`Face Landmarker`) — local on-device inference
- **Rendering:** Single synchronized HTML5 Canvas 2D pipeline
- **Local Storage:** `LocalStorage` (settings & calibration) and `IndexedDB` (optional local session history)
- **PWA & Hosting:** Web App Manifest (`manifest.json`), Service Worker (`service-worker.js`), HTTPS / GitHub Pages relative-path deployment

---

## 4. Main Features (Core Vision)

1. **Real-Time Face Detection** — Live detection and face counter across camera frames.
2. **Face Landmark Detection** — 478-point facial landmark geometry.
3. **Multiple Face Tracking** — Simultaneous tracking of multiple detected faces.
4. **Iris Tracking** — Left and right iris center & radius extraction (`468–477`).
5. **Left and Right Eye Tracking** — Independent eye socket and eyelid tracking.
6. **Blink Detection** — Left-eye, right-eye, and simultaneous blink detection.
7. **Gaze Direction Estimation** — Calibrated approximate gaze estimation with smoothing.
8. **Real-Time HUD Visualization** — Mobile-first arcane-tech HUD across 7 application modes (`Camera Mode`, `Face Scan Mode`, `Iris Tracking Mode`, `Eye Tracking Challenge`, `Vision Statistics`, `AR Filter Mode`, `Settings`).

---

## 5. Four Official Creative Features

All four Creative Features are mandatory, officially integrated core pillars of ARCANIS:

1. **Face Scan Mode** — Futuristic face-anchored vertical & horizontal animated scan lines, bounding boxes, progressive facial landmark visualization, per-face telemetry panel, multi-face support, and smooth scanning states (`INITIALIZING SCANNER`, `SEARCHING FOR TARGET`, `FACE DETECTED`, `ANALYZING LANDMARKS`, `SCAN COMPLETE`).
2. **Eye Tracking Challenge** — Interactive gaze-driven mini-game featuring basic eye calibration, **Novice / Adept / Master** difficulty tiers, gaze sensitivity settings, score & countdown timer, accuracy indicator, results screen, and touch-based fallback controls.
3. **Vision Statistics** — Local-only analytics dashboard displaying Face Analytics (current, total, max simultaneous), Eye Analytics (total, left, right blinks), Performance Analytics (average FPS, camera resolution, AI model status), and Session Analytics (tracking duration, live counters, simple charts, session summary, Reset Statistics, optional `IndexedDB` history).
4. **AR Filter Mode** — Real-time HTML5 Canvas 2D filters anchored to facial and eye landmarks with 6 initial presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**) plus **None**, live switching, effect layer toggles, adjustable intensity, particles, and multi-face support.

---

## 6. Project Architecture

ARCANIS enforces a strict modular ES Module architecture built around a **single shared MediaPipe Face Landmarker instance** and a persistent camera stream:

- **Centralized Configuration & State:** `js/utils/constants.js` and `js/state.js` prevent scattered hardcoded config and coordinate reactive UI/status updates.
- **Shared Vision Pipeline:** `js/camera/` feeds a single `js/ai/face-landmarker.js` instance processed once per frame by `js/ai/face-processor.js`, feeding `iris-tracker.js`, `blink-detector.js`, and `gaze-estimator.js`.
- **Decoupled Modes & Rendering:** Feature managers (`js/features/`) update mode state while `js/rendering/` composites overlays onto one shared `<canvas>` without restarting the camera when switching modes.
- **UI & Utilities:** `js/ui/` handles navigation, status pills, settings, and throttled dashboard rendering; `js/utils/` provides constants, math helpers, and performance profiles (`Performance`, `Balanced`, `Quality`).

Full architectural specification is maintained in **[MASTER_GDD.md](./MASTER_GDD.md)**.

---

## 7. Folder Structure

```text
ARCANIS/
├── index.html
├── manifest.json
├── service-worker.js
├── MASTER_GDD.md
├── README.md
│
├── assets/
│   ├── icons/          # Pending production PWA PNG icons (192x192, 512x512, maskable)
│   ├── images/
│   ├── filters/
│   └── fonts/
│
├── css/
│   ├── main.css
│   ├── theme.css
│   ├── camera.css
│   ├── hud.css
│   ├── components.css
│   ├── modes.css
│   └── responsive.css
│
├── js/
│   ├── app.js
│   ├── state.js
│   ├── camera/
│   │   ├── camera-manager.js
│   │   └── camera-controls.js
│   ├── ai/
│   │   ├── face-landmarker.js
│   │   ├── face-processor.js
│   │   ├── iris-tracker.js
│   │   ├── blink-detector.js
│   │   └── gaze-estimator.js
│   ├── rendering/
│   │   ├── canvas-renderer.js
│   │   ├── face-overlay.js
│   │   ├── iris-overlay.js
│   │   ├── hud-renderer.js
│   │   ├── scan-renderer.js
│   │   └── filter-renderer.js
│   ├── features/
│   │   ├── face-scan.js
│   │   ├── eye-challenge.js
│   │   ├── vision-statistics.js
│   │   └── ar-filter-manager.js
│   ├── ui/
│   │   ├── ui-manager.js
│   │   ├── settings.js
│   │   ├── status-manager.js
│   │   └── statistics-ui.js
│   └── utils/
│       ├── constants.js
│       ├── helpers.js
│       └── performance.js
│
├── models/             # Pending MediaPipe face_landmarker.task (Phase 01 — Milestone 03)
└── wasm/               # Pending MediaPipe Vision WASM runtime (Phase 01 — Milestone 03)
```

---

## 8. Development Roadmap

- **Phase 01 — Foundation:** Project setup & architecture, base Arcane UI, explicit camera integration & permission handling, MediaPipe installation & model loading, real-time face detection, basic face landmarks, and basic HUD. *(Deliverable: Functional ARCANIS camera MVP)*
- **Phase 02 — Vision & Creative Features:** Iris tracking, blink detection, gaze estimation, Face Scan Mode, Eye Tracking Challenge, Vision Statistics, and AR Filter Mode. *(Deliverable: Complete ARCANIS vision & creative feature experience)*
- **Phase 03 — PWA & Optimization:** Production PWA icons, Service Worker offline caching (app shell + WASM + AI model), Performance/Balanced/Quality profiles, responsive cross-device QA, GitHub Pages verification, and final release preparation. *(Deliverable: Release-ready ARCANIS PWA)*

---

## 9. Privacy Principles

- **Explicit User Action:** The camera never activates automatically on page load.
- **Visible Activity Indicator:** Clear live indicator whenever camera tracks are active.
- **100% On-Device Processing:** Zero automatic video recording and zero uploading of camera footage, images, or tracking telemetry.
- **Non-Biometric:** No identity recognition and no collection of biometric identity templates.
- **Full Track Cleanup & Data Control:** All camera tracks stop immediately when camera use ends, and users can reset local session statistics at any time.

---

## 10. Current Development Status

- **Current Version:** `0.1.0-dev`
- **Current Phase:** `Phase 01 — Foundation`
- **Current Milestone:** `Milestone 01 — Project Setup & Architecture`

### Pending Assets (Scheduled for Later Milestones)
- **PWA Icons (`assets/icons/`):** Production `icon-192.png`, `icon-512.png`, and `icon-maskable-512.png` will be added and registered in `manifest.json` during Phase 03 (no fake icon files or broken paths are included in Milestone 01).
- **MediaPipe Assets (`models/` & `wasm/`):** `face_landmarker.task` and MediaPipe Vision WASM binaries will be integrated in Phase 01 — Milestone 03.
