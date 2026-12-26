# ARCANIS — The Arcane Vision Engine

> ***See Beyond the Visible.***  
> **AI Computer Vision & Detection Analytics Platform (PWA)** by **Starless Studio** (`Contz`)  
> **Live Website:** https://contz104.github.io/arcanis/  
> **Repository:** https://github.com/Contz104/arcanis

---

## Core Pipeline

**`CAMERA → DETECTION → TRACKING → ANALYSIS → DASHBOARD → SYNCHRONIZATION`**

- **Primary Platform:** Desktop Web Application (Windows 10/11 Chrome & Edge) — Main Intelligence Dashboard & Camera System
- **Secondary Platform:** Android Smartphone Web Application / PWA — Portable Camera & Local Detection Device
- **Policy:** Detection-First · Modular Vanilla ES Modules · Free-First AI · Privacy-First (zero biometric identity recognition, zero paid APIs)

---

## Current Status

- **Version:** `2.0.0-alpha.1`
- **Current Stage:** `Phase 01 — Foundation & Interface · Milestone 01 (Project Foundation & Architecture)`
- **Roadmap:** 7 Phases · 30 Milestones (see [MASTER_GDD.md](./MASTER_GDD.md))
- **Previous Exploration Archive:** Preserved cleanly on Git branch `archive/personal-intelligence-v1`.

---

## Project Structure (`src/` Architecture)

```text
ARCANIS/
├── index.html
├── manifest.json
├── service-worker.js
├── offline.html
├── MASTER_GDD.md
├── assets/
│   ├── icons/
│   ├── images/
│   └── models/
├── src/
│   ├── main.js
│   ├── core/            # App bootstrap, EventBus, StateStore, Capabilities, ModuleRegistry, DeviceProfile
│   ├── privacy/         # Passive permission inspection & PrivacyGuard
│   ├── dashboard/       # Phase 01 M01 Architecture & Readiness Shell
│   ├── camera/          # Contract placeholder (Phase 01 M04)
│   ├── detection/       # Contract placeholder (Phase 02)
│   ├── face/            # Contract placeholder (Phase 03)
│   ├── tracking/        # Contract placeholder (Phase 04 M01)
│   ├── movement/        # Contract placeholder (Phase 04 M02)
│   ├── prediction/      # Contract placeholder (Phase 04 M03)
│   ├── analytics/       # Contract placeholder (Phase 05)
│   ├── devices/         # Contract placeholder (Phase 06 M01)
│   ├── synchronization/ # Contract placeholder (Phase 06 M02)
│   ├── storage/         # Contract placeholder (Phase 01 M05)
│   ├── communication/   # Contract placeholder (Phase 06)
│   └── utils/           # Constants, sanitization, formatting
├── styles/
│   ├── theme.css
│   ├── base.css
│   └── foundation.css
└── tests/
    └── phase01-m01.test.mjs
```

---

## Local Development & Testing

```powershell
# Serve locally over HTTP
python -m http.server 8125 --bind 127.0.0.1

# Run Phase 01 Milestone 01 verification suite
node tests/phase01-m01.test.mjs
```
