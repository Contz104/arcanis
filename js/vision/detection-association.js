/**
 * ARCANIS — The Arcane Vision Engine
 * Detection Association Engine (Phase 03 — Milestone 03)
 *
 * Deterministic, explainable one-to-one association between new object
 * detections and active temporary tracking records using:
 * - Intersection over Union (IoU)
 * - Normalized bounding-box center proximity
 * - Exact object category consistency
 * - Confidence gate for reliable reacquisition of missing records
 *
 * LIMITATION: Simple image-space bounding-box association is approximate and
 * does not guarantee perfect tracking across heavy occlusions or rapid motion.
 */

import { TRACKING_STATUSES } from '../utils/constants.js';
import { computeBoxCenter } from './tracking-id-manager.js';

export const MODULE_META = Object.freeze({
  name: 'DetectionAssociationEngine',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

/**
 * Compute standard 2D Intersection over Union (IoU) in [0, 1].
 * @param {{ x: number, y: number, width: number, height: number }} a
 * @param {{ x: number, y: number, width: number, height: number }} b
 */
export function computeIoU(a, b) {
  if (!a || !b || !(a.width > 0) || !(a.height > 0) || !(b.width > 0) || !(b.height > 0)) {
    return 0;
  }
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);

  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const unionArea = a.width * a.height + b.width * b.height - interArea;
  return unionArea > 0 ? Number((interArea / unionArea).toFixed(4)) : 0;
}

/**
 * Compute combined association score [0, 1] using 70% IoU + 30% normalized center proximity.
 */
export function computeAssociationScore(trackRecord, detection, frameDiag) {
  if (!trackRecord || !detection || !detection.boundingBox) return { score: 0, iou: 0, proximity: 0 };

  // Strict category consistency prevents cross-category mis-association
  if (String(trackRecord.category).toLowerCase() !== String(detection.category).toLowerCase()) {
    return { score: 0, iou: 0, proximity: 0 };
  }

  const iou = computeIoU(trackRecord.currentBox, detection.boundingBox);
  const cA = computeBoxCenter(trackRecord.currentBox);
  const cB = computeBoxCenter(detection.boundingBox);
  const dist = Math.sqrt((cA.x - cB.x) ** 2 + (cA.y - cB.y) ** 2);

  // Normalize center distance relative to object size / frame diagonal so large & small objects behave consistently
  const refSize = Math.max(
    60,
    Math.hypot(trackRecord.currentBox.width, trackRecord.currentBox.height),
    Math.hypot(detection.boundingBox.width, detection.boundingBox.height),
    (frameDiag || 800) * 0.22
  );
  const proximity = Math.max(0, 1 - dist / refSize);

  const score = Number((iou * 0.7 + proximity * 0.3).toFixed(4));
  return { score, iou, proximity: Number(proximity.toFixed(4)) };
}

export class DetectionAssociationEngine {
  /**
   * Perform deterministic one-to-one greedy maximum-score bipartite matching
   * so one detection can NEVER be assigned to multiple tracking records.
   * @param {Array<object>} activeTracks
   * @param {Array<object>} detections
   * @param {{ threshold?: number, imageDims?: { width: number, height: number } }} [options]
   */
  associate(activeTracks, detections, { threshold = 0.25, imageDims = { width: 640, height: 480 } } = {}) {
    const safeTracks = Array.isArray(activeTracks) ? activeTracks : [];
    const safeDetections = Array.isArray(detections)
      ? detections.filter(
          (d) =>
            d &&
            d.boundingBox &&
            Number(d.boundingBox.width) > 0 &&
            Number(d.boundingBox.height) > 0
        )
      : [];

    if (safeTracks.length === 0 || safeDetections.length === 0) {
      return {
        matchedPairs: [],
        unmatchedDetections: safeDetections,
        unmatchedTracks: safeTracks,
      };
    }

    const frameDiag = Math.hypot(imageDims?.width || 640, imageDims?.height || 480);
    const minScore = Math.max(0.05, Math.min(0.95, Number(threshold) || 0.25));

    // Score all candidate pairs
    const candidates = [];
    for (let tIdx = 0; tIdx < safeTracks.length; tIdx += 1) {
      const track = safeTracks[tIdx];
      const isMissing = track.status === TRACKING_STATUSES.MISSING;

      for (let dIdx = 0; dIdx < safeDetections.length; dIdx += 1) {
        const det = safeDetections[dIdx];
        const { score, iou, proximity } = computeAssociationScore(track, det, frameDiag);

        // Require higher reliability to reacquire a temporarily missing low-confidence detection
        const lowConf = typeof det.confidencePct === 'number' && det.confidencePct < 35;
        const effectiveThreshold = isMissing && lowConf ? Math.min(0.85, minScore + 0.15) : minScore;

        if (score >= effectiveThreshold) {
          candidates.push({ tIdx, dIdx, track, detection: det, score, iou, proximity });
        }
      }
    }

    // Sort highest score first (tie-break by higher IoU, then older established track)
    candidates.sort(
      (a, b) =>
        b.score - a.score ||
        b.iou - a.iou ||
        b.track.updateCount - a.track.updateCount
    );

    const usedTracks = new Set();
    const usedDetections = new Set();
    const matchedPairs = [];

    for (const cand of candidates) {
      if (usedTracks.has(cand.tIdx) || usedDetections.has(cand.dIdx)) continue;
      usedTracks.add(cand.tIdx);
      usedDetections.add(cand.dIdx);
      matchedPairs.push({
        track: cand.track,
        detection: cand.detection,
        score: cand.score,
        iou: cand.iou,
        proximity: cand.proximity,
      });
    }

    const unmatchedTracks = safeTracks.filter((_, idx) => !usedTracks.has(idx));
    const unmatchedDetections = safeDetections.filter((_, idx) => !usedDetections.has(idx));

    return { matchedPairs, unmatchedDetections, unmatchedTracks };
  }
}
