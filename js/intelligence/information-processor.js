/**
 * ARCANIS — The Arcane Vision Engine
 * Information Processing Engine (Phase 02 — Milestone 01)
 *
 * Modular information processing capabilities:
 *   A. Data Validation (structure, types, required fields, missing/invalid, safety)
 *   B. Data Transformation (normalization, format conversion, filtering, grouping)
 *   C. Information Extraction (structured fields, metadata, timestamps, labels, image metadata)
 *   D. Information Organization (categorization, sorting, deduplication, summaries)
 *
 * Strictly treats all inputs as untrusted data — never executes scripts.
 */

export const MODULE_META = Object.freeze({
  name: 'InformationProcessor',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const IMAGE_META_KEYS = ['width', 'height', 'aspectRatio', 'mimeType', 'format', 'sizeBytes', 'fileSize', 'cameraFacing'];
const LABEL_KEYS = ['label', 'labels', 'tag', 'tags', 'category', 'type', 'status', 'priority'];

function canonicalRecordKey(value) {
  if (value === null || typeof value !== 'object') return `${typeof value}:${String(value)}`;
  if (Array.isArray(value)) return `[${value.map((v) => canonicalRecordKey(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalRecordKey(value[k])}`).join(',')}}`;
}

export class InformationProcessor {
  /**
   * A. Data Validation — inspect structure, types, missing/invalid values, and security safety.
   * @param {unknown} data
   * @param {{ requiredFields?: string[] }} [options]
   */
  validateData(data, options = {}) {
    const issues = [];
    const warnings = [];
    const requiredFields = Array.isArray(options.requiredFields) ? options.requiredFields : [];

    if (data === null || data === undefined) {
      issues.push('Input data is null or undefined.');
      return {
        valid: false,
        structureType: 'empty',
        recordCount: 0,
        missingValueCount: 1,
        invalidValueCount: 0,
        issues,
        warnings,
      };
    }

    const structureType = Array.isArray(data) ? 'array' : typeof data;
    const records = Array.isArray(data) ? data : typeof data === 'object' ? [data] : [data];

    if (Array.isArray(data) && data.length === 0) {
      warnings.push('Input array is empty (0 records).');
    }

    let missingValueCount = 0;
    let invalidValueCount = 0;
    const detectedTypes = new Set();

    const inspectValue = (val, path) => {
      if (val === null || val === undefined || val === '') {
        missingValueCount += 1;
        return;
      }

      if (typeof val === 'number') {
        detectedTypes.add('number');
        if (!Number.isFinite(val)) {
          invalidValueCount += 1;
          issues.push(`Invalid non-finite number at ${path}.`);
        }
        return;
      }

      if (typeof val === 'string') {
        detectedTypes.add('string');
        if (/<script\b/i.test(val) || /^javascript:/i.test(val.trim())) {
          invalidValueCount += 1;
          issues.push(`Rejected unsafe executable script pattern at ${path}.`);
        }
        return;
      }

      if (typeof val === 'boolean') {
        detectedTypes.add('boolean');
        return;
      }

      if (typeof val === 'function') {
        invalidValueCount += 1;
        issues.push(`Executable function value is not allowed at ${path}.`);
        return;
      }

      if (Array.isArray(val)) {
        detectedTypes.add('array');
        val.forEach((child, idx) => inspectValue(child, `${path}[${idx}]`));
        return;
      }

      if (typeof val === 'object') {
        detectedTypes.add('object');
        for (const [k, v] of Object.entries(val)) {
          if (UNSAFE_KEYS.has(k)) {
            invalidValueCount += 1;
            issues.push(`Unsafe prototype key "${k}" rejected at ${path}.`);
            continue;
          }
          inspectValue(v, `${path}.${k}`);
        }
      }
    };

    records.forEach((rec, idx) => {
      inspectValue(rec, `root[${idx}]`);
      if (requiredFields.length > 0 && rec && typeof rec === 'object' && !Array.isArray(rec)) {
        for (const field of requiredFields) {
          if (!(field in rec) || rec[field] === null || rec[field] === undefined || rec[field] === '') {
            issues.push(`Missing required field "${field}" in record #${idx}.`);
          }
        }
      }
    });

    if (missingValueCount > 0) {
      warnings.push(`Detected ${missingValueCount} missing or empty value(s).`);
    }

    return {
      valid: issues.length === 0,
      structureType,
      recordCount: Array.isArray(data) ? data.length : 1,
      detectedTypes: Array.from(detectedTypes),
      missingValueCount,
      invalidValueCount,
      issues,
      warnings,
    };
  }

  /**
   * B & D. Data Transformation & Information Organization
   * Normalizes strings/records, deduplicates exact duplicates, sorts, and groups records.
   * @param {unknown} data
   * @param {{ groupBy?: string, sortBy?: string, fieldMap?: Record<string, string> }} [options]
   */
  transformAndOrganize(data, options = {}) {
    const validation = this.validateData(data);
    if (!validation.valid) {
      return {
        validation,
        transformedRecords: [],
        duplicatesRemoved: 0,
        groups: {},
        tableColumns: [],
        summary: `Transformation halted: ${validation.issues[0]}`,
      };
    }

    // Normalize input into a consistent record array
    let normalizedList = [];
    if (Array.isArray(data)) {
      normalizedList = data.map((item, index) => this._normalizeRecord(item, index, options.fieldMap));
    } else if (data && typeof data === 'object') {
      normalizedList = Object.entries(data).map(([key, value]) => ({
        key: String(key).trim(),
        value: typeof value === 'string' ? value.trim() : value,
        valueType: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value,
      }));
    } else {
      normalizedList = [{ index: 0, value: typeof data === 'string' ? data.trim() : data, valueType: typeof data }];
    }

    // Remove exact duplicate records
    const seen = new Set();
    const uniqueRecords = [];
    let duplicatesRemoved = 0;
    for (const rec of normalizedList) {
      const k = canonicalRecordKey(rec);
      if (seen.has(k)) {
        duplicatesRemoved += 1;
      } else {
        seen.add(k);
        uniqueRecords.push(rec);
      }
    }

    // Determine best sort & group keys cleanly
    const allKeys = Array.from(
      uniqueRecords.reduce((set, rec) => {
        Object.keys(rec).forEach((k) => set.add(k));
        return set;
      }, new Set())
    );

    const sortKey =
      options.sortBy ||
      ['timestamp', 'time', 'category', 'label', 'key', 'id'].find((k) => allKeys.includes(k)) ||
      null;

    const sortedRecords = [...uniqueRecords];
    if (sortKey) {
      sortedRecords.sort((a, b) => String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')));
    }

    const groupKey =
      options.groupBy ||
      ['category', 'type', 'status', 'level', 'valueType'].find((k) => allKeys.includes(k)) ||
      null;

    /** @type {Record<string, number>} */
    const groupCounts = {};
    if (groupKey) {
      for (const rec of sortedRecords) {
        const bucket = String(rec[groupKey] ?? 'uncategorized');
        groupCounts[bucket] = (groupCounts[bucket] || 0) + 1;
      }
    }

    const groups = Object.entries(groupCounts)
      .map(([label, count]) => ({
        label,
        count,
        percentage: sortedRecords.length > 0 ? Number(((count / sortedRecords.length) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      validation,
      inputCount: normalizedList.length,
      outputCount: sortedRecords.length,
      duplicatesRemoved,
      sortKey,
      groupKey,
      groups,
      tableColumns: allKeys.slice(0, 6),
      transformedRecords: sortedRecords.slice(0, 50),
      summary: `Normalized ${normalizedList.length} item(s) into ${sortedRecords.length} unique record(s) (${duplicatesRemoved} duplicate(s) removed${groupKey ? `, grouped by "${groupKey}"` : ''}).`,
    };
  }

  /**
   * C. Information Extraction — extract fields, metadata, timestamps, labels, and image metadata.
   * @param {unknown} data
   */
  extractInformation(data) {
    const validation = this.validateData(data);
    if (!validation.valid) {
      return {
        validation,
        fields: [],
        timestamps: [],
        labels: [],
        imageMetadata: null,
        categories: {},
        summary: `Extraction halted: ${validation.issues[0]}`,
      };
    }

    const fieldSet = new Set();
    const timestamps = new Set();
    const labels = new Set();
    const imageMetadata = {};
    const categoryCounts = {
      numericFields: 0,
      textFields: 0,
      booleanFields: 0,
      nestedObjects: 0,
    };

    const walk = (node) => {
      if (node === null || node === undefined) return;
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (typeof node !== 'object') return;

      for (const [key, val] of Object.entries(node)) {
        if (UNSAFE_KEYS.has(key)) continue;
        fieldSet.add(key);

        if (typeof val === 'number' && Number.isFinite(val)) {
          categoryCounts.numericFields += 1;
          if (/timestamp|createdAt|updatedAt|startedAt/i.test(key) && val > 1000000000000) {
            timestamps.add(new Date(val).toISOString());
          }
        } else if (typeof val === 'string') {
          categoryCounts.textFields += 1;
          const trimmed = val.trim();
          if (ISO_TIMESTAMP_REGEX.test(trimmed)) {
            timestamps.add(trimmed);
          }
        } else if (typeof val === 'boolean') {
          categoryCounts.booleanFields += 1;
        } else if (val && typeof val === 'object') {
          categoryCounts.nestedObjects += 1;
        }

        if (IMAGE_META_KEYS.includes(key) && (typeof val === 'string' || typeof val === 'number')) {
          imageMetadata[key] = val;
        }

        if (LABEL_KEYS.includes(key)) {
          if (typeof val === 'string' && val.trim()) {
            labels.add(val.trim());
          } else if (Array.isArray(val)) {
            val.forEach((v) => {
              if (typeof v === 'string' && v.trim()) labels.add(v.trim());
            });
          }
        }

        if (val && typeof val === 'object') {
          walk(val);
        }
      }
    };

    walk(data);

    const fields = Array.from(fieldSet).sort();
    const extractedTimestamps = Array.from(timestamps).sort();
    const extractedLabels = Array.from(labels).sort();
    const hasImageMeta = Object.keys(imageMetadata).length > 0;

    return {
      validation,
      fields,
      fieldCount: fields.length,
      timestamps: extractedTimestamps,
      labels: extractedLabels,
      imageMetadata: hasImageMeta ? imageMetadata : null,
      categories: categoryCounts,
      summary: `Extracted ${fields.length} structured field(s), ${extractedTimestamps.length} timestamp(s), and ${extractedLabels.length} label(s)${hasImageMeta ? ' (image metadata detected)' : ''}.`,
    };
  }

  _normalizeRecord(item, index, fieldMap) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return {
        index,
        value: typeof item === 'string' ? item.trim() : item,
        valueType: item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item,
      };
    }

    const out = {};
    for (const [rawKey, rawVal] of Object.entries(item)) {
      if (UNSAFE_KEYS.has(rawKey)) continue;
      const mappedKey = fieldMap && fieldMap[rawKey] ? fieldMap[rawKey] : rawKey.trim();
      out[mappedKey] = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
    }
    return out;
  }
}
