/**
 * ARCANIS — The Arcane Vision Engine
 * Pattern Analyzer (Phase 02 — Milestone 01)
 *
 * Transparent, deterministic rule-based pattern detection:
 * - Repeated value detection
 * - Frequency patterns
 * - Simple trend identification
 * - Event correlation
 * - Duplicate record detection
 * - Basic numeric anomaly indicators (mean ± 2σ rule)
 *
 * Every reported pattern explains the exact rule and input evidence that produced it.
 */

import { extractNumericSeries } from './statistical-analyzer.js';

export const MODULE_META = Object.freeze({
  name: 'PatternAnalyzer',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

function canonicalKey(value) {
  if (value === null || typeof value !== 'object') {
    return `${typeof value}:${String(value)}`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalKey(v)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalKey(value[k])}`).join(',')}}`;
}

export class PatternAnalyzer {
  /**
   * Analyze structured datasets (arrays, objects, text lists, event logs) using transparent rules.
   * @param {unknown} input
   */
  analyze(input) {
    const items = this._normalizeToSequence(input);
    const totalItems = items.length;

    if (totalItems === 0) {
      return {
        totalItems: 0,
        repeatedValues: [],
        frequencyPatterns: [],
        simpleTrend: null,
        eventCorrelation: null,
        duplicateRecords: [],
        anomalyIndicators: [],
        summary: 'Dataset is empty. No patterns detected.',
        disclaimer: 'Transparent rule-based pattern analysis — does not represent advanced AI reasoning.',
      };
    }

    // 1. Repeated Value & Duplicate Record Detection
    /** @type {Map<string, { display: string, isObject: boolean, indices: number[] }>} */
    const occurrences = new Map();
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const key = canonicalKey(item);
      if (!occurrences.has(key)) {
        const isObject = Boolean(item && typeof item === 'object');
        const display = isObject ? JSON.stringify(item).slice(0, 96) : String(item);
        occurrences.set(key, { display, isObject, indices: [] });
      }
      occurrences.get(key).indices.push(i);
    }

    const repeatedValues = [];
    const duplicateRecords = [];
    for (const entry of occurrences.values()) {
      if (entry.indices.length > 1) {
        const pct = Number(((entry.indices.length / totalItems) * 100).toFixed(2));
        const itemSummary = {
          value: entry.display,
          count: entry.indices.length,
          percentage: pct,
          indices: entry.indices,
          rule: 'Exact match count > 1 across dataset sequence.',
        };
        if (entry.isObject) {
          duplicateRecords.push(itemSummary);
        } else {
          repeatedValues.push(itemSummary);
        }
      }
    }

    // 2. Frequency Patterns (Top recurring items)
    const frequencyPatterns = Array.from(occurrences.values())
      .map((entry) => ({
        label: entry.display,
        count: entry.indices.length,
        percentage: Number(((entry.indices.length / totalItems) * 100).toFixed(2)),
        rule: `Observed ${entry.indices.length} of ${totalItems} items.`,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    // 3. Simple Trend & Numeric Anomaly Indicators (Mean ± 2σ deterministic rule)
    const numeric = extractNumericSeries(input);
    const nums = numeric.validNumbers;
    let simpleTrend = null;
    const anomalyIndicators = [];

    if (nums.length >= 2) {
      let rises = 0;
      let falls = 0;
      for (let i = 1; i < nums.length; i += 1) {
        if (nums[i] > nums[i - 1]) rises += 1;
        else if (nums[i] < nums[i - 1]) falls += 1;
      }
      const transitions = nums.length - 1;
      let label = 'mixed-fluctuation';
      if (rises === transitions) label = 'strictly-increasing';
      else if (falls === transitions) label = 'strictly-decreasing';
      else if (rises > falls) label = 'upward-leaning';
      else if (falls > rises) label = 'downward-leaning';
      else if (rises === 0 && falls === 0) label = 'constant';

      simpleTrend = {
        pattern: label,
        rises,
        falls,
        unchanged: transitions - rises - falls,
        field: numeric.sourceField,
        rule: `Step-by-step comparison across ${nums.length} ordered numeric values.`,
      };
    }

    if (nums.length >= 4) {
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / nums.length;
      const stdDev = Math.sqrt(variance);

      if (stdDev > 0) {
        const lower = Number((mean - 2 * stdDev).toFixed(4));
        const upper = Number((mean + 2 * stdDev).toFixed(4));
        for (let i = 0; i < nums.length; i += 1) {
          if (nums[i] < lower || nums[i] > upper) {
            anomalyIndicators.push({
              index: i,
              value: nums[i],
              field: numeric.sourceField,
              bounds: { lower, upper },
              rule: `Outside mean ± 2σ range [${lower}, ${upper}] (mean=${Number(mean.toFixed(4))}, σ=${Number(stdDev.toFixed(4))}).`,
            });
          }
        }
      }
    }

    // 4. Event Correlation (for structured object/event records)
    const objectItems = items.filter((it) => it && typeof it === 'object' && !Array.isArray(it));
    let eventCorrelation = null;
    if (objectItems.length > 0) {
      const groupKeys = ['category', 'type', 'level', 'status'];
      const chosenKey = groupKeys.find((k) => objectItems.some((o) => typeof o[k] === 'string'));
      if (chosenKey) {
        /** @type {Record<string, number>} */
        const counts = {};
        /** @type {Record<string, number>} */
        const pairCounts = {};

        for (const obj of objectItems) {
          const primary = typeof obj[chosenKey] === 'string' ? obj[chosenKey] : 'unknown';
          counts[primary] = (counts[primary] || 0) + 1;

          const secondaryKey = groupKeys.find((k) => k !== chosenKey && typeof obj[k] === 'string');
          if (secondaryKey) {
            const pair = `${primary} + ${obj[secondaryKey]}`;
            pairCounts[pair] = (pairCounts[pair] || 0) + 1;
          }
        }

        eventCorrelation = {
          groupedBy: chosenKey,
          distribution: Object.entries(counts)
            .map(([label, count]) => ({
              label,
              count,
              percentage: Number(((count / objectItems.length) * 100).toFixed(2)),
            }))
            .sort((a, b) => b.count - a.count),
          coOccurrences: Object.entries(pairCounts)
            .map(([pair, count]) => ({ pair, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 8),
          rule: `Grouped ${objectItems.length} structured records by "${chosenKey}" and tallied co-occurring attributes.`,
        };
      }
    }

    const highlights = [];
    if (repeatedValues.length > 0) highlights.push(`${repeatedValues.length} repeated scalar value(s)`);
    if (duplicateRecords.length > 0) highlights.push(`${duplicateRecords.length} duplicate record group(s)`);
    if (simpleTrend) highlights.push(`trend "${simpleTrend.pattern}"`);
    if (anomalyIndicators.length > 0) highlights.push(`${anomalyIndicators.length} numeric outlier(s)`);
    if (eventCorrelation) highlights.push(`correlated by "${eventCorrelation.groupedBy}"`);

    return {
      totalItems,
      repeatedValues,
      frequencyPatterns,
      simpleTrend,
      eventCorrelation,
      duplicateRecords,
      anomalyIndicators,
      summary:
        highlights.length > 0
          ? `Evaluated ${totalItems} item(s): detected ${highlights.join(', ')}.`
          : `Evaluated ${totalItems} unique item(s) with no repeated values or rule anomalies.`,
      disclaimer: 'Transparent rule-based pattern analysis — does not represent advanced AI reasoning.',
    };
  }

  _normalizeToSequence(input) {
    if (Array.isArray(input)) return input;
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) return [];
      return trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    }
    if (input && typeof input === 'object') {
      if (Array.isArray(input.events)) return input.events;
      if (Array.isArray(input.values)) return input.values;
      if (Array.isArray(input.records)) return input.records;
      return Object.entries(input).map(([key, value]) => ({ key, value }));
    }
    return input === null || input === undefined ? [] : [input];
  }
}
