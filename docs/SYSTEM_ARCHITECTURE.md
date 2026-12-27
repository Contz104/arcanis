# ARCANIS — System Architecture

## 5-Layer Technology Architecture

```text
Layer 1: Camera Layer            -> CameraManager (Desktop Webcam + Smartphone Front/Rear WebRTC MediaDevices)
Layer 2: Local Computer Vision   -> MediaPipe Tasks Vision (ObjectDetector EfficientDet-Lite0 + FaceLandmarker 478)
Layer 3: Tracking & Analysis     -> Custom JS (ObjectTrackingEngine + MovementAnalysisEngine + TrajectoryPredictionEngine)
Layer 4: Intelligence & Reports  -> AnalyticsEngine + Canvas 2D Charts + History + CSV/JSON/PDF + Optional GeminiAssistant
Layer 5: Synchronization         -> DeviceRegistry + ISO-18004 QR + PeerTransportManager + SynchronizationManager
```

---

## Core Infrastructure (`src/core/`)
- **`ArcanisApp` (`app.js`):** Master orchestrator coordinating boot sequence, `requestAnimationFrame` composite Canvas 2D rendering, `visibilitychange` battery pause/resume, layout-aware UI syncing, and full teardown.
- **`EventBus` (`event-bus.js`):** Decoupled pub/sub backbone (`CAMERA_*`, `DETECTION_*`, `FACE_*`, `TRACKING_UPDATED`, `ANALYTICS_UPDATED`, `DEVICE_*`, `SYNC_*`, `STORAGE_*`).
- **`StateStore` (`state-store.js`):** Centralized immutable-slice state store shared across Desktop and Smartphone interfaces.
- **`ConfigManager` (`config.js`):** Validated LocalStorage preference store (theme, density, camera, overlay, detection, face, tracking, analytics, and Gemini non-secret settings).
- **`ModuleRegistry` (`module-registry.js`):** Tracks live health status across all 25 registered modules.
- **`Logger` & `ErrorHandler`:** Structured activity logging and non-crashing global error recovery.

## Storage Architecture (`src/storage/`)
- **LocalStorage (`arcanis_v2:` prefix):** Lightweight validated UI/camera/model preferences and local device identity.
- **IndexedDB (`arcanis_v2_db`, Version 2, 9 Object Stores, with automatic in-memory fallback):**
  1. `application_settings`
  2. `detection_sessions`
  3. `detection_records`
  4. `tracking_records`
  5. `device_records`
  6. `synchronization_queue`
  7. `analytics_summaries`
  8. `face_sessions`
  9. `face_detection_records`

## Unified Data Flow
1. `CameraManager` opens a single shared `MediaStream`.
2. `ObjectDetectionEngine` & `FaceDetectionEngine` run independent throttled inference loops on the shared video element.
3. `ObjectTrackingEngine` consumes `DETECTION_UPDATED` frames, updates temporary `TRK-XXXX` tracks, computes movement & short-term trajectories, and persists compact summaries.
4. `ArcanisApp` coalesces Object, Tracking, and Face overlays into one `requestAnimationFrame` Canvas 2D composite draw aligned via `object-fit: cover` math.
5. `AnalyticsEngine` aggregates live events + IndexedDB stores for KPIs, 7 charts, paginated history, reports, and optional minimized Gemini context.
6. `SynchronizationManager` throttles & sanitizes metadata envelopes for peer delivery or IndexedDB offline queueing.
