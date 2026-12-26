/**
 * ARCANIS — Input Sanitization & Safe Data Validation Utilities
 * Phase 01 — Milestone 01
 */

const UNSAFE_SCRIPT_PATTERN = /<\s*script\b|javascript\s*:|on\w+\s*=/i;
const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'apiKey',
  'api_key',
  'secret',
  'secretKey',
  'password',
  'privateKey',
  'accessToken',
]);

/**
 * Strip control characters and angle brackets for safe text rendering.
 * @param {unknown} value
 * @param {number} [maxLen=200]
 * @returns {string}
 */
export function sanitizeText(value, maxLen = 200) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Check whether a string contains unsafe executable script patterns.
 * @param {unknown} value
 * @returns {boolean}
 */
export function containsUnsafeScript(value) {
  return UNSAFE_SCRIPT_PATTERN.test(String(value ?? ''));
}

/**
 * Recursively validate that an imported/received data object contains no
 * prototype-pollution keys, forbidden secret keys, or executable script strings.
 * @param {unknown} payload
 * @param {number} [maxDepth=10]
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateSafePayload(payload, maxDepth = 10) {
  const seen = new Set();

  function walk(node, depth) {
    if (depth > maxDepth) {
      return { valid: false, error: 'Payload nesting exceeds safe maximum depth.' };
    }
    if (node === null || node === undefined) return { valid: true };
    const t = typeof node;
    if (t === 'string') {
      if (containsUnsafeScript(node)) {
        return { valid: false, error: 'Rejected executable script pattern in payload.' };
      }
      return { valid: true };
    }
    if (t === 'number') {
      if (!Number.isFinite(node)) return { valid: false, error: 'Payload contains non-finite number.' };
      return { valid: true };
    }
    if (t === 'boolean') return { valid: true };
    if (t === 'function' || t === 'symbol' || t === 'bigint') {
      return { valid: false, error: `Disallowed payload value type "${t}".` };
    }
    if (seen.has(node)) return { valid: false, error: 'Circular reference rejected.' };
    seen.add(node);

    if (Array.isArray(node)) {
      for (const item of node) {
        const res = walk(item, depth + 1);
        if (!res.valid) return res;
      }
      return { valid: true };
    }

    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(key)) {
        return { valid: false, error: `Disallowed key "${key}" rejected.` };
      }
      const res = walk(node[key], depth + 1);
      if (!res.valid) return res;
    }
    return { valid: true };
  }

  return walk(payload, 0);
}
