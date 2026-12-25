/**
 * ARCANIS — The Arcane Vision Engine
 * Object Classification & Temporary Labeling System (Phase 02 — Milestone 02)
 *
 * Normalizes untrusted model predictions into safe, non-biometric temporary
 * object descriptors with honest uncertainty bands.
 *
 * Privacy Guarantee:
 * - Object IDs (Object #001, Object #002, ...) are strictly temporary session labels.
 * - Never performs biometric identification or personal identity recognition.
 * - Never fabricates classifications or confidence scores.
 */

export const MODULE_META = Object.freeze({
  name: 'ObjectClassifier',
  milestone: 'Phase 02 — Milestone 02',
  implemented: true,
});

/**
 * Sanitize untrusted model label text (strip HTML/control chars, normalize Title Case).
 * @param {unknown} rawLabel
 * @returns {string}
 */
export function sanitizeCategoryLabel(rawLabel) {
  if (typeof rawLabel !== 'string') return 'Unknown Object';
  const cleaned = rawLabel
    .replace(/[<>`"'\\]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

  if (!cleaned) return 'Unknown Object';

  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Derive an honest human-readable certainty label from a real model score in [0, 1].
 * @param {number | null} score
 * @returns {string}
 */
export function classifyCertainty(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'Unscored';
  if (score >= 0.75) return 'High Confidence';
  if (score >= 0.5) return 'Moderate Confidence';
  return 'Low / Uncertain';
}

export class ObjectClassifier {
  /**
   * Transform raw MediaPipe detections into normalized, labeled ARCANIS object descriptors.
   * @param {Array<object>} rawDetections
   * @param {{ width: number, height: number }} imageDimensions
   * @param {{ maxObjects?: number, timestamp?: string }} [options]
   */
  classifyDetections(rawDetections, imageDimensions, options = {}) {
    if (!Array.isArray(rawDetections) || rawDetections.length === 0) {
      return [];
    }

    const imgW = Math.max(1, Number(imageDimensions?.width) || 1);
    const imgH = Math.max(1, Number(imageDimensions?.height) || 1);
    const maxObjects = Number.isFinite(options.maxObjects) ? options.maxObjects : 10;
    const timestamp = options.timestamp || new Date().toISOString();

    const normalized = [];

    for (const det of rawDetections) {
      if (!det || typeof det !== 'object') continue;
      const rawBox = det.boundingBox;
      if (!rawBox || typeof rawBox !== 'object') continue;

      const x = Math.max(0, Math.round(Number(rawBox.originX ?? rawBox.x ?? 0)));
      const y = Math.max(0, Math.round(Number(rawBox.originY ?? rawBox.y ?? 0)));
      const w = Math.max(0, Math.round(Number(rawBox.width ?? 0)));
      const h = Math.max(0, Math.round(Number(rawBox.height ?? 0)));

      if (w <= 0 || h <= 0) continue;

      const clampedW = Math.min(w, Math.max(1, imgW - x));
      const clampedH = Math.min(h, Math.max(1, imgH - y));

      const rawCats = Array.isArray(det.categories) ? det.categories : [];
      const predictions = rawCats
        .map((c) => {
          const score = typeof c?.score === 'number' && Number.isFinite(c.score)
            ? Math.min(1, Math.max(0, Number(c.score.toFixed(4))))
            : null;
          return {
            category: sanitizeCategoryLabel(c?.categoryName || c?.displayName || c?.label),
            confidence: score,
            confidencePercent: score !== null ? Number((score * 100).toFixed(1)) : null,
            certainty: classifyCertainty(score),
          };
        })
        .sort((a, b) => (b.confidence ?? -1) - (a.confidence ?? -1));

      const primary = predictions[0] || {
        category: 'Unknown Object',
        confidence: null,
        confidencePercent: null,
        certainty: 'Unscored',
      };

      const index = normalized.length + 1;
      const tempId = `Object #${String(index).padStart(3, '0')}`;

      normalized.push({
        id: tempId,
        category: primary.category,
        displayLabel:
          primary.confidencePercent !== null
            ? `${tempId} · ${primary.category} (${primary.confidencePercent}%)`
            : `${tempId} · ${primary.category}`,
        confidence: primary.confidence,
        confidencePercent: primary.confidencePercent,
        certainty: primary.certainty,
        predictions,
        boundingBox: {
          x,
          y,
          width: clampedW,
          height: clampedH,
        },
        timestamp,
        status: 'Detected',
      });

      if (normalized.length >= maxObjects) break;
    }

    return normalized;
  }

  /**
   * Summarize unique detected categories with counts and peak confidence.
   * @param {Array<object>} objects
   */
  summarizeCategories(objects) {
    /** @type {Map<string, { category: string, count: number, maxConfidencePercent: number | null }>} */
    const map = new Map();
    for (const obj of objects) {
      const existing = map.get(obj.category);
      if (!existing) {
        map.set(obj.category, {
          category: obj.category,
          count: 1,
          maxConfidencePercent: obj.confidencePercent,
        });
      } else {
        existing.count += 1;
        if (
          obj.confidencePercent !== null &&
          (existing.maxConfidencePercent === null || obj.confidencePercent > existing.maxConfidencePercent)
        ) {
          existing.maxConfidencePercent = obj.confidencePercent;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }
}
