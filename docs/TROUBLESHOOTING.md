# ARCANIS — Troubleshooting Guide

### 1. Camera Standby / Permission Denied / Camera Busy
- **Permission Denied:** Click the lock/camera icon in your browser's address bar → allow Camera permission for `contz104.github.io` (or `127.0.0.1`) → press **Start Camera** again.
- **Camera Already in Use:** Close other apps/tabs using the webcam (Zoom, OBS, Discord, another browser tab) and retry.
- **HTTP vs HTTPS:** Camera access requires `https://` or `http://127.0.0.1` / `http://localhost`. It will not work over plain `http://` LAN IPs or `file://`.

### 2. AI Model Fails to Load on First Use
- MediaPipe models (`efficientdet_lite0.tflite`, `face_landmarker.task`) download once from official Google storage on first activation unless bundled locally in `./assets/models/`.
- Ensure you have internet access on the **first** model load; afterward, `arcanis-models-v1` caches the assets for offline local execution.
- If WebGL GPU initialization fails on an older device, ARCANIS automatically falls back to WASM CPU execution.

### 3. Old UI or Cached CSS Still Showing After Update
- Press **`Ctrl + Shift + R`** (Desktop hard refresh) or close and reopen the installed Android PWA.
- Since `v2-p4-fix1` / `v1.0.0-release`, `service-worker.js` uses **Network-First** for HTML/CSS/JS and auto-reloads when a new Service Worker activates.

### 4. Low FPS on Android Smartphone
- Switch **Camera Resolution** to `Low (640×360)` and **Detection Profile** to `Performance (450ms · Max 5)`.
- Run Object Detection and Face AI separately if both simultaneously strain older mobile GPUs.

### 5. Cross-Device WebRTC Connection Fails Behind Strict Firewall / Mobile Data
- GitHub Pages has no WebSocket signaling server; use the 3-step **Manual WebRTC SDP Offer/Answer** or connect your own `wss://` signaling server.
- Some symmetric carrier NATs block direct P2P WebRTC without a custom TURN server. Both devices continue working independently with local detection and offline queueing.

### 6. Print / Save as PDF Blocked or Gemini Returns HTTP 429
- **PDF Popup Blocked:** Allow popups for `contz104.github.io` (CSV and JSON exports download directly without popups).
- **Gemini HTTP 429 / CORS:** Use a server-side proxy URL in **Reports → Gemini AI Assistant**; when rate-limited or offline, ARCANIS automatically provides a local analytical fallback summary.
