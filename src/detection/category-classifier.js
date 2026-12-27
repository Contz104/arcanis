/**
 * ARCANIS — COCO 80-Category Taxonomy, Person/Animal Specialization & Validation
 * Phase 02 — Milestones 02 & 03
 *
 * Only advertises the genuine 80 categories supported by MediaPipe EfficientDet-Lite0
 * (COCO dataset). Maps categories cleanly into the 6 official filter groups:
 *   people | animals | vehicles | furniture | electronics | everyday
 *
 * Strictly zero biometric identity recognition and zero unsupported animal
 * species/breed claims beyond COCO's 10 animal classes.
 */

import { MODULE_STATUS } from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'person-animal-classifier',
  name: 'Person, Animal & Category Classifier',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M03',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Specializes person and COCO animal detections, applies 6 category group filters, and computes non-double-counted frame counters.',
  dependencies: ['detection-engine'],
});

export const COCO_GROUP_MAP = Object.freeze({
  // People (1)
  person: 'people',
  // Animals (10 genuine COCO animal classes)
  bird: 'animals',
  cat: 'animals',
  dog: 'animals',
  horse: 'animals',
  sheep: 'animals',
  cow: 'animals',
  elephant: 'animals',
  bear: 'animals',
  zebra: 'animals',
  giraffe: 'animals',
  // Vehicles (8)
  bicycle: 'vehicles',
  car: 'vehicles',
  motorcycle: 'vehicles',
  airplane: 'vehicles',
  bus: 'vehicles',
  train: 'vehicles',
  truck: 'vehicles',
  boat: 'vehicles',
  // Furniture (6)
  chair: 'furniture',
  couch: 'furniture',
  sofa: 'furniture',
  'potted plant': 'furniture',
  bed: 'furniture',
  'dining table': 'furniture',
  toilet: 'furniture',
  // Electronics (11)
  tv: 'electronics',
  laptop: 'electronics',
  mouse: 'electronics',
  remote: 'electronics',
  keyboard: 'electronics',
  'cell phone': 'electronics',
  microwave: 'electronics',
  oven: 'electronics',
  toaster: 'electronics',
  refrigerator: 'electronics',
  'hair drier': 'electronics',
});

export const SUPPORTED_COCO_CATEGORIES = Object.freeze([
  'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat',
  'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench',
  'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe',
  'backpack', 'umbrella', 'handbag', 'tie', 'suitcase',
  'frisbee', 'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove',
  'skateboard', 'surfboard', 'tennis racket',
  'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl',
  'banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake',
  'chair', 'couch', 'potted plant', 'bed', 'dining table', 'toilet',
  'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone',
  'microwave', 'oven', 'toaster', 'sink', 'refrigerator',
  'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush',
]);

export function resolveCategoryGroup(categoryName) {
  const key = String(categoryName || '').trim().toLowerCase();
  return COCO_GROUP_MAP[key] || 'everyday';
}

export function formatCategoryLabel(categoryName) {
  const clean = sanitizeText(categoryName || 'object', 40).toLowerCase();
  return clean.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalize & validate raw MediaPipe ObjectDetector detections into canonical
 * ARCANIS detection objects with [0..1] normalized bounding boxes.
 * Prevents duplicate detections within the exact same frame.
 */
export function normalizeFrameDetections(
  rawDetections,
  {
    frameWidth,
    frameHeight,
    sessionId,
    deviceId,
    cameraSource,
    modelId,
    timestamp,
    confidenceThreshold = 0.35,
    maxDetections = 8,
    categoryFilter = 'all',
    nextObservationId = null,
  }
) {
  if (!Array.isArray(rawDetections) || frameWidth <= 0 || frameHeight <= 0) {
    return [];
  }

  const seenFingerprints = new Set();
  const normalized = [];

  for (const det of rawDetections) {
    if (!det || !det.boundingBox) continue;
    const topCat = Array.isArray(det.categories) && det.categories.length > 0 ? det.categories[0] : null;
    if (!topCat) continue;

    const score = Number(topCat.score);
    if (!Number.isFinite(score) || score < confidenceThreshold) continue;

    const rawName = sanitizeText(topCat.categoryName || topCat.displayName || '', 40).toLowerCase();
    if (!rawName) continue;

    const group = resolveCategoryGroup(rawName);
    if (categoryFilter !== 'all' && group !== categoryFilter) continue;

    const b = det.boundingBox;
    const x = Math.max(0, Math.min(1, Number(b.originX || 0) / frameWidth));
    const y = Math.max(0, Math.min(1, Number(b.originY || 0) / frameHeight));
    const w = Math.max(0, Math.min(1 - x, Number(b.width || 0) / frameWidth));
    const h = Math.max(0, Math.min(1 - y, Number(b.height || 0) / frameHeight));
    if (w <= 0.005 || h <= 0.005) continue;

    // Deduplicate identical category + nearly identical box in the same frame
    const fp = `${rawName}:${Math.round(x * 40)}:${Math.round(y * 40)}:${Math.round(w * 40)}:${Math.round(h * 40)}`;
    if (seenFingerprints.has(fp)) continue;
    seenFingerprints.add(fp);

    const obsId = typeof nextObservationId === 'function' ? nextObservationId(group) : `OBS-${normalized.length + 1}`;
    normalized.push({
      detectionId: obsId,
      sessionId,
      deviceId,
      cameraSource,
      category: rawName,
      displayLabel: formatCategoryLabel(rawName),
      group,
      isPerson: group === 'people',
      isAnimal: group === 'animals',
      confidence: Number(Math.max(0, Math.min(1, score)).toFixed(4)),
      boundingBox: {
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        width: Number(w.toFixed(4)),
        height: Number(h.toFixed(4)),
      },
      pixelBox: {
        x: Math.round(Number(b.originX || 0)),
        y: Math.round(Number(b.originY || 0)),
        width: Math.round(Number(b.width || 0)),
        height: Math.round(Number(b.height || 0)),
      },
      timestamp,
      modelId,
      state: 'Detected',
    });

    if (normalized.length >= maxDetections) break;
  }

  return normalized;
}

/**
 * Compute accurate, non-double-counted category counters for a single frame.
 */
export function computeFrameCounters(detections) {
  const counters = {
    people: 0,
    animals: 0,
    vehicles: 0,
    furniture: 0,
    electronics: 0,
    everyday: 0,
    totalActive: 0,
  };
  for (const d of detections || []) {
    counters.totalActive += 1;
    if (d.group in counters) counters[d.group] += 1;
    else counters.everyday += 1;
  }
  return counters;
}
