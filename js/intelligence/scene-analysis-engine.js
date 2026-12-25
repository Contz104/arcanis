/**
 * ARCANIS — The Arcane Vision Engine
 * Scene Analysis Engine (Phase 02 — Milestone 04)
 *
 * Analyzes validated visual recognition results to generate structured,
 * non-fabricated environmental observations with 2D frame positions,
 * category distribution, confidence summaries, and processing metadata.
 */

import { ENVIRONMENT_STATUSES } from '../utils/constants.js';
import { sanitizeText } from './realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'SceneAnalysisEngine',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

/**
 * Compute approximate 2D region label inside the camera/image frame (strictly 2D, no depth claim).
 * @param {number} normX Normalized center X (0..1)
 * @param {number} normY Normalized center Y (0..1)
 */
export function describe2DRegion(normX, normY) {
  const horiz = normX < 0.33 ? 'Left' : normX > 0.67 ? 'Right' : 'Center';
  const vert = normY < 0.33 ? 'Upper' : normY > 0.67 ? 'Lower' : 'Middle';
  if (horiz === 'Center' && vert === 'Middle') return 'Center Frame';
  return `${vert}-${horiz}`;
}

export class SceneAnalysisEngine {
  constructor() {
    this._obsCounter = 0;
  }

  /**
   * Transform a genuine VisualRecognition / ObjectDetectionEngine result into a structured
   * Environmental Observation record. Never invents objects, depths, or unsupported semantics.
   * @param {object} recognitionResult
   * @param {{ scannerStatus?: string }} [options]
   */
  analyzeRecognitionResult(recognitionResult, options = {}) {
    if (!recognitionResult || typeof recognitionResult !== 'object') {
      throw new Error('SceneAnalysisEngine requires a valid visual recognition result.');
    }

    this._obsCounter += 1;
    const observationId = `ENV-${String(this._obsCounter).padStart(3, '0')}`;
    const timestamp = recognitionResult.timestamp || new Date().toISOString();
    const dims = recognitionResult.imageDimensions || { width: 0, height: 0 };
    const safeWidth = Math.max(1, Number(dims.width) || 1);
    const safeHeight = Math.max(1, Number(dims.height) || 1);

    const rawObjects = Array.isArray(recognitionResult.objects) ? recognitionResult.objects : [];
    const positions = rawObjects.map((obj, index) => {
      const box = obj.boundingBox || { x: 0, y: 0, width: 0, height: 0 };
      const cx = Math.max(0, Math.min(safeWidth, (Number(box.x) || 0) + (Number(box.width) || 0) / 2));
      const cy = Math.max(0, Math.min(safeHeight, (Number(box.y) || 0) + (Number(box.height) || 0) / 2));
      const normX = Number((cx / safeWidth).toFixed(3));
      const normY = Number((cy / safeHeight).toFixed(3));
      const normW = Number(Math.max(0, Math.min(1, (Number(box.width) || 0) / safeWidth)).toFixed(3));
      const normH = Number(Math.max(0, Math.min(1, (Number(box.height) || 0) / safeHeight)).toFixed(3));

      return {
        tempId: sanitizeText(obj.id || `Object #${String(index + 1).padStart(3, '0')}`, 32),
        category: sanitizeText(obj.category || 'Unknown', 48),
        confidencePct: typeof obj.confidencePct === 'number' ? obj.confidencePct : null,
        certainty: sanitizeText(obj.certainty || 'Unscored', 32),
        boundingBox: {
          x: Math.round(Number(box.x) || 0),
          y: Math.round(Number(box.y) || 0),
          width: Math.round(Number(box.width) || 0),
          height: Math.round(Number(box.height) || 0),
        },
        normalized2D: {
          centerX: normX,
          centerY: normY,
          width: normW,
          height: normH,
          region: describe2DRegion(normX, normY),
        },
      };
    });

    // Build category distribution directly from observed objects
    const catMap = new Map();
    for (const p of positions) {
      catMap.set(p.category, (catMap.get(p.category) || 0) + 1);
    }
    const totalCount = positions.length;
    const categoryDistribution = Array.from(catMap.entries())
      .map(([category, count]) => ({
        category,
        count,
        percentage: totalCount > 0 ? Math.round((count / totalCount) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

    // Confidence breakdown (honest — only scored detections contribute to average)
    const scored = positions.filter((p) => typeof p.confidencePct === 'number');
    const averageConfidencePct =
      scored.length > 0
        ? Number((scored.reduce((acc, p) => acc + p.confidencePct, 0) / scored.length).toFixed(1))
        : null;
    const lowConfidenceCount = scored.filter((p) => p.confidencePct < 50).length;

    const scannerStatus = options.scannerStatus || ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE;
    const analysisStatus = ENVIRONMENT_STATUSES.ANALYSIS_COMPLETED;
    const categoriesList = categoryDistribution.map((c) => c.category);

    const summaryText =
      totalCount > 0
        ? `${observationId}: Detected ${totalCount} object(s) across ${categoriesList.length} supported category(ies) (${categoriesList.slice(0, 5).join(', ')}). 2D image-frame positions only.`
        : `${observationId}: No supported COCO object categories detected in the observed frame.`;

    return Object.freeze({
      id: observationId,
      observationId,
      timestamp,
      inputType: sanitizeText(recognitionResult.inputType || 'unknown', 32),
      objectCount: totalCount,
      categories: categoriesList,
      categoryDistribution,
      positions,
      confidenceSummary: {
        scoredCount: scored.length,
        averageConfidencePct,
        lowConfidenceCount,
      },
      imageMetadata: {
        width: Number(dims.width) || 0,
        height: Number(dims.height) || 0,
        representation: '2D Image Frame (No Depth/3D Sensor)',
      },
      processingMetadata: {
        durationMs: Number(recognitionResult.processingDurationMs) || 0,
        modelName: sanitizeText(recognitionResult.model?.name || 'EfficientDet-Lite0 (float16)', 64),
        delegate: sanitizeText(recognitionResult.model?.delegate || 'LOCAL', 24),
        profileId: sanitizeText(recognitionResult.profileId || 'balanced', 24),
      },
      scannerStatus,
      analysisStatus,
      summary: summaryText,
    });
  }
}
