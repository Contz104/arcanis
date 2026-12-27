# ARCANIS — The Arcane Vision Engine (`v1.0.3`)

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)**  
> **Developer:** Starless Studio · **Creator:** Contz  
> **Live App:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Overview

**ARCANIS** is a browser-local, detection-first AI Computer Vision & Analytics Progressive Web Application built in **Pure Vanilla HTML5, CSS3, and JavaScript ES Modules** (zero frontend frameworks, zero mandatory paid APIs). It runs independently on **Desktop (Chrome/Edge)** and **Android Smartphone browsers**, and supports optional paired synchronization and opt-in live camera streaming.

### Complete 5-Layer Architecture
1. **Camera Layer:** Desktop webcam & Android front/rear camera management (`getUserMedia`, explicit permission, FPS/resolution profiles).
2. **Local Computer Vision Layer (MediaPipe Tasks Vision — Apache 2.0):**
   - `ObjectDetector` (`EfficientDet-Lite0 float16`, 80 COCO categories: People, Animals, Vehicles, Objects).
   - `FaceLandmarker` (`face_landmarker.task float16`, up to 4 faces, 478 landmarks + 52 blendshapes, strictly non-biometric observable visual cues only).
3. **Tracking & Analysis Layer (Custom JavaScript):** Session-local IoU/proximity tracking (`TRK-XXXX`), timestamp image-space movement analysis (`px/s`, uncalibrated), and short-term trajectory prediction with explicit uncertainty states.
4. **Intelligence Layer:** Unified Overview dashboard, 7 responsive Canvas 2D charts, searchable/paginated IndexedDB Detection History, CSV / JSON / Print-PDF reports, and an **Optional Gemini AI Dashboard Assistant** (disabled by default, aggregated stats only, offline local fallback).
5. **Synchronization Layer:** Device Registry, pure JS ISO-18004 clickable HTTPS QR pairing (5-min TTL), replaceable WebRTC DataChannel / optional WebSocket signaling / same-browser BroadcastChannel, opt-in live camera streaming, and IndexedDB offline sync queue.

---

## Documentation Suite

| Document | Description |
| :--- | :--- |
| [PROJECT_OVERVIEW.md](./docs/PROJECT_OVERVIEW.md) | Vision, product scope, supported features, and design boundaries |
| [SYSTEM_ARCHITECTURE.md](./docs/SYSTEM_ARCHITECTURE.md) | 5-layer architecture, 25 modules, EventBus, StateStore & IndexedDB schema |
| [AI_MODELS_AND_LICENSES.md](./docs/AI_MODELS_AND_LICENSES.md) | MediaPipe models, COCO 80 categories, licenses, and offline caching |
| [INSTALLATION_GUIDE.md](./docs/INSTALLATION_GUIDE.md) | Local development, HTTPS/localhost setup, PWA install & GitHub Pages deploy |
| [USER_GUIDE.md](./docs/USER_GUIDE.md) | End-to-end walkthrough of Desktop & Smartphone interfaces |
| [CAMERA_SETUP_GUIDE.md](./docs/CAMERA_SETUP_GUIDE.md) | Permissions, front/rear switching, mirroring & performance profiles |
| [DEVICE_PAIRING_GUIDE.md](./docs/DEVICE_PAIRING_GUIDE.md) | QR pairing, Local Channel, Serverless WebRTC SDP, WebSocket signaling & streaming |
| [GEMINI_CONFIGURATION_GUIDE.md](./docs/GEMINI_CONFIGURATION_GUIDE.md) | Optional proxy & session-key setup, privacy minimization, and offline fallback |
| [PRIVACY_AND_SECURITY.md](./docs/PRIVACY_AND_SECURITY.md) | Non-biometric rules, zero-secret policy, opt-in consent & data clearing |
| [TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md) | Common camera, model loading, cache, WebRTC & export solutions |
| [CHANGELOG.md](./CHANGELOG.md) | Complete version history from Phase 01 through `v1.0.0` |

---

## Quick Start (Local Development)

```powershell
# Serve locally (required for ES Modules, Service Worker & Camera secure context)
python -m http.server 8128 --bind 127.0.0.1
# Open http://127.0.0.1:8128/

# Run automated release verification suite (Node 18+)
node tests/phase07-release.test.mjs
```
