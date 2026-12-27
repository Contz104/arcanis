# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → OBJECT & FACIAL DETECTION → LANDMARKS & CUES → TRACKING → ANALYTICS → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge)
- **Secondary Platform:** Android Smartphone Web Application / PWA
- **AI Vision Runtimes (100% Free Open-Source, Browser-Local, Apache 2.0):**
  - **Phase 02 Objects/People/Animals:** MediaPipe Tasks Vision `ObjectDetector` (`EfficientDet-Lite0 float16`, 80 COCO categories)
  - **Phase 03 Facial Features:** MediaPipe Tasks Vision `FaceLandmarker` (`face_landmarker.task float16`, up to 4 faces, 478 landmarks + blendshapes) — strictly **non-biometric** with observable facial cues only (zero emotional/psychological claims)

---

## Current Status

- **Version:** `2.2.0-p3`
- **Completed Phases:**
  - **Phase 01 — Foundation & Interface (M01–M06):** Shared Core, Desktop Dashboard, Dedicated Smartphone UI, PWA (`v2-p3-final`), Real WebRTC CameraManager, IndexedDB (`arcanis_v2_db` v2, 9 stores) + LocalStorage
  - **Phase 02 — Core Detection Engine (M01–M05):** AI Model Provider Architecture, Object Detection Engine, Person & Animal Specialization, Canvas 2D Overlay (5 styles), Batched Analytics Persistence
  - **Phase 03 — Facial Feature Detection (M01–M04):**
    - **M01:** `FaceDetectionEngine` + `MediaPipeFaceProvider` (multi-face detection, configurable confidence, temporary non-biometric `FACE-XXXX` references)
    - **M02:** `LandmarkRegions` + `FaceOverlayRenderer` (478 landmarks, Eyes/Eyebrows/Nose/Mouth/Face Outline, `object-fit: cover` alignment + front-camera mirroring, composited cleanly with Phase 02 object boxes)
    - **M03:** `ExpressionCueEngine` (observable cues only: Smile-like shape, Mouth Open/Closed, Eyes Open/Closed, Eyebrow Raised, Facial Movement + reliability indicators + individual toggles)
    - **M04:** `FaceAnalyticsEngine` + Dedicated Desktop Facial Features Dashboard + Mobile Controls + IndexedDB v2 `face_sessions` & `face_detection_records` (session/device/camera filtering + confirmed clear; zero face images or raw landmarks stored)
- **Next Phase:** `Phase 04 — Tracking & Movement Analysis` (awaiting explicit developer approval)

---

## Local Testing

```powershell
python -m http.server 8128 --bind 127.0.0.1
node tests/phase03-complete.test.mjs
```
