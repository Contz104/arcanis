/**
 * ARCANIS — The Arcane Vision Engine
 * Information Priority Assessment Engine (Phase 02 — Milestone 05)
 *
 * Assigns transparent, configurable priority tiers (Critical System Information,
 * High Priority, Normal Priority, Low Priority, Informational) using system error
 * severity, processing failures, data freshness, missing data, repeated anomalies,
 * and optional user-defined module importance. Never classifies real people as threats.
 */

import { DEFAULT_TACTICAL_CONFIG, PRIORITY_LEVELS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'InformationPriorityEngine',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

const PRIORITY_RANKS = Object.freeze({
  [PRIORITY_LEVELS.CRITICAL]: 5,
  [PRIORITY_LEVELS.HIGH]: 4,
  [PRIORITY_LEVELS.NORMAL]: 3,
  [PRIORITY_LEVELS.LOW]: 2,
  [PRIORITY_LEVELS.INFORMATIONAL]: 1,
});

export class InformationPriorityEngine {
  /**
   * @param {{ rules?: Partial<typeof DEFAULT_TACTICAL_CONFIG.priorityRules> }} [options]
   */
  constructor(options = {}) {
    this._rules = {
      ...DEFAULT_TACTICAL_CONFIG.priorityRules,
      ...(options.rules || {}),
    };
  }

  updateRules(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getRules();
    if (typeof patch.elevateErrors === 'boolean') this._rules.elevateErrors = patch.elevateErrors;
    if (typeof patch.elevateRepeatedAnomalies === 'boolean') {
      this._rules.elevateRepeatedAnomalies = patch.elevateRepeatedAnomalies;
    }
    if (typeof patch.flagMissingSources === 'boolean') {
      this._rules.flagMissingSources = patch.flagMissingSources;
    }
    if (typeof patch.penalizeStaleMinutes === 'number' && Number.isFinite(patch.penalizeStaleMinutes)) {
      this._rules.penalizeStaleMinutes = Math.max(1, Math.min(240, Math.round(patch.penalizeStaleMinutes)));
    }
    if (['none', 'vision', 'analysis', 'environment'].includes(patch.userImportanceBoost)) {
      this._rules.userImportanceBoost = patch.userImportanceBoost;
    }
    return this.getRules();
  }

  getRules() {
    return { ...this._rules };
  }

  /**
   * Assess a single normalized intelligence item and explain every rule factor.
   * @param {{
   *   id: string,
   *   sourceModule: string,
   *   category: string,
   *   severity?: string,
   *   failed?: boolean,
   *   missingData?: boolean,
   *   repeatedAnomalyCount?: number,
   *   simulated?: boolean,
   *   timestamp?: string,
   *   summary?: string,
   * }} item
   */
  assessItem(item) {
    let score = 20; // Baseline Informational
    const reasons = [];

    if (item.simulated) {
      reasons.push('Tagged as simulated scenario (capped below real critical system faults).');
    }

    // 1. System error severity
    if (this._rules.elevateErrors) {
      if (item.severity === 'error') {
        score += item.simulated ? 40 : 75;
        reasons.push('Error severity elevated by system error rule.');
      } else if (item.severity === 'warning') {
        score += 45;
        reasons.push('Warning severity elevated to High/Normal priority.');
      }
    }

    // 2. Processing failure
    if (item.failed) {
      score += 40;
      reasons.push('Processing failure detected; requires review.');
    }

    // 3. Repeated technical anomalies
    if (this._rules.elevateRepeatedAnomalies && Number(item.repeatedAnomalyCount || 0) >= 2) {
      score += 30;
      reasons.push(`Repeated technical anomaly (${item.repeatedAnomalyCount} occurrences).`);
    }

    // 4. Missing information
    if (this._rules.flagMissingSources && item.missingData) {
      score += 15;
      reasons.push('Incomplete or unavailable module output flagged.');
    }

    // 5. User-defined module importance boost
    const boost = this._rules.userImportanceBoost;
    const modLower = String(item.sourceModule || '').toLowerCase();
    if (
      boost !== 'none' &&
      ((boost === 'vision' && modLower.includes('recognition')) ||
        (boost === 'analysis' && modLower.includes('analysis')) ||
        (boost === 'environment' && modLower.includes('environment')))
    ) {
      score += 18;
      reasons.push(`User-defined importance boost applied for "${boost}" source.`);
    }

    // 6. Data freshness check
    if (item.timestamp) {
      const ageMs = Date.now() - Date.parse(item.timestamp);
      const staleMs = this._rules.penalizeStaleMinutes * 60_000;
      if (Number.isFinite(ageMs) && ageMs > staleMs) {
        score = Math.max(10, score - 20);
        reasons.push(`Data is older than ${this._rules.penalizeStaleMinutes} minute(s) (reduced freshness).`);
      }
    }

    if (reasons.length === 0) {
      reasons.push('Standard operational metadata with no active fault indicators.');
    }

    let level = PRIORITY_LEVELS.INFORMATIONAL;
    if (score >= 85 && !item.simulated) {
      level = PRIORITY_LEVELS.CRITICAL;
    } else if (score >= 60) {
      level = PRIORITY_LEVELS.HIGH;
    } else if (score >= 38) {
      level = PRIORITY_LEVELS.NORMAL;
    } else if (score >= 22) {
      level = PRIORITY_LEVELS.LOW;
    }

    return {
      itemId: item.id,
      sourceModule: item.sourceModule,
      category: item.category,
      summary: item.summary || '',
      simulated: Boolean(item.simulated),
      level,
      rank: PRIORITY_RANKS[level],
      score,
      reasons,
      timestamp: item.timestamp || new Date().toISOString(),
    };
  }

  /**
   * Prioritize a collection of items, sorted highest rank/score first, and compute overall priority.
   * @param {Array<object>} items
   */
  assessAll(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return {
        overallPriority: PRIORITY_LEVELS.INFORMATIONAL,
        assessed: [],
        counts: this._emptyCounts(),
      };
    }

    const assessed = items
      .map((it) => this.assessItem(it))
      .sort((a, b) => b.rank - a.rank || b.score - a.score);

    const counts = this._emptyCounts();
    for (const a of assessed) {
      counts[a.level] = (counts[a.level] || 0) + 1;
    }

    return {
      overallPriority: assessed[0].level,
      assessed,
      counts,
    };
  }

  _emptyCounts() {
    return {
      [PRIORITY_LEVELS.CRITICAL]: 0,
      [PRIORITY_LEVELS.HIGH]: 0,
      [PRIORITY_LEVELS.NORMAL]: 0,
      [PRIORITY_LEVELS.LOW]: 0,
      [PRIORITY_LEVELS.INFORMATIONAL]: 0,
    };
  }
}
