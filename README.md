# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → OBJECT & FACIAL DETECTION → LANDMARKS & CUES → TRACKING & MOTION → TRAJECTORY PREDICTION → ANALYTICS → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge)
- **Secondary Platform:** Android Smartphone Web Application / PWA
- **AI Vision Runtimes (100% Free Open-Source, Browser-Local, Apache 2.0):**
  - **Phase 02 Objects/People/Animals:** MediaPipe Tasks Vision `ObjectDetector` (`EfficientDet-Lite0 float16`, 80 COCO categories)
  - **Phase 03 Facial Features:** MediaPipe Tasks Vision `FaceLandmarker` (`face_landmarker.task float16`, up to 4 faces, 478 landmarks + blendshapes) — strictly **non-biometric** with observable facial cues only (zero emotional/psychological claims)
  - **Phase 04 Tracking, Movement & Prediction:** Pure browser-local IoU + proximity multi-object tracker (`TRK-XXXX`), timestamp-based image-space movement analyzer (`px/s`, uncalibrated), and short-term image-space trajectory predictor with explicit uncertainty & insufficient-data states

---

## Current Status

- **Version:** `2.3.0-p4`
- **Completed Phases:**
  - **Phase 01 — Foundation & Interface (M01–M06):** Shared Core, Desktop Dashboard, Dedicated Smartphone UI, PWA (`v2-p4-final`), Real WebRTC CameraManager, IndexedDB (`arcanis_v2_db` v2, 9 stores) + LocalStorage
  - **Phase 02 — Core Detection Engine (M01–M05):** AI Model Provider Architecture, Object Detection Engine, Person & Animal Specialization, Canvas 2D Overlay (5 styles), Batched Analytics Persistence
  - **Phase 03 — Facial Feature Detection (M01–M04):** Multi-face detection, 478 landmarks & region connectors, observable expression cues, Facial Features dashboard, IndexedDB v2 non-biometric metadata persistence
  - **Phase 04 — Tracking & Movement Analysis (M01–M04):**
    - **M01:** `ObjectTrackingEngine` (session-local `TRK-XXXX` IDs across People/Animals/Vehicles/Objects using IoU + proximity + category matching, temporary loss grace period, configurable expiration, IndexedDB `tracking_records` metadata persistence)
    - **M02:** `MovementAnalysisEngine` (image-space displacement & `px/s` rate from real timestamps, noise-suppression stationary threshold, cardinal direction & direction-change classification)
    - **M03:** `TrajectoryPredictionEngine` (short-term image-space trajectory extrapolation with configurable horizon, explicit `Prediction Available` / `Insufficient Tracking Data` / `Uncertain Prediction` / `Tracking Lost` / `Prediction Disabled` states — zero destination/intent claims)
    - **M04:** `TrackingOverlayRenderer` (solid cyan trails, dashed gold/purple predicted lines + uncertainty halos, direction arrows, `object-fit: cover` + mirror alignment) + Desktop **Tracking & Motion** dashboard & Mobile touch controls
- **Next Phase:** `Phase 05 — Intelligence Dashboard & Analytics` (awaiting explicit developer approval)

---

## Local Testing

```powershell
python -m http.server 8128 --bind 127.0.0.1
node tests/phase04-complete.test.mjs
```
