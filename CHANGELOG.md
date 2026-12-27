# ARCANIS — Changelog

All notable changes to **ARCANIS — The Arcane Vision Engine** by **Starless Studio** (`Contz`).

---

## [1.0.4] — Live Phone-to-Desktop Camera + Overlay Stream & Keepalive RTT (2026-12-27)
### Added
- **Direct `Stream to Desktop` / `Stop Stream` buttons on Smartphone Camera tab** with visible `● STREAMING` badge and explicit opt-in consent modal.
- **NAT-Proof Encrypted DataChannel Video + Overlay Relay:** Alongside native WebRTC `MediaStream`, streams lightweight throttled live camera + detection/tracking overlay frames over the established WebRTC DataChannel onto Desktop's `Smartphone Camera` receiver canvas (`#desk-phone-canvas`) so Desktop sees the phone's live view even across 5G mobile carrier NAT.
- **8-Second WebRTC Heartbeat (`ARCANIS_PING`/`ARCANIS_PONG`) & Multi-STUN:** Prevents idle disconnects and reports live RTT (`ms`) plus latest synced smartphone detection directly inside Desktop's `Smartphone Camera` card.

## [1.0.3] — Scannable ISO-18004 QR Fix & Automatic PeerJS WebRTC Pairing (2026-12-27)
### Fixed
- **QR Code Scannability (`qr-encoder.js`):** Fixed alignment-pattern overlap bug on Versions 7–10 where edge alignment patterns on timing row/column 6 were skipped, verified 100% decodable against independent `jsQR` decoder across Versions 3–10, shortened pairing token for larger modules, and rendered high-contrast `#000000` on `#FFFFFF` with `image-rendering: pixelated`.
- **Automatic Phone ↔ Desktop Detection & Sync (`peer-transport.js`, `device-registry.js`):** Integrated free open-source MIT PeerJS (`0.peerjs.com` WebRTC signaling) so generating a QR code on Desktop automatically opens a temporary WebRTC listener (`arcanis-p-<token>`), and approving the scanned QR link on Phone automatically establishes a live WebRTC DataChannel, registers the Phone on Desktop immediately, syncs live detection metadata, and unlocks 1-tap opt-in live Smartphone Camera streaming without manual SDP copy-paste.

## [1.0.2] — Starless Studio UI Controls & Rich Report Preview (2026-12-27)
### Improved
- **Starless Studio Checkboxes:** Custom arcane dark checkboxes with glowing Gold → Mystic Purple gradient fill and obsidian tick (`styles/base.css`).
- **Starless Studio Range Sliders:** Custom Mystic Purple → Electric Cyan → Arcane Gold filled-track gradient sliders with glowing obsidian/gold orb thumbs and dynamic live `--range-pct` tracking.
- **Dark Arcane Calendar Picker:** Enabled `color-scheme: dark` native dark calendar popup, Arcane Gold focus ring, gold highlight segments, and visible glowing gold calendar icon.
- **Analytical Report Preview Card:** Upgraded `Generate Preview` to refresh live IndexedDB records, auto-update on session selection change, and render a full Starless-styled report card with KPI grid, category/movement/cue pills, and ready status badge.

## [1.0.1] — Live Browser QA Polish & Bug Fixes (2026-12-27)
### Fixed
- **Overview KPIs:** `Total People` and `Total Animals` now reflect unified historical + live totals (`analytics.overview`) instead of staying `0` when idle.
- **History Session Duplicates:** Removed legacy Phase 02 duplicate session list so each recorded session appears once cleanly.
- **Single-Session Assistant Scope:** `buildMinimizedAnalyticsContext()` now aggregates counts strictly within the selected session instead of mixing global totals.
- **Disconnect Status Sync:** `PeerTransportManager.disconnectAll()` now resets `sync.status` to `Disconnected` immediately across Desktop and Mobile views.
- **Zero 404 Console Errors on Model Load:** MediaPipe providers now check `arcanis-models-v1` offline Cache API directly and skip blind local `HEAD ./assets/models/` probes unless explicitly opted-in via `window.ARCANIS_LOCAL_MODELS = true`.
- **DOM Form Warning & Alignment:** Wrapped Gemini settings in `<form id="desk-ai-config-form">` and aligned the enable checkbox cleanly inline with its label.
- **Devices & QR UX:** Split transport feedback into a dedicated info/error banner inside the Transport card, hid empty QR canvases until generated, added clickable pairing links + `Copy Link` buttons on both Desktop and Mobile, and displayed code/expiry metadata on Mobile.
- **Analytics Charts Axes:** Eliminated duplicate integer Y-axis ticks and duplicate X-axis timestamps on sparse/zero-value line charts, added top headroom, and widened vertical bar labels so `"Desktop Camera"` renders untruncated.
- **Navigation Polish:** Reset vertical scroll to top when switching views or Desktop ↔ Smartphone modes, disabled `Switch Camera` while camera is idle, merged Facial Features session filter options from both `savedSessions` and `savedRecords`, and removed internal build-phase tags from UI eyebrows and Module Registry descriptions.

## [1.0.0] — Phase 07: Final Integration & Release (2026-12-27)
### Added
- `requestAnimationFrame` overlay coalescing in `src/core/app.js` combining Object, Tracking, and Facial Canvas 2D layers into a single paint pass per frame.
- `visibilitychange` background-tab inference pause/resume optimization to conserve Android battery and CPU.
- Layout-aware rendering optimization (`desktop` vs `smartphone`) skipping redundant hidden-DOM updates.
- Complete 12-document release documentation suite (`README.md`, `CHANGELOG.md`, and 10 guides under `docs/`).
- Comprehensive `tests/phase07-release.test.mjs` final release, integration, performance, and security verification suite.
### Changed
- Bumped application version to `1.0.0` and Service Worker static cache to `v1.0.0-release` (72 precached static assets + `arcanis-models-v1`).
- Removed remaining pre-release phase placeholder labels from `index.html`, `desktop-dashboard.js`, and `TECHNICAL_LIMITATIONS`.

## [2.5.0-p6] — Phase 06: Device Pairing, Synchronization & AI Architecture
- Implemented `DeviceRegistry` + pure JS ISO-18004 clickable HTTPS QR Code encoder (`src/devices/qr-encoder.js`), 5-min expiring tokens, explicit confirmation, rename, disconnect, and revocation.
- Implemented `PeerTransportManager` (replaceable WebSocket signaling, serverless manual WebRTC SDP Offer/Answer, same-browser `BroadcastChannel`, opt-in live camera streaming, RTT stats) and `SynchronizationManager` (metadata-only sync, deduplication, LWW conflict handling, IndexedDB `synchronization_queue` offline recovery).
- Standardized 5-layer `AI_ARCHITECTURE_LAYERS` (`src/core/ai-architecture.js`), added `arcanis-models-v1` MediaPipe offline caching in `service-worker.js`, and implemented optional `GeminiAssistantService` (`src/analytics/gemini-assistant.js`) with privacy minimization and offline fallback.

## [2.4.0-p5] — Phase 05: Intelligence Dashboard & Analytics
- Implemented unified `AnalyticsEngine`, 7 zero-dependency responsive Canvas 2D charts (`chart-renderer.js`), searchable/filterable/sortable/paginated IndexedDB Detection History, Session Summaries, and CSV / JSON / Print-PDF analytical report exports (`report-generator.js`).

## [2.3.0-p4] — Phase 04: Tracking & Movement Analysis
- Implemented `ObjectTrackingEngine` (session-local `TRK-XXXX` IoU/proximity tracking, temporary loss & expiry), `MovementAnalysisEngine` (timestamp image-space `px/s`, noise suppression, cardinal & direction-change classification), `TrajectoryPredictionEngine` (short-term image-space extrapolation with uncertainty halos), and `TrackingOverlayRenderer`.
- Fixed live camera standby overlay visibility via global `[hidden] { display: none !important; }` and switched Service Worker code assets to Network-First.

## [2.2.0-p3] — Phase 03: Facial Feature Detection
- Implemented `MediaPipeFaceProvider` (`FaceLandmarker`, 478 landmarks + 52 blendshapes), `LandmarkRegions`, `ExpressionCueEngine` (strictly observable visual cues only), `FaceDetectionEngine`, `FaceOverlayRenderer`, and `FaceAnalyticsEngine` with IndexedDB v2 (`face_sessions`, `face_detection_records`).

## [2.1.0-p2] — Phase 02: Core Detection Engine
- Implemented `ModelProviderManager`, `MediaPipeObjectProvider` (`EfficientDet-Lite0 float16`, 80 COCO categories, GPU → CPU fallback), `ObjectDetectionEngine`, `CategoryClassifier`, `DetectionOverlayRenderer` (5 visual styles, `object-fit: cover` + mirroring), and `DetectionAnalyticsEngine`.

## [2.0.0-p1] — Phase 01: Foundation & Interface
- Established pure Vanilla ES Module core (`EventBus`, `StateStore`, `Logger`, `ErrorHandler`, `ConfigManager`, `ModuleRegistry`, `PlatformDetector`, `PrivacyGuard`, `PWAManager`), Desktop Intelligence Dashboard, dedicated 5-tab Smartphone Interface, real WebRTC `CameraManager`, and IndexedDB + LocalStorage storage architecture.
