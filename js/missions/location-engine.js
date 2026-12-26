/**
 * ARCANIS — The Arcane Vision Engine
 * Location Information Engine (Phase 05 — Milestone 04)
 *
 * General-purpose browser Geolocation & saved-location manager with strict privacy:
 * - Requests browser location permission ONLY after explicit user interaction.
 * - Never activates continuous tracking by default; provides Stop Location Updates.
 * - Stores location history ONLY when the user explicitly enables it.
 * - Never transmits location data automatically.
 * - Provides OpenStreetMap embed visualization when online (with usage-limit notice)
 *   and an offline Canvas 2D coordinate grid fallback when offline.
 */

import {
  LOCATION_PERMISSION_STATES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'LocationInformationEngine',
  milestone: 'Phase 05 — Milestone 04',
  implemented: true,
});

const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;
const MAX_SAVED_LOCATIONS = 100;
const MAX_HISTORY_RECORDS = 50;

export function validateCoordinates(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || la < -90 || la > 90) {
    return { valid: false, error: 'Latitude must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(lo) || lo < -180 || lo > 180) {
    return { valid: false, error: 'Longitude must be a number between -180 and 180.' };
  }
  return { valid: true, latitude: Number(la.toFixed(6)), longitude: Number(lo.toFixed(6)) };
}

/**
 * Build a zero-key OpenStreetMap interactive embed URL for a validated coordinate pair.
 * Note: OpenStreetMap public map tiles/embeds are community-hosted with rate limits
 * and require internet access.
 */
export function buildOsmEmbedUrl(latitude, longitude, delta = 0.015) {
  const check = validateCoordinates(latitude, longitude);
  if (!check.valid) return null;
  const minLon = Math.max(-180, check.longitude - delta).toFixed(6);
  const minLat = Math.max(-85, check.latitude - delta).toFixed(6);
  const maxLon = Math.min(180, check.longitude + delta).toFixed(6);
  const maxLat = Math.min(85, check.latitude + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${check.latitude}%2C${check.longitude}`;
}

/**
 * Render an offline-capable ARCANIS Canvas 2D coordinate grid plotting the active
 * and saved locations (never requires external map tiles).
 * @param {HTMLCanvasElement | null} canvas
 * @param {{ current: object | null, selected: object | null, savedLocations: Array<object> }} data
 */
export function renderOfflineCoordinateGrid(canvas, { current = null, selected = null, savedLocations = [] }) {
  if (!canvas || typeof canvas.getContext !== 'function') return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const w = canvas.width || 480;
  const h = canvas.height || 240;

  // Almost Black background (#0B0B16)
  ctx.fillStyle = '#0B0B16';
  ctx.fillRect(0, 0, w, h);

  // Subtle Arcane Grid lines
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Center crosshair
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const points = [];
  if (current) points.push({ ...current, markerKind: 'current', name: 'Current Fix' });
  for (const s of savedLocations || []) {
    points.push({ ...s, markerKind: selected && selected.id === s.id ? 'selected' : 'saved' });
  }

  if (points.length === 0) {
    ctx.fillStyle = '#E6E6F0';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No coordinates selected — request location or add a manual pin.', w / 2, h / 2 - 6);
    return true;
  }

  const center = selected || current || points[0];
  const span = 0.05; // ~5 km viewport span around center

  for (const pt of points) {
    const dx = (pt.longitude - center.longitude) / span;
    const dy = -(pt.latitude - center.latitude) / span;
    const px = Math.max(16, Math.min(w - 16, w / 2 + dx * (w * 0.38)));
    const py = Math.max(20, Math.min(h - 20, h / 2 + dy * (h * 0.38)));

    ctx.fillStyle =
      pt.markerKind === 'current'
        ? '#00E5FF'
        : pt.markerKind === 'selected'
          ? '#D4AF37'
          : '#8B5CF6';
    ctx.beginPath();
    ctx.arc(px, py, pt.markerKind === 'selected' ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E6E6F0';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(sanitizeText(pt.name || 'Pin', 24), Math.min(w - 90, px + 9), py + 4);
  }

  ctx.fillStyle = '#D4AF37';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(
    `CENTER: ${center.latitude.toFixed(5)}, ${center.longitude.toFixed(5)} · OFFLINE TACTICAL GRID`,
    10,
    h - 10
  );
  return true;
}

export class LocationInformationEngine {
  /**
   * @param {{
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   geolocationProvider?: Geolocation | null,
   *   onChange?: () => void,
   * }} deps
   */
  constructor({ eventManager, storageService = null, geolocationProvider = null, onChange = null }) {
    this.eventManager = eventManager;
    this.storageService = storageService;
    this._geoOverride = geolocationProvider;
    this.onChange = onChange;

    this._permission = LOCATION_PERMISSION_STATES.UNKNOWN;
    this._watching = false;
    this._watchId = null;
    this._historyEnabled = false; // Strict privacy default: OFF until user opts in
    this._historyRetentionLimit = MAX_HISTORY_RECORDS;
    this._current = null;
    this._selectedLocationId = null;
    this._savedLocations = [];
    this._history = [];
    this._lastError = null;
    this._counter = 0;
  }

  async init() {
    this._loadPrefs();
    await this._loadPersisted();
    await this.queryPermissionStatus();
    this._notifyChange();
  }

  _getGeolocation() {
    if (this._geoOverride) return this._geoOverride;
    if (typeof navigator !== 'undefined' && navigator.geolocation) return navigator.geolocation;
    return null;
  }

  /**
   * Passively check geolocation permission state without prompting the user.
   */
  async queryPermissionStatus() {
    const geo = this._getGeolocation();
    if (!geo) {
      this._permission = LOCATION_PERMISSION_STATES.UNSUPPORTED;
      return this._permission;
    }

    if (typeof navigator !== 'undefined' && navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        this._permission = String(status.state || LOCATION_PERMISSION_STATES.PROMPT);
        return this._permission;
      } catch {
        // Fallback when Permissions API rejects 'geolocation'
      }
    }
    this._permission = LOCATION_PERMISSION_STATES.PROMPT;
    return this._permission;
  }

  /**
   * Request a single current location fix strictly after explicit user click.
   * Never activates continuous tracking automatically.
   */
  requestCurrentLocation({ highAccuracy = false, timeoutMs = 10000 } = {}) {
    const geo = this._getGeolocation();
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      this._permission = LOCATION_PERMISSION_STATES.UNSUPPORTED;
      this._lastError = 'Geolocation API is not supported in this browser. You can enter coordinates manually.';
      this._notifyChange();
      this.eventManager.emit(SYSTEM_EVENTS.LOCATION_ERROR, { code: 'UNSUPPORTED', message: this._lastError });
      return Promise.resolve({ ok: false, error: this._lastError });
    }

    return new Promise((resolve) => {
      geo.getCurrentPosition(
        async (pos) => {
          const rec = await this._handlePositionFix(pos);
          resolve({ ok: true, location: rec });
        },
        (err) => {
          const mapped = this._mapGeoError(err);
          resolve({ ok: false, code: mapped.code, error: mapped.message });
        },
        { enableHighAccuracy: Boolean(highAccuracy), timeout: timeoutMs, maximumAge: 30000 }
      );
    });
  }

  refreshLocation(opts = {}) {
    return this.requestCurrentLocation(opts);
  }

  /**
   * Optional explicit watch mode — only starts when user explicitly activates it.
   */
  startWatchingLocation({ highAccuracy = false, timeoutMs = 15000 } = {}) {
    const geo = this._getGeolocation();
    if (!geo || typeof geo.watchPosition !== 'function') {
      this._lastError = 'Geolocation watchPosition is unavailable in this browser.';
      this._notifyChange();
      return { ok: false, error: this._lastError };
    }
    if (this._watching) return { ok: true, alreadyWatching: true };

    this._watching = true;
    this._watchId = geo.watchPosition(
      (pos) => { void this._handlePositionFix(pos); },
      (err) => { this._mapGeoError(err); },
      { enableHighAccuracy: Boolean(highAccuracy), timeout: timeoutMs, maximumAge: 10000 }
    );
    this._notifyChange();
    return { ok: true };
  }

  stopLocationUpdates() {
    const geo = this._getGeolocation();
    if (this._watchId !== null && geo && typeof geo.clearWatch === 'function') {
      try {
        geo.clearWatch(this._watchId);
      } catch {
        // Non-fatal
      }
    }
    this._watchId = null;
    this._watching = false;
    this._notifyChange();
    return { ok: true };
  }

  /**
   * Toggle opt-in location history persistence (disabled by default for privacy).
   */
  setHistoryEnabled(enabled) {
    this._historyEnabled = Boolean(enabled);
    this._savePrefs();
    this._notifyChange();
    return this._historyEnabled;
  }

  /**
   * Configure opt-in location history retention limit (10–200 records).
   */
  setHistoryRetentionLimit(limit) {
    const n = Math.max(10, Math.min(200, Math.round(Number(limit) || MAX_HISTORY_RECORDS)));
    this._historyRetentionLimit = n;
    if (this._history.length > n) {
      const removed = this._history.slice(n);
      this._history = this._history.slice(0, n);
      for (const r of removed) void this._deleteRecord(r.id);
    }
    this._savePrefs();
    this._notifyChange();
    return this._historyRetentionLimit;
  }

  exportHistoryJson() {
    return {
      ok: true,
      fileName: `arcanis-location-history-${new Date().toISOString().slice(0, 10)}.json`,
      json: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          historyEnabled: this._historyEnabled,
          retentionLimit: this._historyRetentionLimit,
          count: this._history.length,
          history: this._history,
        },
        null,
        2
      ),
    };
  }

  // ---- Manual / Saved Locations ----

  async addSavedLocation({
    id = null,
    name,
    latitude,
    longitude,
    description = '',
    category = 'Saved Places',
    address = '',
    tags = [],
    notes = '',
    missionId = null,
    source = 'User-Entered Information',
  }) {
    const cleanName = sanitizeText(name || '', 100);
    if (
      !cleanName ||
      SCRIPT_GUARD.test(String(name || '')) ||
      SCRIPT_GUARD.test(String(notes || '')) ||
      SCRIPT_GUARD.test(String(description || '')) ||
      SCRIPT_GUARD.test(String(address || ''))
    ) {
      return { ok: false, error: 'Valid location name is required (no script content).' };
    }
    const coords = validateCoordinates(latitude, longitude);
    if (!coords.valid) return { ok: false, error: coords.error };

    const nowIso = new Date().toISOString();
    this._counter += 1;
    const requestedId = id ? sanitizeText(id, 64) : null;
    const uniqueId =
      requestedId && !this._savedLocations.some((l) => l.id === requestedId)
        ? requestedId
        : `LOC-${Date.now().toString(36).toUpperCase()}-${this._counter}`;

    const cleanTags = Array.isArray(tags)
      ? [...new Set(tags.map((t) => sanitizeText(t, 32)).filter((t) => t && !SCRIPT_GUARD.test(t)))].slice(0, 12)
      : typeof tags === 'string'
        ? [...new Set(tags.split(',').map((t) => sanitizeText(t, 32)).filter((t) => t && !SCRIPT_GUARD.test(t)))].slice(0, 12)
        : [];

    const record = {
      id: uniqueId,
      kind: 'saved',
      name: cleanName,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracyMeters: null,
      description: sanitizeText(description || '', 300),
      category: sanitizeText(category || 'Saved Places', 48) || 'Saved Places',
      address: sanitizeText(address || '', 200),
      tags: cleanTags,
      notes: sanitizeText(notes || '', 400),
      missionId: missionId ? sanitizeText(missionId, 64) : null,
      source: sanitizeText(source || 'User-Entered Information', 48),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this._savedLocations = [record, ...this._savedLocations].slice(0, MAX_SAVED_LOCATIONS);
    this._selectedLocationId = record.id;
    this._lastError = null;

    await this._putRecord(record);
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_SAVED, { location: record });
    return { ok: true, location: record };
  }

  async updateSavedLocation(id, patch = {}) {
    const rec = this._savedLocations.find((l) => l.id === id);
    if (!rec) return { ok: false, error: 'Saved location not found.' };
    if (patch.name !== undefined) {
      const clean = sanitizeText(patch.name, 100);
      if (!clean || SCRIPT_GUARD.test(String(patch.name))) return { ok: false, error: 'Invalid location name.' };
      rec.name = clean;
    }
    if (patch.description !== undefined) {
      if (SCRIPT_GUARD.test(String(patch.description))) return { ok: false, error: 'Invalid description.' };
      rec.description = sanitizeText(patch.description, 300);
    }
    if (patch.category !== undefined) {
      rec.category = sanitizeText(patch.category || 'Saved Places', 48) || 'Saved Places';
    }
    if (patch.address !== undefined) {
      if (SCRIPT_GUARD.test(String(patch.address))) return { ok: false, error: 'Invalid address.' };
      rec.address = sanitizeText(patch.address, 200);
    }
    if (patch.tags !== undefined) {
      const arr = Array.isArray(patch.tags)
        ? patch.tags
        : typeof patch.tags === 'string'
          ? patch.tags.split(',')
          : [];
      rec.tags = [...new Set(arr.map((t) => sanitizeText(t, 32)).filter((t) => t && !SCRIPT_GUARD.test(t)))].slice(0, 12);
    }
    if (patch.missionId !== undefined) {
      rec.missionId = patch.missionId ? sanitizeText(patch.missionId, 64) : null;
    }
    if (patch.notes !== undefined) {
      if (SCRIPT_GUARD.test(String(patch.notes))) return { ok: false, error: 'Invalid notes.' };
      rec.notes = sanitizeText(patch.notes, 400);
    }
    if (patch.latitude !== undefined || patch.longitude !== undefined) {
      const c = validateCoordinates(patch.latitude ?? rec.latitude, patch.longitude ?? rec.longitude);
      if (!c.valid) return { ok: false, error: c.error };
      rec.latitude = c.latitude;
      rec.longitude = c.longitude;
    }
    rec.updatedAt = new Date().toISOString();
    await this._putRecord(rec);
    this._notifyChange();
    return { ok: true, location: rec };
  }

  async deleteSavedLocation(id) {
    const before = this._savedLocations.length;
    this._savedLocations = this._savedLocations.filter((l) => l.id !== id);
    if (this._savedLocations.length === before) return { ok: false, error: 'Saved location not found.' };
    if (this._selectedLocationId === id) this._selectedLocationId = this._savedLocations[0]?.id || null;
    await this._deleteRecord(id);
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_DELETED, { locationId: id });
    return { ok: true };
  }

  selectLocation(id) {
    if (id === 'current' && this._current) {
      this._selectedLocationId = 'current';
    } else if (this._savedLocations.some((l) => l.id === id)) {
      this._selectedLocationId = id;
    } else {
      this._selectedLocationId = null;
    }
    this._notifyChange();
  }

  getSelectedLocation() {
    if (this._selectedLocationId === 'current') return this._current;
    return this._savedLocations.find((l) => l.id === this._selectedLocationId) || this._current || null;
  }

  searchSavedLocations(query = '') {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return this._savedLocations.slice();
    return this._savedLocations.filter((l) =>
      `${l.name} ${l.notes} ${l.latitude} ${l.longitude}`.toLowerCase().includes(q)
    );
  }

  async clearLocationHistory() {
    const ids = this._history.map((h) => h.id);
    this._history = [];
    for (const id of ids) await this._deleteRecord(id);
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_CLEARED, { scope: 'history' });
    return true;
  }

  async clearAllLocations() {
    this.stopLocationUpdates();
    this._current = null;
    this._selectedLocationId = null;
    this._savedLocations = [];
    this._history = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.LOCATION_RECORDS);
      } catch {
        // Non-fatal
      }
    }
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_CLEARED, { scope: 'all' });
    return true;
  }

  getSnapshot() {
    return {
      permission: this._permission,
      watching: this._watching,
      historyEnabled: this._historyEnabled,
      historyRetentionLimit: this._historyRetentionLimit,
      current: this._current ? { ...this._current } : null,
      selectedLocationId: this._selectedLocationId,
      selected: this.getSelectedLocation(),
      savedLocations: this._savedLocations.map((l) => ({ ...l })),
      history: this._history.map((h) => ({ ...h })),
      lastError: this._lastError,
      externalMapNote:
        'Online map embeds use free public OpenStreetMap tiles (subject to community rate limits and internet connectivity). Offline Canvas coordinate grid is always available locally.',
    };
  }

  destroy() {
    this.stopLocationUpdates();
  }

  // ---- Internal ----

  async _handlePositionFix(pos) {
    const coords = pos?.coords || {};
    const checked = validateCoordinates(coords.latitude, coords.longitude);
    if (!checked.valid) return null;

    const nowIso = new Date(pos.timestamp || Date.now()).toISOString();
    this._permission = LOCATION_PERMISSION_STATES.GRANTED;
    this._lastError = null;
    this._counter += 1;

    const fix = {
      id: `LOC-FIX-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      kind: 'history',
      name: 'Current Browser Location',
      latitude: checked.latitude,
      longitude: checked.longitude,
      accuracyMeters: Number.isFinite(Number(coords.accuracy)) ? Math.round(Number(coords.accuracy)) : null,
      source: 'Browser Geolocation API',
      timestamp: nowIso,
      updatedAt: nowIso,
    };

    this._current = fix;
    if (!this._selectedLocationId) this._selectedLocationId = 'current';

    // Store location history ONLY when user explicitly enabled it!
    if (this._historyEnabled) {
      this._history = [fix, ...this._history].slice(0, this._historyRetentionLimit);
      await this._putRecord(fix);
    }

    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_UPDATED, {
      location: fix,
      historyEnabled: this._historyEnabled,
    });
    return fix;
  }

  _mapGeoError(err) {
    const code = Number(err?.code);
    let label = 'ERROR';
    let message = err?.message || 'Unable to retrieve location.';

    if (code === 1) {
      label = 'PERMISSION_DENIED';
      this._permission = LOCATION_PERMISSION_STATES.DENIED;
      message = 'Location permission denied. ARCANIS respects this setting; you may enter locations manually.';
      this.eventManager.emit(SYSTEM_EVENTS.LOCATION_PERMISSION_CHANGED, { permission: this._permission });
    } else if (code === 2) {
      label = 'POSITION_UNAVAILABLE';
      message = 'Location service unavailable on this device right now.';
    } else if (code === 3) {
      label = 'TIMEOUT';
      message = 'Location request timed out. Try refreshing or enter coordinates manually.';
    }

    this._lastError = message;
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.LOCATION_ERROR, { code: label, message });
    return { code: label, message };
  }

  async _putRecord(rec) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.LOCATION_RECORDS, rec);
    } catch {
      // Non-fatal
    }
  }

  async _deleteRecord(id) {
    if (!this.storageService) return;
    try {
      await this.storageService.deleteRecord(STORAGE_STORES.LOCATION_RECORDS, id);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersisted() {
    if (!this.storageService) return;
    try {
      const all = await this.storageService.getAllRecords(STORAGE_STORES.LOCATION_RECORDS);
      if (Array.isArray(all)) {
        const sorted = all
          .filter((r) => r && typeof r.id === 'string')
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        this._savedLocations = sorted.filter((r) => r.kind === 'saved').slice(0, MAX_SAVED_LOCATIONS);
        this._history = sorted.filter((r) => r.kind === 'history').slice(0, MAX_HISTORY_RECORDS);
        if (this._savedLocations[0]) this._selectedLocationId = this._savedLocations[0].id;
      }
    } catch {
      this._savedLocations = [];
      this._history = [];
    }
  }

  _loadPrefs() {
    if (!this.storageService) return;
    const p = this.storageService.getLocal(STORAGE_KEYS.LOCATION_PREFS, null);
    if (p && typeof p.historyEnabled === 'boolean') this._historyEnabled = p.historyEnabled;
    if (p && Number.isFinite(Number(p.historyRetentionLimit))) {
      this._historyRetentionLimit = Math.max(10, Math.min(200, Math.round(Number(p.historyRetentionLimit))));
    }
  }

  _savePrefs() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.LOCATION_PREFS, {
        historyEnabled: this._historyEnabled,
        historyRetentionLimit: this._historyRetentionLimit,
      });
    } catch {
      // Non-fatal
    }
  }

  _notifyChange() {
    if (typeof this.onChange === 'function') this.onChange();
  }
}
