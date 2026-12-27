# ARCANIS — AI Models, Runtimes & Licenses

ARCANIS uses **100% free, open-source, browser-local computer vision models** as its primary engine, with zero mandatory paid APIs.

---

## 1. Primary Computer Vision Runtime
- **Library:** Google MediaPipe Tasks Vision (`@mediapipe/tasks-vision` `v0.10.14`)
- **License:** Apache License 2.0
- **Execution:** Browser-local WebAssembly (WASM) + WebGL GPU delegate with automatic CPU fallback
- **Source:** Official jsDelivr / Google MediaPipe Model Storage

---

## 2. Integrated Vision Models

### A. Object, Person & Animal Detection (Phase 02)
- **Model:** `EfficientDet-Lite0` (`float16`, `.tflite`)
- **Task:** `ObjectDetector` (`VIDEO` running mode)
- **Input:** `320×320` RGB frame
- **License:** Apache License 2.0
- **Local Override Path:** `./assets/models/efficientdet_lite0.tflite`
- **Supported Categories (80 COCO classes, grouped into 6 filters):**
  - **People (1):** `person`
  - **Animals (10):** `bird`, `cat`, `dog`, `horse`, `sheep`, `cow`, `elephant`, `bear`, `zebra`, `giraffe`
  - **Vehicles (8):** `bicycle`, `car`, `motorcycle`, `airplane`, `bus`, `train`, `truck`, `boat`
  - **Furniture (6):** `chair`, `couch`, `potted plant`, `bed`, `dining table`, `toilet`
  - **Electronics (11):** `tv`, `laptop`, `mouse`, `remote`, `keyboard`, `cell phone`, `microwave`, `oven`, `toaster`, `refrigerator`, `hair drier`
  - **Everyday Objects (44):** Remaining standard COCO classes (`bottle`, `cup`, `book`, `backpack`, `clock`, etc.)
- **Known Scope Limits:** Cannot identify animal breeds, personal identities, or objects outside COCO's 80 classes.

### B. Facial Feature & Landmark Detection (Phase 03)
- **Model:** MediaPipe `FaceLandmarker` (`face_landmarker.task`, `float16`)
- **Outputs:** Up to 4 simultaneous faces, 478 facial landmarks, and 52 ARKit-compatible blendshapes
- **License:** Apache License 2.0
- **Local Override Path:** `./assets/models/face_landmarker.task`
- **Strict Ethical Scope:** Temporary session-local `FACE-XXXX` references and observable visual cues only (never biometric identification, never emotional/medical diagnosis).

---

## 3. Offline Model Caching
- On first activation, MediaPipe probes `./assets/models/` locally first; if absent, it downloads the official model & WASM bundle over HTTPS.
- `service-worker.js` caches official MediaPipe `.tflite`, `.task`, `.wasm`, and `.mjs` assets in the dedicated Cache API store **`arcanis-models-v1`** so subsequent sessions can execute browser-local vision inference offline.

---

## 4. Custom JavaScript Tracking & Optional Gemini AI
- **Tracking, Movement & Short-Term Prediction:** 100% custom in-house JavaScript ES Modules (zero third-party tracking libraries or external APIs).
- **Optional Gemini AI Assistant:** Disabled by default; optional integration via user-configured proxy or session-only API key subject to Google's current Gemini API terms and free-tier quotas.
