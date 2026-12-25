# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> AI-Powered Camera & Vision Tracking Platform (PWA) by **Starless Studio**

---

## Overview

**ARCANIS** is a mobile-first, privacy-focused **Progressive Web App (PWA)** combining futuristic optical technology with arcane fantasy aesthetics. Built with **Vanilla HTML5, CSS3, JavaScript ES Modules, WebRTC, MediaPipe Face Landmarker, and HTML5 Canvas 2D**, ARCANIS delivers real-time face detection, 478-point landmark tracking, left/right iris tracking, blink detection, gaze estimation, interactive challenges, local vision analytics, and landmark-anchored augmented reality effects — all running **100% locally on-device**.

---

## Official Visual Identity

- **Theme:** Arcane Fantasy Technology
- **Palette:** Almost Black `#0B0B16` · Dark Panel `#1A1A2E` · Electric Cyan `#00E5FF` · Mystic Purple `#8B5CF6` · Arcane Gold `#D4AF37` · Main Text `#E6E6F0`

---

## Official Application Modes & Features

1. **Camera Mode** — Explicit user-activated WebRTC live preview (`480p–720p`), Front/Back camera switching, real-time multi-face detection, and live HUD telemetry.
2. **Face Scan Mode** — Futuristic arcane scanning HUD with vertical/horizontal face-anchored scan lines, facial landmark visualization, per-face info panel, and smooth scanning states (`INITIALIZING SCANNER` → `SEARCHING FOR TARGET` → `FACE DETECTED` → `ANALYZING LANDMARKS` → `SCAN COMPLETE`).
3. **Iris Tracking Mode** — Precision left/right eye & iris tracking, blink detection, and live approximate gaze direction visualization.
4. **Eye Tracking Challenge** — Interactive gaze-driven mini-game featuring basic eye calibration, **Novice / Adept / Master** difficulty tiers, gaze sensitivity settings, countdown timer, accuracy indicator, results screen, and touch-based fallback controls.
5. **Vision Statistics** — Dedicated local analytics dashboard tracking Face Analytics, Eye/Blink Analytics, Performance Analytics (FPS, resolution, AI status), and Session Analytics with live counters, simple charts, `LocalStorage` settings, optional `IndexedDB` session history, and one-tap Reset Statistics.
6. **AR Filter Mode** — Real-time HTML5 Canvas 2D filters anchored to face & eye landmarks with 6 official presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**), adjustable intensity, effect layer toggles, particles, and multi-face support.
7. **Settings** — Performance Profiles (**Performance Mode**, **Balanced Mode**, **Quality Mode**), camera & gaze controls, PWA install options, and privacy controls.

---

## Privacy & Security

- Camera activates **only after explicit user action** with a persistent camera activity indicator.
- **100% local on-device AI processing** — zero video recording, zero image/video uploads, and zero biometric identity recognition.
- Camera tracks are stopped cleanly (`track.stop()`) when camera use ends.

---

## Tech Stack

- **Core:** HTML5, CSS3, Vanilla JavaScript ES Modules
- **Vision & Graphics:** WebRTC (`getUserMedia`), MediaPipe Face Landmarker (`@mediapipe/tasks-vision`), HTML5 Canvas 2D
- **Storage & PWA:** `LocalStorage`, `IndexedDB`, `manifest.json`, `service-worker.js`, Offline Caching, HTTPS / GitHub Pages compatible

---

## Documentation

- **[MASTER_GDD.md](./MASTER_GDD.md)** — Official Master Game & Application Design Document (Single Source of Truth covering identity, visual design system, core & creative features, modular architecture, folder structure, performance profiles, privacy rules, 3-phase roadmap, and testing checklist).

---

## Development Roadmap Status

- [x] **Documentation:** Official **ARCANIS** Identity & Master GDD finalized
- [ ] **Phase 01 — Foundation:** Functional ARCANIS Camera MVP
- [ ] **Phase 02 — Vision & Creative Features:** Iris Tracking, Blink/Gaze, Face Scan Mode, Eye Tracking Challenge, Vision Statistics, AR Filter Mode
- [ ] **Phase 03 — PWA & Optimization:** Service Worker Offline Caching, 3 Performance Profiles, GitHub Pages & Cross-Platform QA
