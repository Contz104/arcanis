/**
 * ARCANIS — The Arcane Vision Engine
 * Change Detection Engine (Phase 02 — Milestone 04)
 *
 * Compares successive environmental observations at configurable intervals
 * to identify category additions/removals, count changes, distribution shifts,
 * and visual metadata changes. Distinguishes uncertain low-confidence changes
 * and never interprets normal visual shifts as suspicious activity.
 */

export const MODULE_META = Object.freeze({
  name: 'ChangeDetectionEngine',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

const MAX_RECENT_CHANGES = 25;

export class ChangeDetectionEngine {
  /**
   * @param {{ comparisonIntervalMs?: number }} [options]
   */
  constructor(options = {}) {
    this.comparisonIntervalMs = Math.max(0, Number(options.comparisonIntervalMs ?? 1000));
    this._previousObservation = null;
    this._lastComparisonAt = 0;
    this._lastChangeSignature = '';
    this._changeCounter = 0;
    /** @type {Array<object>} */
    this._changes = [];
  }

  setComparisonInterval(ms) {
    const parsed = Number(ms);
    if (Number.isFinite(parsed) && parsed >= 0) {
      this.comparisonIntervalMs = parsed;
    }
  }

  /**
   * Compare a newly created observation against the prior baseline observation.
   * Returns `{ compared, changes, skippedReason }`.
   * @param {object} currentObservation
   * @param {{ force?: boolean }} [options]
   */
  compare(currentObservation, { force = false } = {}) {
    if (!currentObservation || typeof currentObservation !== 'object') {
      return { compared: false, changes: [], skippedReason: 'invalid-observation' };
    }

    const nowMs = Date.now();
    if (!this._previousObservation) {
      this._previousObservation = currentObservation;
      this._lastComparisonAt = nowMs;
      return { compared: false, changes: [], skippedReason: 'baseline-established' };
    }

    if (!force && this.comparisonIntervalMs > 0 && nowMs - this._lastComparisonAt < this.comparisonIntervalMs) {
      return { compared: false, changes: [], skippedReason: 'interval-throttled' };
    }

    const prev = this._previousObservation;
    const curr = currentObservation;
    const timestamp = curr.timestamp || new Date(nowMs).toISOString();

    const prevMap = new Map((prev.categoryDistribution || []).map((c) => [c.category, c.count]));
    const currMap = new Map((curr.categoryDistribution || []).map((c) => [c.category, c.count]));

    const detected = [];
    const lowConfCurrent = (curr.confidenceSummary?.lowConfidenceCount || 0) > 0;
    const lowConfPrev = (prev.confidenceSummary?.lowConfidenceCount || 0) > 0;
    const uncertain = lowConfCurrent || lowConfPrev;

    // 1. Newly detected object categories
    const addedCategories = [];
    for (const cat of currMap.keys()) {
      if (!prevMap.has(cat)) addedCategories.push(cat);
    }
    if (addedCategories.length > 0) {
      detected.push({
        type: 'category-added',
        summary: `New object category detected: ${addedCategories.join(', ')}.`,
        details: { addedCategories },
        uncertain: lowConfCurrent,
      });
    }

    // 2. Previously visible categories no longer detected
    const removedCategories = [];
    for (const cat of prevMap.keys()) {
      if (!currMap.has(cat)) removedCategories.push(cat);
    }
    if (removedCategories.length > 0) {
      detected.push({
        type: 'category-removed',
        summary: `Previously detected category no longer visible: ${removedCategories.join(', ')}.`,
        details: { removedCategories },
        uncertain: lowConfPrev,
      });
    }

    // 3. Total object count delta
    const countDelta = (curr.objectCount || 0) - (prev.objectCount || 0);
    if (countDelta !== 0) {
      const direction = countDelta > 0 ? 'increased' : 'decreased';
      detected.push({
        type: 'count-changed',
        summary: `Detected object count ${direction} from ${prev.objectCount} to ${curr.objectCount} (${countDelta > 0 ? `+${countDelta}` : countDelta}).`,
        details: { previousCount: prev.objectCount, currentCount: curr.objectCount, delta: countDelta },
        uncertain,
      });
    }

    // 4. Category distribution shift (same category count changed)
    const distributionShifts = [];
    for (const [cat, currCount] of currMap.entries()) {
      const prevCount = prevMap.get(cat);
      if (prevCount !== undefined && prevCount !== currCount) {
        distributionShifts.push(`${cat}: ${prevCount} → ${currCount}`);
      }
    }
    if (distributionShifts.length > 0) {
      detected.push({
        type: 'distribution-changed',
        summary: `Category distribution shifted (${distributionShifts.join(', ')}).`,
        details: { distributionShifts },
        uncertain,
      });
    }

    // 5. Visual metadata change (resolution or input source changed)
    const prevDim = `${prev.imageMetadata?.width || 0}×${prev.imageMetadata?.height || 0}`;
    const currDim = `${curr.imageMetadata?.width || 0}×${curr.imageMetadata?.height || 0}`;
    if (prevDim !== currDim || prev.inputType !== curr.inputType) {
      detected.push({
        type: 'metadata-changed',
        summary: `Visual input metadata changed (${prev.inputType} ${prevDim} → ${curr.inputType} ${currDim}).`,
        details: {
          previousInput: prev.inputType,
          currentInput: curr.inputType,
          previousDimensions: prevDim,
          currentDimensions: currDim,
        },
        uncertain: false,
      });
    }

    this._previousObservation = curr;
    this._lastComparisonAt = nowMs;

    if (detected.length === 0) {
      return { compared: true, changes: [], skippedReason: null };
    }

    // Prevent duplicate identical change events back-to-back
    const signature = `${curr.inputType}|${detected.map((d) => `${d.type}:${d.summary}`).join('|')}`;
    if (signature === this._lastChangeSignature) {
      return { compared: true, changes: [], skippedReason: 'duplicate-change' };
    }
    this._lastChangeSignature = signature;

    const finalized = detected.map((item) => {
      this._changeCounter += 1;
      return {
        id: `chg-${Date.now()}-${this._changeCounter}`,
        observationId: curr.observationId,
        previousObservationId: prev.observationId,
        timestamp,
        type: item.type,
        summary: item.summary,
        uncertain: Boolean(item.uncertain),
        certaintyNote: item.uncertain
          ? 'Includes low-confidence (<50%) detection; change may reflect model uncertainty.'
          : 'Observed from >=50% confidence detections.',
        details: item.details,
      };
    });

    this._changes = [...finalized, ...this._changes].slice(0, MAX_RECENT_CHANGES);
    return { compared: true, changes: finalized, skippedReason: null };
  }

  getRecentChanges() {
    return this._changes.slice();
  }

  reset() {
    this._previousObservation = null;
    this._lastComparisonAt = 0;
    this._lastChangeSignature = '';
    this._changes = [];
  }
}
