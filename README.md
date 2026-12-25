# IRISCLONE

> **Real-Time AI Camera, Face & Iris Tracking, Interactive Vision Playground, and AR Experience PWA**  
> By **Starless Studio (CONTZ104)**

---

## Overview

**IRISCLONE** is a mobile-first, privacy-focused **Progressive Web App (PWA)** built with **Vanilla HTML5, CSS3, ES Modules, WebRTC, MediaPipe Face Landmarker, and HTML5 Canvas**. All AI inference and rendering run **100% locally on-device** with zero camera footage or tracking telemetry ever uploaded.

Originally prototyped as a native Android CameraX + ML Kit face-counting app, IRISCLONE v2.0 expands into a full interactive vision suite designed for **Android Chrome** (and desktop browsers).

---

## Official Features

- **Camera Mode** — Full-viewport WebRTC live preview, Front/Back lens flip, front-camera mirroring, and real-time multi-face detection & counting.
- **Iris Tracking Mode** — Real-time 478 facial landmark subset visualization, left/right iris center & radius tracking, blink detection, and approximate gaze vector readout.
- **Face Scan Mode** — Futuristic multi-face scanning HUD with face-anchored animated scan lines and a smooth 6-state machine (`INITIALIZING`, `SEARCHING`, `FACE DETECTED`, `SCANNING`, `SCAN COMPLETE`, `NO FACE DETECTED`).
- **Eye Tracking Challenge** — Interactive gaze-driven mini-game featuring pre-game calibration, `Easy` / `Normal` / `Hard` difficulties, gaze sensitivity controls, anti-repeat-score lock, countdown timer, and touch-based fallback controls.
- **Vision Statistics** — Local-only analytics dashboard tracking Face Analytics, Eye/Blink Analytics, Performance Analytics (current/average FPS, resolution, AI status), and Session Analytics with lightweight charts and one-tap reset.
- **AR Filter Mode** — Landmark-anchored Canvas visual effects across **Face**, **Eye**, **HUD**, and **Particle** categories with real-time preset switching, individual layer toggles, default & no-filter modes, and Android mobile optimization.

---

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript ES Modules (zero heavy frameworks)
- **Camera:** WebRTC `navigator.mediaDevices.getUserMedia`
- **AI / Vision:** MediaPipe Face Landmarker (`@mediapipe/tasks-vision`)
- **Rendering:** Single synchronized HTML5 2D `<canvas>` pipeline
- **PWA:** Web App Manifest (`manifest.json`), Service Worker (`sw.js`), HTTPS

---

## Documentation

- **[MASTER_GDD.md](./MASTER_GDD.md)** — Complete Master Design Document (Single Source of Truth covering product vision, all 4 Creative Features, UI/UX specification, modular architecture, performance budgets, 3-phase milestone roadmap, and testing checklist).

---

## Roadmap Status

- [x] **Specification:** Master GDD v2.0 (Creative Features Expansion) finalized
- [ ] **Phase 01:** MVP Camera + Face Detection
- [ ] **Phase 02:** Iris Tracking + Official Creative Features (Face Scan, Eye Challenge, Vision Statistics, AR Filters)
- [ ] **Phase 03:** PWA Packaging, Offline Caching & Android Chrome Optimization
