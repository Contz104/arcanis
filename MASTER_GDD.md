# ARCANIS — MASTER GAME & APPLICATION DESIGN DOCUMENT (MASTER GDD)

**Full Title:** ARCANIS — The Arcane Vision Engine  
**Tagline:** *See Beyond the Visible.*  
**Version:** 3.0 (Official ARCANIS Identity & Full Creative Features Specification)  
**Developer:** Starless Studio  
**Project Category:** AI-Powered Camera & Vision Tracking Platform  
**Application Format:** Progressive Web App (PWA)  
**Primary Platform:** Android Smartphone (Android Chrome Priority)  
**Secondary Platform:** Desktop Browser (Chrome, Edge, Firefox, Safari)  
**Hosting Target:** HTTPS Static Hosting / GitHub Pages Compatible  
**Document Status:** Official Baseline — Single Source of Truth for All Future ARCANIS Development  

---

## 1. OFFICIAL PROJECT IDENTITY & PRODUCT VISION

### 1.1 Product Definition
**ARCANIS — The Arcane Vision Engine** is a lightweight, modular, privacy-first, AI-powered camera and computer vision **Progressive Web App (PWA)** developed by **Starless Studio**. It combines real-time face detection, 478-point facial landmark tracking, precision left/right iris tracking, blink detection, gaze estimation, futuristic-arcane scanning HUDs, an interactive eye-tracking mini-game, local vision analytics, and landmark-anchored augmented reality filters — all running locally inside a mobile or desktop web browser.

### 1.2 Concept & Aesthetic Philosophy
ARCANIS merges **cutting-edge client-side computer vision** with **arcane fantasy aesthetics**. Rather than feeling like a sterile clinical camera utility, the interface evokes an **ancient magical vision apparatus powered by advanced optical technology** — crisp holographic telemetry panels accented by subtle arcane geometry, glowing cyan/purple energy lines, and restrained arcane gold highlights.

### 1.3 Project Lineage
ARCANIS evolves from an initial native Android prototype (CameraX + ML Kit real-time face counting with front/back camera switching). All original core capabilities — live camera preview, front/back lens switching, real-time face detection, and face counting — are fully preserved and elevated into a zero-install, cross-platform PWA architecture with MediaPipe Face Landmarker and four officially integrated Creative Features.

---

## 2. OFFICIAL VISUAL IDENTITY & DESIGN SYSTEM

### 2.1 Theme Direction
- **Theme:** **Arcane Fantasy Technology**
- **Mood:** Mystical, high-precision, atmospheric, clean, and effortless to operate on a smartphone screen.
- **Golden Rule of Usability:** Visual flair must **never** obstruct the live camera feed, obscure facial tracking targets, or compromise text legibility. Readability, touch ergonomics, and smooth frame pacing always come first.

### 2.2 Official Colour Palette

| Token | CSS Variable | Hex Value | Official Usage |
| :--- | :--- | :--- | :--- |
| **Almost Black** | `--color-bg-primary` | `#0B0B16` | Primary app canvas, fullscreen backdrop, deep viewport frame |
| **Dark Panel** | `--color-surface-panel` | `#1A1A2E` | Holographic cards, modals, navigation dock, settings & statistics panels |
| **Electric Cyan** | `--color-accent-cyan` | `#00E5FF` | Primary interactive highlights, active HUD brackets, scan lines, iris reticles |
| **Mystic Purple** | `--color-accent-purple` | `#8B5CF6` | Secondary arcane glow, aura effects, scan completion transitions, secondary charts |
| **Arcane Gold** | `--color-accent-gold` | `#D4AF37` | Sparingly used prestige accents: titles, active crests, Master tier badges, high-score seals |
| **Main Text** | `--color-text-main` | `#E6E6F0` | Primary body copy, HUD labels, metrics, accessibility-compliant text |
| **Muted Text** | `--color-text-muted` | `#9CA3B8` | Secondary captions, timestamps, unit labels, subtle hints |
| **Semantic Success** | `--color-status-ok` | `#10F5A0` | Camera ready, AI loaded, target lock hit |
| **Semantic Alert** | `--color-status-alert` | `#FF4D6D` | Permission denied, tracking lost, critical warnings |

### 2.3 Design Principles & UI Styling
- **Holographic Panels:** Translucent `#1A1A2E` cards (`rgba(26, 26, 46, 0.82)`) with `1px` cyan/purple hairlines, crisp inner borders, and controlled backdrop blur (automatically disabled in Performance Mode).
- **Arcane Geometry:** Subtle SVG corner runes, concentric orbital rings around irises, and hairline sigil dividers — kept low-opacity (`8%–20%`) so the live video feed remains sharp.
- **Gold Restraint:** `#D4AF37` is reserved exclusively for brand crests, milestone/rank highlights, and primary action borders so it feels ceremonial rather than noisy.
- **Typography:** Clean geometric display/UI sans-serif paired with tabular monospace (`font-variant-numeric: tabular-nums`) for FPS counters, timers, face counts, and gaze coordinates to prevent layout jitter as numbers update.
- **Mobile-First Ergonomics:** Full dynamic viewport (`100dvh`), safe-area inset padding (`env(safe-area-inset-*)`), thumb-reachable bottom controls, and minimum `44×44px` touch targets.

---

## 3. OFFICIAL FEATURE SPECIFICATION

### 3.1 Section A — Core Vision Features (Mandatory)

1. **Real-Time Face Detection**
   - Detects human faces in live camera frames using MediaPipe Face Landmarker.
   - Displays live visible face count and optional clean face bounding boxes.
2. **Face Landmark Detection**
   - Extracts all 478 normalized 3D facial landmarks per detected face (jawline, brows, nose bridge, lips, eye contours, and iris points).
   - Supports toggling raw/stylized landmark overlays cleanly.
3. **Multiple Face Tracking**
   - Supports simultaneous tracking of multiple faces (configurable by Performance Profile, e.g., `1–4` faces) with lightweight nearest-centroid ID persistence across frames.
4. **Iris Tracking**
   - Isolates MediaPipe left iris landmarks (`468–472`) and right iris landmarks (`473–477`).
   - Computes real-time iris center coordinates `(x, y)` and approximate iris radius in viewport space.
5. **Left and Right Eye Tracking**
   - Tracks upper/lower eyelid contours and inner/outer eye corners independently for left and right eyes.
   - Calculates eye aspect metrics and normalized relative iris offsets inside each eye socket.
6. **Blink Detection**
   - Detects independent left-eye, right-eye, and simultaneous blinks using MediaPipe face blendshapes (`eyeBlinkLeft`, `eyeBlinkRight`) with Eye Aspect Ratio (EAR) geometric fallback.
   - Applies hysteresis thresholds and refractory debouncing to prevent double-counting a single blink.
7. **Gaze Direction Estimation**
   - Estimates approximate directional gaze (`Center`, `Left`, `Right`, `Up`, `Down`, and normalized screen coordinates `(gx, gy)`) by combining relative iris position within eye bounds with lightweight head-pose compensation and exponential smoothing.
   - Explicitly treated as approximate vision-based estimation rather than clinical infrared eye-tracking hardware.
8. **Real-Time HUD Visualization**
   - Synchronized HTML5 Canvas 2D overlay delivering crisp, non-intrusive arcane-tech telemetry (camera active indicator, AI status pill, live FPS readout, active mode header, mirror-accurate coordinate projection).

---

### 3.2 Section B — Official Creative Features (Mandatory Core Scope)

All four Creative Features below are **officially approved, permanent core features** of ARCANIS — not optional add-ons.

---

#### Creative Feature 1: FACE SCAN MODE
A dedicated arcane-futuristic visual facial scanning experience. It is strictly a **visual scanning HUD** and performs **no biometric identity recognition** or facial authentication.

**Functional Requirements:**
- **Vertical & Horizontal Animated Scanning Lines:** Glowing cyan/purple sweep beams moving dynamically across each detected face's bounding region.
- **Face-Anchored Tracking:** Every bounding box, scan beam, landmark lattice, and progress ring dynamically tracks the moving face in real time (never pinned statically to screen center).
- **Face Bounding Boxes & Arcane Reticles:** Smoothly interpolated corner brackets with subtle arcane notch geometry.
- **Facial Landmark Visualization:** Progressive illumination of facial contours, eye rings, and key geometric nodes during active scanning.
- **Scanning Progress Animation:** Continuous `0% → 100%` progress ring/bar synced with landmark analysis.
- **Face Information Panel:** Compact non-biometric HUD readout per detected face (e.g., `ENTITY #01`, landmark lock count `478 PTS`, eye state, scan progress `%`, stability index).
- **Multi-Face Support:** Supports independent scanning state machines and visual overlays for multiple faces simultaneously.
- **Scan Completion State:** Distinct visual lock pulse (Electric Cyan → Mystic Purple → Arcane Gold seal accent) when scan reaches `100%`.

**Official Scanning State Machine:**

| State | Entry Condition | Visual & HUD Behavior |
| :--- | :--- | :--- |
| `INITIALIZING SCANNER` | Camera starting or MediaPipe model initializing | Pulsing arcane ring + `"INITIALIZING SCANNER"` status indicator |
| `SEARCHING FOR TARGET` | Camera active & AI ready; no faces currently locked | Subtle viewport perimeter sweep + `"SEARCHING FOR TARGET"` |
| `FACE DETECTED` | Face enters viewport (brief lock-on stabilization ~350ms) | Brackets snap smoothly around face bounds + `"FACE DETECTED"` |
| `ANALYZING LANDMARKS` | Face held steady in frame; progress advances `0% → 100%` | Vertical & horizontal scan lines sweep across face + landmarks illuminate + progress bar fills |
| `SCAN COMPLETE` | Scan reaches `100%` while face remains tracked | Arcane Gold/Cyan lock pulse + `"SCAN COMPLETE"` badge + persistent face telemetry card |
| `TARGET LOST` *(Grace Fallback)* | Tracked face exits frame for >600ms | Smooth bracket fade-out before returning cleanly to `SEARCHING FOR TARGET` |

---

#### Creative Feature 2: EYE TRACKING CHALLENGE
An interactive vision mini-game driven by MediaPipe eye and iris gaze estimation, styled as an arcane focus trial.

> **Engineering Note:** Webcam-based gaze estimation is approximate. Target hit zones, dwell confirmation, calibration offsets, and touch fallback controls are designed to ensure fair, enjoyable gameplay on real Android smartphones.

**Core Gameplay Loop:**
1. **Challenge Lobby:** Select Difficulty (**Novice**, **Adept**, **Master**), configure **Gaze Sensitivity**, review/launch **Basic Eye Calibration**, or toggle **Touch Fallback Mode**.
2. **Basic Eye Calibration Step:**
   - Guides the player to focus briefly on 5 reference runes (Center, Top, Bottom, Left, Right).
   - Records personal iris-offset boundaries and resting neutral gaze point, storing calibration in memory/LocalStorage for the session.
3. **Active Trial:**
   - Glowing arcane rune targets spawn across distinct screen sectors (preventing consecutive spawns in the exact same location).
   - A subtle gaze reticle tracks the player's estimated look zone.
   - Focusing gaze inside the target radius fills a luminous dwell ring; completing the dwell confirms target selection.
   - **Anti-Duplicate Scoring Lock:** Immediately marks a hit target as consumed/locked on selection so a single focus event can never trigger repeated points.
   - Live HUD displays **Score**, **Countdown Timer**, **Accuracy Indicator (%)**, and active **Combo/Streak**.
4. **Results Screen:**
   - Displays Final Score, Targets Captured, Accuracy Percentage, Difficulty Rank Badge (Arcane Gold accent for Master/high scores), plus **Play Again**, **Recalibrate**, and **Change Difficulty** buttons.

**Official Difficulty Levels:**

| Difficulty | Target Size (Viewport Min-Dim) | Dwell Lock Time | Target Active Window | Session Duration | Base Points |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Novice** | Large (`24%`) | Forgiving (`350ms`) | Generous (`5.0s`) | `45s` | `100 pts` |
| **Adept** | Medium (`18%`) | Balanced (`450ms`) | Moderate (`3.5s`) | `45s` | `175 pts` |
| **Master** | Small (`13%`) | Strict (`550ms`) | Fast (`2.3s`) | `60s` | `300 pts` |

**Accessibility & Fallback Requirements:**
- **Sensitivity Settings:** Adjustable horizontal/vertical gaze gain (`0.5x – 2.0x`) and smoothing filter (`Low / Medium / High`).
- **Touch-Based Fallback Controls:** Players can tap targets directly if gaze tracking is unavailable, lighting is poor, or they enable Touch Fallback manually — ensuring the game remains 100% playable on every device.

---

#### Creative Feature 3: VISION STATISTICS
A dedicated local-only analytics dashboard providing live operational telemetry and session summaries without transmitting any data off-device.

**Tracked Metric Groups:**

| Category | Metrics Included |
| :--- | :--- |
| **Face Analytics** | `Current Faces`, `Total Faces Detected` (cumulative entry events), `Maximum Simultaneous Faces` |
| **Eye Analytics** | `Total Blinks`, `Left Eye Blinks` (where available), `Right Eye Blinks` (where available), live Blink Rate (`blinks/min`) |
| **Performance Analytics** | `Average FPS`, Current AI Inference FPS, Canvas Render FPS, `Camera Resolution` (`W × H`), `AI Model Status` (`Idle / Loading / Ready / Cached / Error`), Active Performance Profile |
| **Session Analytics** | `Tracking Duration` (`HH:MM:SS`), Session Start Timestamp, `Session Summary` card, Rolling Activity Overview |

**Dashboard UI & Storage Requirements:**
- **Live Counters:** Tabular-numeric holographic cards inside `#1A1A2E` containers with Electric Cyan & Mystic Purple accents.
- **Simple Charts:** Lightweight custom HTML5 Canvas / inline SVG sparklines & bar graphs (FPS history, face count timeline, left vs. right blink distribution) with zero external charting libraries.
- **Throttled UI Updates:** Dashboard DOM refreshes at a controlled cadence (`250ms–500ms`) only while the dashboard is open to avoid unnecessary reflows/re-renders.
- **Reset Statistics:** Dedicated **Reset Statistics** button (with confirmation safeguard) that zeros active counters, clears live charts, and optionally clears saved local session history.
- **Local Persistence Architecture:**
  - **LocalStorage:** Persists user settings, selected performance profile, preferred AR filter, gaze sensitivity, and calibration parameters.
  - **IndexedDB:** Stores optional local session history snapshots (start time, duration, total faces, peak faces, total blinks, average FPS) so users can inspect past sessions locally with full wipe control.

---

#### Creative Feature 4: AR FILTER MODE
A real-time, landmark-anchored augmented reality filter engine rendered locally via **HTML5 Canvas 2D**.

**Official Initial Filter Presets (Plus No-Filter / Off Option):**

| Preset Name | Primary Aesthetic | Landmark Attachments & Visual Layers |
| :--- | :--- | :--- |
| **Arcane Vision** *(Default)* | Signature ARCANIS | Rotating arcane gold/cyan geometric eye runes anchored to irises, subtle holographic face sigil frame, ambient floating mana motes |
| **Cyber Scanner** | High-Tech Tactical HUD | Precision cyan face wireframe grid, orbital eye crosshairs, animated telemetry ticks, periodic horizontal scan shimmer |
| **Mystic Aura** | Ethereal Fantasy Energy | Soft layered Mystic Purple & Electric Cyan halo around facial contour, drifting perimeter arcane particles, subtle brow crest |
| **Holographic Mask** | Translucent Geometric Mesh | Stylized polygonal mask traced dynamically onto facial landmarks (cheekbones, nose bridge, jawline, brow ridge) |
| **Iris Glow** | Focused Ocular Enhancement | Luminous glowing iris rings, animated energy connection arc between left & right pupils, crisp digital eye highlights |
| **Spectral Vision** | Ghostly Arcane Pulse | High-contrast cyan/violet facial contour echoes, ethereal eye trails, slow-pulsing spectral particles around head perimeter |
| **None (No Filter)** | Clean Camera | Disables all AR layers for unobstructed live view |

**Functional & Controls Requirements:**
- **Live Filter Preview:** Instant real-time rendering directly over the live camera stream.
- **Real-Time Filter Selection:** Horizontal touch-scrollable preset carousel at bottom of viewport; zero camera restart on switch.
- **Enable / Disable Individual Effects:** Granular toggle switches for **Face Effects**, **Eye Effects**, **HUD Effects**, and **Particle Effects**.
- **Adjustable Effect Intensity:** Continuous slider (`0% – 100%`) dynamically scaling opacity, glow radius, line thickness, and particle density.
- **Landmark Attachment:** Face effects anchor strictly to facial mesh coordinates (scaling with face size & head tilt); eye effects anchor strictly to left/right eye & iris landmarks.
- **Multi-Face Support:** Applies active filters across multiple detected faces where performance allows (automatically scaling particle budgets for secondary faces).

---

## 4. APPLICATION MODES & MOBILE-FIRST NAVIGATION

### 4.1 Official 7 Application Modes

1. **Camera Mode** — Clean live preview, explicit camera start/stop control, Front/Back flip, face count pill, optional bounding box.
2. **Face Scan Mode** — Dedicated scanner HUD, vertical/horizontal face-anchored scan beams, state indicator, per-face telemetry panel.
3. **Iris Tracking Mode** — Precision eye contour & iris reticle view, left/right blink indicator, live gaze direction compass.
4. **Eye Tracking Challenge** — Fullscreen game arena with lobby/difficulty selector, calibration overlay, target HUD, and results modal.
5. **Vision Statistics** — Dedicated scrollable analytics dashboard panel with live counters, charts, session history, and Reset button.
6. **AR Filter Mode** — Live camera view with preset selector carousel, intensity slider, and collapsible effect-layer toggles.
7. **Settings** — Dedicated panel for Performance Profile (`Performance / Balanced / Quality`), camera resolution preference, gaze sensitivity, front-camera mirror toggle, PWA install button, storage/history clear, and privacy disclosures.

### 4.2 Mobile Navigation Pattern
- **Primary (Android Smartphone):** Compact **bottom navigation rail** with horizontal swipe/scroll or 5 primary quick-tabs + compact **"More / Drawer"** trigger so all 7 modes are accessible within one thumb tap without crowding small `360px` screens.
- **Top Minimal Status Bar:** Brand crest (`ARCANIS`), live **Camera Activity Indicator** (glowing green/cyan dot when camera tracks are active), AI status pill, and quick **Flip Camera** / **Stop Camera** controls.
- **Desktop Browser Layout:** Responsive adaptation placing the navigation dock cleanly along the left sidebar or centered floating glass dock while keeping the camera canvas centered at optimal aspect ratio.
- **Persistent Camera Rule:** Switching between any of the 7 modes never tears down or restarts an active camera stream.

---

## 5. TECHNICAL ARCHITECTURE

### 5.1 Technology Stack
- **Markup:** Semantic HTML5
- **Styling:** Modular CSS3 with CSS Custom Properties, Flexbox, CSS Grid, `100dvh`, and `env(safe-area-inset-*)`
- **Scripting:** Vanilla JavaScript (ES2022+ **ES Modules**, zero build-step mandatory requirement, zero heavy frameworks)
- **Camera API:** WebRTC `navigator.mediaDevices.getUserMedia`
- **AI Engine:** MediaPipe Face Landmarker (`@mediapipe/tasks-vision`) with local/cached WASM runtime (`wasm/`) and model (`models/face_landmarker.task`)
- **Graphics Engine:** Single synchronized **HTML5 Canvas 2D** rendering pipeline
- **Storage:** `LocalStorage` (settings, calibration, preferences) + `IndexedDB` (optional local session history)
- **PWA Stack:** `manifest.json`, `service-worker.js`, Cache Storage API, HTTPS / GitHub Pages relative-path deployment

### 5.2 Core Architecture Rule — Shared Single Inference Pipeline

```text
                [Explicit User Action: Activate Camera]
                                   │
                                   ▼
                 [camera/camera-manager.js + controls]
                   (Persistent WebRTC <video> Stream)
                                   │
                                   ▼  (RAF Loop — Paused when tab hidden)
                 [ai/face-landmarker.js (SINGLETON)]
              (1 MediaPipe inference pass per video frame)
                                   │
                                   ▼
                    [ai/face-processor.js]
           ├── Face Bounds, Pose & Multi-Face IDs
           ├── ai/iris-tracker.js     ──► Left/Right Iris Centers & Radii
           ├── ai/blink-detector.js   ──► Left/Right/Total Blink Events
           └── ai/gaze-estimator.js   ──► Calibrated Gaze (x, y) & Direction
                                   │
          ┌────────────────────────┴────────────────────────┐
          ▼ (Shared Immutable VisionFrame Payload)          ▼ (Always-On Local Telemetry)
  [Active Mode Feature Manager]               [features/vision-statistics-manager.js]
   ├── features/face-scan-manager.js            (Counters, FPS, Duration,
   ├── features/eye-challenge-manager.js         LocalStorage + IndexedDB)
   └── features/ar-filter-manager.js
          │
          ▼
  [rendering/canvas-renderer.js]  (Single Clear + Layer Composite @ 30 FPS target)
   ├── rendering/face-overlay.js
   ├── rendering/iris-overlay.js
   ├── rendering/hud-renderer.js
   ├── rendering/scan-renderer.js
   └── rendering/filter-renderer.js
```

**Strict Architectural Invariants:**
1. **Single AI Instance:** Exactly one `FaceLandmarker` instance exists for the entire application lifecycle; all modes read from the same processed `VisionFrame` object.
2. **Zero Mode-Switch Camera Restarts:** Changing modes updates `state.activeMode` and swaps active feature/renderer callbacks while leaving the `<video>` stream untouched.
3. **Strict Module Boundaries:** `app.js` coordinates boot, event wiring, and the main frame scheduler; no feature logic or drawing code is placed in `app.js`.
4. **Relative Path Discipline:** Every fetch, model path, WASM path, icon path, and Service Worker registration uses relative URLs (`./models/face_landmarker.task`, `./wasm`, `./service-worker.js`) for seamless **GitHub Pages subdirectory** deployment.

### 5.3 Official Module Responsibilities

| Layer | Module File | Clear Responsibility |
| :--- | :--- | :--- |
| **Core** | `js/app.js` | Application bootstrap, module initialization, RAF loop coordinator, `visibilitychange` lifecycle |
| **Core** | `js/state.js` | Centralized reactive state container (active mode, camera status, AI status, settings, active profile) |
| **Camera** | `js/camera/camera-manager.js` | Explicit `getUserMedia` activation, track cleanup (`track.stop()`), resolution constraints, mirror state |
| **Camera** | `js/camera/camera-controls.js` | Front/back camera switching (`user` / `environment`), device enumeration, permission & error recovery |
| **AI** | `js/ai/face-landmarker.js` | Singleton MediaPipe Face Landmarker loader, WASM/model resolution, GPU/CPU delegate fallback, inference execution |
| **AI** | `js/ai/face-processor.js` | Coordinate normalization, front-camera mirror projection, bounding box extraction, multi-face ID association |
| **AI** | `js/ai/iris-tracker.js` | Left/right eye & iris landmark extraction (`468–477`), pupil center & radius calculation |
| **AI** | `js/ai/blink-detector.js` | Left/right/total blink state machine using blendshapes + EAR fallback with debounce |
| **AI** | `js/ai/gaze-estimator.js` | Calibration storage/application, iris-to-socket offset mapping, sensitivity gain & exponential smoothing |
| **Rendering** | `js/rendering/canvas-renderer.js` | Master Canvas 2D lifecycle, DPR scaling, resize/orientation sync, layered render dispatch |
| **Rendering** | `js/rendering/face-overlay.js` | Face bounding boxes, facial landmark points/mesh subsets, face count markers |
| **Rendering** | `js/rendering/iris-overlay.js` | Iris circles, eye contour outlines, gaze reticle & direction indicators |
| **Rendering** | `js/rendering/hud-renderer.js` | Arcane-tech framing elements, mode HUD accents, target brackets, visual badges |
| **Rendering** | `js/rendering/scan-renderer.js` | Vertical/horizontal face-anchored scanning lines, progress bars, completion bursts |
| **Rendering** | `js/rendering/filter-renderer.js` | Renders all 6 AR filter presets + particle pool + intensity scaling |
| **Features** | `js/features/face-scan-manager.js` | Multi-face scanning state machine (`INITIALIZING SCANNER` → `SCAN COMPLETE`) & per-face telemetry |
| **Features** | `js/features/eye-challenge-manager.js` | Challenge state machine, Novice/Adept/Master rules, target spawner, dwell lock, anti-double-score, touch fallback |
| **Features** | `js/features/vision-statistics-manager.js` | Real-time counters, rolling FPS/activity buffers, session clock, IndexedDB session history |
| **Features** | `js/features/ar-filter-manager.js` | Active preset state, individual effect layer toggles, intensity value, particle lifecycle management |
| **UI** | `js/ui/ui-manager.js` | 7-mode navigation controller, panel/drawer transitions, responsive layout hooks |
| **UI** | `js/ui/settings-manager.js` | Settings panel bindings, Performance Profile switching, LocalStorage persistence |
| **UI** | `js/ui/statistics-ui.js` | Throttled DOM card updater, lightweight SVG/Canvas sparklines & bar charts, Reset button handler |
| **UI** | `js/ui/status-manager.js` | Camera active indicator, AI download/cache banners, permission dialogs, toast notifications |
| **Utils** | `js/utils/performance.js` | FPS rolling calculator, frame-time budgeting, adaptive inference throttling, device capability heuristics |
| **Utils** | `js/utils/storage.js` | Safe wrappers for `LocalStorage` and `IndexedDB` (with graceful fallback in private browsing) |
| **Utils** | `js/utils/math.js` | Clamping, linear interpolation (`lerp`), vector distance, bounding-box smoothing |

---

## 6. OFFICIAL PROJECT FOLDER STRUCTURE

```text
ARCANIS/
├── index.html
├── manifest.json
├── service-worker.js
├── MASTER_GDD.md
├── README.md
│
├── assets/
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon-maskable-512.png
│   ├── images/                    # Arcane crest SVGs, subtle sigil overlays, OG preview
│   ├── filters/                   # Pre-rendered glow sprites / arcane rune decals for Canvas
│   └── fonts/                     # Optional self-hosted geometric & monospace webfonts
│
├── css/
│   ├── main.css                   # Entry stylesheet importing/layering CSS modules & resets
│   ├── theme.css                  # Official ARCANIS colour palette, arcane borders, glow tokens
│   ├── camera.css                 # Fullscreen <video> + <canvas> stacking, mirror transforms
│   ├── hud.css                    # Top bar, camera activity dot, live status pills, bottom nav
│   ├── components.css             # Holographic cards, buttons, sliders, toggles, modals
│   ├── modes.css                  # Face Scan telemetry, Eye Challenge targets, Filter carousel, Stats cards
│   └── responsive.css             # Mobile-first breakpoints, landscape & desktop adaptations
│
├── js/
│   ├── app.js
│   ├── state.js
│   │
│   ├── camera/
│   │   ├── camera-manager.js
│   │   └── camera-controls.js
│   │
│   ├── ai/
│   │   ├── face-landmarker.js
│   │   ├── face-processor.js
│   │   ├── iris-tracker.js
│   │   ├── blink-detector.js
│   │   └── gaze-estimator.js
│   │
│   ├── rendering/
│   │   ├── canvas-renderer.js
│   │   ├── face-overlay.js
│   │   ├── iris-overlay.js
│   │   ├── hud-renderer.js
│   │   ├── scan-renderer.js
│   │   └── filter-renderer.js
│   │
│   ├── features/
│   │   ├── face-scan-manager.js
│   │   ├── eye-challenge-manager.js
│   │   ├── vision-statistics-manager.js
│   │   └── ar-filter-manager.js
│   │
│   ├── ui/
│   │   ├── ui-manager.js
│   │   ├── settings-manager.js
│   │   ├── statistics-ui.js
│   │   └── status-manager.js
│   │
│   └── utils/
│       ├── performance.js
│       ├── storage.js
│       └── math.js
│
├── models/
│   └── face_landmarker.task       # Local/cached MediaPipe Face Landmarker model
│
└── wasm/
    ├── vision_wasm_internal.js    # MediaPipe Tasks Vision WASM loader
    └── vision_wasm_internal.wasm  # MediaPipe Tasks Vision WASM binary
```

---

## 7. PERFORMANCE REQUIREMENTS & OPTIMIZATION PROFILES

### 7.1 Baseline Performance Targets
- **Camera Stream:** `30 FPS` target (`480p–720p` initial constraints: ideal `1280×720` or `640×480` depending on profile).
- **AI Inference:** `15–20 FPS` steady target on mid-range Android smartphones (decoupled from Canvas redraw via timestamp gating so camera & UI remain smooth).
- **Canvas Rendering:** `30 FPS` target with smooth landmark interpolation (`lerp`) between AI ticks.
- **Memory Discipline:** Pre-allocated particle pools, zero per-frame DOM mutations inside render loops, no `ctx.shadowBlur` per landmark vertex on mobile GPUs (use pre-rendered radial glow sprites or dual-pass alpha strokes).
- **Background Power Saving:** Automatic pause of AI inference and Canvas loops when `document.visibilityState === 'hidden'`; clean resume on return.

### 7.2 Official Three Performance Profiles

| Profile | Target Resolution | AI Inference Cap | Max Faces | Canvas DPR Cap | Particle Pool Cap | Visual Polish |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Performance Mode** | `480p` (`640×480`) | `15 FPS` | `1–2` | `1.0` | Low (`20`) | Disables glass blur & heavy glows; minimal landmark subset; built for older/low-RAM Android phones |
| **2. Balanced Mode** *(Default)* | `720p` (`1280×720` / `960×540`) | `20 FPS` | `2–3` | `1.5` | Medium (`50`) | Full arcane HUD, smooth animations, balanced filter effects; ideal for standard Android smartphones |
| **3. Quality Mode** | `720p+` (`1280×720`) | `25–30 FPS` | `4` | `min(DPR, 2.0)` | High (`100`) | Full landmark detail, richest AR presets & glow sprites; ideal for flagship Android & Desktop |

Additionally, `js/utils/performance.js` monitors rolling inference time and can automatically step down particle density or suggest switching to **Performance Mode** if sustained inference drops below `12 FPS`.

---

## 8. PRIVACY & SECURITY SPECIFICATION

ARCANIS enforces strict **Privacy-by-Design** rules across every layer:

1. **Explicit User Activation Only:** The camera is **never** activated automatically on initial page load. The user must click/tap an explicit **Activate Camera / Awaken Vision** control first.
2. **Persistent Camera Activity Indicator:** Whenever any `MediaStreamTrack` is live, a clear visual indicator (`LIVE` dot + label) remains visible in the top HUD bar.
3. **Zero Automatic Recording:** ARCANIS never records video or captures background snapshots automatically.
4. **Zero Cloud Uploads:** No video frames, images, facial landmarks, iris vectors, or analytics are ever uploaded to any server or third-party analytics service.
5. **No Biometric Identity Recognition:** Face Scan Mode and tracking systems perform geometric visual tracking only — never facial recognition, identity matching, or biometric template storage.
6. **Strict Track Teardown:** When the user taps Stop Camera, closes the app, or revokes access, every track in the active `MediaStream` is immediately terminated via `track.stop()` and `<video>.srcObject = null`.
7. **Full Local Data Control:** Users can reset live session statistics and purge all stored `LocalStorage` settings / `IndexedDB` session history at any time from Vision Statistics or Settings.

---

## 9. PWA & GITHUB PAGES DEPLOYMENT SPECIFICATION

### 9.1 Progressive Web App Requirements
- **Web App Manifest (`manifest.json`):**
  - `name`: `"ARCANIS — The Arcane Vision Engine"`
  - `short_name`: `"ARCANIS"`
  - `description`: `"See Beyond the Visible. AI-powered real-time face & iris tracking, interactive vision playground, and arcane AR experience."`
  - `start_url`: `"./index.html"`
  - `scope`: `"./"`
  - `display`: `"standalone"`
  - `orientation`: `"portrait-primary"` (gracefully responsive in landscape/desktop)
  - `background_color`: `"#0B0B16"`
  - `theme_color`: `"#0B0B16"`
  - Icons: `192×192`, `512×512`, and `maskable 512×512` PNGs in `./assets/icons/`.
- **Service Worker (`service-worker.js`):**
  - Pre-caches the offline application shell (`./index.html`, `./manifest.json`, `./css/*`, `./js/*`, `./assets/icons/*`).
  - Caches MediaPipe WASM runtime files (`./wasm/*`) and AI model (`./models/face_landmarker.task`) using a Cache-First / Stale-While-Revalidate strategy once successfully downloaded so subsequent launches work offline.
  - Uses versioned cache keys (`arcanis-shell-v1`, `arcanis-ai-assets-v1`) with automatic cleanup of old caches on `activate`.

### 9.2 GitHub Pages Subdirectory Compatibility
- **No Root-Absolute URLs:** Never reference `/css/main.css`, `/js/app.js`, `/models/face_landmarker.task`, or `/service-worker.js`.
- **Relative Path Enforcement:** Always resolve paths relative to `new URL('./', import.meta.url)` or `self.registration.scope` inside `service-worker.js` so deployment at both root domains and GitHub Pages subpaths (e.g., `https://contz104.github.io/arcanis/`) works identically without 404 errors.
- **HTTPS Requirement:** Camera access (`getUserMedia`) and Service Workers require HTTPS (provided automatically by GitHub Pages, and supported on `localhost` for local testing).

---

## 10. THREE-PHASE DEVELOPMENT ROADMAP

Development strictly follows incremental, verifiable milestones. Each milestone must pass its test cases before advancing.

### PHASE 01 — FOUNDATION
**Deliverable:** *Functional ARCANIS Camera MVP*

- **Milestone 1.1 — Project Architecture & Arcane Base UI:**
  - Create official `ARCANIS/` folder structure and CSS architecture (`main.css`, `theme.css`, `camera.css`, `hud.css`, `components.css`, `modes.css`, `responsive.css`).
  - Implement official Arcane Fantasy Technology visual tokens (`#0B0B16`, `#00E5FF`, `#8B5CF6`, `#D4AF37`, `#1A1A2E`, `#E6E6F0`), top status bar, camera activity indicator, and 7-mode mobile navigation shell.
- **Milestone 1.2 — Explicit Camera Engine & Controls:**
  - Implement `camera-manager.js` and `camera-controls.js` (explicit user activation gate, `getUserMedia` `480p–720p`, Front/Back lens flip, front-camera mirroring, clean `track.stop()` teardown, permission denial & error UI).
- **Milestone 1.3 — MediaPipe Singleton & Face Detection Core:**
  - Bundle/load MediaPipe Face Landmarker (`face-landmarker.js`, `face-processor.js`, `models/face_landmarker.task`, `wasm/`).
  - Implement `canvas-renderer.js`, `face-overlay.js`, and `hud-renderer.js` for real-time face detection, live face counter, bounding boxes, basic facial landmarks, and AI model loading status.

### PHASE 02 — VISION & CREATIVE FEATURES
**Deliverable:** *Complete ARCANIS Vision & Creative Feature Experience*

- **Milestone 2.1 — Iris Tracking, Blink Detection & Gaze Core:**
  - Implement `iris-tracker.js`, `iris-overlay.js`, `blink-detector.js`, and `gaze-estimator.js`.
  - Deliver dedicated **Iris Tracking Mode** showing left/right iris reticles, blink indicators, and live approximate gaze direction.
- **Milestone 2.2 — Face Scan Mode:**
  - Implement `face-scan-manager.js` and `scan-renderer.js`.
  - Deliver vertical & horizontal face-anchored scan beams, progressive landmark visualization, multi-face support, per-face info panel, and smooth state transitions (`INITIALIZING SCANNER` → `SEARCHING FOR TARGET` → `FACE DETECTED` → `ANALYZING LANDMARKS` → `SCAN COMPLETE`).
- **Milestone 2.3 — Eye Tracking Challenge:**
  - Implement `eye-challenge-manager.js` and challenge UI.
  - Deliver 5-point basic eye calibration, **Novice / Adept / Master** difficulty levels, gaze sensitivity settings, dwell target lock, anti-duplicate scoring lock, countdown timer, accuracy indicator, results screen, and touch-based fallback controls.
- **Milestone 2.4 — Vision Statistics Dashboard:**
  - Implement `vision-statistics-manager.js`, `statistics-ui.js`, and `utils/storage.js` (`LocalStorage` + `IndexedDB`).
  - Deliver real-time throttled dashboard cards (Face, Eye/Blink, Performance, Session), lightweight Canvas/SVG charts, session summary, local history, and Reset Statistics control.
- **Milestone 2.5 — AR Filter Mode:**
  - Implement `ar-filter-manager.js` and `filter-renderer.js`.
  - Deliver all 6 official presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**) + **None**, live switching, individual layer toggles, intensity slider (`0%–100%`), landmark-attached particles, and multi-face scaling.
- **Milestone 2.6 — Settings & Cross-Mode Integration:**
  - Implement `settings-manager.js` and `ui-manager.js` unifying all 7 modes with zero camera restarts on mode switch.

### PHASE 03 — PWA & OPTIMIZATION
**Deliverable:** *Release-Ready ARCANIS PWA*

- **Milestone 3.1 — PWA Manifest, Service Worker & Offline Caching:**
  - Finalize `manifest.json`, icons, and `service-worker.js` caching app shell, `wasm/`, and `models/face_landmarker.task` with relative GitHub Pages path support.
- **Milestone 3.2 — Performance Profiles & Mobile Tuning:**
  - Implement `utils/performance.js` supporting **Performance Mode**, **Balanced Mode**, and **Quality Mode**, background visibility pause/resume, particle pooling, and memory audit.
- **Milestone 3.3 — Cross-Platform QA, Bug Fixing & Release Prep:**
  - Execute full Android Chrome & Desktop Browser testing checklist, verify GitHub Pages subdirectory deployment, resolve defects, and publish ARCANIS v1.0 release.

---

## 11. COMPREHENSIVE TESTING CHECKLIST

### 11.1 Foundation, Camera & Privacy (Phase 01)
- [ ] Camera does **not** activate automatically on page load; requires explicit user tap/click.
- [ ] Active camera displays clear visual camera-activity indicator at all times.
- [ ] Stopping camera executes `track.stop()` on all tracks and clears `<video>.srcObject`.
- [ ] Permission denial displays clear recovery guidance without crashing the UI.
- [ ] Front camera is mirrored accurately (video + Canvas aligned); back camera is unmirrored and aligned.
- [ ] Flip Camera switches smoothly without leaking tracks or crashing MediaPipe.
- [ ] Switching across all 7 modes never restarts the active camera stream.
- [ ] Only one MediaPipe `FaceLandmarker` instance is created for the entire session.
- [ ] Network inspection confirms zero image, video, or biometric uploads.

### 11.2 Core Vision & Iris Tracking
- [ ] Single and multiple faces are detected with accurate face counter and bounding boxes.
- [ ] Facial landmarks align accurately during head rotation, scale changes, and orientation shifts.
- [ ] Left and right iris rings track pupil movement smoothly.
- [ ] Left-eye, right-eye, and simultaneous blinks register cleanly without double-counting.
- [ ] Approximate gaze vector responds consistently to horizontal and vertical eye movement.

### 11.3 Face Scan Mode
- [ ] Vertical and horizontal scan lines stay anchored to the moving face (not fixed to viewport).
- [ ] Multiple faces display independent scanning progress, bounding boxes, and telemetry cards.
- [ ] All states (`INITIALIZING SCANNER`, `SEARCHING FOR TARGET`, `FACE DETECTED`, `ANALYZING LANDMARKS`, `SCAN COMPLETE`, plus graceful target-loss fallback) transition smoothly without rapid flicker.
- [ ] Scan completion displays distinct visual lock effect and face info panel.

### 11.4 Eye Tracking Challenge
- [ ] Basic eye calibration completes smoothly and persists for the challenge session.
- [ ] **Novice**, **Adept**, and **Master** levels visibly adjust target size, dwell time, and pace.
- [ ] Gaze sensitivity slider noticeably adjusts responsiveness.
- [ ] Target hit increments score strictly once (anti-duplicate scoring verified).
- [ ] Countdown timer, accuracy indicator, results screen, and Restart work accurately.
- [ ] Touch-based fallback controls allow full gameplay when gaze tracking is unavailable or enabled manually.

### 11.5 Vision Statistics
- [ ] Current Faces, Total Faces Detected, and Maximum Simultaneous Faces update accurately.
- [ ] Total Blinks, Left Eye Blinks, and Right Eye Blinks tally correctly.
- [ ] Average FPS, current inference FPS, camera resolution, AI model status, and tracking duration report accurately.
- [ ] Live counters and simple charts update smoothly without layout thrashing.
- [ ] Settings persist via `LocalStorage`; optional session history persists via `IndexedDB`.
- [ ] Reset Statistics clears counters, charts, and (when confirmed) local session history.

### 11.6 AR Filter Mode
- [ ] All 6 presets (**Arcane Vision**, **Cyber Scanner**, **Mystic Aura**, **Holographic Mask**, **Iris Glow**, **Spectral Vision**) plus **None** render cleanly and switch in real time.
- [ ] Face and eye effects remain tightly anchored to landmarks during movement and tilt.
- [ ] Individual effect layers can be enabled/disabled independently.
- [ ] Effect intensity slider smoothly scales opacity, glow, and particle density.
- [ ] Multi-face rendering stays stable without severe frame drops.

### 11.7 PWA, Performance Profiles & Deployment (Phase 03)
- [ ] **Performance Mode**, **Balanced Mode**, and **Quality Mode** apply expected resolution, FPS cap, DPR, and particle changes.
- [ ] Minimizing Android Chrome or locking screen pauses AI inference and resumes cleanly on return.
- [ ] PWA installs cleanly on Android Chrome ("Add to Home Screen" / Install App) and opens in standalone dark theme (`#0B0B16`).
- [ ] Offline launch loads app shell and cached WASM/model assets after initial successful load.
- [ ] GitHub Pages subdirectory deployment resolves all CSS, JS, icons, `service-worker.js`, `wasm/`, and `models/` paths with zero 404s.
- [ ] Responsive layout passes visual inspection on Android portrait (`360×800`), Android landscape, tablet, and desktop viewports.

---

## 12. NON-NEGOTIABLE DEVELOPMENT RULES

1. **Official Identity:** All branding, UI labels, docs, metadata, and code comments use **ARCANIS — The Arcane Vision Engine** (*"See Beyond the Visible."*).
2. **All Four Creative Features Are Mandatory:** Face Scan Mode, Eye Tracking Challenge, Vision Statistics, and AR Filter Mode are permanent core features.
3. **Shared Single AI Pipeline:** Never instantiate multiple MediaPipe Face Landmarker instances; share one `VisionFrame` payload across all modes.
4. **No Heavy Frameworks:** Strictly Vanilla HTML5, CSS3, and ES Modules.
5. **Strict Modularity:** Keep all features decoupled into their designated `camera/`, `ai/`, `rendering/`, `features/`, `ui/`, and `utils/` modules.
6. **Privacy First:** Explicit user camera activation, visible active indicator, 100% local AI processing, zero uploads, zero biometric identity recognition.
7. **Incremental Execution:** Build and test milestone by milestone; never dump all phases at once.
8. **Android-First Performance:** Optimize every Canvas pass, particle pool, and layout for mobile GPUs and Chrome on Android.
9. **GitHub Pages Ready:** Use strictly relative paths everywhere for seamless static subdirectory hosting.
10. **Living Single Source of Truth:** Keep `MASTER_GDD.md` updated whenever architecture, features, or roadmap milestones evolve.
