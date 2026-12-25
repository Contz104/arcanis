/**
 * ARCANIS — The Arcane Vision Engine
 * Data Correlation System (Phase 02 — Milestone 05)
 *
 * Compares normalized records across ARCANIS modules strictly using available
 * metadata: matching timestamps, shared object/event categories, related event/
 * observation IDs, and repeated observations. Explains every detected link and
 * never infers personal identity, relationships, or intent.
 */

export const MODULE_META = Object.freeze({
  name: 'DataCorrelationEngine',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

export class DataCorrelationEngine {
  /**
   * @param {{ windowMs?: number }} [options]
   */
  constructor(options = {}) {
    this.windowMs = Math.max(1000, Number(options.windowMs || 15_000));
    this._corrCounter = 0;
  }

  setWindowMs(ms) {
    const val = Number(ms);
    if (Number.isFinite(val) && val >= 1000) this.windowMs = val;
  }

  /**
   * Correlate an array of normalized records originating from different ARCANIS modules.
   * @param {Array<{
   *   id: string,
   *   sourceModule: string,
   *   category: string,
   *   categories?: string[],
   *   relatedIds?: string[],
   *   timestamp: string,
   *   summary: string,
   *   simulated?: boolean,
   * }>} records
   */
  correlate(records) {
    if (!Array.isArray(records) || records.length < 2) {
      return [];
    }

    const correlations = [];
    const seenKeys = new Set();

    const pushCorr = (key, payload) => {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      this._corrCounter += 1;
      correlations.push({
        id: `corr-${Date.now()}-${this._corrCounter}`,
        timestamp: new Date().toISOString(),
        method: 'Rule-Based Metadata Correlation',
        ...payload,
      });
    };

    // 1. Cross-module matching timestamps (within configurable windowMs)
    for (let i = 0; i < records.length; i += 1) {
      const a = records[i];
      const tsA = Date.parse(a.timestamp);
      if (!Number.isFinite(tsA)) continue;

      for (let j = i + 1; j < records.length; j += 1) {
        const b = records[j];
        if (a.sourceModule === b.sourceModule) continue;
        const tsB = Date.parse(b.timestamp);
        if (!Number.isFinite(tsB)) continue;

        const diffMs = Math.abs(tsA - tsB);
        if (diffMs <= this.windowMs) {
          const pairKey = `ts:${[a.id, b.id].sort().join('|')}`;
          pushCorr(pairKey, {
            type: 'timestamp-proximity',
            sources: [a.sourceModule, b.sourceModule],
            recordIds: [a.id, b.id],
            simulated: Boolean(a.simulated || b.simulated),
            explanation: `Records from ${a.sourceModule} (${a.id}) and ${b.sourceModule} (${b.id}) occurred within ${diffMs}ms (window <= ${this.windowMs}ms).`,
          });
        }

        // 2. Shared object or event categories across modules
        const catsA = new Set((a.categories || [a.category]).filter(Boolean).map((c) => String(c).toLowerCase()));
        const catsB = new Set((b.categories || [b.category]).filter(Boolean).map((c) => String(c).toLowerCase()));
        const shared = [];
        for (const c of catsA) {
          if (catsB.has(c)) shared.push(c);
        }
        if (shared.length > 0) {
          const catKey = `cat:${[a.sourceModule, b.sourceModule].sort().join('|')}:${shared.sort().join(',')}`;
          pushCorr(catKey, {
            type: 'shared-category',
            sources: [a.sourceModule, b.sourceModule],
            recordIds: [a.id, b.id],
            sharedCategories: shared,
            simulated: Boolean(a.simulated || b.simulated),
            explanation: `${a.sourceModule} and ${b.sourceModule} both reported shared category metadata: ${shared.join(', ')}.`,
          });
        }

        // 3. Related event/observation identifiers
        const idsA = new Set([a.id, ...(a.relatedIds || [])].filter(Boolean));
        const idsB = new Set([b.id, ...(b.relatedIds || [])].filter(Boolean));
        const sharedIds = [];
        for (const rid of idsA) {
          if (idsB.has(rid)) sharedIds.push(rid);
        }
        if (sharedIds.length > 0) {
          const idKey = `rid:${sharedIds.sort().join(',')}`;
          pushCorr(idKey, {
            type: 'related-identifier',
            sources: [a.sourceModule, b.sourceModule],
            recordIds: [a.id, b.id],
            sharedIdentifiers: sharedIds,
            simulated: Boolean(a.simulated || b.simulated),
            explanation: `Cross-module records reference shared identifier(s): ${sharedIds.join(', ')}.`,
          });
        }
      }
    }

    // 4. Repeated observations of the same category across multiple records
    const categoryOccurrences = new Map();
    for (const rec of records) {
      for (const cat of rec.categories || []) {
        const key = String(cat).trim();
        if (!key) continue;
        if (!categoryOccurrences.has(key)) categoryOccurrences.set(key, []);
        categoryOccurrences.get(key).push(rec);
      }
    }

    for (const [cat, matchedRecs] of categoryOccurrences.entries()) {
      if (matchedRecs.length >= 2) {
        const uniqueSources = Array.from(new Set(matchedRecs.map((r) => r.sourceModule)));
        pushCorr(`rep:${cat.toLowerCase()}`, {
          type: 'repeated-observation',
          sources: uniqueSources,
          recordIds: matchedRecs.slice(0, 6).map((r) => r.id),
          repeatedCategory: cat,
          occurrences: matchedRecs.length,
          simulated: matchedRecs.some((r) => r.simulated),
          explanation: `Category "${cat}" appeared repeatedly across ${matchedRecs.length} record(s) from ${uniqueSources.join(', ')}.`,
        });
      }
    }

    return correlations.slice(0, 30);
  }
}
