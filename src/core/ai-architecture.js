/**
 * ARCANIS — Complete 5-Layer AI Technology Architecture Registry
 * Phase 06 — Milestone 04 (Sections B & C)
 *
 * Documents and audits the standardized ARCANIS technology stack:
 * 1. Camera Layer — Desktop & Smartphone WebRTC MediaDevices
 * 2. Local Computer Vision Layer — MediaPipe Tasks Vision (Primary, Apache 2.0, Offline-Cacheable)
 * 3. Tracking & Analysis Layer — Custom JavaScript (IoU Tracking, Movement, Short-Term Trajectory)
 * 4. Intelligence Layer — Analytics Engine, Canvas Charts, Reports & Optional Gemini Assistant
 * 5. Synchronization Layer — Device Registry, QR Pairing, WebRTC/WS Sync & Offline Queue
 */

import { DETECTION_MODEL_INFO, FACE_MODEL_INFO, MODULE_STATUS } from '../utils/constants.js';

export const AI_ARCHITECTURE_LAYERS = Object.freeze([
  Object.freeze({
    layer: 1,
    name: 'Camera Layer',
    primaryTech: 'WebRTC MediaDevices API (getUserMedia)',
    scope: 'Independent Desktop webcam & Smartphone front/rear camera management.',
    externalApiRequired: false,
  }),
  Object.freeze({
    layer: 2,
    name: 'Local Computer Vision Layer',
    primaryTech: 'MediaPipe Tasks Vision v0.10.14 (WASM / WebGL GPU + CPU Fallback)',
    models: Object.freeze([
      Object.freeze({
        id: DETECTION_MODEL_INFO.id,
        name: DETECTION_MODEL_INFO.name,
        task: 'Object, Person & Animal Detection (80 COCO categories)',
        license: DETECTION_MODEL_INFO.license,
        status: 'Retained & Standardized (Phase 02)',
        offlineCacheable: true,
      }),
      Object.freeze({
        id: FACE_MODEL_INFO.id,
        name: FACE_MODEL_INFO.name,
        task: 'Face Detection, 478 Landmarks & 52 Blendshapes (Non-Biometric)',
        license: FACE_MODEL_INFO.license,
        status: 'Retained & Standardized (Phase 03)',
        offlineCacheable: true,
      }),
    ]),
    scope: 'Browser-local inference; model assets cached in Cache API after first load.',
    externalApiRequired: false,
  }),
  Object.freeze({
    layer: 3,
    name: 'Tracking & Analysis Layer',
    primaryTech: 'Custom JavaScript ES Modules (Zero External AI Dependencies)',
    scope: 'Session-local IoU/proximity tracking, image-space movement analysis, and short-term trajectory prediction.',
    externalApiRequired: false,
  }),
  Object.freeze({
    layer: 4,
    name: 'Intelligence Layer',
    primaryTech: 'Custom Analytics Engine + Canvas 2D Charts + Optional Gemini AI Assistant',
    scope: 'Real-data analytics, IndexedDB history, CSV/JSON/Print-PDF reports, and optional Gemini natural-language explanations.',
    externalApiRequired: false,
  }),
  Object.freeze({
    layer: 5,
    name: 'Synchronization Layer',
    primaryTech: 'ISO-18004 QR Pairing + WebRTC DataChannel / Optional WS Signaling + IndexedDB Queue',
    scope: 'Metadata-first peer synchronization, optional opt-in live camera streaming, and offline queue recovery.',
    externalApiRequired: false,
  }),
]);

export const STANDARDIZATION_CONTRACT = Object.freeze({
  id: 'ai-architecture-registry',
  name: 'Standardized AI Technology Architecture',
  domain: 'core',
  phase: 'Phase 06',
  milestone: 'P06-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Audits and standardizes MediaPipe CV, Custom JS Tracking, Optional Gemini Assistant, and 5-layer architecture.',
  dependencies: ['ai-model-manager', 'face-detection', 'tracking-engine', 'analytics-engine'],
});
