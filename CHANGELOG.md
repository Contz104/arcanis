# ARCANIS — Changelog

All notable changes to **ARCANIS — The Arcane Vision Engine** by **Starless Studio** (`Contz`).

---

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
