/**
 * ARCANIS — Optional Gemini AI Dashboard Analysis Assistant
 * Phase 06 — Milestone 04-D
 *
 * STRICT RULES:
 * - 100% OPTIONAL & DISABLED BY DEFAULT. ARCANIS CV, Tracking, Analytics & Sync
 *   operate fully without Gemini.
 * - ZERO hardcoded API keys anywhere in source code or repository.
 * - Supports recommended Server-Side Proxy URL OR optional session-only key
 *   (stored in sessionStorage/memory only if explicitly entered by user; never
 *   persisted to LocalStorage, IndexedDB, QR codes, or logs).
 * - Sends ONLY aggregated, anonymized dashboard statistics — NEVER raw camera
 *   frames, facial images, 478 landmark vectors, or personal identities.
 * - Graceful offline, quota (HTTP 429), and error fallback using local deterministic
 *   analytical explanations.
 */

import { MODULE_STATUS } from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

export const GEMINI_CONTRACT = Object.freeze({
  id: 'gemini-assistant',
  name: 'Gemini AI Dashboard Assistant (Optional)',
  domain: 'analytics',
  phase: 'Phase 06',
  milestone: 'P06-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Optional natural-language analytical assistant for aggregated dashboard stats with strict privacy minimization and offline fallback.',
  dependencies: ['analytics-engine'],
});

export const SUGGESTED_QUESTIONS = Object.freeze([
  'Summarize the current detection session and top observed categories.',
  'Explain the movement and tracking activity shown on the dashboard.',
  'What do the observable facial cue counts indicate, and what are their limits?',
  'Explain the detection confidence distribution and data limitations.',
]);

const FORBIDDEN_CONTEXT_KEYS = new Set([
  'imageData',
  'rawFrame',
  'videoBlob',
  'landmarks',
  'faceLandmarks',
  'boundingBox',
  'faceEmbedding',
  'apiKey',
]);

/**
 * Construct a strictly minimized, anonymized JSON payload containing ONLY
 * aggregated statistics safe for external AI explanation.
 */
export function buildMinimizedAnalyticsContext(analyticsEngine, sessionId = 'all') {
  if (!analyticsEngine) return { empty: true, note: 'Analytics engine unavailable.' };
  const ov = analyticsEngine.computeOverview();
  const ds = analyticsEngine.computeChartDatasets({ sessionId });
  const sessions = analyticsEngine.getSessionSummaries();
  const selected = sessionId !== 'all' ? sessions.find((s) => s.sessionId === sessionId) : null;

  let aggregatedTotals;
  if (sessionId !== 'all') {
    const { filteredRecords } = analyticsEngine.queryHistory({ sessionId, pageSize: 100 });
    const countGroup = (grp) => filteredRecords.filter((r) => r.group === grp).length;
    const people = countGroup('people');
    const animals = countGroup('animals');
    const vehicles = countGroup('vehicles');
    const facesObserved = countGroup('faces');
    const generalObjects = Math.max(0, filteredRecords.length - people - animals - vehicles - facesObserved);
    const totalDetections = selected?.totalDetections && selected.totalDetections >= filteredRecords.length
      ? filteredRecords.length
      : filteredRecords.length;

    aggregatedTotals = {
      totalDetections,
      activeDetections: 0,
      people,
      animals,
      vehicles,
      generalObjects,
      facesObserved,
      activeTracked: selected?.trackingSummary?.totalTracks ?? 0,
      movingObjects: selected?.trackingSummary?.movingTracks ?? 0,
      stationaryObjects: selected?.trackingSummary?.stationaryTracks ?? 0,
      predictionsAvailable: 0,
    };
  } else {
    aggregatedTotals = {
      totalDetections: ov.totalDetections,
      activeDetections: ov.activeDetections,
      people: ov.totalPeople,
      animals: ov.totalAnimals,
      vehicles: ov.totalVehicles,
      generalObjects: ov.categories?.general ?? 0,
      facesObserved: ov.totalFaces,
      activeTracked: ov.activeTracked,
      movingObjects: ov.movingObjects,
      stationaryObjects: ov.stationaryObjects,
      predictionsAvailable: ov.predictionsAvailable,
    };
  }

  const payload = {
    scope: sessionId === 'all' ? 'All Stored Sessions' : `Session ${sanitizeText(sessionId, 48)}`,
    aggregatedTotals,
    topCategories: (ds.categoryDistribution || []).slice(0, 8),
    sourceComparison: ds.sourceComparison || [],
    confidenceDistribution: ds.confidenceOverview || [],
    observableFacialCues: (ds.facialCueActivity || []).slice(0, 8),
    movementDirections: sessionId !== 'all' ? { ...(selected?.movementSummary || {}) } : (ov.movementDirections || {}),
    sessionCount: sessionId !== 'all' ? (selected ? 1 : 0) : sessions.length,
    selectedSessionDurationSec: selected ? selected.durationSec : null,
    privacyNotice: 'Aggregated non-biometric statistics only. Zero images, landmarks, or personal identities included.',
  };

  // Defense-in-depth strip check
  for (const k of Object.keys(payload)) {
    if (FORBIDDEN_CONTEXT_KEYS.has(k)) delete payload[k];
  }
  return payload;
}

/**
 * Deterministic local analytical fallback when Gemini is disabled, offline, unconfigured, or rate-limited.
 */
export function buildLocalFallbackExplanation(question, ctx) {
  const t = ctx?.aggregatedTotals || {};
  const cats = (ctx?.topCategories || []).map((c) => `${c.label} (${c.value})`).join(', ') || 'none recorded yet';
  const cues = (ctx?.observableFacialCues || []).map((c) => `${c.label} (${c.value})`).join(', ') || 'none recorded yet';
  const q = String(question || '').toLowerCase();

  if ((t.totalDetections || 0) === 0 && (ctx?.topCategories || []).length === 0) {
    return (
      'Local Analytical Summary (Offline/Fallback): No detection records are currently stored in the selected scope. ' +
      'Start a local camera and run Object Detection or Face AI first to generate real statistics.'
    );
  }

  if (q.includes('movement') || q.includes('track')) {
    return (
      `Local Movement Summary (Offline/Fallback): Currently ${t.activeTracked || 0} tracked object(s) ` +
      `(${t.movingObjects || 0} moving, ${t.stationaryObjects || 0} stationary) with ${t.predictionsAvailable || 0} short-term image-space trajectory estimate(s). ` +
      'Remember: movement rates are uncalibrated pixel/sec estimates and predictions do not represent intent or destinations.'
    );
  }

  if (q.includes('face') || q.includes('facial') || q.includes('cue')) {
    return (
      `Local Facial Cue Summary (Offline/Fallback): ${t.facesObserved || 0} total face observation(s) recorded across ${ctx.sessionCount || 0} session(s). ` +
      `Most frequent observable visual cues: ${cues}. These represent visual facial shapes only, never emotional or psychological states.`
    );
  }

  return (
    `Local Dashboard Summary (Offline/Fallback): Scope "${ctx.scope}" contains ${t.totalDetections || 0} total observation(s) ` +
    `(People: ${t.people || 0}, Animals: ${t.animals || 0}, Vehicles: ${t.vehicles || 0}, Faces: ${t.facesObserved || 0}). ` +
    `Top detected categories: ${cats}. Active tracked objects: ${t.activeTracked || 0} (${t.movingObjects || 0} moving).`
  );
}

export class GeminiAssistantService {
  /**
   * @param {{
   *   analyticsEngine: import('./analytics-engine.js').AnalyticsEngine,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   *   fetchImpl?: typeof fetch | null,
   * }} deps
   */
  constructor({ analyticsEngine, configManager = null, logger = null, fetchImpl = null }) {
    this.analyticsEngine = analyticsEngine;
    this.configManager = configManager;
    this.logger = logger;
    this._fetch = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);

    // Optional session-only API key (NEVER persisted to LocalStorage, IndexedDB, or repo!)
    this._sessionApiKey = '';
    this._conversation = [];
  }

  setSessionApiKey(key) {
    this._sessionApiKey = String(key || '').trim();
    if (typeof sessionStorage !== 'undefined') {
      try {
        if (this._sessionApiKey) sessionStorage.setItem('arcanis_gemini_session_key', this._sessionApiKey);
        else sessionStorage.removeItem('arcanis_gemini_session_key');
      } catch {}
    }
  }

  getSessionApiKeyPresent() {
    if (this._sessionApiKey) return true;
    if (typeof sessionStorage !== 'undefined') {
      try {
        const k = sessionStorage.getItem('arcanis_gemini_session_key');
        if (k) {
          this._sessionApiKey = k;
          return true;
        }
      } catch {}
    }
    return false;
  }

  clearSessionApiKey() {
    this.setSessionApiKey('');
  }

  getConfig() {
    const saved = this.configManager?.get('geminiPreferences') || {};
    return {
      enabled: Boolean(saved.enabled),
      proxyUrl: String(saved.proxyUrl || '').trim(),
      model: String(saved.model || 'gemini-2.5-flash').trim(),
      hasSessionKey: this.getSessionApiKeyPresent(),
    };
  }

  updateConfig(patch = {}) {
    const cur = this.getConfig();
    this.configManager?.update({
      geminiPreferences: {
        enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
        proxyUrl: patch.proxyUrl !== undefined ? String(patch.proxyUrl).trim() : cur.proxyUrl,
        model: patch.model !== undefined ? String(patch.model).trim() || 'gemini-2.5-flash' : cur.model,
      },
    });
    return this.getConfig();
  }

  getConversation() {
    return this._conversation.slice();
  }

  clearConversation() {
    this._conversation = [];
  }

  /**
   * Ask the optional Gemini Assistant a question strictly about aggregated dashboard stats.
   */
  async ask(question, { sessionId = 'all' } = {}) {
    const q = sanitizeText(question, 500);
    if (!q) return { ok: false, error: 'Please enter a question about your dashboard statistics.' };

    const cfg = this.getConfig();
    const minimizedContext = buildMinimizedAnalyticsContext(this.analyticsEngine, sessionId);
    const ts = new Date().toISOString();

    const recordTurn = (answer, source, warning = null) => {
      const entry = { question: q, answer, source, warning, timestamp: ts, sentExternally: source === 'gemini' };
      this._conversation = [...this._conversation, entry].slice(-20);
      return { ok: true, ...entry, minimizedContext };
    };

    // Offline or disabled -> immediate honest local fallback (zero network requests!)
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!cfg.enabled) {
      return recordTurn(
        buildLocalFallbackExplanation(q, minimizedContext),
        'local-fallback',
        'Gemini AI Assistant is currently disabled. Showing local rule-based summary.'
      );
    }
    if (isOffline) {
      return recordTurn(
        buildLocalFallbackExplanation(q, minimizedContext),
        'local-fallback',
        'Browser is offline. Showing local rule-based summary.'
      );
    }
    if (!cfg.proxyUrl && !this.getSessionApiKeyPresent()) {
      return recordTurn(
        buildLocalFallbackExplanation(q, minimizedContext),
        'local-fallback',
        'No Gemini proxy URL or session key configured. Showing local rule-based summary.'
      );
    }
    if (!this._fetch) {
      return recordTurn(
        buildLocalFallbackExplanation(q, minimizedContext),
        'local-fallback',
        'Fetch API unavailable in this environment.'
      );
    }

    const systemInstruction =
      'You are the optional ARCANIS Dashboard Analysis Assistant. Answer concisely using ONLY the provided aggregated JSON statistics. ' +
      'Never invent numbers. Never diagnose emotions, mental health, or personal identities. ' +
      'Remind the user when relevant that movement speed is uncalibrated image-space px/s and facial cues are observable visual characteristics only.';

    const body = {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${systemInstruction}\n\nAggregated Dashboard JSON:\n${JSON.stringify(minimizedContext)}\n\nUser Question: ${q}`,
            },
          ],
        },
      ],
    };

    try {
      const endpoint = cfg.proxyUrl
        ? cfg.proxyUrl
        : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;

      const headers = { 'Content-Type': 'application/json' };
      if (!cfg.proxyUrl && this._sessionApiKey) {
        headers['x-goog-api-key'] = this._sessionApiKey;
      }

      const res = await this._fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (res.status === 429) {
        return recordTurn(
          buildLocalFallbackExplanation(q, minimizedContext),
          'local-fallback',
          'Gemini API rate limit / free quota exceeded (HTTP 429). Showing local analytical summary.'
        );
      }
      if (!res.ok) {
        return recordTurn(
          buildLocalFallbackExplanation(q, minimizedContext),
          'local-fallback',
          `Gemini request failed (HTTP ${res.status}). Showing local analytical summary.`
        );
      }

      const data = await res.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') ||
        data?.text ||
        '';

      if (!text.trim()) {
        return recordTurn(
          buildLocalFallbackExplanation(q, minimizedContext),
          'local-fallback',
          'Gemini returned an empty response. Showing local analytical summary.'
        );
      }

      return recordTurn(text.trim(), 'gemini', null);
    } catch (err) {
      this.logger?.warn('Gemini', `Request fallback: ${err?.message || err}`);
      return recordTurn(
        buildLocalFallbackExplanation(q, minimizedContext),
        'local-fallback',
        `External Gemini service unreachable (${err?.message || 'network error'}). Showing local analytical summary.`
      );
    }
  }
}
