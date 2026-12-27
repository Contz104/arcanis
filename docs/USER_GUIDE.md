# ARCANIS — User Guide

## Desktop Intelligence Dashboard
Navigate using the left sidebar across 10 sections:

1. **Overview:** Real-time system health, camera status, unified KPIs (Objects, People, Animals, Vehicles, Faces, Tracked Objects, Moving Objects, Predictions), observable facial cue summary, movement overview, and live activity log.
2. **Live Cameras:** Dual-camera workspace displaying your local **Desktop Camera** alongside the optional **Smartphone Camera** receiver. Start/Stop camera, switch devices, adjust resolution, and launch **Start Detection**, **Start Face AI**, or opt-in **Stream to Peer**.
3. **Detection:** Load/release `EfficientDet-Lite0`, choose performance profiles (`Performance`, `Balanced`, `Quality`), adjust confidence threshold, filter by COCO category group, and customize 5 overlay HUD styles (`Standard`, `Minimal`, `Intelligence`, `Arcane HUD`, `Cyber HUD`).
4. **Facial Features:** Load/release `FaceLandmarker`, configure face confidence & max simultaneous faces (1–4), toggle 478 landmarks/outline/regions/cues, toggle individual observable cues, inspect live cue timeline, and filter/clear saved non-biometric facial metadata.
5. **Tracking & Motion:** Monitor session-local `TRK-XXXX` tracked objects, moving vs stationary counts, lost tracks, and short-term predictions. Toggle Tracking, Movement Analysis, Prediction, Movement Trails, Predicted Trajectories, Direction Arrows, Prediction Horizon (`0.5s–3.0s`), or Clear Tracking Session.
6. **Analytics:** Inspect 7 responsive Canvas 2D charts filtered by Time Range (`All`, `5m`, `15m`, `30m`, `1h`, `Current Session`, `Custom`), Session, Device, Camera Source, and Category. Hover over chart points/bars for tooltips.
7. **History:** Search by category/cue/ID, filter by date/session/device/camera/confidence, sort newest/oldest, paginate records, inspect unified session summaries, export filtered CSV/JSON, or delete sessions/all history with confirmation.
8. **Reports:** Generate analytical report previews from any session, export **CSV**, **JSON**, or **Print / Save as PDF** (with captured chart snapshots), and optionally ask the **Gemini AI Assistant** to explain aggregated stats.
9. **Devices & Sync:** Rename local device, generate clickable HTTPS QR pairing codes (5-min expiry), approve/disconnect/revoke peers, connect via Local Tab Sync / WebSocket / Manual WebRTC SDP, manage offline sync queue, and inspect the 5-layer AI architecture.
10. **Settings:** Switch Theme (`Arcane Dark` / `High Contrast`), Layout Density, Interface Mode (`Auto`, `Desktop`, `Smartphone`), Default Camera Resolution, Front Mirroring, IndexedDB storage controls, Module Registry, and Privacy disclosure.

---

## Smartphone Mobile Interface
Automatically activates on phones (or via Settings → Interface Mode → Smartphone View) with 5 touch-friendly bottom tabs:
- **Home:** System status, camera/detection/pairing status, unified analytics counts, and quick camera launch.
- **Camera:** Portrait live camera preview, `Start/Stop Camera`, `Flip Front/Rear`, `Fullscreen`, `Start/Stop Detection`, `Start/Stop Face AI`, and resolution selector.
- **Detection:** Model controls, performance profile, category filter, overlay style, facial landmark toggle, and Phase 04 Tracking/Trails/Trajectory toggles.
- **Devices:** QR code generator, pairing link input, Local Tab Sync, offline queue sync, and opt-in Smartphone Camera streaming.
- **Settings:** Theme, layout override, resolution, mirroring, PWA install button, and confirmed local data reset.
