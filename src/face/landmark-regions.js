/**
 * ARCANIS — MediaPipe 478 Facial Landmark Region Map & Geometry Helpers
 * Phase 03 — Milestone 02
 *
 * Maps canonical MediaPipe FaceMesh indices to anatomical regions:
 * - Face Outline (Oval)
 * - Left & Right Eyes
 * - Left & Right Eyebrows
 * - Nose Bridge & Tip
 * - Outer & Inner Mouth / Lips
 *
 * Strictly non-biometric geometric utilities; raw landmarks are kept in
 * transient frame memory only and never persisted by default.
 */

import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'facial-landmarks',
  name: 'Facial Landmark Detection & Regions',
  domain: 'face',
  phase: 'Phase 03',
  milestone: 'P03-M02',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Extracts eye, eyebrow, nose, mouth/lip, and face outline regions from MediaPipe 478 landmarks.',
  dependencies: ['face-detection'],
});

export const LANDMARK_REGIONS = Object.freeze({
  FACE_OUTLINE: Object.freeze([
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  ]),
  LEFT_EYE: Object.freeze([33, 160, 158, 133, 153, 144]),
  RIGHT_EYE: Object.freeze([362, 385, 387, 263, 373, 380]),
  LEFT_EYEBROW: Object.freeze([70, 63, 105, 66, 107]),
  RIGHT_EYEBROW: Object.freeze([300, 293, 334, 296, 336]),
  NOSE: Object.freeze([168, 6, 197, 195, 5, 4, 1, 19, 94, 2]),
  MOUTH_OUTER: Object.freeze([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]),
  MOUTH_INNER: Object.freeze([78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]),
});

/**
 * Compute a tight normalized [0..1] bounding box from a set of facial landmarks.
 */
export function computeBoundingBoxFromLandmarks(landmarks, indices = null, padding = 0.015) {
  if (!Array.isArray(landmarks) || landmarks.length === 0) return null;

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let validCount = 0;

  const list = Array.isArray(indices)
    ? indices.map((i) => landmarks[i]).filter(Boolean)
    : landmarks;

  for (const pt of list) {
    const x = Number(pt?.x);
    const y = Number(pt?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    validCount += 1;
  }

  if (validCount < 3) return null;

  const x = Math.max(0, minX - padding);
  const y = Math.max(0, minY - padding);
  const x2 = Math.min(1, maxX + padding);
  const y2 = Math.min(1, maxY + padding);
  const width = Math.max(0, x2 - x);
  const height = Math.max(0, y2 - y);

  if (width <= 0.01 || height <= 0.01) return null;

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
  };
}

/**
 * Extract structured anatomical regions + approximate eye/mouth indicator boxes.
 */
export function extractFacialRegions(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 20) return null;
  const pick = (idxs) => idxs.map((i) => landmarks[i]).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));

  const faceOutline = pick(LANDMARK_REGIONS.FACE_OUTLINE);
  const leftEye = pick(LANDMARK_REGIONS.LEFT_EYE);
  const rightEye = pick(LANDMARK_REGIONS.RIGHT_EYE);
  const leftEyebrow = pick(LANDMARK_REGIONS.LEFT_EYEBROW);
  const rightEyebrow = pick(LANDMARK_REGIONS.RIGHT_EYEBROW);
  const nose = pick(LANDMARK_REGIONS.NOSE);
  const mouthOuter = pick(LANDMARK_REGIONS.MOUTH_OUTER);
  const mouthInner = pick(LANDMARK_REGIONS.MOUTH_INNER);

  return {
    landmarkCount: landmarks.length,
    faceOutline,
    leftEye,
    rightEye,
    leftEyebrow,
    rightEyebrow,
    nose,
    mouthOuter,
    mouthInner,
    boxes: {
      leftEye: computeBoundingBoxFromLandmarks(landmarks, LANDMARK_REGIONS.LEFT_EYE, 0.008),
      rightEye: computeBoundingBoxFromLandmarks(landmarks, LANDMARK_REGIONS.RIGHT_EYE, 0.008),
      mouth: computeBoundingBoxFromLandmarks(landmarks, LANDMARK_REGIONS.MOUTH_OUTER, 0.008),
    },
  };
}

export function dist2D(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(Number(a.x) - Number(b.x), Number(a.y) - Number(b.y));
}
