# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **Personal Intelligence & Computer Vision Platform (PWA)** by **Starless Studio**  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## 1. Project Overview

**ARCANIS — The Arcane Vision Engine** is a lightweight, modular, privacy-first **Personal Intelligence & Computer Vision Progressive Web App (PWA)** developed by **Starless Studio**. Inspired conceptually by intelligent personal vision systems such as IRIS (*Ejen Ali*) — while built strictly as an **original Starless Studio product** with its own Arcane Fantasy Technology identity, terminology, architecture, and implementation — ARCANIS unifies real-time computer vision, local intelligence analysis, mission productivity/simulation, communication tools, augmented reality overlays, and experimental interface systems directly in mobile and desktop browsers.

---

## 2. Official Project Identity

| Field | Specification |
| :--- | :--- |
| **Project Name** | ARCANIS |
| **Full Name** | ARCANIS — The Arcane Vision Engine |
| **Product Direction** | Personal Intelligence & Computer Vision Platform |
| **Tagline** | *See Beyond the Visible.* |
| **Developer** | Starless Studio |
| **Application Format** | Progressive Web App (PWA) |
| **Primary Platform** | Android Smartphone (Android Chrome) |
| **Secondary Platform** | Desktop Browser |
| **Official Colour Palette** | Almost Black `#0B0B16` · Dark Panel `#1A1A2E` · Electric Cyan `#00E5FF` · Mystic Purple `#8B5CF6` · Arcane Gold `#D4AF37` · Main Text `#E6E6F0` |

---

## 3. Seven-Domain Platform Architecture

1. **Core System** — Modular ES Module foundation, centralized state, explicit camera lifecycle, LocalStorage/IndexedDB persistence, Performance Profiles (`Performance / Balanced / Quality`), and Free AI Provider abstraction.
2. **Intelligence & Information** — Local data analysis, visual recognition, centralized information display, real-time analysis, rule-based anomaly/threat simulation, environmental scanning, information processing, and tactical summaries.
3. **Vision & Perception** — Shared MediaPipe singleton supporting face, landmark, multi-face, iris, eye, blink, and approximate gaze tracking, auto-calibration, vision diagnostics, session manager, face scan history, target identification, AR overlays, and all **four official Creative Features**.
4. **Communication** — Centralized system notifications, local/simulated agent communication, mission updates, privacy-sanitized information sharing, and modular data exchange.
5. **Mission Assistance** — Personal productivity & simulation mission cards, objective tracking, 6 mission states (`INACTIVE`, `ACTIVE`, `IN PROGRESS`, `COMPLETED`, `FAILED`, `PAUSED`), explicit-permission location info, non-biometric agent profiles, and situation assessment.
6. **Advanced System Features** — **Override Mode** (diagnostics, toggles, emergency camera stop, safe reset), **ARCANIS Atlas** (free map + offline coordinate grid fallback), **ARCANIS Neo** (Personal Dashboard & modular widgets), **Neural Synchronization** (simulated coherence + gaze/gesture UI experiments), Device Sync, and future hardware adapter contracts.
7. **Integration & Optimization** — Cross-domain integration, performance tuning, PWA offline caching, privacy/security verification, and release QA.

---

## 4. Four Official Creative Features (Mandatory Core Scope)

1. **Face Scan Mode** — Face-anchored vertical & horizontal scan lines, facial landmark visualization, multi-face telemetry, non-biometric history, and smooth scanning states (`INITIALIZING SCANNER` → `SCAN COMPLETE`).
2. **Eye Tracking Challenge** — Calibrated approximate gaze mini-game with **Novice / Adept / Master** difficulty levels, sensitivity settings, anti-duplicate scoring, timer, accuracy readout, results screen, and touch-based fallback controls.
3. **Vision Statistics** — Unified local analytics dashboard for Face, Eye/Blink, Performance, and Session metrics with live counters, lightweight Canvas/SVG charts, `LocalStorage` settings, `IndexedDB` history, and Reset Statistics.
4. **AR Filter Mode** — Real-time Canvas 2D landmark-anchored filters featuring 6 presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**) + **None**, layer toggles, intensity slider, and particle effects.

---

## 5. Strict Free AI Policy

**FREE AI ONLY. NO PAID API. NO PAID SUBSCRIPTION. NO AUTOMATIC BILLING.**

- Vision and core intelligence run **100% locally on-device** using open-source MediaPipe models and Vanilla JavaScript algorithms.
- Optional cloud AI is strictly limited to verified zero-billing free tiers behind a centralized `AIProviderManager`, with zero exposed keys/secrets in the repository, clear quota-exhaustion alerts, and guaranteed local fallbacks.

---

## 6. Technology Stack & Privacy Principles

- **Stack:** HTML5, CSS3, Vanilla JavaScript (ES Modules — zero heavy frameworks), WebRTC, MediaPipe Tasks Vision, HTML5 Canvas 2D, `LocalStorage`, `IndexedDB`, Service Worker, PWA Manifest, GitHub Pages compatible relative paths.
- **Privacy First:** Explicit camera & geolocation consent only, persistent hardware activity indicators, zero automatic video recording/uploads, zero biometric identity recognition, instant `track.stop()` teardown, and full local data reset controls.

---

## 7. Seven-Stage Development Roadmap

- **Stage 01 — Core System:** Foundation, camera engine, MediaPipe singleton, local data manager, Free AI abstraction.
- **Stage 02 — Intelligence & Information:** Data analysis, visual recognition, information display, real-time analysis, environmental scanning, threat simulation, tactical summaries.
- **Stage 03 — Vision & Perception:** Iris/blink/gaze tracking, auto calibration, all 4 Creative Features, diagnostics, session manager, face scan history, target tracking, AR overlays.
- **Stage 04 — Communication:** Centralized notifications, local/simulated agent comm, privacy-safe sharing, modular exchange interfaces.
- **Stage 05 — Mission Assistance:** Missions, objectives, explicit-permission location, non-biometric agent profiles, situation assessment.
- **Stage 06 — Advanced System Features:** Override Mode, ARCANIS Atlas, ARCANIS Neo (Personal Dashboard), Neural Synchronization simulation, Device Sync.
- **Stage 07 — Integration & Optimization:** System integration, 3 Performance Profiles, offline PWA caching, cross-device QA, v1.0 release.

Full specification, feasibility matrix (`A/B/C/D`), folder structure, and testing strategy: **[MASTER_GDD.md](./MASTER_GDD.md)**.

---

## 8. Current Development Status

- **Current Version:** `0.25.0-dev`
- **Current Stage:** `Phase 05 — Mission Assistance COMPLETE (Milestones 01–04)`
- **Completed Milestones:**
  - `Phase 01 (Milestones 01–06)` — Core System Foundation, Arcane HUD, Camera System, Core Intelligence Infrastructure, Settings & Storage, PWA & Offline Support
  - `Phase 02 (Milestones 01–05)` — Data Analysis, Visual Recognition, Real-Time Intelligence & HUD, Environmental Awareness & Anomaly System, Tactical Analysis & Intelligence Integration
  - `Phase 03 (Milestones 01–06)` — Enhanced Visual Perception, Digital Overlay System, Visual Information Tracking, Target Identification & Visual Selection, Augmented Reality Interface, Advanced Visual Feedback & Unified Vision Hub
  - `Phase 04 (Milestones 01–04)` — Agent Communication, Remote Communication (HTTPS `#pair=` QR), Information Sharing & Sync (`#share=` QR, File Sharing, Conflict Resolution), Mission Updates & System Notifications (`NotificationEngine`, `BrowserNotificationAdapter`, SW `notificationclick`)
  - `Phase 05 · Milestone 01` — Mission Information Management System (`MissionInformationEngine`, `MissionSchema` v2 migration & status transition guard, custom categories, Mission Dashboard, Search/Filter/Sort Directory, Mission Detail Panel)
  - `Phase 05 · Milestone 02` — Objective Tracking System (`ObjectiveTrackingEngine`, `ObjectiveSchema`, Sub-Objectives & Checklists, Manual/Automatic/Hybrid Progress Engine, DFS Circular Dependency Detection, Local-Timezone Deadlines, Mission Progress Sync)
  - `Phase 05 · Milestone 03` — Tactical Information & Decision Support System (`TacticalInformationEngine`, `TacticalInfoSchema`, Explicit Verification Guard, Configurable Intelligence Panels, Resource Overview, User-Weighted Decision Comparison, Cycle-Safe Relationship Mapping, Mission Reports JSON/CSV/Print/Share, Unified 6-Domain Search)
  - `Phase 05 · Milestone 04` — Mission Awareness System (`MissionAwarenessManager`, `LocationInformationEngine` with explicit Geolocation + OpenStreetMap + Offline Canvas Grid, `AgentIdentificationEngine` non-biometric registry merged with Phase 04, `SituationAssessmentEngine` with 9 real inputs & provenance, Unified Activity Timeline, IndexedDB `v16`, Service Worker `v21`)
- **Next Phase:** `Phase 06 — Advanced System Features` (awaiting explicit approval)

### GitHub Pages Deployment Notes
- Hosted over HTTPS at **https://contz104.github.io/arcanis/** (secure context required for WebRTC Camera and Service Worker APIs).
- All manifest URLs, Service Worker scope (`./`), icon paths, CSS imports, and ES Module paths are strictly relative so subdirectory hosting (`/arcanis/`) works identically to root `localhost`.
