/**
 * ARCANIS — The Arcane Vision Engine
 * Statistical Analyzer (Phase 02 — Milestone 01)
 *
 * Pure deterministic local statistical engine:
 * Count, Sum, Average, Minimum, Maximum, Median, Percentages,
 * Frequency Distribution, and Basic Trend Calculation.
 *
 * Guarantees:
 * - Never invents missing values.
 * - Guards all divisions against division-by-zero.
 * - Never assigns artificial AI confidence scores to deterministic math.
 */

export const MODULE_META = Object.freeze({
  name: 'StatisticalAnalyzer',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

function round4(n) {
  return Number(n.toFixed(4));
}

/**
 * Extract numeric candidates cleanly from supported data formats
 * (numeric array, wrapped { values }, object with numeric values, or array of records).
 * @param {unknown} input
 */
export function extractNumericSeries(input) {
  let rawItems = [];
  let sourceField = null;

  if (Array.isArray(input)) {
    const hasObjects = input.some((item) => item && typeof item === 'object' && !Array.isArray(item));
    if (hasObjects) {
      // Find first numeric field present across object records (preferring common metric keys)
      const preferredKeys = ['value', 'score', 'count', 'fps', 'durationMs', 'amount', 'metric'];
      const sampleKeys = new Set();
      for (const item of input) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          for (const [k, v] of Object.entries(item)) {
            if (typeof v === 'number' && Number.isFinite(v)) sampleKeys.add(k);
          }
        }
      }
      sourceField = preferredKeys.find((k) => sampleKeys.has(k)) || Array.from(sampleKeys)[0] || null;
      if (sourceField) {
        rawItems = input.map((item) => (item && typeof item === 'object' ? item[sourceField] : undefined));
      } else {
        rawItems = input;
      }
    } else {
      rawItems = input;
    }
  } else if (input && typeof input === 'object') {
    if (Array.isArray(input.values)) {
      rawItems = input.values;
      sourceField = 'values';
    } else {
      rawItems = Object.values(input);
      sourceField = 'object-values';
    }
  } else if (typeof input === 'number') {
    rawItems = [input];
    sourceField = 'scalar';
  }

  const validNumbers = [];
  let invalidCount = 0;
  let missingCount = 0;

  for (const item of rawItems) {
    if (item === null || item === undefined || item === '') {
      missingCount += 1;
    } else if (typeof item === 'number' && Number.isFinite(item)) {
      validNumbers.push(item);
    } else {
      invalidCount += 1;
    }
  }

  return {
    sourceField,
    totalInputItems: rawItems.length,
    validNumbers,
    invalidCount,
    missingCount,
  };
}

/**
 * Compute linear least-squares slope & directional trend across ordered points.
 * @param {number[]} values
 */
function computeTrend(values) {
  const n = values.length;
  if (n < 2) {
    return {
      direction: 'insufficient-data',
      first: n === 1 ? values[0] : null,
      last: n === 1 ? values[0] : null,
      delta: null,
      percentChange: null,
      slope: null,
      rule: 'Requires at least 2 valid numeric observations.',
    };
  }

  const first = values[0];
  const last = values[n - 1];
  const delta = round4(last - first);
  const percentChange = first !== 0 ? round4(((last - first) / Math.abs(first)) * 100) : null;

  // Least-squares linear slope over index x = 0..n-1
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = i - meanX;
    numerator += dx * (values[i] - meanY);
    denominator += dx * dx;
  }
  const slope = denominator !== 0 ? round4(numerator / denominator) : 0;

  let direction = 'stable';
  if (slope > 0.0001) direction = 'increasing';
  else if (slope < -0.0001) direction = 'decreasing';

  return {
    direction,
    first,
    last,
    delta,
    percentChange,
    slope,
    rule: `Least-squares linear slope (${slope}) across ${n} ordered values.`,
  };
}

export class StatisticalAnalyzer {
  /**
   * Perform full deterministic statistical analysis on supported input data.
   * @param {unknown} input
   */
  analyze(input) {
    const extracted = extractNumericSeries(input);
    const values = extracted.validNumbers;
    const count = values.length;

    if (count === 0) {
      return {
        sourceField: extracted.sourceField,
        totalInputItems: extracted.totalInputItems,
        validCount: 0,
        invalidCount: extracted.invalidCount,
        missingCount: extracted.missingCount,
        metrics: {
          count: 0,
          sum: 0,
          average: null,
          min: null,
          max: null,
          median: null,
        },
        percentages: [],
        frequencyDistribution: [],
        trend: computeTrend([]),
        series: [],
        summary:
          extracted.totalInputItems === 0
            ? 'Dataset is empty. No numeric values available for statistical analysis.'
            : `No valid finite numbers found (${extracted.invalidCount} invalid, ${extracted.missingCount} missing).`,
      };
    }

    const sum = round4(values.reduce((acc, v) => acc + v, 0));
    const average = round4(sum / count);
    const sorted = [...values].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[count - 1];
    const mid = Math.floor(count / 2);
    const median = count % 2 === 0 ? round4((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];

    // Percentage share of total magnitude (safe against sum === 0)
    const absTotal = values.reduce((acc, v) => acc + Math.abs(v), 0);
    const percentages = values.slice(0, 50).map((value, index) => ({
      index,
      value,
      percentage: absTotal > 0 ? round4((Math.abs(value) / absTotal) * 100) : 0,
    }));

    // Frequency distribution sorted by descending frequency
    /** @type {Map<number, number>} */
    const freqMap = new Map();
    for (const v of values) {
      freqMap.set(v, (freqMap.get(v) || 0) + 1);
    }

    const frequencyDistribution = Array.from(freqMap.entries())
      .map(([value, freq]) => ({
        label: String(value),
        value,
        count: freq,
        percentage: round4((freq / count) * 100),
      }))
      .sort((a, b) => b.count - a.count || a.value - b.value);

    const trend = computeTrend(values);

    return {
      sourceField: extracted.sourceField,
      totalInputItems: extracted.totalInputItems,
      validCount: count,
      invalidCount: extracted.invalidCount,
      missingCount: extracted.missingCount,
      metrics: {
        count,
        sum,
        average,
        min,
        max,
        median,
      },
      percentages,
      frequencyDistribution,
      trend,
      series: values.slice(0, 100),
      summary: `Analyzed ${count} valid numeric values${extracted.sourceField ? ` (${extracted.sourceField})` : ''}: avg ${average}, median ${median}, range [${min}, ${max}], trend ${trend.direction}.`,
    };
  }
}
