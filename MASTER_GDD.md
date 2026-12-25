# IRISCLONE — MASTER GDD (SINGLE SOURCE OF TRUTH)

**Version:** 2.0 (Official Creative Features Expansion)  
**Product Identity:** Real-Time AI Camera, Face & Iris Tracking, Interactive Vision Playground, and AR Experience PWA  
**Platform Target:** Mobile-First Progressive Web App (Android Chrome Priority, Desktop Compatible)  
**Author / Studio:** Contz104 / Starless Studio  
**Document Status:** Approved Specification — Single Source of Truth for All Future Development  

---

## 1. EXECUTIVE SUMMARY & PRODUCT VISION

### 1.1 Evolution from Legacy `IrisClone` (Android Native)
The original **IrisClone** prototype (`com.example.irisclone`) was a minimal native Android application built in Java 11 (`minSdk 26`, `targetSdk 34`) using **AndroidX CameraX** (`1.3.0`) and **Google Play Services ML Kit Face Detection** (`17.1.0`). Its verified baseline capabilities were:
- Requesting runtime `CAMERA` permission with user feedback on denial.
- Full-screen live camera preview (`PreviewView`), defaulting to the front camera (`LENS_FACING_FRONT`).
- Real-time camera lens switching (`Flip` button toggling between front and back cameras).
- Single-threaded background frame analysis (`STRATEGY_KEEP_ONLY_LATEST`) reporting live face count (`"Face Detected: N"`).
- Unused placeholder dependency for Google ARCore (`com.google.ar:core:1.27.0`) and unimplemented iris/eye tracking.

### 1.2 Official Expanded Vision (IRISCLONE v2.0 PWA)
**IRISCLONE** is officially reborn as a lightweight, zero-install, privacy-first **Progressive Web App (PWA)** powered by **MediaPipe Face Landmarker** and **HTML5 Canvas**. It eliminates heavy native IDE/Gradle overhead while preserving 100% of the original app's camera and face-counting core — and officially integrating four flagship **Creative Features**:

1. **Face Scan Mode** — Futuristic real-time multi-face scanning HUD with dynamic state machine.
2. **Eye Tracking Challenge** — Interactive gaze-driven mini-game with calibration, difficulty tiers, and touch fallback.
3. **Vision Statistics** — Real-time and session-based analytics dashboard for face, eye/blink, performance, and session metrics.
4. **AR Filter Mode** — Real-time landmark-anchored visual effects across Face, Eye, HUD, and Particle categories.

### 1.3 Privacy & Local-First Guarantee
- **100% Local Processing:** All camera frame capture, MediaPipe AI inference, gaze estimation, blink detection, statistics aggregation, and AR Canvas rendering execute strictly on-device inside the browser.
- **Zero Data Upload:** Camera footage, facial landmarks, iris coordinates, and session statistics are never transmitted to any external server.

---

## 2. OFFICIAL FEATURE SPECIFICATION

### 2.1 Core Baseline Features (Preserved & Enhanced)
- **Camera Mode (Core View):**
  - Full-viewport live WebRTC camera stream (`navigator.mediaDevices.getUserMedia`).
  - Seamless Front (`user`) / Back (`environment`) camera switching without app reload.
  - Automatic horizontal mirroring for front-facing camera (synchronized across video feed and Canvas overlays).
  - Live face counter HUD (`Face Detected: N`) and optional face bounding boxes.
  - Graceful camera permission handling, device-not-found recovery, and HTTPS requirement notices.
- **Iris Tracking Mode:**
  - Dedicated real-time visualization of MediaPipe's 478 facial landmarks with emphasis on left/right eye contours and iris centers (landmarks `468–477`).
  - Live pupil/iris position indicators, eye openness ratio / blink state indicators, and approximate gaze vector visualization.

---

### 2.2 Creative Feature 1 — FACE SCAN MODE
A dedicated futuristic facial scanning experience designed as a **visual face scanning interface** (explicitly **not** biometric identity recognition or authentication).

#### Capabilities
- **Face-Anchored Animated Scan Line:** Horizontal/vertical glowing cybernetic sweep line constrained to and moving dynamically across each detected face's bounding box (follows face movement in real time; never static on screen).
- **Real-Time Facial Landmark Visualization:** Selective high-tech mesh/node highlights drawn over facial contours, eyes, nose bridge, and jawline.
- **Face Bounding Box & Tracking Brackets:** Corner-bracketed reticle frames with smooth interpolation (lerp) to avoid jitter.
- **Multi-Face Support:** Tracks and independently animates scanning progress and status telemetry for multiple detected faces simultaneously.
- **Per-Face Telemetry Overlay:** Displays compact non-biometric scanning readouts next to each tracked face (e.g., `SUBJECT #01`, tracking confidence/state, scan progress `%`, landmark lock status).
- **Completion Effects:** Visual pulse/lock ring and clean transition into completion HUD readout when scan reaches 100%.

#### Scanning State Machine
Transitions between states must be smooth and debounced to prevent rapid flickering:

| State | Trigger / Behavior | Visual Feedback |
| :--- | :--- | :--- |
| `INITIALIZING` | AI model loading or camera stream warming up | Subtle grid pulse + status pill `"INITIALIZING OPTICS..."` |
| `SEARCHING` | Camera active, AI ready, scanning viewport for faces | Radar/reticle sweep indicator + `"SEARCHING..."` |
| `FACE DETECTED` | One or more faces enter frame (brief lock-on phase ~0.4s) | Corner brackets snap smoothly to face bounds |
| `SCANNING` | Face remains tracked; scan progress increments `0% -> 100%` | Animated scan line sweeps face + landmarks illuminate + progress bar |
| `SCAN COMPLETE` | Scan progress reaches `100%` while face stays tracked | Cyan-to-purple lock pulse + `"SCAN COMPLETE"` badge + telemetry summary |
| `NO FACE DETECTED` | Previously tracked face leaves frame (after short grace timeout) | Graceful fade-out of brackets + status `"NO FACE DETECTED"` before returning to `SEARCHING` |

---

### 2.3 Creative Feature 2 — EYE TRACKING CHALLENGE
An interactive vision mini-game powered by MediaPipe eye and iris landmarks.

> **Accuracy Disclaimer:** Gaze estimation from a standard smartphone webcam is **approximate**, not medical or professional infrared eye-tracking hardware. Gameplay tolerances, calibration, and fallback controls are specifically engineered around approximate directional gaze.

#### Gameplay Loop
1. **Setup Screen:** Choose Difficulty (`Easy`, `Normal`, `Hard`), adjust **Gaze Sensitivity**, and optionally toggle **Touch Fallback**.
2. **Calibration Step (Mandatory Before First Run, Skippable/Recalibratable Later):**
   - Guides the user to look at key reference zones (Center, Left, Right, Top, Bottom) to establish personal iris-offset baseline and normalize head/eye resting position.
3. **Active Challenge:**
   - Interactive neon targets spawn across distinct screen zones (e.g., Top-Left, Top-Right, Center, Bottom-Left, Bottom-Right, Mid-Left, Mid-Right).
   - Player looks toward the active target; estimated gaze cursor/zone indicator highlights when aligned.
   - **Dwell / Lock Selection:** Holding gaze within the target zone for a short confirmation duration (or blinking/tapping in fallback mode) selects the target.
   - **Anti-Duplicate Scoring Lock:** Once a target is scored, it is immediately locked/consumed and replaced by a new target at a different position so a single selection can never award repeated points.
   - **Visual Feedback:** Target fill ring, burst animation, floating `+SCORE` indicator, and streak feedback on hit.
   - **Countdown Timer:** Fixed session countdown displays remaining time prominently.
4. **Results Screen:**
   - Final Score, Targets Hit, Accuracy/Reaction Summary, Best Streak, and **Restart** / **Recalibrate** / **Change Difficulty** controls.

#### Difficulty Matrix
| Difficulty | Target Size (Viewport %) | Dwell Lock Time | Target Timeout / Pace | Points per Hit |
| :--- | :--- | :--- | :--- | :--- |
| **Easy** | Large (22–26% min-dim) | Forgiving (~350ms) | Longer response window (5.0s) | 100 pts |
| **Normal** | Medium (16–20% min-dim) | Moderate (~450ms) | Moderate response window (3.5s) | 150 pts |
| **Hard** | Small (12–15% min-dim) | Precise (~550ms) | Shorter response window (2.2s) | 250 pts |

#### Additional Requirements
- **Gaze Sensitivity Slider:** Scales horizontal/vertical gaze gain (`0.5x – 2.0x`) and smoothing factor in real time.
- **Touch Fallback Controls:** Automatically offered if face/iris landmarks are unavailable or lost, and manually toggleable so users can tap targets directly to complete the challenge on unsupported lighting/angles.

---

### 2.4 Creative Feature 3 — VISION STATISTICS
A dedicated local-only analytics dashboard presenting real-time and cumulative session telemetry.

#### Tracked Metrics

**1. Face Analytics**
- Current visible face count.
- Total face detection events (new face appearances / detection entries).
- Maximum simultaneous faces detected in the session.

**2. Eye Analytics**
- Total blinks detected.
- Left-eye blink events (via MediaPipe `eyeBlinkLeft` blendshape or Eye Aspect Ratio fallback).
- Right-eye blink events (via MediaPipe `eyeBlinkRight` blendshape or EAR fallback).

**3. Performance Analytics**
- Current AI inference FPS (rolling window).
- Average inference FPS across the session.
- Active camera resolution (`width × height`).
- Tracking status (`Active`, `Searching`, `Paused`, `Error`).
- AI model loading status (`Loading`, `Ready`, `Cached / Offline`, `Failed`).

**4. Session Analytics**
- Total active tracking duration (`HH:MM:SS`).
- Session start timestamp.
- Session summary (high-level digest of faces seen, blinks/min rate, average performance).
- Tracking activity overview (lightweight timeline / bar or sparkline chart of FPS & face/blink activity over time).

#### UI & Performance Requirements
- **Modern Dashboard Cards:** Grouped into clean dark-glass cards for Face, Eye, Performance, and Session sections.
- **Simple Lightweight Charts:** Pure HTML5 Canvas / inline SVG sparklines & bar indicators (zero external charting libraries).
- **Throttled DOM Updates:** Live dashboard DOM refreshes on a controlled cadence (e.g., `250ms–500ms` interval or dirty-flag diffing) rather than every `requestAnimationFrame` tick, preventing layout thrashing.
- **Reset Session Statistics Button:** Resets all counters, charts, max peaks, and restarts session clock cleanly (with brief visual confirmation).
- **Mobile-Responsive Grid:** Single-column stack on phones, multi-column grid on tablets/desktops.

---

### 2.5 Creative Feature 4 — AR FILTER MODE
A real-time Canvas-based AR visual effects suite anchored directly to MediaPipe facial and iris landmarks.

#### Official Filter Categories

**A. Face Effects**
- Futuristic face frame (geometric corner brackets / hex frame).
- Facial landmark particles (glowing constellation points along key mesh vertices).
- Holographic face outline (translucent Electric Cyan & Mystic Purple neon contour).
- Scanning effects (subtle holographic scan shimmer over facial geometry).

**B. Eye Effects**
- Glowing iris effects (luminous cybernetic rings tracking exact iris center & radius).
- Eye tracking indicators (precision crosshairs / orbital ticks around pupils).
- Animated eye connection lines (dynamic energy arc / telemetry line linking left & right iris).
- Digital eye highlights (HUD glint & micro-reticle accents).

**C. HUD Effects**
- Futuristic tracking frames (adaptive bounding HUD around head).
- Cybernetic interface elements (animated corner data ticks, angle arcs, status bars).
- Face tracking grids (subtle curved wireframe mesh overlay).
- Animated scanning overlays (periodic wave sweep synchronized to face orientation).

**D. Particle Effects**
- Floating particles around the face (low-overhead pooled particles drifting near face perimeter).
- Glowing visual effects (additive-blend bloom halos without heavy blur filters).
- Animated digital elements (minimal floating glyphs / micro-chevrons).

#### Filter Management Requirements
- **Filter Presets:** Multiple curated presets combining categories (e.g., *None*, *Cyber Iris [Default]*, *Holo Mesh*, *Neon Pulse*, *Full HUD Overdrive*).
- **Real-Time Switching:** Instant preset switching with zero camera restart.
- **Granular Toggles:** Users can toggle individual effect layers (Face, Eye, HUD, Particles) on or off independently.
- **Default & No-Filter Options:** Always includes a sensible **Default** filter and a clean **No Filter** option.
- **Multi-Face Support:** Renders lightweight effects across multiple detected faces where performance permits (automatically reducing particle density for secondary faces).
- **Android Optimization:** Strict particle pool caps, avoiding expensive `ctx.shadowBlur` per-point on mobile GPUs (preferring pre-rendered glow sprites or layered alpha strokes).

---

## 3. MAIN UI/UX SPECIFICATION

### 3.1 Visual Identity & Design System
- **Theme:** Dark Futuristic Cyber-Vision HUD.
- **Color Palette:**
  - **Primary Background:** Almost Black `#060913` / Dark Navy `#0B1120`
  - **Elevated Surface / Panels:** Deep Slate Navy `rgba(13, 21, 38, 0.84)` with subtle glass blur (`backdrop-filter`)
  - **Primary Accent:** Electric Cyan `#00F0FF`
  - **Secondary Accent:** Mystic Purple `#8B5CF6`
  - **Success / Lock:** Neon Mint `#10F5A0`
  - **Warning / Alert:** Amber `#F59E0B` / Crimson `#FF3B6B`
  - **Text:** Crisp White `#F8FAFC` (primary), Muted Cool Gray `#94A3B8` (secondary)
- **Typography:** Clean geometric sans-serif (`Inter` / system UI) paired with monospace (`JetBrains Mono` / `ui-monospace`) for telemetry numbers, FPS, timers, and HUD labels.

### 3.2 Main Navigation Architecture
Accessible via a sleek, mobile-first bottom navigation rail / expandable mode dock (thumb-reachable on phones) without cluttering the live viewport:

1. **Camera Mode** — Clean live preview, face count, optional bounding box, Flip Camera button.
2. **Face Scan Mode** — Dedicated scanning HUD, state badge, scan line overlay, multi-face telemetry.
3. **Iris Tracking Mode** — High-precision eye/iris overlay, blink indicator, gaze direction display.
4. **Eye Tracking Challenge** — Fullscreen game overlay with setup/calibration modal, target arena, HUD timer/score, and results panel.
5. **Vision Statistics** — Dedicated slide-over / full-height scrollable analytics dashboard (camera remains alive in background or mini-pip preview without restarting).
6. **AR Filter Mode** — Live camera viewport with bottom horizontal preset carousel and collapsible layer toggle drawer.
7. **Settings** — Dedicated panel for camera resolution/quality tier, gaze sensitivity, mirror mode, performance mode (Auto / Battery / High), PWA install trigger, and privacy info.

### 3.3 Mobile-First Layout Principles
- Keep the live camera viewport unobstructed (`100dvh`, safe-area inset aware for notched Android devices).
- Persistent lightweight top HUD bar: Active Mode indicator, AI status dot, quick Flip Camera button.
- Dedicated modal/panel overlays for **Vision Statistics**, **Eye Tracking Challenge Setup/Results**, and **Settings** so controls never crowd the camera screen.
- Minimum `44×44px` touch targets for all buttons and toggles.

---

## 4. TECHNICAL ARCHITECTURE

### 4.1 Technology Stack (Strictly Vanilla & Lightweight)
- **Markup & Styling:** HTML5, CSS3 (Custom Properties, Grid/Flexbox, `dvh` units).
- **Logic:** Vanilla JavaScript ES Modules (`type="module"`), **zero frontend frameworks** (no React/Vue/Angular/Tailwind runtime).
- **Camera Capture:** WebRTC `navigator.mediaDevices.getUserMedia`.
- **Computer Vision / AI:** MediaPipe Face Landmarker (`@mediapipe/tasks-vision`) with `outputFaceBlendshapes: true` and multi-face `numFaces` configuration.
- **Graphics Rendering:** Single synchronized HTML5 2D `<canvas>` pipeline.
- **PWA Capabilities:** `manifest.json`, Service Worker (`sw.js`) for app shell & static/model caching, HTTPS deployment.

### 4.2 Unified Single-Inference Data Pipeline
To guarantee smooth Android performance and instant mode switching:

```text
[WebRTC <video> Stream (Persistent)]
                │
                ▼  (requestAnimationFrame loop — paused when tab hidden)
     [Single MediaPipe FaceLandmarker Instance]
                │  (1 inference pass per frame, throttled if needed)
                ▼
       [js/ai/face-processor.js]  ──► Normalized FrameResult
          ├── Face Bounding Boxes & Tracking IDs
          ├── 478 Landmarks per Face
          ├── Iris Tracker (iris-tracker.js)      ──► Pupil centers, iris radius
          ├── Blink Detector (blink-detector.js)  ──► Left/Right blink events & state
          └── Gaze Estimator (gaze-estimator.js)  ──► Calibrated normalized (x, y) gaze
                │
       ┌────────┴────────────────────────────┐
       ▼                                     ▼
[Active Feature Controller]        [Always-On Session Recorder]
  - face-scan.js                     - vision-statistics.js
  - eye-challenge.js                   (tracks counters, FPS, blinks,
  - ar-filter-manager.js                duration locally)
       │
       ▼
[js/rendering/canvas-renderer.js]  (Single Canvas clear & composite per frame)
  ├── face-overlay.js
  ├── iris-overlay.js
  ├── hud-renderer.js
  ├── scan-renderer.js
  └── filter-renderer.js
```

**Key Architectural Invariants:**
1. **Single `FaceLandmarker` Instance:** Never instantiate separate AI models per feature.
2. **Persistent Camera Stream:** Switching between any of the 7 navigation modes never stops or restarts the active `MediaStream`.
3. **Shared Frame Payload:** Every feature consumes the exact same processed frame output from `face-processor.js`.
4. **Decoupled Orchestration:** `app.js` acts strictly as the lightweight bootstrapper & lifecycle coordinator; all domain logic lives in dedicated modules.

---

## 5. PROJECT FOLDER STRUCTURE

```text
irisclone-pwa/
├── index.html
├── manifest.json
├── sw.js
├── MASTER_GDD.md
├── README.md
│
├── assets/
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon-maskable-512.png
│   └── models/                    # Optional local/cached MediaPipe WASM & face_landmarker.task
│
├── css/
│   ├── variables.css              # Palette, typography, spacing tokens
│   ├── base.css                   # Reset, safe areas, fullscreen viewport
│   ├── hud.css                    # Top bar, bottom nav, buttons, overlays
│   ├── panels.css                 # Vision Statistics dashboard, Settings, Modals
│   └── challenge.css              # Eye Tracking Challenge targets & calibration UI
│
└── js/
    ├── app.js                     # Bootstrap, main loop, mode routing, visibility lifecycle
    │
    ├── core/
    │   ├── camera-manager.js      # getUserMedia, front/back flip, resolution & lifecycle
    │   ├── state-store.js         # Shared reactive app state & mode management
    │   └── performance-monitor.js # FPS tracking, device tier detection, adaptive throttling
    │
    ├── ai/
    │   ├── face-landmarker.js     # Single MediaPipe FaceLandmarker loader & inference wrapper
    │   ├── face-processor.js      # Normalizes landmarks, bounding boxes, mirror transforms, face IDs
    │   ├── iris-tracker.js        # Extracts left/right iris centers, radii, eye bounds
    │   ├── blink-detector.js      # Left/right/total blink detection with debounce
    │   └── gaze-estimator.js      # Calibration profiles, sensitivity scaling, smoothed gaze coords
    │
    ├── features/
    │   ├── face-scan.js           # 6-state Face Scan state machine & multi-face progress tracking
    │   ├── eye-challenge.js       # Game loop, difficulty tiers, target spawning, anti-double-score, touch fallback
    │   ├── vision-statistics.js   # Local session analytics aggregator & time-series ring buffer
    │   └── ar-filter-manager.js   # Filter presets, individual effect layer toggles, particle pool state
    │
    ├── rendering/
    │   ├── canvas-renderer.js     # Master canvas sizing, DPR scaling, mirror context & render pipeline
    │   ├── face-overlay.js        # Bounding boxes, landmarks, face counters
    │   ├── iris-overlay.js        # Iris rings, eye contours, gaze pointer visualization
    │   ├── hud-renderer.js        # Shared cybernetic HUD frames, reticles, telemetry badges
    │   ├── scan-renderer.js       # Face-anchored scan lines, progress bars, completion bursts
    │   └── filter-renderer.js     # AR Face, Eye, HUD, and Particle visual renderers
    │
    └── ui/
        ├── ui-manager.js          # Navigation bar, mode transitions, panel open/close
        ├── settings.js            # Settings UI bindings & localStorage persistence
        ├── status-manager.js      # Toasts, permission prompts, AI/camera status banners
        └── statistics-ui.js       # Throttled dashboard DOM updates & lightweight Canvas/SVG charts
```

---

## 6. PERFORMANCE & MOBILE OPTIMIZATION SPECIFICATION

### 6.1 Target Budgets (Android Chrome)
- **Camera Preview:** Smooth `30–60 FPS` native `<video>` playback unaffected by AI latency.
- **AI Inference FPS:** Target `20–30 FPS` on mid-range Android devices; graceful degradation to `15 FPS` on low-end devices without UI freeze.
- **Frame Memory:** Zero per-frame object/DOM churn inside hot render paths; use pre-allocated arrays and particle object pools.

### 6.2 Optimization Strategies
1. **Shared Single AI Pass:** Run `detectForVideo()` once per new video frame (`video.currentTime` change check prevents duplicate inference on identical frames).
2. **Adaptive Resolution & DPR Capping:** Cap Canvas `devicePixelRatio` to `Math.min(window.devicePixelRatio, 2)` and default camera constraints to ideal `720p` (`1280×720` / `640×480` fallback) to keep pixel processing fast.
3. **Adaptive Effect Scaling:** `performance-monitor.js` monitors rolling inference FPS; if FPS drops below threshold (`< 15 FPS`), automatically reduce AR particle counts, disable expensive glow passes, and simplify landmark mesh density.
4. **Background Power Conservation:** Listen to `document.visibilitychange`; when app is backgrounded or screen locks, pause the AI inference and Canvas render loop immediately (and resume cleanly when visible).
5. **Mode-Aware Computation:** Only compute gaze projection when in *Iris Tracking* or *Eye Tracking Challenge*; only update particle physics when *AR Filter Mode* is active.
6. **Zero Camera Restarts on Mode Switch:** Camera `<video>` element remains mounted and active across all 7 modes; only the overlay/panel visibility and active feature processor change.
7. **Throttled Statistics Rendering:** Update Vision Statistics DOM cards at max `4 Hz` (`250ms`) and only while the Vision Statistics panel is open.

---

## 7. DEVELOPMENT ROADMAP & MILESTONES

Each milestone must be implemented and verified against its exit criteria before advancing to the next.

### PHASE 01 — MVP CAMERA + FACE DETECTION
- **Milestone 1.1 — Project Setup & Base UI Shell:** Initialize modular folder structure, dark futuristic CSS tokens, responsive fullscreen viewport, top status bar, and navigation shell.
- **Milestone 1.2 — Camera Engine & Lens Switching:** Implement `camera-manager.js` (`getUserMedia`), front/back Flip button, front-camera mirroring, permission denial handling, and error states.
- **Milestone 1.3 — MediaPipe Face Detection Core:** Integrate single `FaceLandmarker` instance (`face-landmarker.js`, `face-processor.js`), live face counter (`Face Detected: N`), face bounding boxes (`canvas-renderer.js`, `face-overlay.js`), and AI loading indicator.

### PHASE 02 — IRIS TRACKING + OFFICIAL CREATIVE FEATURES
- **Milestone 2.1 — Facial Landmarks & Iris Tracking Mode:** Implement `iris-tracker.js` and `iris-overlay.js` for real-time 478-landmark subset rendering, iris center/radius tracking, and dedicated Iris Tracking Mode.
- **Milestone 2.2 — Blink Detection & Gaze Estimation Core:** Implement `blink-detector.js` (left/right/total blink events) and `gaze-estimator.js` (calibration baseline, sensitivity multiplier, smoothing).
- **Milestone 2.3 — Face Scan Mode:** Implement `face-scan.js` (all 6 states, multi-face independent state tracking) and `scan-renderer.js` (face-anchored animated scan line, landmark illumination, completion effects).
- **Milestone 2.4 — Eye Tracking Challenge:** Implement `eye-challenge.js` and challenge UI (calibration flow, Easy/Normal/Hard difficulty presets, gaze sensitivity, dwell selection, anti-repeat-score lock, countdown timer, results screen, restart, and touch fallback).
- **Milestone 2.5 — Vision Statistics Dashboard:** Implement `vision-statistics.js` and `statistics-ui.js` (Face, Eye, Performance, and Session analytics cards, simple live charts, throttled DOM refresh, and Reset Session button).
- **Milestone 2.6 — AR Filter Mode:** Implement `ar-filter-manager.js` and `filter-renderer.js` (Face, Eye, HUD, and Particle categories; presets + Default + No-Filter; individual layer toggles; multi-face support; mobile particle pooling).
- **Milestone 2.7 — Full Navigation, HUD Polish & Settings:** Unify all 7 navigation modes (`ui-manager.js`), persistent Settings (`settings.js`), and cross-mode seamless transitions without camera restart.

### PHASE 03 — PWA + OPTIMIZATION + ANDROID CHROME QA
- **Milestone 3.1 — PWA Packaging & Offline Support:** Configure `manifest.json`, maskable app icons, and `sw.js` Service Worker caching for app shell and AI assets; verify Android Chrome "Add to Home Screen" / Installability over HTTPS.
- **Milestone 3.2 — Performance Tuning & Background Lifecycle:** Integrate adaptive quality scaling (`performance-monitor.js`), visibility-change pause/resume, memory leak audit, and multi-face stress optimization.
- **Milestone 3.3 — End-to-End Android Chrome Verification:** Execute complete Testing Checklist across real Android devices (front/back camera, rotation, low light, offline launch, all 4 Creative Features).

---

## 8. TESTING & VERIFICATION CHECKLIST

### 8.1 Core Camera & Face Detection (Phase 01)
- [ ] App requests camera permission cleanly and displays actionable fallback UI if denied.
- [ ] Front camera preview is properly mirrored; back camera is unmirrored; overlays match orientation accurately in both modes.
- [ ] Flip button switches smoothly between front and back cameras without freezing or leaking tracks.
- [ ] Face counter updates accurately for `0`, `1`, and multiple simultaneous faces.
- [ ] Switching across all 7 navigation modes does **not** restart the camera stream.

### 8.2 Face Scan Mode
- [ ] Animated scan line tracks and stays anchored to the moving face (not fixed to screen coordinates).
- [ ] Multiple faces in frame each receive independent bounding brackets, scan lines, and telemetry.
- [ ] All 6 states (`INITIALIZING`, `SEARCHING`, `FACE DETECTED`, `SCANNING`, `SCAN COMPLETE`, `NO FACE DETECTED`) transition smoothly without rapid flicker.

### 8.3 Eye Tracking Challenge
- [ ] Calibration flow completes cleanly and visibly improves directional gaze responsiveness.
- [ ] Targets highlight and can be selected via gaze estimation with clear visual lock feedback.
- [ ] Single target selection awards points strictly once (no duplicate scoring bug).
- [ ] Countdown timer, final score, and Restart flow work accurately.
- [ ] Easy, Normal, and Hard difficulties correctly alter target size and response timing.
- [ ] Gaze sensitivity slider noticeably adjusts responsiveness.
- [ ] Touch fallback controls work seamlessly when gaze tracking is unavailable or toggled on.

### 8.4 Vision Statistics
- [ ] Face counters (current, total events, max simultaneous) update accurately.
- [ ] Blink counters accurately distinguish and tally left-eye, right-eye, and total blinks.
- [ ] Current FPS, average FPS, camera resolution, tracking status, and AI model status report valid real-time values.
- [ ] Session start time and total tracking duration increment accurately and pause properly when backgrounded.
- [ ] Dashboard cards and charts render cleanly on mobile viewports without layout thrashing.
- [ ] Reset Session Statistics clears all counters, peaks, and charts cleanly.
- [ ] Network tab confirms zero uploads of camera frames or tracking telemetry.

### 8.5 AR Filter Mode
- [ ] All 4 categories (Face, Eye, HUD, Particle) anchor accurately to facial and iris landmarks during head movement.
- [ ] Presets switch in real time without camera interruption.
- [ ] Default filter and No-Filter options work as expected.
- [ ] Individual effect layers can be enabled/disabled independently.
- [ ] Multi-face rendering operates cleanly where supported without crashing or severe FPS collapse.
- [ ] Frame rate stays acceptable on Android Chrome.

### 8.6 PWA & Android Chrome Lifecycle (Phase 03)
- [ ] App passes PWA installability checks (`manifest.json`, icons, Service Worker, HTTPS).
- [ ] Cached app shell loads cleanly in offline mode with clear status indicators.
- [ ] Minimizing browser / locking phone pauses AI inference; returning resumes camera and tracking smoothly.
- [ ] Screen orientation changes resize the `<canvas>` and recalculate coordinates cleanly.

---

## 9. NON-NEGOTIABLE DEVELOPMENT RULES

1. **Preserve Core Functionality:** Never drop original IRISCLONE capabilities (live preview, front/back flip, real-time face detection & counter).
2. **Official Product Scope:** All four Creative Features (Face Scan Mode, Eye Tracking Challenge, Vision Statistics, AR Filter Mode) are mandatory first-class features.
3. **Incremental Milestones:** Never implement all phases in a single monolithic dump; build and verify milestone by milestone.
4. **Zero Heavy Frameworks:** Stick strictly to Vanilla HTML5, CSS3, and ES Modules.
5. **Modular Architecture:** Keep clear separation of concerns across `core/`, `ai/`, `features/`, `rendering/`, and `ui/`. Never dump feature logic into `app.js`.
6. **100% Local AI Processing:** All inference runs locally via MediaPipe in-browser.
7. **Strict Privacy:** Never upload camera footage, frames, or facial/eye metrics.
8. **Android-First Engineering:** Every UI layout, touch target, and Canvas effect must prioritize Android Chrome performance and ergonomics.
9. **Verify Every Milestone:** Run the corresponding milestone test cases before starting the next milestone.
10. **Living Single Source of Truth:** Update `MASTER_GDD.md` whenever architecture, features, or roadmap milestones change.
