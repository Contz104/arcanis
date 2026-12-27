# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → DETECTION → TRACKING → ANALYSIS → DASHBOARD → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge) — Main Control Center & Webcam Capture
- **Secondary Platform:** Android Smartphone Web Application / PWA — Dedicated Mobile Interface & Portable Front/Rear Camera
- **Policy:** Detection-First · Modular Vanilla ES Modules · Free-First · Privacy-First (explicit camera consent, zero biometric identity recognition, zero paid APIs)

---

## Current Status

- **Version:** `2.0.0-p1`
- **Current Stage:** **Phase 01 — Foundation & Interface COMPLETE (Milestones 01–06)**
  - **M01:** Core App, ConfigManager, EventBus (12 official events), ModuleRegistry (6 official states), Logger, ErrorHandler, Platform & Capability Detectors, PrivacyGuard, Phase 02–06 Contracts
  - **M02:** 7-Section Desktop Dashboard (`Overview`, `Live Cameras`, `Detection`, `Analytics`, `Devices`, `History`, `Settings`), Dual Camera Workspace, Notifications, Black & Arcane Gold Theme
  - **M03:** Dedicated 5-Tab Mobile-First Smartphone Interface (`Home`, `Camera`, `Detection`, `Devices`, `Settings`) + Installable PWA & Offline Service Worker (`v2-p1-final`)
  - **M04:** Real WebRTC `CameraManager` (`getUserMedia`, Desktop webcam + Front/Rear mobile switching, `Low / Balanced / High` resolution profiles, device selection, live measured FPS, instant stop & track cleanup, all 7 permission/error states)
  - **M05:** Real IndexedDB (`arcanis_v2_db` v1, 7 indexed stores) + LocalStorage preferences + Documented Data Models + Confirmed Data Deletion UI
  - **M06:** Full Cross-Module Integration & Automated Verification (`tests/phase01-complete.test.mjs`)
- **Next Phase:** `Phase 02 — Core Detection Engine` (awaiting explicit developer approval)
- **Prior Exploration Archive:** Preserved cleanly on Git branch `archive/personal-intelligence-v1`.

---

## Local Testing

```powershell
python -m http.server 8126 --bind 127.0.0.1
node tests/phase01-complete.test.mjs
```
