# ARCANIS — Project Overview

**Project Name:** ARCANIS — The Arcane Vision Engine  
**Developer:** Starless Studio (`Contz`)  
**Tagline:** *See Beyond the Visible.*  
**Version:** `v1.0.0`  
**Format:** Progressive Web Application (PWA) — Desktop First, Android Smartphone Companion  

---

## Purpose

ARCANIS is a practical, browser-local AI Computer Vision & Detection Analytics platform designed to detect, track, analyze, visualize, and optionally synchronize real visual observations across Desktop and Android devices without mandatory paid cloud services.

## Implemented Capabilities (`v1.0.0`)

1. **Dual-Device Independent Operation:** Dedicated Desktop Control Center (sidebar navigation + dual-camera workspace) and dedicated touch-friendly Smartphone Interface (5-tab bottom navigation). Both devices run their own local cameras and AI detection independently.
2. **Real-Time Local Computer Vision (MediaPipe):**
   - Multi-category object detection (80 COCO classes including People, 10 Animal species, Vehicles, Furniture, Electronics, Everyday objects).
   - Multi-face detection (up to 4 faces), 478 facial landmarks, and observable facial expression cues (Smile-like shape, Mouth Open/Closed, Eyes Open/Closed, Eyebrow Raised, Facial Movement).
3. **Real-Time Tracking & Short-Term Prediction (Custom JS):**
   - Session-local temporary Tracking IDs (`TRK-XXXX`) using IoU, proximity, and category matching.
   - Image-space movement classification (`Stationary`, `Moving Left/Right/Up/Down`, `Changing Direction`) and uncalibrated `px/s` rates.
   - Short-term image-space trajectory extrapolation with explicit uncertainty halos and insufficient-data states.
4. **Unified Intelligence Dashboard & Reports:**
   - Real-time consolidated KPIs, 7 responsive Canvas 2D charts, searchable/paginated IndexedDB history, session summaries, and CSV / JSON / browser Print-to-PDF reports.
   - Optional Gemini AI Dashboard Assistant (disabled by default) for natural-language explanations of aggregated statistics.
5. **Device Pairing, Sync & Opt-In Streaming:**
   - Clickable HTTPS QR pairing (5-min expiring tokens), metadata-only synchronization with IndexedDB offline queue recovery, and optional opt-in WebRTC live camera streaming.

## Explicit Ethical & Technical Boundaries

- **Non-Biometric:** ARCANIS does NOT perform facial recognition, personal identity matching, or cross-camera identity linking.
- **Observable Cues Only:** ARCANIS never diagnoses emotions, mental health, or intent.
- **Image-Space Motion Only:** Movement speed (`px/s`) and trajectory estimates are uncalibrated image-space calculations, not real-world physical speeds or destination predictions.
- **Privacy First:** Cameras activate only on explicit user clicks; raw video and facial images are never saved to storage or sent to external AI services.
