/**
 * ARCANIS — Observable Expression Cue Detection Engine (Phase 03 — Milestone 03)
 *
 * Analyzes MediaPipe FaceLandmarker blendshapes (when available) and defensible
 * landmark geometric ratios (EAR, MAR, smile lift, brow-eye height, frame movement).
 *
 * STRICT ETHICAL & PRIVACY RULE:
 * Reports OBSERVABLE FACIAL CHARACTERISTICS ONLY (e.g., "Smile-like Expression Detected",
 * "Mouth Open", "Eyes Closed", "Eyebrow Raised", "Facial Movement Detected").
 * NEVER outputs emotional, psychological, honesty, personality, or medical claims.
 */

import { MODULE_STATUS } from '../utils/constants.js';
import { dist2D } from './landmark-regions.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'expression-cues',
  name: 'Observable Expression Cue Engine',
  domain: 'face',
  phase: 'Phase 03',
  milestone: 'P03-M03',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Detects observable facial movement cues from blendshapes and landmark geometry without emotional diagnosis.',
  dependencies: ['facial-landmarks'],
});

function indexBlendshapes(blendshapeCategories) {
  const map = new Map();
  if (!Array.isArray(blendshapeCategories)) return map;
  for (const item of blendshapeCategories) {
    if (item && typeof item.categoryName === 'string' && Number.isFinite(Number(item.score))) {
      map.set(item.categoryName, Number(item.score));
    }
  }
  return map;
}

function computeEyeAspectRatio(landmarks, [p1, p2, p3, p4, p5, p6]) {
  const a = landmarks[p1];
  const b = landmarks[p2];
  const c = landmarks[p3];
  const d = landmarks[p4];
  const e = landmarks[p5];
  const f = landmarks[p6];
  if (!a || !b || !c || !d || !e || !f) return null;
  const horiz = dist2D(a, d);
  if (horiz <= 0.0001) return null;
  return (dist2D(b, f) + dist2D(c, e)) / (2 * horiz);
}

function reliabilityFor(score, isPartialFace) {
  if (isPartialFace || score < 0.45) return 'Uncertain / Low Confidence';
  if (score < 0.7) return 'Moderate Confidence';
  return 'High Confidence';
}

/**
 * Derive observable facial expression cues from actual landmarks and/or blendshapes.
 * Never invents cues when landmarks are missing.
 *
 * @param {{
 *   landmarks: Array<{ x: number, y: number, z?: number }>,
 *   blendshapes?: Array<{ categoryName: string, score: number }> | null,
 *   faceBox: { x: number, y: number, width: number, height: number },
 *   previousCenter?: { x: number, y: number } | null,
 *   enabledCues?: { smile?: boolean, mouthState?: boolean, eyeState?: boolean, eyebrowRaised?: boolean, facialMovement?: boolean },
 * }} input
 */
export function analyzeObservableCues({
  landmarks,
  blendshapes = null,
  faceBox,
  previousCenter = null,
  enabledCues = {},
}) {
  if (!Array.isArray(landmarks) || landmarks.length < 30 || !faceBox) {
    return { cues: [], center: null, partialFace: true };
  }

  // Detect partially cropped/edge faces so confidence is downgraded honestly
  const partialFace =
    faceBox.x <= 0.015 ||
    faceBox.y <= 0.015 ||
    faceBox.x + faceBox.width >= 0.985 ||
    faceBox.y + faceBox.height >= 0.985 ||
    faceBox.width < 0.08;

  const bs = indexBlendshapes(blendshapes);
  const cues = [];
  const allow = {
    smile: enabledCues.smile !== false,
    mouthState: enabledCues.mouthState !== false,
    eyeState: enabledCues.eyeState !== false,
    eyebrowRaised: enabledCues.eyebrowRaised !== false,
    facialMovement: enabledCues.facialMovement !== false,
  };

  // 1. Smile-like Mouth Shape (blendshape mouthSmileLeft/Right OR mouth width/corner lift ratio)
  if (allow.smile) {
    let smileScore = null;
    if (bs.has('mouthSmileLeft') || bs.has('mouthSmileRight')) {
      smileScore = ((bs.get('mouthSmileLeft') || 0) + (bs.get('mouthSmileRight') || 0)) / 2;
    } else if (landmarks[61] && landmarks[291] && landmarks[13] && landmarks[14]) {
      const mouthW = dist2D(landmarks[61], landmarks[291]);
      const ratio = mouthW / Math.max(0.01, faceBox.width);
      const cornersY = (landmarks[61].y + landmarks[291].y) / 2;
      const centerY = (landmarks[13].y + landmarks[14].y) / 2;
      const lift = (centerY - cornersY) / Math.max(0.01, faceBox.height);
      smileScore = Math.max(0, Math.min(1, (ratio - 0.34) * 3.5 + lift * 8));
    }

    if (smileScore !== null && smileScore >= 0.42) {
      cues.push({
        id: 'smile',
        label: 'Smile-like Expression Detected',
        score: Number(smileScore.toFixed(2)),
        reliability: reliabilityFor(smileScore, partialFace),
        method: bs.size > 0 ? 'Blendshapes' : 'Landmark Geometry',
      });
    }
  }

  // 2. Mouth Open / Mouth Closed (blendshape jawOpen OR inner lip MAR)
  if (allow.mouthState) {
    let openScore = null;
    if (bs.has('jawOpen')) {
      openScore = bs.get('jawOpen');
    } else if (landmarks[13] && landmarks[14] && landmarks[78] && landmarks[308]) {
      const mar = dist2D(landmarks[13], landmarks[14]) / Math.max(0.001, dist2D(landmarks[78], landmarks[308]));
      openScore = Math.max(0, Math.min(1, mar * 2.2));
    }

    if (openScore !== null) {
      const isOpen = openScore >= 0.28;
      const conf = isOpen ? openScore : 1 - openScore;
      cues.push({
        id: 'mouthState',
        label: isOpen ? 'Mouth Open' : 'Mouth Closed',
        score: Number(conf.toFixed(2)),
        reliability: reliabilityFor(conf, partialFace),
        method: bs.size > 0 ? 'Blendshapes' : 'Landmark MAR',
      });
    }
  }

  // 3. Eyes Open / Eyes Closed (blendshape eyeBlinkLeft/Right OR geometric EAR)
  if (allow.eyeState) {
    let blinkScore = null;
    if (bs.has('eyeBlinkLeft') || bs.has('eyeBlinkRight')) {
      blinkScore = ((bs.get('eyeBlinkLeft') || 0) + (bs.get('eyeBlinkRight') || 0)) / 2;
    } else {
      const leftEar = computeEyeAspectRatio(landmarks, [33, 160, 158, 133, 153, 144]);
      const rightEar = computeEyeAspectRatio(landmarks, [362, 385, 387, 263, 373, 380]);
      if (leftEar !== null && rightEar !== null) {
        const ear = (leftEar + rightEar) / 2;
        blinkScore = ear < 0.2 ? Math.min(1, (0.24 - ear) * 5) : Math.max(0, 0.25 - ear);
      }
    }

    if (blinkScore !== null) {
      const eyesClosed = blinkScore >= 0.48;
      const conf = eyesClosed ? blinkScore : 1 - blinkScore;
      cues.push({
        id: 'eyeState',
        label: eyesClosed ? 'Eyes Closed' : 'Eyes Open',
        score: Number(conf.toFixed(2)),
        reliability: reliabilityFor(conf, partialFace),
        method: bs.size > 0 ? 'Blendshapes' : 'Landmark EAR',
      });
    }
  }

  // 4. Eyebrow Raised (blendshapes browInnerUp/OuterUp OR brow-to-eye vertical ratio)
  if (allow.eyebrowRaised) {
    let browScore = null;
    if (bs.has('browInnerUp') || bs.has('browOuterUpLeft') || bs.has('browOuterUpRight')) {
      browScore = Math.max(
        bs.get('browInnerUp') || 0,
        ((bs.get('browOuterUpLeft') || 0) + (bs.get('browOuterUpRight') || 0)) / 2
      );
    } else if (landmarks[105] && landmarks[159] && landmarks[334] && landmarks[386]) {
      const leftGap = Math.max(0, landmarks[159].y - landmarks[105].y) / Math.max(0.01, faceBox.height);
      const rightGap = Math.max(0, landmarks[386].y - landmarks[334].y) / Math.max(0.01, faceBox.height);
      const avgGap = (leftGap + rightGap) / 2;
      browScore = Math.max(0, Math.min(1, (avgGap - 0.11) * 10));
    }

    if (browScore !== null && browScore >= 0.45) {
      cues.push({
        id: 'eyebrowRaised',
        label: 'Eyebrow Raised',
        score: Number(browScore.toFixed(2)),
        reliability: reliabilityFor(browScore, partialFace),
        method: bs.size > 0 ? 'Blendshapes' : 'Landmark Geometry',
      });
    }
  }

  // 5. General Facial Movement Changes (nose tip or face center displacement)
  const center = landmarks[1]
    ? { x: Number(landmarks[1].x.toFixed(4)), y: Number(landmarks[1].y.toFixed(4)) }
    : { x: Number((faceBox.x + faceBox.width / 2).toFixed(4)), y: Number((faceBox.y + faceBox.height / 2).toFixed(4)) };

  if (allow.facialMovement && previousCenter) {
    const delta = Math.hypot(center.x - previousCenter.x, center.y - previousCenter.y);
    if (delta >= 0.018) {
      const moveScore = Math.min(1, delta * 15);
      cues.push({
        id: 'facialMovement',
        label: 'Facial Movement Detected',
        score: Number(moveScore.toFixed(2)),
        reliability: reliabilityFor(moveScore, partialFace),
        method: 'Frame Displacement',
      });
    }
  }

  return { cues, center, partialFace };
}
