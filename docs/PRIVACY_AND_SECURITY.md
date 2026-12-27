# ARCANIS — Privacy & Security Specification

## Core Privacy Guarantees
1. **Explicit Camera Consent:** Cameras never start automatically on load; permission is requested only after explicit user action, with a persistent visible `● LIVE` indicator and immediate **Stop Camera** button.
2. **Zero Automatic Recording or Frame Uploads:** ARCANIS never records video streams or uploads raw camera frames to external servers.
3. **Strictly Non-Biometric:**
   - Temporary object IDs (`TRK-XXXX`) and face IDs (`FACE-XXXX`) exist strictly within a single local camera session.
   - No facial recognition, no biometric templates/embeddings, and no cross-camera person identity matching exist anywhere in the codebase.
4. **Observable Facial Cues Only:** Facial cues reflect observable visual shapes (`Smile-like Expression Detected`, `Mouth Open/Closed`, `Eyes Open/Closed`, `Eyebrow Raised`, `Facial Movement Detected`) — never emotional, psychological, or medical diagnoses.
5. **Short-Term Image-Space Predictions Only:** Trajectory estimates represent short-term image-coordinate trends with explicit uncertainty halos — never human intent or destinations.
6. **Minimal Local Persistence:** IndexedDB stores only session summaries and compact metadata (timestamps, categories, confidence scores, bounded coordinates, cue labels). Raw video frames, face crops, and 478 landmark arrays are **never** written to IndexedDB.
7. **Transparent Optional AI:** Gemini AI is disabled by default and receives only aggregated anonymized statistics when explicitly enabled.

---

## Security Controls Verified in `v1.0.0`
- **Zero Hardcoded Secrets:** Automated scan verifies zero API keys or permanent credentials exist in `src/` or repository files.
- **Zero Unsafe DOM Injection:** All UI rendering uses safe `textContent` and `document.createElement` (zero `innerHTML`, zero `eval`, zero `new Function`).
- **Payload Validation:** `validateSafePayload()` and `sanitizeSyncMetadata()` block script injection and strip forbidden fields (`imageData`, `rawFrame`, `videoBlob`, `landmarks`, `faceEmbedding`, `apiKey`) before storage or peer sync.
- **Temporary Expiring QR Pairing:** 96-bit `crypto.getRandomValues` tokens expire after 5 minutes, require explicit confirmation, and reject replays once revoked.
- **Confirmed Destructive Actions:** Clearing stores, deleting sessions, clearing history, clearing sync queues, and revoking peers all require explicit confirmation via `ModalDialog`.
