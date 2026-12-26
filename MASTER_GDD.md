# ARCANIS — THE ARCANE VISION ENGINE
## Master Software Development Document (v2.0 — Detection-First Architecture)

- **Developer:** Starless Studio
- **Creator:** Contz
- **Project Name:** ARCANIS
- **Full Name:** ARCANIS — The Arcane Vision Engine
- **Tagline:** *See Beyond the Visible.*
- **Category:** AI Computer Vision & Detection Analytics Platform
- **Primary Platform:** Desktop Web Application (Windows 10/11 — Chrome, Edge)
- **Secondary Platform:** Android Smartphone Web Application / PWA
- **Camera Configuration:** Desktop Camera + Smartphone Camera (Independent & Dual-Camera Modes)
- **Development Policy:** Modular · Detection-First · Android-Compatible · Free-First · Privacy-First
- **Repository:** https://github.com/Contz104/arcanis
- **Live Site:** https://contz104.github.io/arcanis/

---

## 1. Core Pipeline & Development Philosophy

ARCANIS is a focused, practical **detection-first computer vision platform**:

**`CAMERA → DETECTION → TRACKING → ANALYSIS → DASHBOARD → SYNCHRONIZATION`**

### Five Core Operations
1. **DETECT** — Detect people, objects, animals, faces, landmarks, and observable facial expression cues through connected cameras.
2. **TRACK** — Maintain temporary session-based tracking IDs across consecutive video frames (IoU / proximity / category consistency).
3. **ANALYZE** — Compute real detection statistics, image-space movement direction, and short-term trajectory estimates.
4. **VISUALIZE** — Render aligned live Canvas 2D overlays, analytics cards, real-data charts, and multi-camera dashboards.
5. **SYNCHRONIZE** — Pair Desktop and Smartphone via temporary QR credentials to synchronize detection metadata and optional user-approved video streams.

### Explicit Non-Goals (Out of Scope)
- No autonomous AI agents, combat/military systems, neural brain interfaces, unrelated mission management, or simulated/fabricated intelligence.
- No biometric identity recognition, no cross-camera person re-identification, no unsupported emotion/mental-state diagnosis, and no claims of knowing destinations or intentions.

---

## 2. Official Visual Identity

- **Primary:** Almost Black `#0B0B16` · Arcane Gold `#D4AF37`
- **Supporting:** Mystic Purple `#8B5CF6` · Electric Cyan `#00E5FF` · Dark Panel `#1A1A2E` · Main Text `#E6E6F0`
- **Direction:** Original dark futuristic analytics & computer vision monitoring interface. No third-party or Ejen Ali IRIS branding/assets.

---

## 3. Dual-Camera & Synchronization Architecture

| Mode | Desktop Camera | Smartphone Camera | Behavior |
| :--- | :--- | :--- | :--- |
| **Mode A — Desktop Only** | Active | Disconnected | Desktop performs local detection, tracking & analytics |
| **Mode B — Smartphone Only** | Disconnected | Active | Smartphone runs local detection & stores/queues metadata |
| **Mode C — Dual Camera** | Active | Active | Both run independent sessions with separate tracking IDs; Desktop aggregates and displays both feeds/metrics |

> **Tracking Identity Rule:** Tracking IDs from separate cameras are strictly session-local and are never treated as proof that two detections represent the same physical person or object.

### Known Technical Limitations (Documented Upfront)
1. **GitHub Pages Static Hosting:** GitHub Pages serves static HTTPS files only and does **not** run a WebSocket signaling server. Phase 06 will provide a clean WebSocket signaling adapter, a local development signaling script, and documentation for optional free-tier signaling hosts — while core local detection works 100% without any server.
2. **On-Device Model Capabilities:** Real-time object and face landmark inference speed depends on actual device CPU/GPU/WebGL/WASM performance. ARCANIS adapts via `Performance / Balanced / Quality` profiles and never fabricates detections when a model fails or is unsupported.
3. **Image-Space vs Physical Speed:** Without camera calibration and depth sensing, movement analysis reports approximate image-space velocity and direction only.

---

## 4. Reusable Assets Audited from `archive/personal-intelligence-v1`

Previous experimental work is preserved safely on Git branch `archive/personal-intelligence-v1` (`7c536bc`). Modules identified for clean adaptation in upcoming milestones:
- **Reused in Phase 01 M01:** Official PWA icons (`assets/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`), Arcane colour tokens (`theme.css`), GitHub Pages deploy workflow (`.github/workflows/static.yml`), `offline.html`.
- **Planned for Reuse/Adaptation in Later Milestones:**
  - *Phase 01 M04 (Camera):* WebRTC `CameraManager` patterns (proven live on Android Chrome).
  - *Phase 01 M05 (Storage):* `LocalStorageAdapter` & versioned `IndexedDBAdapter`.
  - *Phase 02 M01–M02 (Detection):* MediaPipe Tasks Vision `ObjectDetector` (EfficientDet-Lite0) adapter.
  - *Phase 04 M01 (Tracking):* IoU `ObjectTrackingEngine` & `TrackingIDManager`.
  - *Phase 06 M01 (Pairing):* Pure-JS `qr-codec.js` & HTTPS `#pair=` URL pairing flow.

---

## 5. Seven-Phase / 30-Milestone Roadmap

| Phase | Milestones | Goal |
| :--- | :--- | :--- |
| **Phase 01 — Foundation & Interface** | M01 Project Foundation & Architecture · M02 Core Interface & Desktop Dashboard · M03 Smartphone Interface & PWA · M04 Camera Management System · M05 Local Storage & Detection Data Architecture · M06 Foundation Integration & Testing | Working desktop & smartphone shell with camera access & local persistence |
| **Phase 02 — Core Detection Engine** | M01 AI Model Integration · M02 Object Detection Engine · M03 Person & Animal Detection · M04 Detection Overlay & Visual Feedback · M05 Detection Analytics & Integration | Real object, person & animal detection with aligned live overlays |
| **Phase 03 — Facial Feature Detection** | M01 Face Detection Engine · M02 Facial Landmark Detection · M03 Observable Expression Cue Detection · M04 Facial Detection Analytics & Integration | Non-biometric faces, landmarks & observable expression cues |
| **Phase 04 — Tracking & Movement Analysis** | M01 Object Tracking Engine · M02 Movement Analysis Engine · M03 Short-Term Trajectory Prediction · M04 Tracking & Prediction Visualization | Temporary session tracking, movement direction & short-term path estimates |
| **Phase 05 — Intelligence Dashboard & Analytics** | M01 Unified Detection Dashboard · M02 Real-Time Charts & Analytics · M03 Detection History & Reporting · M04 Advanced Dashboard Integration | Real-data desktop charts, session history & JSON/CSV/PDF exports |
| **Phase 06 — Device Pairing & Synchronization** | M01 Device Registry & QR Pairing · M02 Real-Time Detection Data Synchronization · M03 Live Camera Streaming & Dual Camera Monitoring · M04 Offline Synchronization & Device Integration | Desktop ↔ Smartphone pairing, metadata sync & optional WebRTC video |
| **Phase 07 — Final Integration & Release** | M01 Full System Integration · M02 Performance, Privacy & Reliability Optimization · M03 Final Testing, Documentation & Deployment | Production-ready v1.0 release |

---

## 6. Privacy, Security & Free-First Rules

1. Camera permission requested **only** after explicit user click; visible active indicator + instant stop button.
2. Zero biometric identification, zero cross-camera person matching, zero psychological/medical emotion inference.
3. No secret video/audio recording and no automatic footage upload.
4. Strict **Free-First Policy**: MediaPipe Tasks Vision, TensorFlow.js / ONNX Runtime Web, Canvas 2D, WebRTC, IndexedDB — zero paid AI APIs, zero hardcoded secrets, zero hidden billing.
5. Every milestone is tested honestly, distinguishing **Implemented**, **Tested Successfully**, **Partially Implemented**, **Simulated**, **Not Implemented**, and **Blocked**.
