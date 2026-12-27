# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Complete 5-Layer AI Technology Architecture

1. **Camera Layer:** Desktop Webcam & Smartphone Front/Rear Camera (`WebRTC MediaDevices getUserMedia`)
2. **Local Computer Vision Layer (Primary — Free Open-Source, Apache 2.0, Offline-Cacheable via `arcanis-models-v1`):**
   - MediaPipe Tasks Vision `ObjectDetector` (`EfficientDet-Lite0 float16`, 80 COCO categories)
   - MediaPipe Tasks Vision `FaceLandmarker` (`face_landmarker.task float16`, up to 4 faces, 478 landmarks + 52 blendshapes, strictly non-biometric)
3. **Tracking & Analysis Layer (Custom JavaScript ES Modules, Zero External AI APIs):**
   - IoU + Proximity Object Tracking (`TRK-XXXX`), Timestamp Image-Space Movement Analysis (`px/s`), Short-Term Trajectory Prediction
4. **Intelligence Layer:**
   - Unified Analytics Engine, 7 Responsive Canvas 2D Real-Time Charts, Searchable/Paginated IndexedDB History, CSV / JSON / Print-PDF Reports, and **Optional Gemini AI Dashboard Assistant** (disabled by default; zero hardcoded secrets; aggregated statistics only; local offline fallback)
5. **Synchronization Layer:**
   - Device Registry & ISO-18004 Clickable HTTPS QR Pairing (5-min expiring tokens), Replaceable WebRTC DataChannel / Optional WebSocket Signaling / Same-Browser Local Channel, Optional Opt-In Live Camera Streaming, and IndexedDB Offline Synchronization Queue

---

## Current Status

- **Version:** `2.5.0-p6`
- **Completed Phases:**
  - **Phase 01 — Foundation & Interface (M01–M06)**
  - **Phase 02 — Core Detection Engine (M01–M05)**
  - **Phase 03 — Facial Feature Detection (M01–M04)**
  - **Phase 04 — Tracking & Movement Analysis (M01–M04)**
  - **Phase 05 — Intelligence Dashboard & Analytics (M01–M04)**
  - **Phase 06 — Device Pairing & Synchronization (M01–M04):**
    - **M01:** `DeviceRegistry` + pure JS ISO-18004 `qr-encoder.js` (clickable HTTPS `?pair=` QR codes, 5-min expiration, explicit confirmation, rename, disconnect, revoke)
    - **M02:** `SynchronizationManager` + `PeerTransportManager` (metadata-only sync, deduplication, timestamp/LWW conflict handling, replaceable WebSocket / Serverless Manual WebRTC SDP / Local BroadcastChannel transport)
    - **M03:** Opt-in WebRTC `MediaStream` live streaming & Dual Camera Desktop monitoring with visible streaming badges, RTT quality polling, and immediate Stop control
    - **M04:** IndexedDB `synchronization_queue` offline recovery, `arcanis-models-v1` MediaPipe offline caching, `AI_ARCHITECTURE_LAYERS` standardization, and optional `GeminiAssistantService`
- **Next Phase:** `Phase 07 — Final Integration & Release` (awaiting explicit developer approval)

---

## Local Testing

```powershell
python -m http.server 8128 --bind 127.0.0.1
node tests/phase06-complete.test.mjs
```
