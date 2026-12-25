# ARCANIS — MASTER DESIGN DOCUMENT (MASTER GDD)

**Full Name:** ARCANIS — The Arcane Vision Engine  
**Product Direction:** Personal Intelligence & Computer Vision Platform  
**Tagline:** *See Beyond the Visible.*  
**Version:** 4.0 (Official Platform Expansion — Seven-Domain Architecture & Strict Free AI Policy)  
**Developer:** Starless Studio  
**Project Category:** Personal Intelligence, AI-Powered Camera & Computer Vision Platform  
**Application Format:** Progressive Web App (PWA)  
**Primary Platform:** Android Smartphone (Android Chrome Priority)  
**Secondary Platform:** Desktop Browser (Chrome, Edge, Firefox, Safari)  
**Live Deployment URL:** https://contz104.github.io/arcanis/  
**Repository:** https://github.com/Contz104/arcanis  
**Document Status:** Official Single Source of Truth — Approved Platform Baseline  

---

## 1. PRODUCT VISION & OFFICIAL DIRECTION

### 1.1 Evolution of ARCANIS
**ARCANIS — The Arcane Vision Engine** began as a lightweight AI-powered camera and computer vision PWA focused on real-time face detection, iris tracking, eye tracking, interactive vision challenges, local analytics, and AR filters. With Version 4.0, ARCANIS officially expands into a comprehensive **Personal Intelligence & Computer Vision Platform** while preserving **100% of all previously approved vision features and all four Creative Features**.

### 1.2 Original Identity & Inspiration
ARCANIS is conceptually inspired by the general idea of an intelligent personal vision assistant such as **IRIS** from *Ejen Ali*. However, ARCANIS is strictly an **original Starless Studio creation** with its own distinct brand identity, arcane-technological lore/terminology, modular web architecture, visual design language, UI layouts, and implementation.

### 1.3 Ten Platform Pillars
ARCANIS unifies ten cohesive capabilities inside a single privacy-first PWA:
1. **Artificial Intelligence** — Local-first on-device inference and strictly free AI provider abstraction.
2. **Computer Vision** — Face, landmark, iris, blink, gaze, and supported object/environment perception.
3. **Environmental Awareness** — Camera-derived visual scene signals and optional authorized spatial context.
4. **Information Processing** — Modular local analytics, rule-based synthesis, and structured telemetry pipelines.
5. **Communication** — Centralized system notifications, local module/simulated agent messaging, and user-consented sharing.
6. **Mission Assistance** — Personal productivity, objective tracking, tactical summaries, and simulation workflows.
7. **Augmented Reality** — Landmark-anchored and object-anchored Canvas 2D visual overlays and filter suites.
8. **Personal Dashboard** — Unified personal intelligence workspace combining vision, mission, performance, and system telemetry.
9. **Device Synchronization** — Multi-session state continuity, local export/import, and extensible sync interfaces.
10. **Experimental Intelligence Systems** — Override Mode, ARCANIS Atlas, ARCANIS Neo, and Neural Synchronization simulations.

### 1.4 Official Visual Identity (Arcane Fantasy Technology)
ARCANIS feels like an **ancient magical vision apparatus powered by advanced optical and analytical technology**. Usability, readability, and smooth mobile frame pacing always take priority over excessive decoration.

| Token | CSS Variable | Hex Value | Official Usage |
| :--- | :--- | :--- | :--- |
| **Almost Black** | `--color-bg-primary` | `#0B0B16` | Primary app canvas, viewport backdrop, PWA splash/theme background |
| **Dark Panel** | `--color-surface-panel` | `#1A1A2E` | Holographic panels, dashboard cards, drawers, modals, nav dock |
| **Electric Cyan** | `--color-accent-cyan` | `#00E5FF` | Primary interactive highlights, active HUD brackets, scan beams, iris reticles |
| **Mystic Purple** | `--color-accent-purple` | `#8B5CF6` | Secondary arcane accents, spectral/aura glows, secondary data visualizations |
| **Arcane Gold** | `--color-accent-gold` | `#D4AF37` | Sparingly used ceremonial accents: brand crests, rank seals, priority badges |
| **Main Text** | `--color-text-main` | `#E6E6F0` | High-contrast primary copy, metrics, labels |
| **Muted Text** | `--color-text-muted` | `#9A9CB8` | Secondary captions, timestamps, disclaimers, subtitles |
| **Semantic Active / OK** | `--color-status-ok` | `#10F5A0` | Active camera dot, AI ready, completed objectives, target locks |
| **Semantic Warning** | `--color-status-warn` | `#F59E0B` | Quota limits, degraded FPS, caution alerts |
| **Semantic Alert** | `--color-status-alert` | `#FF4D6D` | Permission denied, simulated anomaly alert, emergency shutdown |

---

## 2. COMPLETE SEVEN-DOMAIN SYSTEM ARCHITECTURE

ARCANIS is organized into **seven major development domains**, each owning isolated modules, explicit interfaces, dependencies, and staged delivery milestones.

### 2.1 Technology Stack (Preserved & Strictly Lightweight)
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (**ES Modules**, zero heavy frameworks like React/Vue/Angular).
- **Camera & Media:** WebRTC (`navigator.mediaDevices.getUserMedia`).
- **On-Device Computer Vision:** MediaPipe Tasks Vision (`Face Landmarker`, plus optional open-source `Object Detector` / `Hand Landmarker` where supported).
- **Graphics Rendering:** Single synchronized **HTML5 Canvas 2D** rendering pipeline.
- **Persistence:** `LocalStorage` (settings, profiles, calibration) + `IndexedDB` (session history, face scan history, missions, saved Atlas locations, local logs).
- **PWA & Hosting:** `manifest.json`, `service-worker.js`, Cache Storage API, HTTPS / GitHub Pages relative-path deployment (`./`).

### 2.2 The Seven Development Domains

| # | Domain | Primary Engines / Modules | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **1** | **Core System** | `app.js`, `state.js`, `camera/*`, `ai/ai-provider-manager.js`, `utils/local-data-manager.js`, `utils/performance.js`, `ui/*`, PWA shell | App bootstrap, centralized reactive state, explicit camera lifecycle, shared storage, Free AI provider abstraction, 7+ mode navigation, PWA foundation |
| **2** | **Intelligence & Information** | `js/intelligence/*` (Intelligence Engine) | Local data analysis, visual recognition orchestration, centralized info display, real-time frame/data processing, rule-based threat/anomaly simulation, environmental scanning, tactical summaries |
| **3** | **Vision & Perception** | `js/ai/*`, `js/rendering/*`, `js/features/*`, `js/vision/*` (Vision Engine) | Shared MediaPipe singleton, face/landmark/iris/blink/gaze tracking, auto-calibration, vision diagnostics, session manager, face scan history, target identification, AR overlays, and all 4 Creative Features |
| **4** | **Communication** | `js/communication/*` (Communication Engine & Notification Manager) | Centralized system notifications, local module/simulated agent messaging, mission updates, user-consented information export/sharing, secure modular data exchange interfaces |
| **5** | **Mission Assistance** | `js/mission/*` (Mission Engine) | Personal productivity & simulation missions, objective tracking, 6 mission states, explicit-permission geolocation, non-biometric agent profiles, tactical & situation assessment |
| **6** | **Advanced System Features** | `js/advanced/*`, `js/dashboard/*`, `js/sync/*`, `js/hardware/*` | Override Mode, ARCANIS Atlas, ARCANIS Neo (Personal Dashboard & modular widgets), Neural Synchronization simulation, Device Synchronization, future hardware adapters |
| **7** | **Integration & Optimization** | Cross-domain QA, `service-worker.js`, `utils/performance.js` | System integration, 3 performance profiles, offline caching, privacy/security verification, responsive mobile & desktop QA, release prep |

### 2.3 High-Level Platform Data Flow

```text
                [Explicit User Consent Gates: Camera / Geolocation]
                                         │
          ┌──────────────────────────────┴──────────────────────────────┐
          ▼                                                             ▼
[Domain 1: Core System]                                    [Domain 1: Local Data Manager]
 ├── camera-manager.js (Persistent MediaStream)             ├── LocalStorage (Settings/Calib)
 ├── state.js (Centralized Reactive Store)                  └── IndexedDB (History/Missions/Atlas)
 ├── ai-provider-manager.js (STRICT FREE AI ONLY)
 └── performance.js (Performance / Balanced / Quality)
          │
          ▼ (Single Shared AI Pass per Frame — Zero Duplicate Model Instances)
[Domain 3: Vision Engine] ──────────────────────────────► [Domain 2: Intelligence Engine]
 ├── face-landmarker.js (Singleton)                         ├── information-processor.js
 ├── object-detector.js (Optional/Lazy)                     ├── data-analyzer.js
 ├── iris-tracker / blink-detector / gaze-estimator         ├── environmental-scanner.js
 ├── vision-session-manager.js & vision-diagnostics.js      ├── threat-simulator.js (Rule-Based)
 ├── Shared Analytics Core (Vision + Performance Stats)     └── tactical-analyzer.js
 └── 4 Creative Features (Scan, Challenge, Stats, AR)                │
          │                                                          │
          ▼                                                          ▼
[Canvas 2D Overlay Pipeline] ◄───────────┬───────────────── [Domain 4: Communication Engine]
 ├── face/iris/hud/scan/filter/ar        │                   ├── notification-manager.js
 └── advanced-hud-renderer.js            │                   ├── agent-comm.js (Local/Sim)
                                         │                   └── info-sharing.js / data-exchange.js
          ┌──────────────────────────────┴──────────────────────────────┐
          ▼                                                             ▼
[Domain 5: Mission Engine]                                 [Domain 6: Advanced Systems]
 ├── mission-manager.js & objective-tracker.js              ├── override-mode.js
 ├── location-service.js (Explicit Permission)              ├── arcanis-atlas.js (Free Map + Fallback)
 ├── agent-profile.js (Non-Biometric IDs)                   ├── arcanis-neo.js & personal-dashboard.js
 └── situation-assessor.js                                  ├── neural-sync.js (Simulated + Gestures)
                                                            ├── device-sync-manager.js
                                                            └── hardware-adapter.js (Future Spec)
```

### 2.4 Non-Duplication & Shared Service Rules
- **Single Vision Inference Instance:** All vision modes, intelligence analyzers, and AR overlays read from one shared MediaPipe `FaceLandmarker` pipeline (`VisionFrame`). Optional object/hand models load lazily only when enabled and respect active performance profiles.
- **Unified Analytics Engine:** `Vision Statistics` and `Performance Statistics` share one centralized analytics aggregator (`vision-statistics.js` + `utils/performance.js`) exposing domain-specific views without duplicate counters or timers.
- **Zero Mode-Switch Camera Restarts:** Switching across Camera, Face Scan, Iris Tracking, Eye Challenge, Vision Statistics, AR Filters, Mission, Atlas, Dashboard, or Override never stops/restarts an active `MediaStream`.
- **Single Notification Bus:** Camera status, AI model status, quota alerts, mission updates, and rule-based alerts route through one centralized `NotificationManager` / `StatusManager`.

---

## 3. COMPLETE FEATURE CATALOGUE

### 3.1 Domain 1 — Core System
- **Foundation Architecture (Milestone 01 — Completed):** Modular ES Module structure, Arcane Fantasy Technology CSS design system, centralized `constants.js` and `state.js`, 7-mode mobile-first navigation rail, valid `manifest.json`, and foundational `service-worker.js`.
- **Camera Engine & Controls:** Explicit user-activated `getUserMedia` (`480p–720p`), Front/Back lens flip, front-camera mirror synchronization, visible camera-active indicator, and strict `track.stop()` teardown.
- **AI Provider Manager:** Centralized free-only AI routing with quota detection and automatic local fallback.
- **Local Data Manager:** Unified persistence wrapper over `LocalStorage` and `IndexedDB` with full user wipe/reset controls.
- **Performance Profile Engine:** **Performance Mode**, **Balanced Mode**, and **Quality Mode** dynamically governing resolution, AI FPS cap, max faces, Canvas DPR, and particle budgets.

---

### 3.2 Domain 2 — Intelligence & Information (Full 8-Attribute Specification)

Every official feature in the Intelligence & Information subsystem is documented across all 8 required specification dimensions below.

#### 2.1 Data Analysis
1. **Description:** Processes locally collected ARCANIS datasets (vision sessions, blink patterns, FPS trends, challenge accuracy, mission completion rates) using deterministic JavaScript statistical algorithms.
2. **Purpose:** Transforms raw telemetry into meaningful personal trends, summaries, and actionable insights without requiring cloud servers.
3. **User Interaction:** Viewed automatically inside the Personal Dashboard and Vision/Intelligence panels; users can select time windows (Current Session vs. Saved History) and trigger fresh summaries.
4. **Required Technology:** Vanilla JavaScript statistical functions (moving averages, min/max/percentiles, trend deltas), `IndexedDB`, Canvas/SVG sparklines.
5. **Implementation Feasibility:** **A — FULLY IMPLEMENTABLE**.
6. **Dependencies:** Local Data Manager, Unified Analytics Engine, Vision Session Manager, Mission Engine (optional enrichment).
7. **Limitations:** Limited to locally stored browser data; clearing site data erases historical trends unless exported.
8. **Fallback Implementation:** If `IndexedDB` is unavailable (e.g., strict private browsing), operates seamlessly on in-memory current-session metrics only.

#### 2.2 Visual Recognition
1. **Description:** Identifies supported visual elements in camera frames by combining MediaPipe Face Landmarker with an optional, lazily loaded open-source MediaPipe Object Detector (COCO-class general object categories).
2. **Purpose:** Enables ARCANIS to label general environmental items and facial geometry locally in real time.
3. **User Interaction:** Users toggle Visual Recognition on/off from the Intelligence/Vision controls; recognized categories appear as non-intrusive temporary Canvas labels with confidence scores.
4. **Required Technology:** MediaPipe Tasks Vision (`FaceLandmarker`, `ObjectDetector` with lightweight EfficientDet-Lite0 int8 model), WebRTC, HTML5 Canvas 2D.
5. **Implementation Feasibility:** **B — LIMITED IMPLEMENTATION** (constrained to supported pre-trained object categories and mobile CPU/GPU budget).
6. **Dependencies:** Camera Manager, MediaPipe WASM runtime, Performance Profile Manager.
7. **Limitations:** Cannot recognize arbitrary custom objects, brand names, or human identities; accuracy drops in low light or motion blur; running object + face detection together reduces FPS on low-end Android phones.
8. **Fallback Implementation:** Automatically throttles object detection to low cadence (`2–5 FPS`) or falls back to Face/Landmark-only recognition in Performance Mode or when the object model is not downloaded.

#### 2.3 Information Display
1. **Description:** Centralized arcane-holographic information hub presenting structured live readouts from Vision, Intelligence, Communication, and Mission modules.
2. **Purpose:** Prevents cluttered overlapping overlays by consolidating active context into clean, readable, collapsible cards.
3. **User Interaction:** Tap HUD summary pills or open the Information Drawer/Personal Dashboard to inspect live feedouts, pin/unpin widgets, or dismiss alerts.
4. **Required Technology:** Semantic HTML5, CSS3 Grid/Flexbox, Vanilla JS event subscriptions (`state.js`), throttled DOM rendering.
5. **Implementation Feasibility:** **A — FULLY IMPLEMENTABLE**.
6. **Dependencies:** `state.js`, UI Manager, Notification Manager.
7. **Limitations:** Small mobile screens (`360px` width) restrict simultaneous visible widgets.
8. **Fallback Implementation:** Automatically collapses into a compact single-card tabbed drawer on narrow mobile viewports.

#### 2.4 Real-Time Analysis
1. **Description:** Runs continuous, frame-throttled local analysis over live camera metadata (brightness/lighting quality, motion stability, face count changes, attention/gaze state) and active system telemetry.
2. **Purpose:** Supplies instant contextual awareness (e.g., warning when lighting is too dim for accurate iris tracking or when FPS degrades).
3. **User Interaction:** Runs passively when Vision is active; surfaces compact live indicators in the HUD and Vision Diagnostics panel.
4. **Required Technology:** HTML5 Canvas downsampled luminance sampling (`32×24` offscreen canvas), MediaPipe frame outputs, `requestAnimationFrame` timestamp gating.
5. **Implementation Feasibility:** **A — FULLY IMPLEMENTABLE**.
6. **Dependencies:** Camera Manager, Face Processor, Performance Monitor.
7. **Limitations:** Must stay ultra-lightweight (`< 2ms` per tick) so it never competes with MediaPipe inference on Android.
8. **Fallback Implementation:** Reduces sampling rate to `1–2 Hz` or pauses frame pixel checks entirely in Performance Mode while retaining metadata-only analysis.

#### 2.5 Threat Detection *(Rule-Based Anomaly / Simulated Alert System)*
1. **Description:** A strictly bounded **rule-based anomaly detector and simulation alert module** that flags configurable local triggers (e.g., sudden multi-face entry into frame, abrupt motion spike, prolonged tracking loss, camera obstruction/darkness, or user-configured mission simulation alerts).
2. **Purpose:** Provides an authentic personal-intelligence alert experience and practical tracking anomaly warnings without making false safety claims.
3. **User Interaction:** Users toggle anomaly rules or simulation scenarios on/off, view alert status badges (`NOMINAL`, `NOTICE`, `ANOMALY`), and acknowledge/clear alerts.
4. **Required Technology:** Deterministic JavaScript rule engine, Face Processor outputs, frame luminance/motion delta checks, Notification Manager.
5. **Implementation Feasibility:** **C — SIMULATION / ALTERNATIVE** (explicitly **not** real-world physical threat, weapon, or security detection).
6. **Dependencies:** Real-Time Analysis, Face Processor, Notification Manager.
7. **Limitations:** **Cannot and must never claim reliable real-world threat, danger, or security detection.** Optical-only browser heuristics are strictly informational/simulated.
8. **Fallback Implementation:** When camera is inactive, operates purely as a mission/system status monitor (e.g., alerting on offline state, high latency, or overdue mission objectives).

#### 2.6 Environmental Scanning
1. **Description:** Camera-assisted ambient visual inspection that estimates scene lighting level, frame clarity/contrast, visible object categories (when Object Detector is active), and optional authorized geolocation summary.
2. **Purpose:** Gives users a futuristic "scan surroundings" mode displaying real measurable camera/environment attributes with transparent technical boundaries.
3. **User Interaction:** Trigger an Environmental Scan sweep from the Intelligence/Vision controls; Canvas animates a wide scan grid and outputs a structured Environment Readout Card.
4. **Required Technology:** Offscreen Canvas luminance/histogram analysis, optional MediaPipe Object Detector, optional browser Geolocation API (explicit consent).
5. **Implementation Feasibility:** **B — LIMITED IMPLEMENTATION** (standard phone cameras lack LiDAR/depth/thermal/chemical sensors in web browsers).
6. **Dependencies:** Camera Manager, Visual Recognition (optional), Location Service (optional).
7. **Limitations:** Browser APIs do not expose ambient temperature, true 3D depth maps (without WebXR depth support), or RF signals; output is strictly optical + optional GPS coordinates.
8. **Fallback Implementation:** If Object Detector or Geolocation is unavailable/denied, provides optical lighting/contrast/stability analysis and manual environment tagging.

#### 2.7 Information Processing
1. **Description:** A modular middleware pipeline (`js/intelligence/information-processor.js`) that ingests heterogeneous events from Vision, Mission, Location, and System modules, normalizes schemas, deduplicates noise, and publishes structured `IntelPacket` objects.
2. **Purpose:** Decouples raw sensors/AI outputs from UI displays, tactical summaries, and storage so every subsystem speaks one consistent data contract.
3. **User Interaction:** Operates transparently under the hood; advanced diagnostics and event throughput are inspectable in Override Mode / Vision Diagnostics.
4. **Required Technology:** Vanilla JavaScript ES Modules, lightweight Pub/Sub event bus, ring buffers.
5. **Implementation Feasibility:** **A — FULLY IMPLEMENTABLE**.
6. **Dependencies:** `state.js`, Local Data Manager.
7. **Limitations:** Single-threaded main-loop execution unless offloaded to Web Workers in later optimization stages.
8. **Fallback Implementation:** Drops non-critical telemetry packets under heavy load (backpressure shedding) to preserve smooth camera rendering.

#### 2.8 Tactical Analysis
1. **Description:** Generates structured contextual briefs and next-action suggestions by combining active Mission Assistance data (priorities, incomplete objectives, timers, saved locations) with current local vision/system telemetry using deterministic rules — optionally enhanced by a strictly free AI provider if available and enabled by the user.
2. **Purpose:** Delivers concise personal intelligence summaries ("Situation Briefs") tailored to what the user is currently tracking or working on.
3. **User Interaction:** View auto-refreshed Tactical Brief card inside Mission Assistance / Personal Dashboard, or tap "Generate Brief" for an on-demand synthesis.
4. **Required Technology:** Rule-based JavaScript template/scoring engine + optional `AIProviderManager` (strict Free AI Policy).
5. **Implementation Feasibility:** **A — FULLY IMPLEMENTABLE** (local rule engine) / **B — LIMITED IMPLEMENTATION** (optional free cloud AI subject to free-tier quotas).
6. **Dependencies:** Information Processing, Mission Engine, AI Provider Manager.
7. **Limitations:** Local rule engine produces structured deterministic summaries rather than open-ended conversational reasoning; optional free cloud AI depends on internet access and strict free quota limits.
8. **Fallback Implementation:** Always defaults to the 100% local deterministic JavaScript Tactical Rule Engine whenever offline, unconfigured, or when any free AI quota is exhausted.

---

### 3.3 Domain 3 — Vision & Perception (All Approved & New Features Preserved)

#### A. Preserved Core Vision & Diagnostic Systems (18 Features — 100% Retained)
1. **Face Detection** — Multi-face detection via singleton MediaPipe `FaceLandmarker`.
2. **Face Tracking** — Smooth cross-frame face bounding box tracking with nearest-centroid ID persistence.
3. **Iris Tracking** — Left (`468–472`) & right (`473–477`) iris center & radius extraction.
4. **Eye Movement Tracking** — Continuous horizontal/vertical iris displacement tracking within eye sockets.
5. **Blink Detection** — Left-eye, right-eye, and simultaneous blink detection (blendshapes + EAR fallback + debounce).
6. **Gaze Estimation** — Approximate directional & screen-space gaze estimation with smoothing.
7. **Multi-Face Tracking** — Simultaneous tracking of multiple faces (profile-capped `1–4` faces).
8. **Face Landmark Visualization** — Toggleable 478-point facial mesh/subset rendering.
9. **AR Face Filters** — Landmark-attached facial visual effects.
10. **Advanced Eye Tracking** — Combined iris + eyelid openness + head-pose compensated gaze refinement.
11. **Auto Calibration** — Automatic neutral-gaze baseline drift adaptation during normal viewing (complementing manual 5-point calibration).
12. **Vision Diagnostics** — Dedicated health readout showing camera constraints, actual stream resolution, lighting quality, AI delegate (GPU/CPU), inference latency, dropped frames, and model cache status.
13. **Vision Session Manager** — Explicit lifecycle controller managing session start/pause/resume/stop, active duration clock, and snapshot archiving to `IndexedDB`.
14. **Face Scan History** — Local-only non-biometric log of completed Face Scan Mode sessions (timestamp, face count, scan duration, landmark lock score) stored in `IndexedDB` with one-tap clear.
15. **Performance Statistics** — Live & historical camera FPS, AI inference FPS, Canvas FPS, frame time (`ms`), and active Performance Profile telemetry (powered by the shared Unified Analytics Engine).
16. **Eye Tracking Challenge** — Full interactive gaze mini-game (Creative Feature 2).
17. **AR Overlay System** — Layered Canvas 2D compositor supporting both facial landmark anchors and object bounding anchors.
18. **Advanced HUD** — High-precision arcane-tech HUD components with telemetry arcs, confidence bars, and adaptive density.

#### B. Expanded Vision & Perception Capabilities (7 New Official Features)
1. **Enhanced Visual Perception:** Merges face, facial landmark, iris, and (when enabled) object detection payloads into a single unified perceptual frame.
2. **Digital Overlay:** Renders clean vector HUD telemetry, labels, reticles, and status graphics onto the shared HTML5 Canvas 2D surface.
3. **Target Identification:** Uses optional MediaPipe Object Detector to display **temporary category labels** (e.g., `PHONE · 88%`, `LAPTOP · 91%`) — strictly category-level detection, **never** personal identity recognition.
4. **Visual Information Tracking:** Tracks detected object bounding boxes between frames using lightweight IoU / centroid association so overlays move smoothly without jitter.
5. **Environmental Awareness:** Combines optical brightness, scene contrast, face/object presence, and optional authorized location context with transparent limitation notices.
6. **Augmented Reality Interface:** Unified AR coordinate system supporting both 478-point face/eye anchors and 2D object bounding-box anchors.
7. **Advanced Visual Feedback:** Color-coded, accessible status indicators for AI readiness, per-detection confidence meters, tracking lock stability, and degraded-lighting warnings.

#### C. Four Official Creative Features (Mandatory Core Scope — Fully Preserved)
1. **Face Scan Mode:** Vertical & horizontal face-anchored scan beams, bounding boxes, progressive facial landmark visualization, per-face telemetry panel, multi-face support, non-biometric visual-only design, and scanning states (`INITIALIZING SCANNER`, `SEARCHING FOR TARGET`, `FACE DETECTED`, `ANALYZING LANDMARKS`, `SCAN COMPLETE`, plus graceful target-loss fallback).
2. **Eye Tracking Challenge:** Target generation, approximate gaze-based target selection with dwell lock & anti-duplicate scoring, score system, countdown timer, accuracy indicator, **Novice / Adept / Master** difficulty levels, basic 5-point calibration + Auto Calibration option, sensitivity settings, results screen, and **touch-based fallback controls**.
3. **Vision Statistics:** Live counters & simple Canvas/SVG charts for Current Faces, Total Faces Detected, Maximum Simultaneous Faces, Total/Left/Right Blinks, Tracking Duration, Average FPS, Camera Resolution, AI Model Status, Session Summary, `LocalStorage` settings, `IndexedDB` optional history, and Reset Statistics.
4. **AR Filter Mode:** Live HTML5 Canvas 2D landmark-attached filters with all 6 official initial presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**) + **None**, real-time switching, enable/disable individual effect layers (Face, Eye, HUD, Particles), adjustable intensity (`0%–100%`), particle pooling, and multi-face support.

---

### 3.4 Domain 4 — Communication
1. **Agent Communication:** Local communication console & internal message bus enabling structured interaction with ARCANIS subsystems (e.g., running system commands, querying tactical summaries, interacting with simulated ARCANIS operational personas).
2. **Remote Communication:** Modular transport abstraction (`js/communication/remote-comm.js`) prepared for future peer/remote messaging. Implemented **only** if a genuinely free, secure, zero-billing mechanism is available (e.g., manual WebRTC SDP copy/paste peer exchange or future self-hosted free signaling); remains cleanly stubbed/disabled otherwise.
3. **Information Sharing:** Allows users to explicitly export or share **non-sensitive** summaries (JSON/Markdown mission briefs, Vision Statistics summaries, challenge scores) using the Web Share API (`navigator.share`) or local file download — never camera frames or raw biometric/landmark dumps.
4. **Mission Updates:** Structured notifications triggered when mission statuses change, objectives are completed, or deadlines approach.
5. **System Notifications:** Centralized toast & notification inbox covering camera activation/shutdown, AI model load/cache state, performance warnings, free-AI quota notices, and mission alerts.
6. **Data Transmission:** Strictly typed, sanitized local/export data exchange interfaces (`DataPacket`) enforcing privacy filters that strip all video/image/landmark payloads before any external sharing or sync action.

---

### 3.5 Domain 5 — Mission Assistance
> **Scope Notice:** Mission Assistance is a **personal productivity, task planning, and sci-fi/arcane simulation workspace** — never a real-world combat, tactical weapons, or covert surveillance tool.

1. **Mission Information:** Interactive mission cards stored locally in `IndexedDB`, displaying title, codename, priority (`LOW`, `NORMAL`, `HIGH`, `CRITICAL`), description, tags, timestamps, and linked location markers.
2. **Objective Tracking:** Checklist-based sub-objectives per mission with creation, reordering, progress bar calculation (`0%–100%`), and completion toggles.
3. **Tactical Information:** Contextual panel surfacing relevant mission notes, objective progress, linked Atlas marker distance (if location authorized), and quick action shortcuts.
4. **Mission Status State Machine:** Official states:
   - `INACTIVE` · `ACTIVE` · `IN PROGRESS` · `COMPLETED` · `FAILED` · `PAUSED`
5. **Location Information:** Integrates the browser **Geolocation API** (`navigator.geolocation`) **strictly after explicit user action & permission grant**, displaying approximate coordinates/accuracy with an instant revoke/clear option.
6. **Agent Identification:** User-created local operator profiles (codename, avatar crest, temporary randomly generated session Agent ID such as `ARC-7F4A`) stored in `LocalStorage` — **strictly zero biometric identity recognition**.
7. **Situation Assessment:** Rule-based local engine synthesizing active mission statuses, overdue/remaining objectives, current system health, and environmental readiness into a clean Situation Assessment card.

---

### 3.6 Domain 6 — Advanced System Features

#### A. Override Mode
An experimental control & diagnostics console giving power users direct transparent oversight of ARCANIS:
- Instant application mode switching & controlled feature-flag toggling.
- Live System Diagnostics (module health, memory estimate where supported, FPS, storage usage).
- Live Permission Status Display (`camera`, `geolocation`, `notifications` via Permissions API where supported).
- **Emergency Camera Shutdown:** Single high-visibility red/gold control that immediately halts AI inference, executes `track.stop()` on all active `MediaStreamTrack`s, clears `<video>.srcObject`, and blanks the Canvas.
- **Safe Reset Functionality:** Granular reset options (Reset Active State, Clear Session Stats, Clear LocalStorage/IndexedDB, Unregister Service Worker) with confirmation prompts.
- **Security Rule:** Strictly respects all browser & OS security boundaries; never attempts to bypass permissions or consent.

#### B. ARCANIS Atlas
An experimental spatial mapping and environmental context module:
- Interactive map view built with free, open-source mapping tools (e.g., **Leaflet.js** + OpenStreetMap standard tiles under fair-use attribution, loaded only when online and when the user opens Atlas).
- Displays current user location **only after explicit Geolocation permission**.
- Supports creating, naming, editing, and deleting **Saved Locations** and **Location Markers** stored locally in `IndexedDB`, linkable to Mission Assistance cards.
- Environmental information panel showing coordinates, altitude/heading (if reported by device), and user notes.
- **Mandatory Restriction / Offline Fallback:** Because free public map tile servers have strict usage policies and require internet access, ARCANIS Atlas includes a built-in **Arcane Coordinate Grid Fallback** (pure HTML5 Canvas 2D tactical radar/grid plotting saved markers by relative bearing and distance offline with zero external map API calls).

#### C. ARCANIS Neo
The next-generation interface evolution built on top of the ARCANIS Arcane Fantasy Technology design system:
- **Personal Dashboard:** Unified command center aggregating live Vision status, active Mission summary, quick-launch Creative Features, Vision/Performance telemetry, and recent Notifications.
- **Modular Widgets & Customizable Panels:** Toggleable, reorderable dashboard cards saved to `LocalStorage`.
- **Advanced HUD & Dynamic Layouts:** Adaptive portrait/landscape/desktop HUD presets (Compact Mobile HUD, Tactical Split Desktop HUD, Minimal Focus HUD).
- **Enhanced Visual Feedback:** Smooth CSS/Canvas micro-animations, confidence rings, and clear state transitions (respecting `prefers-reduced-motion` and Performance Mode).

#### D. Neural Synchronization *(Simulated Interaction & Alternative Control System)*
> **Transparency Disclaimer:** Neural Synchronization is strictly a **camera-based alternative interaction and simulation system**. ARCANIS **does not** perform brain-computer interfacing (BCI), EEG reading, or direct neural signal processing.

- **Camera-to-Interface Synchronization:** Visualizes real-time tracking lock state as a stylized "Sync Coherence %" meter derived from face/iris tracking stability.
- **Gaze-Controlled Interface Experiments:** Experimental hands-free UI focus/dwell navigation driven by calibrated approximate gaze estimation (with instant touch override).
- **Gesture-Based Interaction:** Optional MediaPipe `HandLandmarker` gesture recognition (e.g., open palm = pause/stop, pinch = select, peace sign = switch mode) loaded lazily on capable devices.
- **Device Synchronization Status & Calibration:** Displays active input channels (Touch, Gaze, Gesture, Paired Sync) and calibration state.
- **Future Hardware Adapter Ready:** Exposes standardized input events so future compatible external peripherals can plug in cleanly.

---

### 3.7 Additional Integrated Systems (Zero Duplication)

| System | Module Owner | Integration & De-Duplication Strategy |
| :--- | :--- | :--- |
| **Personal Dashboard** | `js/dashboard/personal-dashboard.js` | Aggregates read-only snapshots from `state.js`, Vision Statistics, Mission Engine, and Notification Manager |
| **Vision Session Manager** | `js/vision/vision-session-manager.js` | Single authoritative timer & session lifecycle shared by Vision Statistics, Performance Statistics, and Face Scan History |
| **Face Scan History** | `js/vision/face-scan-history.js` | Logs non-biometric completion summaries from `face-scan.js` into `IndexedDB` |
| **Performance Statistics** | `js/utils/performance.js` + `js/features/vision-statistics.js` | Shares the Unified Analytics Engine with Vision Statistics; exposes dedicated Performance view without duplicate loops |
| **Auto Calibration** | `js/ai/auto-calibration.js` | Extends `gaze-estimator.js` with gentle neutral-point drift tracking; complements manual 5-point calibration |
| **Vision Diagnostics** | `js/vision/vision-diagnostics.js` | Consumes Camera Manager, AI Landmarker, and Performance Monitor metrics for troubleshooting |
| **Device Synchronization** | `js/sync/device-sync-manager.js` | Local multi-tab sync (`BroadcastChannel`), JSON profile/mission export-import backup, and future cloud-free sync adapter |
| **Advanced HUD** | `js/rendering/hud-renderer.js` + `js/advanced/arcanis-neo.js` | Shared arcane-tech HUD renderer scaled by active mode and performance profile |
| **AR Overlay System** | `js/rendering/ar-overlay-system.js` | Unified Canvas 2D layer manager coordinating Face Overlays, Iris Overlays, Scan Beams, Object Boxes, and AR Filters |

---

## 4. COMPLETE FEATURE FEASIBILITY MATRIX

Every requested feature is preserved and classified into one of four official feasibility tiers:
- **A — FULLY IMPLEMENTABLE:** Achievable today with standard Web APIs, Vanilla JS, and free technologies.
- **B — LIMITED IMPLEMENTATION:** Achievable with accuracy, hardware, quota, or browser constraints.
- **C — SIMULATION / ALTERNATIVE:** Conceptual sci-fi capability realized as an honest functional simulation or practical alternative.
- **D — FUTURE HARDWARE / RESEARCH:** Requires dedicated external sensors, smart glasses, or future hardware/APIs (architecture prepared via adapter interface).

| Domain | Feature | Class | Practical Implementation & Fallback |
| :--- | :--- | :---: | :--- |
| **Core** | PWA Shell, Manifest, Offline Cache, GitHub Pages | **A** | Standard Web App Manifest + `service-worker.js` with relative `./` paths |
| **Core** | Explicit WebRTC Camera & Front/Back Flip | **A** | `getUserMedia` + `facingMode` toggle + strict `track.stop()` |
| **Core** | Local Data Manager (`LocalStorage` + `IndexedDB`) | **A** | Safe wrapper with in-memory fallback for restricted private tabs |
| **Core** | Performance Profiles (`Performance/Balanced/Quality`) | **A** | Dynamic resolution, FPS gating, DPR cap, and particle limits |
| **Core** | Centralized Free AI Provider Abstraction | **A** | Local-first router with strict zero-billing guardrails & quota fallback |
| **Intelligence** | Data Analysis | **A** | Deterministic Vanilla JS statistical algorithms on local session/mission data |
| **Intelligence** | Visual Recognition | **B** | MediaPipe Face Landmarker + lazy COCO Object Detector; fallback to face-only in Performance Mode |
| **Intelligence** | Information Display | **A** | Centralized collapsible holographic drawer & dashboard cards |
| **Intelligence** | Real-Time Analysis | **A** | Throttled offscreen luminance/stability checks + metadata analysis |
| **Intelligence** | Threat Detection | **C** | Rule-based local anomaly & simulation alert system (never real-world threat detection) |
| **Intelligence** | Environmental Scanning | **B** | Optical brightness/contrast + optional object tags & GPS (no browser depth/thermal sensors) |
| **Intelligence** | Information Processing | **A** | Modular `IntelPacket` normalization & Pub/Sub pipeline |
| **Intelligence** | Tactical Analysis | **A / B** | 100% local deterministic rule summaries (**A**); optional free cloud AI enrichment (**B**, falls back to local) |
| **Vision** | Face Detection, Face Tracking & Multi-Face Tracking | **A** | Singleton MediaPipe `FaceLandmarker` + centroid ID tracking |
| **Vision** | Face Landmark Visualization & Iris Tracking | **A** | MediaPipe 478 landmarks including `468–477` irises on Canvas 2D |
| **Vision** | Eye Movement Tracking & Blink Detection | **A** | Blendshapes (`eyeBlinkLeft/Right`) + EAR fallback + debounce |
| **Vision** | Gaze Estimation & Advanced Eye Tracking | **B** | Approximate webcam iris-offset + head-pose compensation; depends on lighting & camera angle |
| **Vision** | Auto Calibration | **B** | Drift-based neutral gaze refinement; falls back to manual 5-point calibration |
| **Vision** | Face Scan Mode & Face Scan History | **A** | Face-anchored vertical/horizontal scan HUD + non-biometric `IndexedDB` history |
| **Vision** | Eye Tracking Challenge | **B** | Approximate gaze dwell game (`Novice/Adept/Master`) with mandatory touch fallback |
| **Vision** | Vision Statistics & Performance Statistics | **A** | Unified local analytics engine + throttled Canvas/SVG charts + Reset |
| **Vision** | AR Filter Mode & AR Overlay System | **A** | 6 Canvas 2D landmark-attached presets + intensity slider + pooled particles |
| **Vision** | Enhanced Visual Perception & Digital Overlay | **A** | Unified VisionFrame combining face/iris/object data rendered on Canvas 2D |
| **Vision** | Target Identification & Visual Information Tracking | **B** | General object category labels (non-biometric) + IoU inter-frame tracking; throttled on mobile |
| **Vision** | Environmental Awareness | **B** | Camera optical heuristics + optional object/location context with transparent limits |
| **Vision** | Vision Diagnostics, Session Manager & Advanced HUD | **A** | Centralized runtime diagnostics, session timer, and arcane HUD renderer |
| **Comm** | Agent Communication | **C** | Local command bus & simulated ARCANIS operational assistant interface |
| **Comm** | Remote Communication | **B** | Modular transport interface; enabled only if free/secure peer transport is available, else local-only |
| **Comm** | Information Sharing & Data Transmission | **A** | Web Share API / JSON export with strict privacy sanitizer stripping media/landmarks |
| **Comm** | Mission Updates & System Notifications | **A** | Centralized toast + notification inbox |
| **Mission** | Mission Information, Objective Tracking & Statuses | **A** | Local `IndexedDB` mission CRUD, progress bars, 6 official status states |
| **Mission** | Tactical Information & Situation Assessment | **A** | Local deterministic synthesis from mission & telemetry state |
| **Mission** | Location Information | **B** | Browser Geolocation API (explicit consent required; GPS accuracy varies indoors) |
| **Mission** | Agent Identification | **C** | User-created operator profile & temporary non-biometric Agent ID |
| **Advanced** | Override Mode | **A** | Power-user diagnostics, feature toggles, permission status, emergency camera stop, safe reset |
| **Advanced** | ARCANIS Atlas | **B** | Free OSM/Leaflet map when online + built-in offline Canvas tactical coordinate grid fallback |
| **Advanced** | ARCANIS Neo & Personal Dashboard | **A** | Modular customizable widgets, adaptive layouts, evolved arcane HUD |
| **Advanced** | Neural Synchronization (Gaze/Gesture UI Sim) | **C** | Simulated coherence HUD + gaze-dwell & optional MediaPipe Hand gesture UI (strictly non-BCI) |
| **Advanced** | Device Synchronization | **B** | Cross-tab `BroadcastChannel` + JSON backup sync; cloud sync only if free/secure backend exists later |
| **Hardware** | Smart Glasses / True AR Optics / External Eye-Tracker / Wearable BCI | **D** | Abstract `HardwareAdapter` contract documented for future WebBluetooth/WebHID/WebXR hardware |

---

## 5. STRICT FREE AI POLICY & PROVIDER STRATEGY

### 5.1 Non-Negotiable Zero-Cost Mandate
**FREE AI ONLY. NO PAID API. NO PAID SUBSCRIPTION. NO AUTOMATIC BILLING.**

Every contributor and module must obey these hard guardrails:
1. **Never** integrate paid APIs or paid developer subscriptions.
2. **Never** enable or trigger automatic billing, pay-as-you-go upgrades, or paid fallback tiers.
3. **Never** use paid AI services even during local development or QA testing.
4. **Never** embed or commit API keys, tokens, or secrets into frontend code or public GitHub repositories.
5. **Never** silently switch providers to a paid tier when a free quota runs out.
6. **Always** show a clear, user-friendly status notification when a free quota is reached (`"Free AI quota reached — switched to Local Engine"`).
7. **Always** guarantee a fully working 100% local / non-AI fallback so ARCANIS never breaks offline or without cloud AI.
8. **Never** force cloud AI into features (face detection, iris tracking, blink detection, stats, basic tactical summaries, AR filters) that already run faster and more privately on-device.

### 5.2 Approved AI Priority Hierarchy

| Priority | Tier | Approved Usage & Constraints |
| :---: | :--- | :--- |
| **1 (Default for Vision & Core)** | **Local On-Device Open-Source AI & Traditional JS Algorithms** | MediaPipe Tasks Vision (`FaceLandmarker`, optional `ObjectDetector` / `HandLandmarker`), deterministic JS analytics, rule-based tactical & anomaly engines. **Zero cost, zero latency, 100% private, works offline.** |
| **2 (Optional Cloud Text/Intel)** | **Google Gemini Free Tier** *(Strict No-Billing Only)* | Only if genuinely available under zero-billing free tier; requires user-configured personal free key stored locally (never committed to GitHub) or a verified free serverless proxy without billing enabled. Automatically disables and falls back to Local Engine on HTTP `429` / quota exhaustion. |
| **3 (Conditional)** | **ChatGPT Free** | Only via officially supported free integration methods if any exist. **Never assume ChatGPT Free provides free API access** (OpenAI API requires paid credits; therefore excluded unless an official zero-cost tier exists). |
| **4 (Open Source)** | **Open-Source Self-Run / Browser AI Models** | Free-licensed open models (e.g., ONNX Runtime Web / MediaPipe / Transformers.js lightweight models) only when download size and Android RAM budgets remain safe. |

### 5.3 Centralized `AIProviderManager` Abstraction
Located at `js/ai/ai-provider-manager.js`, exposing a uniform contract (`analyzeText()`, `summarizeMission()`, `getStatus()`):
- Default active provider: `local-rule-engine` (always available, zero network).
- Optional free provider plugins register cleanly behind the same interface so providers can be swapped or disabled without changing a single line in Intelligence, Mission, or UI modules.
- Built-in rate limiter, quota-exhausted circuit breaker, and transparent provider badge in the HUD (`AI: Local Engine` vs. `AI: Free Cloud [Active/Quota Reached]`).

---

## 6. PRIVACY & SECURITY PLAN

1. **Explicit Consent Gates:** Both **Camera (`getUserMedia`)** and **Location (`navigator.geolocation`)** activate **strictly** after an explicit user button press — never silently on page load.
2. **Always-Visible Hardware Indicators:** Dedicated top-bar pills clearly display when Camera or Location services are active.
3. **Zero Automatic Recording & Zero Uploads:** ARCANIS never auto-records video, never captures background photos, and never uploads camera frames or facial landmarks to any external server.
4. **Strict Non-Biometric Guarantee:** Neither Face Scan Mode, Target Identification, nor Agent Identification performs biometric identity recognition or stores facial recognition templates.
5. **Emergency Camera Shutdown & Track Cleanup:** Both standard Stop Camera and Override Mode's Emergency Shutdown immediately stop all `MediaStreamTrack`s (`track.stop()`), detach `<video>.srcObject`, and pause AI inference.
6. **User-Controlled Sharing Only:** Information Sharing explicitly previews non-sensitive text/JSON summaries before export and strips all media/landmark fields.
7. **Zero Secrets in Repository:** `.gitignore` blocks `.env*`, `*.jks`, `*.keystore`, `*.key`, and `*.pem`; zero API keys may ever be hardcoded into `js/`.
8. **Browser Security Respect:** Override Mode and Device Sync strictly operate within standard browser sandboxes — never attempting to bypass OS or browser permissions.
9. **Safe Reset Controls:** Users can selectively or completely wipe `LocalStorage`, `IndexedDB` (sessions, scan history, missions, saved Atlas locations), and Service Worker caches at any time.

---

## 7. UPDATED PROJECT FOLDER STRUCTURE

Preserves all completed **Stage 01 — Milestone 01** files inside `ARCANIS/` intact and maps future domain modules cleanly:

```text
ARCANIS/
├── .github/workflows/static.yml   # [Active] GitHub Pages deployment workflow
├── .gitignore                     # [Active]
├── index.html                     # [Active — M01] Entry HTML shell
├── manifest.json                  # [Active — M01] PWA Manifest (icons pending Stage 07)
├── service-worker.js              # [Active — M01] Foundation SW (full caching in Stage 07)
├── MASTER_GDD.md                  # [Active — v4.0] Official Single Source of Truth
├── README.md                      # [Active — v4.0] Project overview & status
│
├── assets/
│   ├── icons/                     # [Pending Stage 07] Production PWA PNG icons
│   ├── images/                    # Arcane crests, sigils, UI graphics
│   ├── filters/                   # Pre-rendered Canvas glow sprites / rune decals
│   └── fonts/                     # Optional self-hosted fonts
│
├── css/
│   ├── theme.css                  # [Active — M01] Official Arcane Fantasy Tech tokens
│   ├── main.css                   # [Active — M01] Reset & app shell
│   ├── camera.css                 # [Active — M01] Viewport video & canvas stacking
│   ├── hud.css                    # [Active — M01] Header, status pills, mobile nav
│   ├── components.css             # [Active — M01] Holographic cards, buttons, toasts
│   ├── modes.css                  # [Active — M01] Mode overlays & feature cards
│   ├── responsive.css             # [Active — M01] Mobile-first & desktop adaptations
│   └── dashboard.css              # [Planned — Stage 06] ARCANIS Neo widgets & Atlas layout
│
├── js/
│   ├── main.js                    # [Active — M01] Entry bootstrapper
│   ├── app.js                     # [Active — M01] Core AppManager re-export
│   ├── state.js                   # [Active — M01] Shared StateManager singleton
│   │
│   ├── core/                      # [Active — M01] Core System Managers
│   │   ├── app.js                 # Application lifecycle manager (ArcanisApp)
│   │   ├── event-manager.js       # Centralized Pub/Sub event bus
│   │   ├── state-manager.js       # Global reactive state store
│   │   └── system-manager.js      # Capabilities, module registry, readiness & errors
│   │
│   ├── services/                  # [Active — M01] Foundational Platform Services
│   │   ├── storage-service.js     # Unified LocalStorage + IndexedDB (memory fallback)
│   │   ├── permission-service.js  # Read-only Web Permissions query service
│   │   └── ai-provider-service.js # Provider-independent Strict Free AI registry
│   │
│   ├── camera/                    # [Stage 01]
│   │   ├── camera-manager.js      # [Staged M01] Explicit getUserMedia & track teardown
│   │   └── camera-controls.js     # [Staged M01] Front/back flip & permission handling
│   │
│   ├── ai/                        # [Stage 01–03]
│   │   ├── face-landmarker.js     # [Staged M01] Singleton MediaPipe Face Landmarker
│   │   ├── face-processor.js      # [Staged M01] VisionFrame normalization & multi-face IDs
│   │   ├── iris-tracker.js        # [Staged M01] Left/right iris extraction
│   │   ├── blink-detector.js      # [Staged M01] Blendshape/EAR blink detection
│   │   ├── gaze-estimator.js      # [Staged M01] Calibrated approximate gaze estimation
│   │   ├── auto-calibration.js    # [Planned — Stage 03] Neutral gaze drift adaptation
│   │   ├── object-detector.js     # [Planned — Stage 02] Optional lazy MediaPipe Object Detector
│   │   ├── hand-tracker.js        # [Planned — Stage 06] Optional lazy MediaPipe Hand gestures
│   │   └── ai-provider-manager.js # [Planned — Stage 01] Strict Free AI provider abstraction
│   │
│   ├── intelligence/              # [Planned — Stage 02] Intelligence & Information Engine
│   │   ├── information-processor.js
│   │   ├── data-analyzer.js
│   │   ├── real-time-analyzer.js
│   │   ├── environmental-scanner.js
│   │   ├── threat-simulator.js    # Rule-based anomaly / simulated alert engine
│   │   └── tactical-analyzer.js
│   │
│   ├── vision/                    # [Planned — Stage 03] Extended Vision Services
│   │   ├── vision-session-manager.js
│   │   ├── vision-diagnostics.js
│   │   ├── face-scan-history.js
│   │   └── target-tracker.js      # Inter-frame object tracking (IoU/centroid)
│   │
│   ├── rendering/                 # [Stage 01–03] Single Canvas 2D Pipeline
│   │   ├── canvas-renderer.js     # [Staged M01]
│   │   ├── face-overlay.js        # [Staged M01]
│   │   ├── iris-overlay.js        # [Staged M01]
│   │   ├── hud-renderer.js        # [Staged M01]
│   │   ├── scan-renderer.js       # [Staged M01]
│   │   ├── filter-renderer.js     # [Staged M01]
│   │   └── ar-overlay-system.js   # [Planned — Stage 03] Unified landmark + object AR composer
│   │
│   ├── features/                  # [Stage 03] Four Official Creative Features
│   │   ├── face-scan.js           # [Staged M01] Creative Feature 01
│   │   ├── eye-challenge.js       # [Staged M01] Creative Feature 02
│   │   ├── vision-statistics.js   # [Staged M01] Creative Feature 03 (Unified Analytics Core)
│   │   └── ar-filter-manager.js   # [Staged M01] Creative Feature 04
│   │
│   ├── communication/             # [Planned — Stage 04] Communication Engine
│   │   ├── notification-manager.js
│   │   ├── agent-comm.js
│   │   ├── info-sharing.js
│   │   ├── data-exchange.js
│   │   └── remote-comm.js
│   │
│   ├── mission/                   # [Planned — Stage 05] Mission Assistance Engine
│   │   ├── mission-manager.js
│   │   ├── objective-tracker.js
│   │   ├── location-service.js
│   │   ├── agent-profile.js
│   │   └── situation-assessor.js
│   │
│   ├── advanced/                  # [Planned — Stage 06] Advanced System Features
│   │   ├── override-mode.js
│   │   ├── arcanis-atlas.js
│   │   ├── arcanis-neo.js
│   │   └── neural-sync.js
│   │
│   ├── dashboard/                 # [Planned — Stage 06]
│   │   └── personal-dashboard.js
│   │
│   ├── sync/                      # [Planned — Stage 06]
│   │   └── device-sync-manager.js
│   │
│   ├── hardware/                  # [Planned — Future Hardware Adapter Contract]
│   │   └── hardware-adapter.js
│   │
│   ├── ui/                        # [Stage 01–06]
│   │   ├── ui-manager.js          # [Active — M01]
│   │   ├── status-manager.js      # [Active — M01]
│   │   ├── settings.js            # [Staged M01]
│   │   └── statistics-ui.js       # [Staged M01]
│   │
│   └── utils/                     # [Stage 01]
│       ├── constants.js           # [Active — M01]
│       ├── helpers.js             # [Active — M01]
│       ├── performance.js         # [Active — M01]
│       └── local-data-manager.js  # [Planned — Stage 01] Unified LocalStorage + IndexedDB
│
├── models/                        # MediaPipe .task models (face_landmarker.task, optional object model)
└── wasm/                          # MediaPipe Vision WASM runtime
```

---

## 8. SEVEN-STAGE DEVELOPMENT ROADMAP & DEPENDENCIES

### 8.1 Cross-Stage Dependency Map

```text
STAGE 01 (Core System: Camera + State + Local Data + MediaPipe Singleton + Free AI Abstraction)
   │
   ├──► STAGE 02 (Intelligence & Information: Processor + Data Analysis + Visual Recog + Threat Sim + Tactical)
   │       │
   ├──► STAGE 03 (Vision & Perception: Iris/Blink/Gaze + 4 Creative Features + Diagnostics + AR Overlays)
   │       │                                          │
   │       └──────────────┬───────────────────────────┘
   │                      ▼
   ├──► STAGE 04 (Communication: Notifications + Local Agent Comm + Info Sharing + Data Exchange)
   │                      │
   │                      ▼
   ├──► STAGE 05 (Mission Assistance: Missions + Objectives + Location + Agent Profiles + Situation Assessment)
   │                      │
   │                      ▼
   └──► STAGE 06 (Advanced Systems: Override Mode + ARCANIS Atlas + ARCANIS Neo Dashboard + Neural Sync + Device Sync)
                          │
                          ▼
        STAGE 07 (Integration & Optimization: Full QA + 3 Performance Profiles + Offline PWA + Release)
```

### 8.2 Detailed Stage & Milestone Breakdown

#### STAGE 01 — CORE SYSTEM
*Deliverable: Working ARCANIS Camera + Face Detection MVP & Core Platform Infrastructure*
- **Milestone 1.1 — Project Setup & Architecture** *(COMPLETED — `v0.1.0-dev`)*: Modular folder layout, Arcane Fantasy Technology CSS, `index.html`, `manifest.json`, foundation `service-worker.js`, `constants.js`, `state.js`, UI navigation shell, and 19 staged module placeholders.
- **Milestone 1.2 — Camera Engine & Explicit Permissions:** Implement `camera-manager.js` and `camera-controls.js` (explicit user activation, `480p–720p`, Front/Back lens flip, front mirroring, live camera indicator, `track.stop()` teardown, permission error UX).
- **Milestone 1.3 — MediaPipe Singleton & Basic Face Detection:** Bundle/configure `face-landmarker.js`, `face-processor.js`, `canvas-renderer.js`, `face-overlay.js`, and `hud-renderer.js` for real-time face detection, face counter, bounding boxes, and basic landmarks.
- **Milestone 1.4 — Local Data Manager & Free AI Provider Abstraction:** Implement `local-data-manager.js` (`LocalStorage` + `IndexedDB`) and `ai-provider-manager.js` (defaulting to local deterministic engine with strict Free AI guardrails).

#### STAGE 02 — INTELLIGENCE & INFORMATION
*Depends on: Stage 01 (M1.1–M1.4)*  
*Deliverable: Functional Local Intelligence Engine & Centralized Information Panel*
- **Milestone 2.1 — Information Processing & Local Data Analysis:** Build `information-processor.js` (`IntelPacket` pipeline) and `data-analyzer.js`.
- **Milestone 2.2 — Real-Time Analysis & Centralized Information Display:** Implement `real-time-analyzer.js` (lighting/stability heuristics) and unified Information Display panel.
- **Milestone 2.3 — Visual Recognition & Environmental Scanning:** Integrate optional lazy MediaPipe `object-detector.js` and `environmental-scanner.js` with low-device fallback.
- **Milestone 2.4 — Rule-Based Threat/Anomaly Simulation & Tactical Analysis:** Build `threat-simulator.js` (explicitly labeled rule-based anomaly/simulation) and `tactical-analyzer.js` (local rule engine + optional free AI hook).

#### STAGE 03 — VISION & PERCEPTION
*Depends on: Stage 01 (M1.1–M1.4), optionally consumes Stage 02 object outputs*  
*Deliverable: Complete Vision Suite & All Four Official Creative Features*
- **Milestone 3.1 — Iris Tracking, Blink Detection, Gaze Estimation & Auto Calibration:** Implement `iris-tracker.js`, `iris-overlay.js`, `blink-detector.js`, `gaze-estimator.js`, `auto-calibration.js`, and Iris Tracking Mode.
- **Milestone 3.2 — Face Scan Mode & Face Scan History (Creative Feature 01):** Implement `face-scan.js`, `scan-renderer.js`, and `face-scan-history.js` (`IndexedDB` non-biometric log).
- **Milestone 3.3 — Eye Tracking Challenge (Creative Feature 02):** Implement `eye-challenge.js` (5-point calibration, `Novice/Adept/Master`, gaze sensitivity, anti-double-score lock, timer/accuracy/results, touch fallback).
- **Milestone 3.4 — Unified Analytics Engine: Vision Statistics & Performance Statistics (Creative Feature 03):** Implement `vision-statistics.js`, `statistics-ui.js`, and `vision-session-manager.js` with throttled live cards, lightweight charts, and Reset Statistics.
- **Milestone 3.5 — AR Filter Mode & AR Overlay System (Creative Feature 04):** Implement `ar-filter-manager.js`, `filter-renderer.js` (all 6 presets + None, layer toggles, intensity slider, pooled particles), and `ar-overlay-system.js`.
- **Milestone 3.6 — Target Identification, Visual Tracking & Vision Diagnostics:** Implement `target-tracker.js` (temporary category labels + inter-frame tracking) and `vision-diagnostics.js`.

#### STAGE 04 — COMMUNICATION
*Depends on: Stage 01 (State & Storage), Stage 02 (Intel Packets)*  
*Deliverable: Centralized Notifications, Local Agent Console & Privacy-Safe Sharing*
- **Milestone 4.1 — Centralized System Notification Manager:** Upgrade `status-manager.js` + `notification-manager.js` for camera, AI, quota, anomaly, and mission notifications.
- **Milestone 4.2 — Agent Communication (Local & Simulated):** Build `agent-comm.js` local command & simulated ARCANIS dialogue console.
- **Milestone 4.3 — Information Sharing & Data Transmission:** Build `info-sharing.js` and `data-exchange.js` (privacy sanitizer + Web Share API / JSON download).
- **Milestone 4.4 — Remote Communication Interface:** Establish `remote-comm.js` secure free-transport architecture (disabled by default until a free/secure transport is enabled).

#### STAGE 05 — MISSION ASSISTANCE
*Depends on: Stage 01 (IndexedDB), Stage 02 (Tactical Analyzer), Stage 04 (Mission Updates)*  
*Deliverable: Personal Mission Productivity & Simulation Workspace*
- **Milestone 5.1 — Mission Cards, Statuses & Objective Tracking:** Build `mission-manager.js` (`INACTIVE`, `ACTIVE`, `IN PROGRESS`, `COMPLETED`, `FAILED`, `PAUSED`) and `objective-tracker.js`.
- **Milestone 5.2 — Agent Identification Profiles:** Build `agent-profile.js` (local user profiles + temporary non-biometric Agent IDs).
- **Milestone 5.3 — Explicit-Permission Location Information:** Build `location-service.js` with explicit consent gate and coordinate readout.
- **Milestone 5.4 — Tactical Information & Situation Assessment:** Build `situation-assessor.js` connecting mission progress with Intelligence Engine summaries.

#### STAGE 06 — ADVANCED SYSTEM FEATURES
*Depends on: Stages 01–05*  
*Deliverable: Override Mode, ARCANIS Atlas, ARCANIS Neo Dashboard, Neural Sync & Device Sync*
- **Milestone 6.1 — Override Mode:** Build `override-mode.js` (mode switcher, feature toggles, diagnostics, permission display, Emergency Camera Shutdown, Safe Reset).
- **Milestone 6.2 — ARCANIS Atlas:** Build `arcanis-atlas.js` (free OSM/Leaflet map + saved locations + mission markers + offline Canvas tactical grid fallback).
- **Milestone 6.3 — ARCANIS Neo & Personal Dashboard:** Build `arcanis-neo.js`, `personal-dashboard.js`, and `css/dashboard.css` (customizable widgets, adaptive layouts, evolved Advanced HUD).
- **Milestone 6.4 — Neural Synchronization Simulation & Device Synchronization:** Build `neural-sync.js` (coherence visualization, gaze-dwell UI experiments, optional lazy `hand-tracker.js` gestures) and `device-sync-manager.js` (`BroadcastChannel` + JSON export/import).

#### STAGE 07 — INTEGRATION & OPTIMIZATION
*Depends on: Stages 01–06*  
*Deliverable: Release-Ready ARCANIS v1.0 PWA*
- **Milestone 7.1 — Cross-Domain Integration & Lifecycle Hardening:** Audit state flows, background tab pausing (`visibilitychange`), memory leaks, and zero camera restarts across all modes.
- **Milestone 7.2 — Performance Profile Tuning:** Calibrate **Performance Mode**, **Balanced Mode**, and **Quality Mode** on real mid-range/low-end Android smartphones.
- **Milestone 7.3 — Full PWA Packaging & Offline Caching:** Add production PNG icons to `assets/icons/`, update `manifest.json`, upgrade `service-worker.js` to cache app shell + `wasm/` + `models/`, verify GitHub Pages subdirectory paths.
- **Milestone 7.4 — End-to-End QA, Privacy Audit & Release Prep:** Execute full Testing Strategy across Android Chrome & Desktop browsers, fix defects, tag v1.0.

---

## 9. TESTING STRATEGY & VERIFICATION CHECKLIST

### 9.1 Stage-Gated Verification Rules
- Every milestone is verified independently before proceeding to the next.
- No feature is marked complete without verifying its **fallback path** (permission denied, offline mode, low-FPS device, free-AI quota exhausted).

### 9.2 Master Verification Checklist
- **Stage 01 — Core System & Privacy:**
  - [ ] Camera never activates on load; requires explicit user tap; visible active dot appears; Stop & Emergency Shutdown call `track.stop()`.
  - [ ] Front/back flip & mirroring align `<video>` and `<canvas>` accurately; mode switches never restart camera.
  - [ ] Single `FaceLandmarker` instance verified; zero paid AI endpoints or secrets in codebase.
- **Stage 02 — Intelligence & Information:**
  - [ ] Local Data Analysis computes accurate metrics and handles empty/private-tab storage cleanly.
  - [ ] Visual Recognition displays temporary category labels and degrades gracefully in Performance Mode.
  - [ ] Threat Detection clearly communicates rule-based/simulated status and never claims real-world threat guarantees.
  - [ ] Tactical Analysis works 100% locally offline and handles free-AI quota errors cleanly.
- **Stage 03 — Vision & Perception (Including 4 Creative Features):**
  - [ ] Face Scan Mode animates face-anchored vertical/horizontal scan beams across multiple faces through all official states and logs non-biometric history.
  - [ ] Eye Tracking Challenge calibration, `Novice/Adept/Master`, sensitivity, anti-double-score lock, timer/accuracy/results, and touch fallback all pass.
  - [ ] Vision Statistics & Performance Statistics share one analytics core, update without layout thrashing, persist cleanly, and reset completely.
  - [ ] AR Filter Mode renders all 6 presets + None anchored to landmarks with working intensity slider, layer toggles, and acceptable Android FPS.
- **Stage 04 — Communication:**
  - [ ] System Notifications display camera, AI, quota, and mission events without blocking controls.
  - [ ] Information Sharing strips all camera/landmark data before Web Share / JSON export.
- **Stage 05 — Mission Assistance:**
  - [ ] Mission CRUD, 6 status transitions, objective progress bars, and local agent profiles persist in `IndexedDB`/`LocalStorage`.
  - [ ] Geolocation activates only after explicit user consent and recovers cleanly if denied.
- **Stage 06 — Advanced Systems:**
  - [ ] Override Mode toggles, diagnostics, permission readouts, Emergency Camera Shutdown, and Safe Reset operate strictly inside browser security limits.
  - [ ] ARCANIS Atlas plots authorized/saved markers and seamlessly switches to the offline Canvas tactical grid when offline or map tiles are restricted.
  - [ ] ARCANIS Neo Personal Dashboard widgets customize and persist across reloads on mobile & desktop.
  - [ ] Neural Synchronization clearly presents itself as a simulation/alternative interaction mode with touch fallback.
- **Stage 07 — Integration, PWA & Deployment:**
  - [ ] Performance/Balanced/Quality profiles visibly adjust resolution, FPS cap, DPR, and particles.
  - [ ] Offline launch loads app shell + cached `wasm/` + `models/` on Android Chrome after first load.
  - [ ] GitHub Pages subdirectory (`https://contz104.github.io/arcanis/`) loads with zero 404s and zero console errors.

---

## 10. FUTURE HARDWARE INTEGRATION PLAN (CLASS D ARCHITECTURE)

To keep ARCANIS forward-compatible without blocking current PWA delivery, `js/hardware/hardware-adapter.js` defines an optional, zero-dependency adapter contract for future hardware experiments:

- **Adapter Interface (`HardwareAdapter`):** `id`, `name`, `capabilities` (`['display', 'gaze', 'gesture', 'sensor']`), `isSupported()`, `connect()`, `disconnect()`, and normalized event emission into `state.js` and `neural-sync.js`.
- **Target Future Web Standards:**
  - **WebXR Device API:** Future spatial AR glasses / passthrough headsets (3D HUD projection).
  - **WebBluetooth / WebHID:** Future wearable gesture rings, smart-glass companion buttons, or external peripheral controllers.
  - **External Eye-Tracking / Companion Sensors:** Plug-in precision gaze providers that can replace approximate webcam gaze inside `gaze-estimator.js` seamlessly.
- **Standalone Guarantee:** ARCANIS requires **zero** external hardware; every core, creative, intelligence, mission, and advanced feature remains 100% functional on a standard Android smartphone or desktop browser.
