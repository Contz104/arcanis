# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → OBJECT & FACIAL DETECTION → LANDMARKS & CUES → TRACKING & MOTION → TRAJECTORY PREDICTION → INTELLIGENCE ANALYTICS → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge)
- **Secondary Platform:** Android Smartphone Web Application / PWA
- **AI Vision & Analytics Stack (100% Free Open-Source, Browser-Local, Zero Paid APIs):**
  - **Phase 02 Objects/People/Animals:** MediaPipe Tasks Vision `ObjectDetector` (`EfficientDet-Lite0 float16`, 80 COCO categories, Apache 2.0)
  - **Phase 03 Facial Features:** MediaPipe Tasks Vision `FaceLandmarker` (`face_landmarker.task float16`, up to 4 faces, 478 landmarks + blendshapes, Apache 2.0) — strictly **non-biometric** with observable facial cues only
  - **Phase 04 Tracking & Prediction:** Browser-local IoU + proximity multi-object tracker (`TRK-XXXX`), timestamp-based image-space movement analyzer (`px/s`, uncalibrated), and short-term image-space trajectory predictor
  - **Phase 05 Intelligence Dashboard & Analytics:** Unified multi-engine analytics pipeline, 7 custom responsive Canvas 2D real-time charts, searchable/paginated IndexedDB Detection History, Session Summaries, and CSV / JSON / browser Print-to-PDF analytical reports

---

## Current Status

- **Version:** `2.4.0-p5`
- **Completed Phases:**
  - **Phase 01 — Foundation & Interface (M01–M06):** Shared Core, Desktop Dashboard, Dedicated Smartphone UI, PWA (`v2-p5-final`, Network-First for code assets), Real WebRTC CameraManager, IndexedDB (`arcanis_v2_db` v2, 9 stores) + LocalStorage
  - **Phase 02 — Core Detection Engine (M01–M05):** AI Model Provider Architecture, Object Detection Engine, Person & Animal Specialization, Canvas 2D Overlay (5 styles), Batched Analytics Persistence
  - **Phase 03 — Facial Feature Detection (M01–M04):** Multi-face detection, 478 landmarks & region connectors, observable expression cues, Facial Features dashboard, IndexedDB v2 non-biometric metadata persistence
  - **Phase 04 — Tracking & Movement Analysis (M01–M04):** Session-local `TRK-XXXX` tracker, image-space movement analysis, short-term trajectory prediction, Tracking & Motion Canvas overlay + dashboard
  - **Phase 05 — Intelligence Dashboard & Analytics (M01–M04):**
    - **M01:** Unified Overview KPIs consolidating Objects, People, Animals, Vehicles, Faces, Observable Cues, Tracking, Movement & Predictions
    - **M02:** 7 responsive Canvas 2D real-time charts (`Detection Timeline`, `Category Distribution`, `Source Comparison`, `Confidence Overview`, `Movement Activity`, `Facial Cue Activity`, `Tracking Timeline`) with time-range, session, device, camera, and category filters + honest empty states
    - **M03:** Searchable, filterable, sortable, paginated IndexedDB Detection History, Session History summaries, Analytical Report Builder, CSV/JSON/Print-PDF export, and confirmed session/history deletion
    - **M04:** Modular `AnalyticsEngine` + `AnalyticsPanelController` pipeline decoupled from camera/inference rendering
- **Next Phase:** `Phase 06 — Device Pairing & Synchronization` (awaiting explicit developer approval)

---

## Local Testing

```powershell
python -m http.server 8128 --bind 127.0.0.1
node tests/phase05-complete.test.mjs
```
