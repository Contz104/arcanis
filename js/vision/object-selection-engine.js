/**
 * ARCANIS — The Arcane Vision Engine
 * Target Identification & Visual Selection Engine (Phase 03 — Milestone 04)
 *
 * Enables tap-to-select (Android) and click-to-select (desktop) directly over
 * live camera previews and uploaded image previews using existing coordinate
 * transformations, existing detection/tracking outputs, smart overlap
 * disambiguation, category filtering, automatic lifecycle validation, and
 * metadata-only IndexedDB selection history.
 *
 * STRICT PRIVACY & SAFETY: Selects visual objects and model-supported categories
 * only — NEVER performs biometric identification, personal inference, or threat ranking.
 */

import {
  CAMERA_STATES,
  SELECTION_STATES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
  TRACKING_STATUSES,
} from '../utils/constants.js';
import { projectOverlayBox } from '../rendering/overlay-coordinates.js';
import {
  buildAvailableFilterOptions,
  classifyCocoCategoryGroup,
  filterObjectsByCategory,
  getCategoryGroupLabel,
} from './category-filter.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectSelectionEngine',
  milestone: 'Phase 03 — Milestone 04',
  implemented: true,
});

const AMBIGUITY_DISTANCE_PX = 28;
const MAX_HISTORY_RECORDS = 50;

export class ObjectSelectionEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this._initialized = false;
    this._multiSelect = false;
    this._activeCategoryFilter = 'all';
    this._panelOpen = false;
    this._expiredSticky = false;
    /** @type {Map<string, object>} */
    this._selectedMap = new Map();
    this._disambiguationCandidates = [];
    this._lastStatusMessage = null;
    this._history = [];
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    await this.loadHistory();
    this._attachListeners();
    this._syncState();
  }

  // ---- Selectable Pool Retrieval (Reuses Existing Tracking & Recognition Results) ----

  /**
   * Gather currently selectable visual objects from active tracking or recognition state
   * without mutating originals or triggering any new inference.
   * @param {{ source?: 'live' | 'upload' }} [options]
   */
  getSelectableCandidates({ source = 'live' } = {}) {
    const state = this.stateManager.getState();
    const recog = state.recognition || {};
    const trk = state.tracking || {};

    let rawPool = [];

    if (source === 'live' && trk.config?.enabled && trk.active && Array.isArray(trk.records)) {
      rawPool = trk.records
        .filter((r) => r.status !== TRACKING_STATUSES.EXPIRED)
        .map((r) => ({
          id: r.trackingId,
          trackingId: r.trackingId,
          category: r.category,
          categoryGroup: classifyCocoCategoryGroup(r.category),
          confidencePct: r.confidencePct,
          certainty: r.certainty || 'Unscored',
          boundingBox: r.currentBox,
          trackingStatus: r.status,
          recognitionStatus: recog.status || 'RUNNING',
          visibilityStatus: r.status === TRACKING_STATUSES.MISSING ? 'Temporarily Missing' : 'Visible',
          firstDetectedAt: r.firstSeenAt,
          lastUpdatedAt: r.lastSeenAt,
          inputType: 'live-camera',
          isTracked: true,
        }));
    } else {
      const objects = Array.isArray(recog.objects) ? recog.objects : [];
      const matchesSource =
        source === 'upload'
          ? recog.activeInputType === 'image-upload'
          : recog.activeInputType === 'live-camera' && state.camera?.status === CAMERA_STATES.ACTIVE;

      if (matchesSource) {
        rawPool = objects.map((obj) => ({
          id: obj.id,
          trackingId: obj.id,
          category: obj.category,
          categoryGroup: classifyCocoCategoryGroup(obj.category),
          confidencePct: obj.confidencePct,
          certainty: obj.certainty || 'Unscored',
          boundingBox: obj.boundingBox,
          trackingStatus: 'Not Tracked (Static/Untracked)',
          recognitionStatus: recog.status || 'MODEL READY',
          visibilityStatus: 'Visible',
          firstDetectedAt: obj.timestamp || recog.lastTimestamp || null,
          lastUpdatedAt: obj.timestamp || recog.lastTimestamp || null,
          inputType: recog.activeInputType || source,
          isTracked: false,
        }));
      }
    }

    return filterObjectsByCategory(rawPool, this._activeCategoryFilter);
  }

  // ---- Smart Pointer Hit-Testing (Touch & Mouse, Front Mirrored & Rear, Cover & Contain) ----

  /**
   * Handle a tap or click at preview CSS coordinates `(pointerX, pointerY)`.
   * Reuses `projectOverlayBox` so alignment matches the rendered bounding boxes exactly.
   * @param {{
   *   pointerX: number,
   *   pointerY: number,
   *   previewWidth: number,
   *   previewHeight: number,
   *   source?: 'live' | 'upload',
   *   isTouch?: boolean,
   * }} params
   */
  handlePointerSelection({
    pointerX,
    pointerY,
    previewWidth,
    previewHeight,
    source = 'live',
    isTouch = false,
  }) {
    const candidates = this.getSelectableCandidates({ source });
    if (candidates.length === 0) {
      this._disambiguationCandidates = [];
      this._lastStatusMessage = 'No selectable objects currently detected.';
      this._syncState();
      return { outcome: 'no-objects', selected: null, candidates: [] };
    }

    const state = this.stateManager.getState();
    const recog = state.recognition || {};
    const cam = state.camera || {};

    const srcDims =
      recog.imageDimensions?.width > 0 && recog.imageDimensions?.height > 0
        ? recog.imageDimensions
        : cam.resolution?.width > 0 && cam.resolution?.height > 0
          ? cam.resolution
          : { width: previewWidth, height: previewHeight };

    const fit = source === 'upload' ? 'contain' : 'cover';
    const mirrored = source === 'live' ? Boolean(cam.isMirrored) : false;
    // Generous touch slop for Android fingers without mis-selecting distant boxes
    const pad = isTouch ? 12 : 4;

    const hits = [];
    for (const item of candidates) {
      const box = projectOverlayBox(
        item.boundingBox,
        srcDims.width,
        srcDims.height,
        previewWidth,
        previewHeight,
        { fit, mirrored }
      );
      if (!box || !box.inBounds) continue;

      const inside =
        pointerX >= box.x - pad &&
        pointerX <= box.x + box.width + pad &&
        pointerY >= box.y - pad &&
        pointerY <= box.y + box.height + pad;

      if (!inside) continue;

      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const dist = Math.hypot(pointerX - cx, pointerY - cy);
      const area = Math.max(1, box.width * box.height);
      hits.push({ item, box, dist, area });
    }

    if (hits.length === 0) {
      // User tapped outside all bounding boxes
      this._disambiguationCandidates = [];
      if (!this._multiSelect && this._selectedMap.size > 0) {
        this.clearSelection('outside-tap');
      } else {
        this._lastStatusMessage = 'Tapped outside detected object bounds.';
        this._syncState();
      }
      return { outcome: 'outside', selected: null, candidates: [] };
    }

    // Rank hits: prioritize closer center distance, breaking ties by smaller tightly-nested box area
    hits.sort((a, b) => {
      if (Math.abs(a.dist - b.dist) <= 14) {
        return a.area - b.area;
      }
      return a.dist - b.dist;
    });

    // Smart disambiguation: if top 2+ overlapping candidates are genuinely ambiguous, show picker instead of guessing!
    if (hits.length >= 2) {
      const best = hits[0];
      const closeCompetitors = hits.filter(
        (h) =>
          Math.abs(h.dist - best.dist) <= AMBIGUITY_DISTANCE_PX &&
          Math.max(h.area, best.area) / Math.min(h.area, best.area) <= 2.4
      );
      if (closeCompetitors.length >= 2) {
        this._disambiguationCandidates = closeCompetitors.slice(0, 5).map((h) => h.item);
        this._lastStatusMessage = `Multiple overlapping objects detected (${this._disambiguationCandidates.length}). Choose one below.`;
        this._syncState();
        this.eventManager.emit(SYSTEM_EVENTS.SELECTION_DISAMBIGUATION, {
          candidates: this._disambiguationCandidates,
        });
        return { outcome: 'ambiguous', selected: null, candidates: this._disambiguationCandidates };
      }
    }

    this._disambiguationCandidates = [];
    const chosen = hits[0].item;
    const res = this.selectObjectById(chosen.id, { source });
    return { outcome: res.ok ? 'selected' : 'invalid', selected: res.item || null, candidates: [] };
  }

  /**
   * Select (or toggle in multi-select mode) a specific currently valid object ID.
   * Prevents selecting expired or nonexistent IDs.
   * @param {string} objectId
   * @param {{ source?: 'live' | 'upload' }} [options]
   */
  selectObjectById(objectId, { source = 'live' } = {}) {
    if (!objectId || typeof objectId !== 'string') {
      return { ok: false, error: 'Invalid object ID.' };
    }

    const candidates = this.getSelectableCandidates({ source });
    const match = candidates.find((c) => c.id === objectId || c.trackingId === objectId);
    if (!match || match.trackingStatus === TRACKING_STATUSES.EXPIRED) {
      this._lastStatusMessage = `Cannot select "${objectId}": tracking ID is expired or unavailable.`;
      this._syncState();
      return { ok: false, error: this._lastStatusMessage };
    }

    this._disambiguationCandidates = [];
    this._expiredSticky = false;

    if (this._multiSelect) {
      if (this._selectedMap.has(match.id)) {
        this._selectedMap.delete(match.id);
      } else {
        this._selectedMap.set(match.id, this._wrapSelectedItem(match));
      }
    } else {
      this._selectedMap.clear();
      this._selectedMap.set(match.id, this._wrapSelectedItem(match));
    }

    const selectedItem = this._selectedMap.get(match.id) || null;
    this._panelOpen = this._selectedMap.size > 0;
    this._lastStatusMessage = selectedItem
      ? `Selected ${selectedItem.trackingId} (${selectedItem.category}).`
      : 'Selection cleared.';

    this._syncState();

    if (selectedItem) {
      void this._recordSelectionHistory(selectedItem);
    }

    this.eventManager.emit(SYSTEM_EVENTS.SELECTION_CHANGED, {
      selectedIds: Array.from(this._selectedMap.keys()),
      multiSelect: this._multiSelect,
      visualState: this._computeVisualState(),
    });

    return { ok: true, item: selectedItem };
  }

  /**
   * Check whether a hover point intersects any selectable object (for desktop cursor feedback).
   */
  hasHitAtPoint(params) {
    const candidates = this.getSelectableCandidates({ source: params.source || 'live' });
    if (candidates.length === 0) return false;
    const state = this.stateManager.getState();
    const recog = state.recognition || {};
    const cam = state.camera || {};
    const srcDims =
      recog.imageDimensions?.width > 0 ? recog.imageDimensions : cam.resolution || { width: params.previewWidth, height: params.previewHeight };
    const fit = params.source === 'upload' ? 'contain' : 'cover';
    const mirrored = params.source === 'live' ? Boolean(cam.isMirrored) : false;

    for (const item of candidates) {
      const box = projectOverlayBox(item.boundingBox, srcDims.width, srcDims.height, params.previewWidth, params.previewHeight, {
        fit,
        mirrored,
      });
      if (
        box &&
        box.inBounds &&
        params.pointerX >= box.x &&
        params.pointerX <= box.x + box.width &&
        params.pointerY >= box.y &&
        params.pointerY <= box.y + box.height
      ) {
        return true;
      }
    }
    return false;
  }

  setMultiSelect(enabled) {
    this._multiSelect = Boolean(enabled);
    if (!this._multiSelect && this._selectedMap.size > 1) {
      const firstEntry = this._selectedMap.entries().next().value;
      this._selectedMap.clear();
      if (firstEntry) this._selectedMap.set(firstEntry[0], firstEntry[1]);
    }
    this._syncState();
  }

  setCategoryFilter(filterId) {
    this._activeCategoryFilter = filterId || 'all';
    this._disambiguationCandidates = [];
    this._lastStatusMessage = `Category filter: ${getCategoryGroupLabel(this._activeCategoryFilter)}.`;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SELECTION_FILTER_CHANGED, {
      filterId: this._activeCategoryFilter,
      label: getCategoryGroupLabel(this._activeCategoryFilter),
    });
  }

  clearCategoryFilter() {
    this.setCategoryFilter('all');
  }

  closeInfoPanel() {
    this._panelOpen = false;
    this._syncState();
  }

  clearSelection(reason = 'user') {
    const hadSelection = this._selectedMap.size > 0 || this._disambiguationCandidates.length > 0;
    this._selectedMap.clear();
    this._disambiguationCandidates = [];
    this._panelOpen = false;
    this._expiredSticky = reason === 'expired';
    this._lastStatusMessage = reason === 'expired' ? 'Selection expired.' : 'Selection cleared.';
    this._syncState();
    if (hadSelection) {
      this.eventManager.emit(SYSTEM_EVENTS.SELECTION_CLEARED, {
        reason,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // ---- Selection History (IndexedDB Metadata Only) ----

  async loadHistory() {
    if (!this.storageService) return this._history;
    try {
      const list = await this.storageService.getAllRecords(STORAGE_STORES.SELECTION_HISTORY);
      list.sort((a, b) => String(b.selectionTimestamp || '').localeCompare(String(a.selectionTimestamp || '')));
      this._history = list;
      this._syncState();
    } catch {
      // Graceful fallback
    }
    return this._history.slice();
  }

  async clearHistory() {
    if (this.storageService) {
      await this.storageService.clearStore(STORAGE_STORES.SELECTION_HISTORY);
    }
    this._history = [];
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SELECTION_HISTORY_CLEARED, {
      clearedAt: new Date().toISOString(),
    });
    return true;
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._selectedMap.clear();
    this._initialized = false;
  }

  // ---- Internal Automatic Selection Validation & Live Sync ----

  _attachListeners() {
    let lastTrackTs = null;
    let lastRecogTs = null;

    this._unsubs.push(
      this.stateManager.subscribe((state, slice) => {
        if (slice === 'tracking' && state.tracking?.lastUpdatedAt !== lastTrackTs) {
          lastTrackTs = state.tracking?.lastUpdatedAt || null;
          this._revalidateSelections(state);
        } else if (slice === 'recognition' && state.recognition?.lastTimestamp !== lastRecogTs) {
          lastRecogTs = state.recognition?.lastTimestamp || null;
          this._revalidateSelections(state);
        }
      })
    );

    const on = (evt, fn) => {
      this._unsubs.push(this.eventManager.on(evt, fn));
    };

    on(SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED, ({ trackingId } = {}) => {
      if (trackingId && this._selectedMap.has(trackingId)) {
        const expired = this._selectedMap.get(trackingId);
        this._selectedMap.delete(trackingId);
        if (this._selectedMap.size === 0) this._expiredSticky = true;
        this._lastStatusMessage = `Selected target ${trackingId} (${expired.category}) expired.`;
        this._syncState({ visualStateOverride: this._selectedMap.size === 0 ? SELECTION_STATES.EXPIRED : null });
        this.eventManager.emit(SYSTEM_EVENTS.SELECTION_EXPIRED, {
          trackingId,
          category: expired.category,
        });
      }
    });

    on(SYSTEM_EVENTS.CAMERA_STOPPED, () => {
      // Clear live-camera selections cleanly on camera stop; preserve static image selection if any
      let changed = false;
      for (const [id, item] of Array.from(this._selectedMap.entries())) {
        if (item.inputType === 'live-camera') {
          this._selectedMap.delete(id);
          changed = true;
        }
      }
      if (changed) {
        this._disambiguationCandidates = [];
        this._panelOpen = this._selectedMap.size > 0;
        if (this._selectedMap.size === 0) this._expiredSticky = true;
        this._lastStatusMessage = 'Live camera stopped — live target selection expired.';
        this._syncState({ visualStateOverride: this._selectedMap.size === 0 ? SELECTION_STATES.EXPIRED : null });
      }
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores } = {}) => {
      if (scope === 'full' || (Array.isArray(stores) && stores.includes(STORAGE_STORES.SELECTION_HISTORY))) {
        this._history = [];
        this._syncState();
      }
    });
  }

  _revalidateSelections(state) {
    const trk = state.tracking || {};
    const recog = state.recognition || {};

    if (this._selectedMap.size === 0) {
      this._syncState();
      return;
    }

    const activeTracks = new Map((trk.records || []).map((r) => [r.trackingId, r]));
    const activeDetections = new Map((recog.objects || []).map((o) => [o.id, o]));
    let anyExpired = false;

    for (const [id, selected] of Array.from(this._selectedMap.entries())) {
      if (selected.isTracked) {
        const liveTrack = activeTracks.get(id);
        if (!liveTrack || liveTrack.status === TRACKING_STATUSES.EXPIRED) {
          this._selectedMap.delete(id);
          anyExpired = true;
        } else {
          this._selectedMap.set(id, {
            ...selected,
            boundingBox: liveTrack.currentBox,
            confidencePct: liveTrack.confidencePct,
            certainty: liveTrack.certainty || selected.certainty,
            trackingStatus: liveTrack.status,
            recognitionStatus: recog.status || selected.recognitionStatus,
            visibilityStatus:
              liveTrack.status === TRACKING_STATUSES.MISSING ? 'Temporarily Missing' : 'Visible',
            lastUpdatedAt: liveTrack.lastSeenAt,
          });
        }
      } else if (selected.inputType === 'live-camera') {
        const liveObj = activeDetections.get(id);
        if (!liveObj) {
          this._selectedMap.delete(id);
          anyExpired = true;
        } else {
          this._selectedMap.set(id, {
            ...selected,
            boundingBox: liveObj.boundingBox,
            confidencePct: liveObj.confidencePct,
            lastUpdatedAt: liveObj.timestamp || recog.lastTimestamp || selected.lastUpdatedAt,
            visibilityStatus: 'Visible',
          });
        }
      }
    }

    if (anyExpired && this._selectedMap.size === 0) {
      this._expiredSticky = true;
      this._lastStatusMessage = 'Previously selected target is no longer active (Selection Expired).';
      this._syncState({ visualStateOverride: SELECTION_STATES.EXPIRED });
      this.eventManager.emit(SYSTEM_EVENTS.SELECTION_EXPIRED, { timestamp: new Date().toISOString() });
      return;
    }

    this._syncState();
  }

  _wrapSelectedItem(candidate) {
    return {
      ...candidate,
      selectionTimestamp: new Date().toISOString(),
    };
  }

  async _recordSelectionHistory(item) {
    const privacy = this.stateManager.getSlice('settings')?.privacy;
    if (privacy && privacy.diagnosticLogging === false) return;

    // Strictly metadata only — NEVER camera footage, face images, or biometric identity data
    const record = {
      id: `sel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackingId: item.trackingId,
      category: item.category,
      selectionTimestamp: item.selectionTimestamp,
      trackingStatus: item.trackingStatus,
      confidencePct: typeof item.confidencePct === 'number' ? item.confidencePct : null,
      inputType: item.inputType,
    };

    this._history = [record, ...this._history].slice(0, MAX_HISTORY_RECORDS);
    this._syncState();

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.SELECTION_HISTORY, record);
        await this.storageService.enforceRetention(STORAGE_STORES.SELECTION_HISTORY, MAX_HISTORY_RECORDS);
        await this.loadHistory();
      } catch {
        // Graceful fallback
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.SELECTION_HISTORY_SAVED, {
      id: record.id,
      trackingId: record.trackingId,
      category: record.category,
    });
  }

  _computeVisualState() {
    const items = Array.from(this._selectedMap.values());
    if (items.length === 0) {
      return this._expiredSticky ? SELECTION_STATES.EXPIRED : SELECTION_STATES.UNSELECTED;
    }
    if (items.every((i) => i.visibilityStatus === 'Temporarily Missing')) {
      return SELECTION_STATES.MISSING;
    }
    if (items.length > 1) return SELECTION_STATES.MULTI_SELECTED;
    return SELECTION_STATES.SELECTED;
  }

  _syncState({ visualStateOverride = null } = {}) {
    const state = this.stateManager.getState();
    const trk = state.tracking || {};
    const recog = state.recognition || {};
    const rawPool =
      trk.config?.enabled && trk.active && Array.isArray(trk.records) && trk.records.length > 0
        ? trk.records
        : recog.objects || [];

    const availableCategories = buildAvailableFilterOptions(rawPool);
    const visualState = visualStateOverride || this._computeVisualState();

    this.stateManager.updateSlice('selection', {
      initialized: this._initialized,
      multiSelect: this._multiSelect,
      visualState,
      selectedIds: Array.from(this._selectedMap.keys()),
      selectedItems: Array.from(this._selectedMap.values()),
      panelOpen: this._panelOpen,
      activeCategoryFilter: this._activeCategoryFilter,
      availableCategories,
      disambiguationCandidates: this._disambiguationCandidates.slice(),
      lastStatusMessage: this._lastStatusMessage,
      history: this._history.slice(),
    });
  }
}
