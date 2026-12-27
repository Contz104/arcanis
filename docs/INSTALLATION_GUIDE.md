# ARCANIS — Installation & Deployment Guide

## Requirements
- **Desktop Browser:** Modern Google Chrome or Microsoft Edge (Windows 10/11, macOS, Linux).
- **Smartphone Browser:** Modern Chrome on Android (HTTPS required for camera & PWA install).
- **Secure Context:** Camera APIs (`getUserMedia`), Service Workers, and WebRTC require **HTTPS** or **`http://127.0.0.1` / `http://localhost`**. Opening `index.html` via `file://` is not supported.

---

## 1. Using the Live Deployment (GitHub Pages)
1. Open **https://contz104.github.io/arcanis/** in Chrome/Edge (Desktop) or Android Chrome.
2. To install as a standalone **Progressive Web App (PWA)**:
   - **Desktop:** Click the **Install App** button in the ARCANIS top bar or Chrome's address bar install icon.
   - **Android:** Tap Chrome menu (`⋮`) → **Install app** / **Add to Home screen**.

---

## 2. Running Locally for Development
```powershell
git clone https://github.com/Contz104/arcanis.git
cd arcanis
python -m http.server 8128 --bind 127.0.0.1
```
Open `http://127.0.0.1:8128/` in your browser.

### Optional: Bundling MediaPipe Models for Zero-Internet First Load
Download official Apache 2.0 models into `./assets/models/`:
- `./assets/models/efficientdet_lite0.tflite`
- `./assets/models/face_landmarker.task`

ARCANIS automatically checks `./assets/models/` before falling back to official MediaPipe CDN URLs.

---

## 3. Deploying to GitHub Pages (Static HTTPS)
ARCANIS includes `.github/workflows/static.yml` for automated deployment on every push to `main`:
1. In GitHub repository **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Push to `main`; the workflow deploys the static site to `https://<username>.github.io/<repo>/`.

### Important Static Hosting Note
GitHub Pages hosts static HTTPS files only and does **not** run a backend WebSocket server or server-side Gemini proxy.
- Local cameras, MediaPipe object/face detection, tracking, analytics, IndexedDB history, exports, QR generation, same-browser tab sync, and serverless manual WebRTC SDP all work directly on GitHub Pages.
- Automatic cross-device signaling or server-side Gemini proxying requires your own optional WebSocket server or HTTPS proxy (configured directly inside the ARCANIS UI).
