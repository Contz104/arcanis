/**
 * ARCANIS — The Arcane Vision Engine
 * Tactical Information & Decision Support Engine (Phase 05 — Milestone 03)
 *
 * Centralized, local-first engine integrating:
 * 1. Tactical Information Records (CRUD, custom categories, explicit verification guard, history).
 * 2. Configurable Information Intelligence Panels (add, remove, rearrange, resize, visibility, defaults).
 * 3. General-Purpose Resource Overview System (CRUD, availability statuses, history & summaries).
 * 4. Decision Support System (CRUD, options, criteria weights, transparent user-weighted scoring, manual status).
 * 5. Information Relationship Mapping across Missions, Objectives, Info, Resources, Decisions & Agents (with DFS cycle guard).
 * 6. Mission Intelligence Report Generator (On-screen, Printable, JSON, CSV, and Phase 04 Information Sharing packaging).
 * 7. Unified 6-Domain Search & Real-Data Visualization Summaries.
 *
 * Strictly general-purpose productivity, project management, research, and simulation.
 */

import {
  AGENT_STATES,
  DECISION_STATUSES,
  DEFAULT_TACTICAL_INFO_CATEGORIES,
  MESSAGE_TYPES,
  PACKAGE_TYPES,
  RELATIONSHIP_ENTITY_TYPES,
  RESOURCE_STATUSES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
  TACTICAL_INFO_STATUSES,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import {
  TACTICAL_SCHEMA_VERSION,
  buildMissionIntelligenceReport,
  computeTacticalVisualSummaries,
  createDefaultPanels,
  exportReportToCsv,
  normalizePanelConfig,
  runUnifiedSearch,
  scoreDecisionOptions,
  validateDecisionInput,
  validateInfoRecordInput,
  validateRelationshipInput,
  validateResourceInput,
  wouldCreateRelationshipCycle,
} from './tactical-info-schema.js';

export const MODULE_META = Object.freeze({
  name: 'TacticalInformationEngine',
  milestone: 'Phase 05 — Milestone 03',
  implemented: true,
});

const MAX_RECORDS = 300;
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

export class TacticalInformationEngine {
  /**
   * @param {{
   *   missionEngine: import('./mission-info-engine.js').MissionInformationEngine,
   *   objectiveEngine: import('./objective-engine.js').ObjectiveTrackingEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   *   infoSharingManager?: import('../communication/info-sharing-manager.js').InformationSharingManager | null,
   * }} deps
   */
  constructor({
    missionEngine,
    objectiveEngine,
    stateManager,
    eventManager,
    storageService = null,
    communicationProtocol = null,
    infoSharingManager = null,
  }) {
    this.missionEngine = missionEngine;
    this.objectiveEngine = objectiveEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;
    this.infoSharingManager = infoSharingManager;

    this._initialized = false;
    this._loading = false;
    this._infoRecords = [];
    this._customCategories = [];
    this._panels = createDefaultPanels();
    this._resources = [];
    this._decisions = [];
    this._relationships = [];

    this._selectedInfoId = null;
    this._selectedResourceId = null;
    this._selectedDecisionId = null;
    this._lastReport = null;
    this._lastError = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    this._loading = true;
    this._syncState();

    this._loadCustomCategories();
    this._loadPanelsConfig();
    await this._loadPersistedStores();
    this._attachCleanupListeners();
    this._registerAgent();

    this._loading = false;
    this._syncState();
  }

  // ==========================================================================
  // 1. INFORMATION RECORDS & CUSTOM CATEGORIES
  // ==========================================================================

  getInfoCategories() {
    const merged = [...DEFAULT_TACTICAL_INFO_CATEGORIES];
    for (const c of this._customCategories) {
      if (!merged.some((x) => x.toLowerCase() === c.toLowerCase())) merged.push(c);
    }
    return merged;
  }

  addCustomInfoCategory(name) {
    const clean = sanitizeText(name, 48);
    if (!clean || SCRIPT_GUARD.test(String(name || ''))) {
      return { ok: false, error: 'Valid custom category name is required.' };
    }
    if (this.getInfoCategories().some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: `Category "${clean}" already exists.` };
    }
    if (this._customCategories.length >= 20) {
      return { ok: false, error: 'Maximum of 20 custom categories reached.' };
    }
    this._customCategories.push(clean);
    this._saveCustomCategories();
    this._syncState();
    return { ok: true, category: clean, categories: this.getInfoCategories() };
  }

  removeCustomInfoCategory(name) {
    const target = String(name || '').toLowerCase();
    const before = this._customCategories.length;
    this._customCategories = this._customCategories.filter((c) => c.toLowerCase() !== target);
    if (this._customCategories.length === before) {
      return { ok: false, error: 'Built-in category cannot be deleted or category not found.' };
    }
    this._saveCustomCategories();
    this._syncState();
    return { ok: true, categories: this.getInfoCategories() };
  }

  async createInfoRecord(spec = {}) {
    const checked = validateInfoRecordInput(spec, {
      allowedCategories: this.getInfoCategories(),
      partial: false,
      explicitVerify: false,
    });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const nowIso = new Date().toISOString();
    const record = {
      id: this._generateUniqueId('INF', this._infoRecords),
      missionId: d.missionId,
      title: d.title,
      description: d.description,
      category: d.category,
      sourceDescription: d.sourceDescription,
      status: d.status,
      verifiedByUser: false,
      verifiedAt: null,
      verificationNote: '',
      priority: d.priority,
      createdAt: nowIso,
      updatedAt: nowIso,
      tags: d.tags,
      attachments: d.attachments,
      isSimulated: d.isSimulated,
      history: [{ action: 'Created', status: d.status, timestamp: nowIso }],
      metadata: { schemaVersion: TACTICAL_SCHEMA_VERSION },
    };

    this._infoRecords = [record, ...this._infoRecords].slice(0, MAX_RECORDS);
    this._selectedInfoId = record.id;
    this._lastError = null;

    await this._put(STORAGE_STORES.TACTICAL_INFO, record);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_INFO_CREATED, { record });
    return { ok: true, record };
  }

  async updateInfoRecord(infoId, patch = {}, { explicitVerify = false } = {}) {
    const rec = this._infoRecords.find((r) => r.id === infoId);
    if (!rec) return { ok: false, error: `Information record "${infoId}" not found.` };

    const checked = validateInfoRecordInput(patch, {
      allowedCategories: this.getInfoCategories(),
      partial: true,
      explicitVerify,
    });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const nowIso = new Date().toISOString();
    const prevStatus = rec.status;
    for (const f of ['missionId', 'title', 'description', 'category', 'sourceDescription', 'status', 'priority', 'isSimulated']) {
      if (d[f] !== undefined) rec[f] = d[f];
    }
    if (d.tags !== undefined) rec.tags = d.tags;
    if (d.attachments !== undefined) rec.attachments = d.attachments;

    if (rec.status !== TACTICAL_INFO_STATUSES.VERIFIED) {
      rec.verifiedByUser = false;
      rec.verifiedAt = null;
    }

    rec.updatedAt = nowIso;
    rec.history = [
      { action: rec.status !== prevStatus ? `Status: ${prevStatus} → ${rec.status}` : 'Updated', status: rec.status, timestamp: nowIso },
      ...(rec.history || []),
    ].slice(0, 25);

    this._lastError = null;
    await this._put(STORAGE_STORES.TACTICAL_INFO, rec);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_INFO_UPDATED, { record: rec });
    return { ok: true, record: rec };
  }

  /**
   * Explicitly verify an information record with user confirmation & optional verification note.
   */
  async verifyInfoRecord(infoId, verificationNote = '') {
    const rec = this._infoRecords.find((r) => r.id === infoId);
    if (!rec) return { ok: false, error: `Information record "${infoId}" not found.` };
    if (rec.isSimulated) {
      return { ok: false, error: 'Simulated information cannot be marked Verified as factual data.' };
    }

    const cleanNote = sanitizeText(verificationNote || 'Explicitly verified by user', 180);
    const nowIso = new Date().toISOString();
    rec.status = TACTICAL_INFO_STATUSES.VERIFIED;
    rec.verifiedByUser = true;
    rec.verifiedAt = nowIso;
    rec.verificationNote = cleanNote;
    rec.updatedAt = nowIso;
    rec.history = [
      { action: `Verified (${cleanNote})`, status: rec.status, timestamp: nowIso },
      ...(rec.history || []),
    ].slice(0, 25);

    await this._put(STORAGE_STORES.TACTICAL_INFO, rec);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_INFO_VERIFIED, { record: rec });
    return { ok: true, record: rec };
  }

  async deleteInfoRecord(infoId) {
    const existing = this._infoRecords.find((r) => r.id === infoId);
    if (!existing) return { ok: false, error: `Information record "${infoId}" not found.` };
    this._infoRecords = this._infoRecords.filter((r) => r.id !== infoId);
    if (this._selectedInfoId === infoId) this._selectedInfoId = this._infoRecords[0]?.id || null;

    await this._delete(STORAGE_STORES.TACTICAL_INFO, infoId);
    await this._removeRelationshipsForEntity(RELATIONSHIP_ENTITY_TYPES.INFO, infoId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_INFO_DELETED, { infoId, title: existing.title });
    return { ok: true };
  }

  selectInfoRecord(infoId) {
    this._selectedInfoId = this._infoRecords.some((r) => r.id === infoId) ? infoId : null;
    this._syncState();
  }

  getInfoRecord(infoId) {
    return this._infoRecords.find((r) => r.id === infoId) || null;
  }

  getInfoRecords({ missionId = 'all', category = 'all', status = 'all', priority = 'all', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._infoRecords.filter((r) => {
      if (missionId !== 'all' && r.missionId !== missionId) return false;
      if (category !== 'all' && r.category !== category) return false;
      if (status !== 'all' && r.status !== status) return false;
      if (priority !== 'all' && r.priority !== priority) return false;
      if (q) {
        const hay = `${r.id} ${r.title} ${r.description} ${r.sourceDescription} ${r.category} ${(r.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  // ==========================================================================
  // 2. CONFIGURABLE INFORMATION INTELLIGENCE PANELS
  // ==========================================================================

  getPanels() {
    return this._panels.map((p) => ({ ...p }));
  }

  addPanel({ name, type, missionId = 'all', size = 'standard' }) {
    const cleanName = sanitizeText(name || 'Custom Panel', 64);
    if (!cleanName || SCRIPT_GUARD.test(String(name || ''))) {
      return { ok: false, error: 'Valid panel name is required.' };
    }
    const panel = normalizePanelConfig({
      id: this._generateUniqueId('PNL', this._panels),
      name: cleanName,
      type,
      missionId,
      size,
      visible: true,
      updatedAt: new Date().toISOString(),
    });
    this._panels.push(panel);
    this._savePanelsConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_PANELS_UPDATED, { panels: this.getPanels() });
    return { ok: true, panel };
  }

  updatePanel(panelId, patch = {}) {
    const idx = this._panels.findIndex((p) => p.id === panelId);
    if (idx < 0) return { ok: false, error: 'Panel not found.' };
    const updated = normalizePanelConfig({
      ...this._panels[idx],
      ...patch,
      id: panelId,
      updatedAt: new Date().toISOString(),
    });
    this._panels[idx] = updated;
    this._savePanelsConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_PANELS_UPDATED, { panels: this.getPanels() });
    return { ok: true, panel: updated };
  }

  reorderPanel(panelId, direction) {
    const idx = this._panels.findIndex((p) => p.id === panelId);
    if (idx < 0) return { ok: false, error: 'Panel not found.' };
    const next = direction === 'up' ? idx - 1 : idx + 1;
    if (next < 0 || next >= this._panels.length) return { ok: true, unchanged: true };
    const arr = this._panels.slice();
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    this._panels = arr;
    this._savePanelsConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_PANELS_UPDATED, { panels: this.getPanels() });
    return { ok: true, panels: this.getPanels() };
  }

  removePanel(panelId) {
    const before = this._panels.length;
    this._panels = this._panels.filter((p) => p.id !== panelId);
    if (this._panels.length === before) return { ok: false, error: 'Panel not found.' };
    this._savePanelsConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_PANELS_UPDATED, { panels: this.getPanels() });
    return { ok: true };
  }

  restoreDefaultPanels() {
    this._panels = createDefaultPanels();
    this._savePanelsConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.TACTICAL_PANELS_UPDATED, { panels: this.getPanels() });
    return this.getPanels();
  }

  // ==========================================================================
  // 3. GENERAL-PURPOSE RESOURCE OVERVIEW ENGINE
  // ==========================================================================

  async createResource(spec = {}) {
    const checked = validateResourceInput(spec, { partial: false });
    if (!checked.valid) return { ok: false, error: checked.error };
    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const nowIso = new Date().toISOString();
    const resource = {
      id: this._generateUniqueId('RES', this._resources),
      missionId: d.missionId,
      name: d.name,
      category: d.category,
      description: d.description,
      quantity: d.quantity,
      unit: d.unit,
      status: d.status,
      notes: d.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
      history: [{ action: `Created (${d.status})`, status: d.status, quantity: d.quantity, timestamp: nowIso }],
      schemaVersion: TACTICAL_SCHEMA_VERSION,
    };

    this._resources = [resource, ...this._resources].slice(0, MAX_RECORDS);
    this._selectedResourceId = resource.id;
    await this._put(STORAGE_STORES.MISSION_RESOURCES, resource);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.RESOURCE_CREATED, { resource });
    return { ok: true, resource };
  }

  async updateResource(resourceId, patch = {}) {
    const res = this._resources.find((r) => r.id === resourceId);
    if (!res) return { ok: false, error: `Resource "${resourceId}" not found.` };

    const checked = validateResourceInput(patch, { partial: true });
    if (!checked.valid) return { ok: false, error: checked.error };
    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const prevStatus = res.status;
    const nowIso = new Date().toISOString();
    for (const f of ['missionId', 'name', 'category', 'description', 'quantity', 'unit', 'status', 'notes']) {
      if (d[f] !== undefined) res[f] = d[f];
    }
    res.updatedAt = nowIso;
    res.history = [
      {
        action: res.status !== prevStatus ? `Availability: ${prevStatus} → ${res.status}` : 'Updated',
        status: res.status,
        quantity: res.quantity,
        timestamp: nowIso,
      },
      ...(res.history || []),
    ].slice(0, 25);

    await this._put(STORAGE_STORES.MISSION_RESOURCES, res);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.RESOURCE_UPDATED, { resource: res, previousStatus: prevStatus });
    return { ok: true, resource: res };
  }

  async deleteResource(resourceId) {
    const existing = this._resources.find((r) => r.id === resourceId);
    if (!existing) return { ok: false, error: `Resource "${resourceId}" not found.` };
    this._resources = this._resources.filter((r) => r.id !== resourceId);
    if (this._selectedResourceId === resourceId) this._selectedResourceId = this._resources[0]?.id || null;

    await this._delete(STORAGE_STORES.MISSION_RESOURCES, resourceId);
    await this._removeRelationshipsForEntity(RELATIONSHIP_ENTITY_TYPES.RESOURCE, resourceId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.RESOURCE_DELETED, { resourceId, name: existing.name });
    return { ok: true };
  }

  selectResource(resourceId) {
    this._selectedResourceId = this._resources.some((r) => r.id === resourceId) ? resourceId : null;
    this._syncState();
  }

  getResource(resourceId) {
    return this._resources.find((r) => r.id === resourceId) || null;
  }

  getResources({ missionId = 'all', category = 'all', status = 'all', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._resources.filter((r) => {
      if (missionId !== 'all' && r.missionId !== missionId) return false;
      if (category !== 'all' && r.category !== category) return false;
      if (status !== 'all' && r.status !== status) return false;
      if (q) {
        const hay = `${r.id} ${r.name} ${r.category} ${r.description} ${r.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  // ==========================================================================
  // 4. DECISION SUPPORT SYSTEM (USER-CONTROLLED COMPARISON AID)
  // ==========================================================================

  async createDecision(spec = {}) {
    const checked = validateDecisionInput(spec, { partial: false });
    if (!checked.valid) return { ok: false, error: checked.error };
    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const nowIso = new Date().toISOString();
    const defaultCriteria = Array.isArray(spec.criteria) && spec.criteria.length > 0
      ? spec.criteria.map((c, i) => ({
          id: sanitizeText(c.id || `CRT-${i + 1}`, 32),
          name: sanitizeText(c.name || `Criterion ${i + 1}`, 60),
          weight: Math.max(0, Math.min(100, Number(c.weight) || 50)),
        }))
      : [
          { id: 'CRT-IMPACT', name: 'Impact / Value', weight: 50 },
          { id: 'CRT-FEASIBILITY', name: 'Feasibility / Effort', weight: 50 },
        ];

    const decision = {
      id: this._generateUniqueId('DEC', this._decisions),
      missionId: d.missionId,
      title: d.title,
      description: d.description,
      priority: d.priority,
      status: d.status,
      finalNotes: d.finalNotes,
      criteria: defaultCriteria,
      options: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: TACTICAL_SCHEMA_VERSION,
    };

    this._decisions = [decision, ...this._decisions].slice(0, MAX_RECORDS);
    this._selectedDecisionId = decision.id;
    await this._put(STORAGE_STORES.MISSION_DECISIONS, decision);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.DECISION_CREATED, { decision });
    return { ok: true, decision };
  }

  async updateDecision(decisionId, patch = {}) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: `Decision "${decisionId}" not found.` };

    const checked = validateDecisionInput(patch, { partial: true });
    if (!checked.valid) return { ok: false, error: checked.error };
    const d = checked.data;
    if (d.missionId && !this.missionEngine?.getMission(d.missionId)) {
      return { ok: false, error: `Associated Mission "${d.missionId}" does not exist.` };
    }

    const prevStatus = dec.status;
    for (const f of ['missionId', 'title', 'description', 'priority', 'status', 'finalNotes']) {
      if (d[f] !== undefined) dec[f] = d[f];
    }
    dec.updatedAt = new Date().toISOString();

    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.DECISION_UPDATED, { decision: dec });
    if (dec.status !== prevStatus) {
      this.eventManager.emit(SYSTEM_EVENTS.DECISION_STATUS_CHANGED, {
        decision: dec,
        previousStatus: prevStatus,
        currentStatus: dec.status,
      });
    }
    return { ok: true, decision: dec };
  }

  async addDecisionCriterion(decisionId, { name, weight = 50 }) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: 'Decision not found.' };
    const clean = sanitizeText(name || '', 60);
    if (!clean || SCRIPT_GUARD.test(String(name || ''))) return { ok: false, error: 'Valid criterion name required.' };
    const w = Math.max(0, Math.min(100, Math.round(Number(weight) || 0)));

    const criterion = { id: this._generateUniqueId('CRT', dec.criteria), name: clean, weight: w };
    dec.criteria = [...dec.criteria, criterion];
    dec.updatedAt = new Date().toISOString();
    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    return { ok: true, decision: dec, criterion };
  }

  async removeDecisionCriterion(decisionId, criterionId) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: 'Decision not found.' };
    dec.criteria = dec.criteria.filter((c) => c.id !== criterionId);
    for (const opt of dec.options) {
      if (opt.scores) delete opt.scores[criterionId];
    }
    dec.updatedAt = new Date().toISOString();
    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    return { ok: true, decision: dec };
  }

  async addDecisionOption(decisionId, spec = {}) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: 'Decision not found.' };
    const name = sanitizeText(spec.name || '', 100);
    if (!name || SCRIPT_GUARD.test(String(spec.name || ''))) return { ok: false, error: 'Option Name is required.' };

    const splitLines = (v) =>
      (Array.isArray(v) ? v : String(v || '').split(','))
        .map((x) => sanitizeText(x, 120))
        .filter(Boolean)
        .slice(0, 10);

    const scores = {};
    for (const c of dec.criteria) {
      const val = Number(spec.scores?.[c.id]);
      scores[c.id] = Number.isFinite(val) ? Math.max(0, Math.min(10, val)) : 5;
    }

    const option = {
      id: this._generateUniqueId('OPT', dec.options),
      name,
      advantages: splitLines(spec.advantages),
      disadvantages: splitLines(spec.disadvantages),
      consequences: sanitizeText(spec.consequences || '', 300),
      supportingInfoIds: Array.isArray(spec.supportingInfoIds) ? spec.supportingInfoIds.slice(0, 10) : [],
      scores,
    };

    dec.options = [...dec.options, option];
    dec.updatedAt = new Date().toISOString();
    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    return { ok: true, decision: dec, option };
  }

  async updateOptionScore(decisionId, optionId, criterionId, scoreVal) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: 'Decision not found.' };
    const opt = dec.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: 'Option not found.' };
    const clamped = Math.max(0, Math.min(10, Number(scoreVal) || 0));
    opt.scores = { ...(opt.scores || {}), [criterionId]: clamped };
    dec.updatedAt = new Date().toISOString();
    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    return { ok: true, decision: dec, comparison: scoreDecisionOptions(dec) };
  }

  async removeDecisionOption(decisionId, optionId) {
    const dec = this._decisions.find((d) => d.id === decisionId);
    if (!dec) return { ok: false, error: 'Decision not found.' };
    dec.options = dec.options.filter((o) => o.id !== optionId);
    dec.updatedAt = new Date().toISOString();
    await this._put(STORAGE_STORES.MISSION_DECISIONS, dec);
    this._syncState();
    return { ok: true, decision: dec };
  }

  async deleteDecision(decisionId) {
    const existing = this._decisions.find((d) => d.id === decisionId);
    if (!existing) return { ok: false, error: 'Decision not found.' };
    this._decisions = this._decisions.filter((d) => d.id !== decisionId);
    if (this._selectedDecisionId === decisionId) this._selectedDecisionId = this._decisions[0]?.id || null;

    await this._delete(STORAGE_STORES.MISSION_DECISIONS, decisionId);
    await this._removeRelationshipsForEntity(RELATIONSHIP_ENTITY_TYPES.DECISION, decisionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.DECISION_DELETED, { decisionId, title: existing.title });
    return { ok: true };
  }

  selectDecision(decisionId) {
    this._selectedDecisionId = this._decisions.some((d) => d.id === decisionId) ? decisionId : null;
    this._syncState();
  }

  getDecision(decisionId) {
    return this._decisions.find((d) => d.id === decisionId) || null;
  }

  compareDecision(decisionId) {
    const dec = this.getDecision(decisionId);
    if (!dec) return null;
    return scoreDecisionOptions(dec);
  }

  // ==========================================================================
  // 5. INFORMATION RELATIONSHIP MAPPING (WITH REFERENTIAL INTEGRITY & CYCLE GUARD)
  // ==========================================================================

  /**
   * Resolve and verify that an entity exists before creating a relationship.
   */
  resolveEntity(entityType, entityId) {
    switch (entityType) {
      case RELATIONSHIP_ENTITY_TYPES.MISSION: {
        const m = this.missionEngine?.getMission(entityId);
        return m ? { id: m.id, type: entityType, label: m.name, status: m.status } : null;
      }
      case RELATIONSHIP_ENTITY_TYPES.OBJECTIVE: {
        const o = this.objectiveEngine?.getObjective(entityId);
        return o ? { id: o.id, type: entityType, label: o.name, status: o.status } : null;
      }
      case RELATIONSHIP_ENTITY_TYPES.INFO: {
        const i = this.getInfoRecord(entityId);
        return i ? { id: i.id, type: entityType, label: i.title, status: i.status } : null;
      }
      case RELATIONSHIP_ENTITY_TYPES.RESOURCE: {
        const r = this.getResource(entityId);
        return r ? { id: r.id, type: entityType, label: r.name, status: r.status } : null;
      }
      case RELATIONSHIP_ENTITY_TYPES.DECISION: {
        const d = this.getDecision(entityId);
        return d ? { id: d.id, type: entityType, label: d.title, status: d.status } : null;
      }
      case RELATIONSHIP_ENTITY_TYPES.AGENT: {
        const a = this.communicationProtocol?.registry?.getAgent(entityId);
        return a ? { id: a.id, type: entityType, label: a.name, status: a.status } : null;
      }
      default:
        return null;
    }
  }

  listEntitiesByType(entityType) {
    switch (entityType) {
      case RELATIONSHIP_ENTITY_TYPES.MISSION:
        return (this.missionEngine?.getMissions() || []).map((m) => ({ id: m.id, label: m.name }));
      case RELATIONSHIP_ENTITY_TYPES.OBJECTIVE:
        return (this.objectiveEngine?.queryObjectives() || []).map((o) => ({ id: o.id, label: o.name }));
      case RELATIONSHIP_ENTITY_TYPES.INFO:
        return this._infoRecords.map((i) => ({ id: i.id, label: i.title }));
      case RELATIONSHIP_ENTITY_TYPES.RESOURCE:
        return this._resources.map((r) => ({ id: r.id, label: r.name }));
      case RELATIONSHIP_ENTITY_TYPES.DECISION:
        return this._decisions.map((d) => ({ id: d.id, label: d.title }));
      case RELATIONSHIP_ENTITY_TYPES.AGENT:
        return (this.communicationProtocol?.registry?.listAgents() || []).map((a) => ({ id: a.id, label: a.name }));
      default:
        return [];
    }
  }

  async createRelationship(spec = {}) {
    const checked = validateRelationshipInput(spec);
    if (!checked.valid) return { ok: false, error: checked.error };
    const d = checked.data;

    const src = this.resolveEntity(d.sourceType, d.sourceId);
    if (!src) return { ok: false, error: `Source ${d.sourceType} "${d.sourceId}" does not exist.` };
    const tgt = this.resolveEntity(d.targetType, d.targetId);
    if (!tgt) return { ok: false, error: `Target ${d.targetType} "${d.targetId}" does not exist.` };

    const dup = this._relationships.find(
      (r) => r.sourceType === d.sourceType && r.sourceId === d.sourceId && r.targetType === d.targetType && r.targetId === d.targetId && r.type === d.type
    );
    if (dup) return { ok: false, error: 'This relationship already exists.' };

    if (wouldCreateRelationshipCycle(this._relationships, d.sourceType, d.sourceId, d.targetType, d.targetId, d.type)) {
      return { ok: false, error: 'Circular or self-referential dependency detected and prevented.' };
    }

    const nowIso = new Date().toISOString();
    const rel = {
      id: this._generateUniqueId('REL', this._relationships),
      ...d,
      sourceLabel: src.label,
      targetLabel: tgt.label,
      createdAt: nowIso,
    };

    this._relationships = [rel, ...this._relationships].slice(0, MAX_RECORDS);
    await this._put(STORAGE_STORES.INFO_RELATIONSHIPS, rel);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.RELATIONSHIP_CREATED, { relationship: rel });
    return { ok: true, relationship: rel };
  }

  async deleteRelationship(relId) {
    const before = this._relationships.length;
    this._relationships = this._relationships.filter((r) => r.id !== relId);
    if (this._relationships.length === before) return { ok: false, error: 'Relationship not found.' };
    await this._delete(STORAGE_STORES.INFO_RELATIONSHIPS, relId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.RELATIONSHIP_DELETED, { relationshipId: relId });
    return { ok: true };
  }

  getRelationships() {
    return this._relationships.slice();
  }

  // ==========================================================================
  // 6. MISSION INTELLIGENCE REPORTS & SHARING INTEGRATION
  // ==========================================================================

  generateMissionReport(missionId) {
    const mission = this.missionEngine?.getMission(missionId);
    const res = buildMissionIntelligenceReport({
      mission,
      objectives: this.objectiveEngine?.queryObjectives() || [],
      infoRecords: this._infoRecords,
      resources: this._resources,
      decisions: this._decisions,
      relationships: this._relationships,
      timeline: this.missionEngine?.getTimeline({ missionId }) || [],
    });
    if (!res.ok) return res;

    this._lastReport = res.report;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_REPORT_GENERATED, { report: res.report });
    return res;
  }

  exportReportJson(report = this._lastReport) {
    if (!report) return { ok: false, error: 'Generate a Mission Intelligence Report first.' };
    return {
      ok: true,
      fileName: `${report.reportId.toLowerCase()}.json`,
      json: JSON.stringify(report, null, 2),
    };
  }

  exportReportCsv(report = this._lastReport) {
    if (!report) return { ok: false, error: 'Generate a Mission Intelligence Report first.' };
    return {
      ok: true,
      fileName: `${report.reportId.toLowerCase()}.csv`,
      csv: exportReportToCsv(report),
    };
  }

  async shareMissionReport(report = this._lastReport) {
    if (!report) return { ok: false, error: 'Generate a Mission Intelligence Report first.' };
    if (!this.infoSharingManager) {
      return { ok: false, error: 'Information Sharing Engine is unavailable.' };
    }
    return this.infoSharingManager.createTextOrNotePackage({
      packageName: `Mission Report: ${report.mission.name} (${report.reportId})`,
      packageType: PACKAGE_TYPES.REPORT,
      text: JSON.stringify(report, null, 2),
    });
  }

  // ==========================================================================
  // 7. UNIFIED 6-DOMAIN SEARCH & VISUAL ANALYTICS
  // ==========================================================================

  searchAll(query = {}) {
    return runUnifiedSearch(
      {
        infoRecords: this._infoRecords,
        resources: this._resources,
        decisions: this._decisions,
        missions: this.missionEngine?.getMissions() || [],
        objectives: this.objectiveEngine?.queryObjectives() || [],
        agents: this.communicationProtocol?.registry?.listAgents() || [],
      },
      query
    );
  }

  getVisualSummaries() {
    return computeTacticalVisualSummaries({
      missions: this.missionEngine?.getMissions() || [],
      objectives: this.objectiveEngine?.queryObjectives() || [],
      infoRecords: this._infoRecords,
      resources: this._resources,
      decisions: this._decisions,
    });
  }

  getStats() {
    return {
      totalInfo: this._infoRecords.length,
      verifiedInfo: this._infoRecords.filter((i) => i.status === TACTICAL_INFO_STATUSES.VERIFIED).length,
      unverifiedInfo: this._infoRecords.filter((i) => i.status !== TACTICAL_INFO_STATUSES.VERIFIED && i.status !== TACTICAL_INFO_STATUSES.ARCHIVED).length,
      totalResources: this._resources.length,
      availableResources: this._resources.filter((r) => r.status === RESOURCE_STATUSES.AVAILABLE).length,
      limitedResources: this._resources.filter((r) => r.status === RESOURCE_STATUSES.LIMITED).length,
      unavailableResources: this._resources.filter((r) => r.status === RESOURCE_STATUSES.UNAVAILABLE).length,
      totalDecisions: this._decisions.length,
      pendingDecisions: this._decisions.filter((d) => d.status === DECISION_STATUSES.PENDING || d.status === DECISION_STATUSES.UNDER_REVIEW).length,
      approvedDecisions: this._decisions.filter((d) => d.status === DECISION_STATUSES.APPROVED).length,
      totalRelationships: this._relationships.length,
    };
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal Helpers ----

  _generateUniqueId(prefix, collection) {
    const used = new Set((collection || []).map((x) => x.id));
    let id = '';
    do {
      this._counter += 1;
      const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
      id = `${prefix}-${Date.now().toString(36).toUpperCase()}-${this._counter}${rand}`;
    } while (used.has(id));
    return id;
  }

  async _put(store, rec) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(store, rec);
    } catch (err) {
      this._lastError = err?.message || `Failed to save record to ${store}.`;
    }
  }

  async _delete(store, id) {
    if (!this.storageService) return;
    try {
      await this.storageService.deleteRecord(store, id);
    } catch {
      // Non-fatal
    }
  }

  async _removeRelationshipsForEntity(entityType, entityId) {
    const doomed = this._relationships.filter(
      (r) => (r.sourceType === entityType && r.sourceId === entityId) || (r.targetType === entityType && r.targetId === entityId)
    );
    if (doomed.length === 0) return;
    this._relationships = this._relationships.filter((r) => !doomed.includes(r));
    for (const d of doomed) {
      await this._delete(STORAGE_STORES.INFO_RELATIONSHIPS, d.id);
    }
  }

  _attachCleanupListeners() {
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.MISSION_DELETED, async ({ missionId }) => {
        if (!missionId) return;
        await this._removeRelationshipsForEntity(RELATIONSHIP_ENTITY_TYPES.MISSION, missionId);
        // Clear missionId references cleanly instead of silently destroying user research/resources
        for (const list of [this._infoRecords, this._resources, this._decisions]) {
          const store =
            list === this._infoRecords
              ? STORAGE_STORES.TACTICAL_INFO
              : list === this._resources
                ? STORAGE_STORES.MISSION_RESOURCES
                : STORAGE_STORES.MISSION_DECISIONS;
          for (const rec of list) {
            if (rec.missionId === missionId) {
              rec.missionId = null;
              await this._put(store, rec);
            }
          }
        }
        this._syncState();
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.OBJECTIVE_DELETED, async ({ objectiveId }) => {
        if (!objectiveId) return;
        await this._removeRelationshipsForEntity(RELATIONSHIP_ENTITY_TYPES.OBJECTIVE, objectiveId);
        this._syncState();
      })
    );
  }

  async _loadPersistedStores() {
    if (!this.storageService) return;
    const loadStore = async (storeName) => {
      try {
        const list = await this.storageService.getAllRecords(storeName);
        return Array.isArray(list)
          ? list.filter((x) => x && typeof x.id === 'string').sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
          : [];
      } catch {
        return [];
      }
    };

    this._infoRecords = (await loadStore(STORAGE_STORES.TACTICAL_INFO)).slice(0, MAX_RECORDS);
    this._resources = (await loadStore(STORAGE_STORES.MISSION_RESOURCES)).slice(0, MAX_RECORDS);
    this._decisions = (await loadStore(STORAGE_STORES.MISSION_DECISIONS)).slice(0, MAX_RECORDS);
    this._relationships = (await loadStore(STORAGE_STORES.INFO_RELATIONSHIPS)).slice(0, MAX_RECORDS);

    this._selectedInfoId = this._infoRecords[0]?.id || null;
    this._selectedResourceId = this._resources[0]?.id || null;
    this._selectedDecisionId = this._decisions[0]?.id || null;
  }

  _loadCustomCategories() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.TACTICAL_INFO_CUSTOM_CATEGORIES, []);
    if (Array.isArray(saved)) {
      this._customCategories = saved.map((c) => sanitizeText(c, 48)).filter(Boolean).slice(0, 20);
    }
  }

  _saveCustomCategories() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.TACTICAL_INFO_CUSTOM_CATEGORIES, this._customCategories);
    } catch {
      // Non-fatal
    }
  }

  _loadPanelsConfig() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.TACTICAL_PANELS_CONFIG, null);
    if (Array.isArray(saved) && saved.length > 0) {
      const normalized = saved.map(normalizePanelConfig).filter(Boolean);
      if (normalized.length > 0) this._panels = normalized;
    }
  }

  _savePanelsConfig() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.TACTICAL_PANELS_CONFIG, this._panels);
    } catch {
      // Non-fatal
    }
  }

  _registerAgent() {
    if (!this.communicationProtocol) return;
    if (this.communicationProtocol.registry?.getAgent('tactical-info')) return;

    this.communicationProtocol.registerAgent(
      {
        id: 'tactical-info',
        name: 'Tactical Information Agent',
        type: 'mission',
        description: 'Manages mission information records, resources, user-weighted decision comparisons, relationships, and reports locally.',
        capabilities: ['tactical-info', 'resource-overview', 'decision-support', 'relationship-map', 'mission-reports'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._infoRecords.length} info · ${this._decisions.length} decisions`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = { stats: this.getStats(), visuals: this.getVisualSummaries() };
        ack('Tactical Information Agent responded');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'tactical-info') {
          this.communicationProtocol.sendMessage({
            senderId: 'tactical-info',
            receiverId: msg.senderId,
            type: MESSAGE_TYPES.DATA_RESPONSE,
            priority: msg.priority,
            payload: { inReplyTo: msg.id, snapshot },
          });
        }
        return snapshot;
      }
    );
  }

  _syncState() {
    const stats = this.getStats();
    this.stateManager.updateSlice('tacticalInfo', {
      initialized: this._initialized,
      loading: this._loading,
      records: this._infoRecords.map((r) => ({ ...r, tags: [...(r.tags || [])] })),
      categories: this.getInfoCategories(),
      customCategories: this._customCategories.slice(),
      selectedInfoId: this._selectedInfoId,
      panels: this.getPanels(),
      resources: this._resources.map((r) => ({ ...r })),
      selectedResourceId: this._selectedResourceId,
      decisions: this._decisions.map((d) => ({ ...d, comparison: scoreDecisionOptions(d) })),
      selectedDecisionId: this._selectedDecisionId,
      relationships: this._relationships.slice(),
      lastReport: this._lastReport,
      stats,
      lastError: this._lastError,
    });

    if (this.communicationProtocol?.registry?.getAgent('tactical-info')) {
      this.communicationProtocol.updateAgentStatus(
        'tactical-info',
        AGENT_STATES.ONLINE,
        `${stats.totalInfo} info · ${stats.totalResources} res · ${stats.totalDecisions} dec`
      );
    }
  }
}
