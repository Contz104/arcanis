# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → AI MODEL → OBJECT DETECTION → VISUAL OVERLAY → DETECTION ANALYTICS → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge)
- **Secondary Platform:** Android Smartphone Web Application / PWA
- **AI Vision Runtime:** Free Open-Source **MediaPipe Tasks Vision v0.10.14** + **EfficientDet-Lite0 (`float16`, COCO 80 categories, Apache 2.0)** running locally in the browser (WebGL GPU delegate with automatic WASM CPU fallback — zero frame uploads, zero paid APIs)

---

## Current Status

- **Version:** `2.1.0-p2`
- **Completed Phases:**
  - **Phase 01 — Foundation & Interface (M01–M06):** Shared Core, 7-Section Desktop Dashboard, 5-Tab Smartphone Interface, PWA (`v2-p2-final`), Real WebRTC CameraManager, 7-Store IndexedDB + LocalStorage
  - **Phase 02 — Core Detection Engine (M01–M05):**
    - **M01:** `ModelProviderManager` (7 lifecycle states) + `MediaPipeObjectProvider` (`EfficientDet-Lite0`, GPU→CPU fallback, hardware acceleration probing)
    - **M02:** `ObjectDetectionEngine` (shared CameraManager stream, normalized `[0..1]` boxes, configurable threshold/max/interval, frame skipping & adaptive mobile throttling)
    - **M03:** Specialized Person & Animal Detection + COCO 80-Category Group Filters (`People`, `Animals`, `Vehicles`, `Furniture`, `Electronics`, `Everyday Objects`, `All`) + non-double-counted counters
    - **M04:** Pure Canvas 2D `DetectionOverlayRenderer` (`object-fit: cover` alignment, front-camera mirroring, 5 visual styles: Standard / Minimal / Intelligence / Arcane HUD / Cyber HUD)
    - **M05:** `DetectionAnalyticsEngine` (live inference ms, processing FPS, category breakdown, batched IndexedDB session persistence without storing raw video)
- **Next Phase:** `Phase 03 — Facial Feature Detection` (awaiting explicit developer approval)

---

## Local Testing

```powershell
python -m http.server 8127 --bind 127.0.0.1
node tests/phase02-complete.test.mjs
```
