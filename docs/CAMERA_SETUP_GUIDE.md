# ARCANIS — Camera Setup Guide

## Explicit Permission Model
- ARCANIS **never** opens your camera automatically on page load.
- Pressing **Start Camera** requests browser `getUserMedia` permission.
- While active, a red **● LIVE** indicator and **● CAMERA LIVE** topbar LED remain visible alongside an immediate **Stop Camera** button.

## Resolution & Performance Profiles
| Profile | Resolution | Target FPS | Recommended Device |
| :--- | :--- | :--- | :--- |
| **Low** | `640×360` | 15 FPS | Entry-level Android smartphones / battery saving |
| **Balanced** *(Default)* | `960×540` | 24 FPS | Mid-range smartphones & standard laptops |
| **High** | `1280×720` | 30 FPS | Desktop webcams with WebGL GPU acceleration |

> Note: Actual stream resolution depends on physical webcam/phone sensor capabilities; unsupported constraints fall back safely to browser defaults.

## Front/Rear Switching & Mirroring
- On smartphones (or multi-camera laptops), press **Flip Front / Rear** or **Switch Camera** to release the active `MediaStream` cleanly and open the opposite lens.
- **Mirror front-facing camera preview** (enabled by default in Settings) horizontally mirrors front-camera video AND automatically mirrors all Canvas 2D object boxes, 478 facial landmarks, trails, and trajectory vectors so overlays stay pixel-aligned.

## Background Tab Protection
When you minimize or switch away from the ARCANIS tab, active AI inference loops automatically pause to protect battery and CPU/GPU, and resume cleanly when you return (if the camera is still active).
