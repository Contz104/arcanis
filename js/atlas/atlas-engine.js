/**
 * ARCANIS — The Arcane Vision Engine
 * ARCANIS Atlas Engine — Experimental Geographical Intelligence System
 * (Phase 06 — Milestone 02)
 *
 * Reuses Phase 05 LocationInformationEngine & `location_records` store without
 * duplication, adds Custom Map Markers (`atlas_markers`) & Location Collections
 * (`atlas_collections`), Mission Location Integration, Geographical Search,
 * Export/Import with coordinate validation, Information Sharing integration,
 * Override Mode disable respect, and read-only `'arcanis-atlas'` agent.
 */

import {
  AGENT_STATES,
  MESSAGE_TYPES,
  PACKAGE_TYPES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import {
  ATLAS_MAP_LAYERS,
  ATLAS_MARKER_CATEGORIES,
  DEFAULT_ATLAS_PREFS,
  DEFAULT_ATLAS_VIEWPORT,
  GEO_INFO_PROVENANCE,
  validateAtlasImportPayload,
  validateAtlasPrefs,
  validateCollectionInput,
  validateMarkerInput,
} from './atlas-schema.js';
import { AtlasSearchService } from './atlas-geocoder.js';

export const MODULE_META = Object.freeze({
  name: 'AtlasEngine',
  milestone: 'Phase 06 — Milestone 02',
  implemented: true,
});

const MAX_MARKERS = 250;
const MAX_COLLECTIONS = 60;
const MAX_RECENT_UPDATES = 25;

export class AtlasEngine {
  /**
   * @param {{
   *   locationEngine: import('../missions/location-engine.js').LocationInformationEngine,
   *   missionEngine?: import('../missions/mission-info-engine.js').MissionInformationEngine | null,
   *   overrideEngine?: import('../override/override-engine.js').OverrideControlEngine | null,
   *   infoSharingManager?: import('../communication/info-sharing-manager.js').InformationSharingManager | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   fetchImpl?: typeof fetch | null,
   * }} deps
   */
  constructor({
    locationEngine,
    missionEngine = null,
    overrideEngine = null,
    infoSharingManager = null,
    communicationProtocol = null,
    stateManager,
    eventManager,
    storageService = null,
    fetchImpl = undefined,
  }) {
    this.locationEngine = locationEngine;
    this.missionEngine = missionEngine;
    this.overrideEngine = overrideEngine;
    this.infoSharingManager = infoSharingManager;
    this.communicationProtocol = communicationProtocol;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this.searchService = new AtlasSearchService({ fetchImpl });

    this._initialized = false;
    this._prefs = validateAtlasPrefs(DEFAULT_ATLAS_PREFS);
    this._markers = [];
    this._collections = [];
    this._selectedItem = null;
    this._searchResults = [];
    this._searchStatus = 'idle';
    this._searchMessage = '';
    this._tileStatus = 'idle';
    this._recentUpdates = [];
    this._lastError = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPrefs();
    await this._loadPersistedStores();
    this._attachListeners();
    this._registerAgent();
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_INITIALIZED, {
      locations: this.getSavedLocations().length,
      markers: this._markers.length,
      collections: this._collections.length,
    });
  }

  isDisabledByOverride() {
    const overrides = this.stateManager.getSlice('override')?.moduleOverrides || {};
    return overrides['arcanis-atlas'] === false;
  }

  _guardActive() {
    if (this.isDisabledByOverride()) {
      return {
        ok: false,
        disabledByOverride: true,
        error: 'ARCANIS Atlas is currently disabled in Override Mode. Re-enable it in Override → Module Control Center.',
      };
    }
    return null;
  }

  // ---- Viewport & Layer Management ----

  setViewport(vp = {}) {
    const next = validateAtlasPrefs({ ...this._prefs, viewport: { ...this._prefs.viewport, ...vp } }).viewport;
    this._prefs.viewport = next;
    this._savePrefs();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_VIEWPORT_CHANGED, { viewport: next });
    return next;
  }

  resetViewport() {
    return this.setViewport(DEFAULT_ATLAS_VIEWPORT);
  }

  setBaseLayer(layerId) {
    const guard = this._guardActive();
    if (guard) return guard;
    if (!ATLAS_MAP_LAYERS[layerId]) {
      return { ok: false, error: `Map layer "${layerId}" is unavailable.` };
    }
    this._prefs.activeBaseLayer = layerId;
    this._savePrefs();
    this._recordUpdate(`Switched map layer to ${ATLAS_MAP_LAYERS[layerId].name}`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_LAYER_CHANGED, { layerId, layer: ATLAS_MAP_LAYERS[layerId] });
    return { ok: true, layer: ATLAS_MAP_LAYERS[layerId] };
  }

  setOverlayVisibility(overlayKey, visible) {
    if (!['savedLocations', 'customMarkers', 'missionLayer'].includes(overlayKey)) {
      return { ok: false, error: `Unknown overlay "${overlayKey}".` };
    }
    this._prefs.overlays[overlayKey] = Boolean(visible);
    this._savePrefs();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_LAYER_CHANGED, { overlayKey, visible: Boolean(visible) });
    return { ok: true, overlays: { ...this._prefs.overlays } };
  }

  setMissionFilter(missionId = 'all') {
    this._prefs.missionFilterId = sanitizeText(missionId || 'all', 64) || 'all';
    this._savePrefs();
    this._syncState();
    return this._prefs.missionFilterId;
  }

  setTileStatus(status) {
    this._tileStatus = sanitizeText(status || 'idle', 24);
    this._syncState();
  }

  addCustomCategory(name) {
    const clean = sanitizeText(name || '', 40);
    if (!clean || /<script\b|javascript:/i.test(String(name || ''))) {
      return { ok: false, error: 'Valid category name required.' };
    }
    if (!this._prefs.customCategories.includes(clean) && !ATLAS_MARKER_CATEGORIES.includes(clean)) {
      this._prefs.customCategories = [...this._prefs.customCategories, clean].slice(0, 20);
      this._savePrefs();
      this._syncState();
    }
    return { ok: true, categories: this.getAllCategories() };
  }

  getAllCategories() {
    return [...ATLAS_MARKER_CATEGORIES, ...this._prefs.customCategories];
  }

  // ---- Saved Locations (Shared with Phase 05 LocationInformationEngine — Zero Duplication) ----

  getSavedLocations({ category = 'all', missionId = 'all', search = '', sortBy = 'date-desc' } = {}) {
    const list = this.locationEngine?.getSnapshot?.().savedLocations || [];
    const q = String(search || '').trim().toLowerCase();

    const filtered = list.filter((l) => {
      if (category !== 'all' && (l.category || 'Saved Places') !== category) return false;
      if (missionId !== 'all' && l.missionId !== missionId) return false;
      if (q) {
        const hay = `${l.name} ${l.description || ''} ${l.address || ''} ${l.notes || ''} ${(l.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'name-asc') return String(a.name).localeCompare(String(b.name));
      if (sortBy === 'name-desc') return String(b.name).localeCompare(String(a.name));
      if (sortBy === 'date-asc') return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    });
  }

  async addLocation(input) {
    const guard = this._guardActive();
    if (guard) return guard;
    if (input.missionId && !this._missionExists(input.missionId)) {
      return { ok: false, error: `Associated Mission ID "${input.missionId}" does not exist.` };
    }
    const res = await this.locationEngine.addSavedLocation(input);
    if (res.ok) {
      this.selectItem('location', res.location.id);
      this.setViewport({ latitude: res.location.latitude, longitude: res.location.longitude });
      this._recordUpdate(`Saved location "${res.location.name}"`);
      this._syncState();
    }
    return res;
  }

  async updateLocation(id, patch) {
    const guard = this._guardActive();
    if (guard) return guard;
    if (patch.missionId && !this._missionExists(patch.missionId)) {
      return { ok: false, error: `Associated Mission ID "${patch.missionId}" does not exist.` };
    }
    const res = await this.locationEngine.updateSavedLocation(id, patch);
    if (res.ok) {
      this._recordUpdate(`Updated location "${res.location.name}"`);
      this._syncState();
    }
    return res;
  }

  async deleteLocation(id) {
    const guard = this._guardActive();
    if (guard) return guard;
    const res = await this.locationEngine.deleteSavedLocation(id);
    if (res.ok) {
      // Remove dangling reference from collections (referential integrity)
      for (const col of this._collections) {
        if (col.locationIds.includes(id)) {
          col.locationIds = col.locationIds.filter((lid) => lid !== id);
          col.updatedAt = new Date().toISOString();
          await this._putStore(STORAGE_STORES.ATLAS_COLLECTIONS, col);
        }
      }
      if (this._selectedItem?.kind === 'location' && this._selectedItem.id === id) {
        this._selectedItem = null;
      }
      this._recordUpdate(`Deleted saved location ${id}`);
      this._syncState();
    }
    return res;
  }

  // ---- Current Location & History (Explicit Consent via Shared LocationEngine) ----

  async requestCurrentLocation(opts = {}) {
    const guard = this._guardActive();
    if (guard) return guard;
    const res = await this.locationEngine.requestCurrentLocation(opts);
    if (res.ok && res.location) {
      this.setViewport({ latitude: res.location.latitude, longitude: res.location.longitude, zoom: Math.max(14, this._prefs.viewport.zoom) });
      this._recordUpdate(`Current location fix (±${res.location.accuracyMeters ?? '?'}m)`);
      this._syncState();
    }
    return res;
  }

  stopLocationUpdates() {
    const res = this.locationEngine.stopLocationUpdates();
    this._recordUpdate('Stopped active location updates');
    this._syncState();
    return res;
  }

  setHistoryEnabled(enabled) {
    const val = this.locationEngine.setHistoryEnabled(enabled);
    this._recordUpdate(`Opt-in location history ${val ? 'enabled' : 'disabled'}`);
    this._syncState();
    return val;
  }

  setHistoryRetentionLimit(limit) {
    const val = this.locationEngine.setHistoryRetentionLimit(limit);
    this._syncState();
    return val;
  }

  async clearLocationHistory() {
    const ok = await this.locationEngine.clearLocationHistory();
    this._recordUpdate('Cleared opt-in location history');
    this._syncState();
    return ok;
  }

  exportLocationHistoryJson() {
    return this.locationEngine.exportHistoryJson();
  }

  // ---- Custom Map Markers CRUD ----

  getMarkers({ category = 'all', missionId = 'all', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._markers.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (missionId !== 'all' && m.missionId !== missionId) return false;
      if (q && !`${m.name} ${m.category} ${m.description} ${m.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  getMarkersGroupedByCategory() {
    const grouped = {};
    for (const m of this._markers) {
      const cat = m.category || 'Saved Places';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(m);
    }
    return grouped;
  }

  async createMarker(raw) {
    const guard = this._guardActive();
    if (guard) return guard;
    const existingIds = new Set(this._markers.map((m) => m.id));
    const check = validateMarkerInput(raw, existingIds);
    if (!check.valid) return { ok: false, error: check.error };
    if (check.data.missionId && !this._missionExists(check.data.missionId)) {
      return { ok: false, error: `Associated Mission ID "${check.data.missionId}" does not exist.` };
    }

    const nowIso = new Date().toISOString();
    this._counter += 1;
    const marker = {
      id: check.data.id || `MRK-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      name: check.data.name,
      latitude: check.data.latitude,
      longitude: check.data.longitude,
      category: check.data.category,
      description: check.data.description,
      icon: check.data.icon,
      color: check.data.color,
      missionId: check.data.missionId,
      notes: check.data.notes,
      sourceType: check.data.sourceType,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this._markers = [marker, ...this._markers].slice(0, MAX_MARKERS);
    await this._putStore(STORAGE_STORES.ATLAS_MARKERS, marker);
    this.selectItem('marker', marker.id);
    this.setViewport({ latitude: marker.latitude, longitude: marker.longitude });
    this._recordUpdate(`Created marker "${marker.name}"`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_MARKER_CREATED, { marker });
    return { ok: true, marker };
  }

  async updateMarker(id, patch = {}) {
    const guard = this._guardActive();
    if (guard) return guard;
    const existing = this._markers.find((m) => m.id === id);
    if (!existing) return { ok: false, error: 'Marker not found.' };

    const merged = { ...existing, ...patch, id: null };
    const check = validateMarkerInput(merged, new Set());
    if (!check.valid) return { ok: false, error: check.error };
    if (check.data.missionId && !this._missionExists(check.data.missionId)) {
      return { ok: false, error: `Associated Mission ID "${check.data.missionId}" does not exist.` };
    }

    Object.assign(existing, {
      name: check.data.name,
      latitude: check.data.latitude,
      longitude: check.data.longitude,
      category: check.data.category,
      description: check.data.description,
      icon: check.data.icon,
      color: check.data.color,
      missionId: check.data.missionId,
      notes: check.data.notes,
      updatedAt: new Date().toISOString(),
    });

    await this._putStore(STORAGE_STORES.ATLAS_MARKERS, existing);
    this._recordUpdate(`Updated marker "${existing.name}"`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_MARKER_UPDATED, { marker: existing });
    return { ok: true, marker: existing };
  }

  async deleteMarker(id) {
    const guard = this._guardActive();
    if (guard) return guard;
    const before = this._markers.length;
    this._markers = this._markers.filter((m) => m.id !== id);
    if (this._markers.length === before) return { ok: false, error: 'Marker not found.' };

    await this._deleteStore(STORAGE_STORES.ATLAS_MARKERS, id);
    if (this._selectedItem?.kind === 'marker' && this._selectedItem.id === id) {
      this._selectedItem = null;
    }
    this._recordUpdate(`Deleted marker ${id}`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_MARKER_DELETED, { markerId: id });
    return { ok: true };
  }

  // ---- Location Collections CRUD (Deleting Collection NEVER Deletes Saved Locations) ----

  getCollections() {
    return this._collections.map((c) => ({ ...c, locationIds: [...c.locationIds] }));
  }

  async createCollection(raw) {
    const guard = this._guardActive();
    if (guard) return guard;
    const validLocIds = new Set(this.getSavedLocations().map((l) => l.id));
    const check = validateCollectionInput(raw, validLocIds);
    if (!check.valid) return { ok: false, error: check.error };

    const nowIso = new Date().toISOString();
    this._counter += 1;
    const collection = {
      id: `COL-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      ...check.data,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this._collections = [collection, ...this._collections].slice(0, MAX_COLLECTIONS);
    await this._putStore(STORAGE_STORES.ATLAS_COLLECTIONS, collection);
    this._recordUpdate(`Created collection "${collection.name}"`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_COLLECTION_CREATED, { collection });
    return { ok: true, collection };
  }

  async renameCollection(id, newName) {
    const col = this._collections.find((c) => c.id === id);
    if (!col) return { ok: false, error: 'Collection not found.' };
    const check = validateCollectionInput({ ...col, name: newName });
    if (!check.valid) return { ok: false, error: check.error };
    col.name = check.data.name;
    col.updatedAt = new Date().toISOString();
    await this._putStore(STORAGE_STORES.ATLAS_COLLECTIONS, col);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_COLLECTION_UPDATED, { collection: col });
    return { ok: true, collection: col };
  }

  async addLocationToCollection(collectionId, locationId) {
    const col = this._collections.find((c) => c.id === collectionId);
    if (!col) return { ok: false, error: 'Collection not found.' };
    const exists = this.getSavedLocations().some((l) => l.id === locationId);
    if (!exists) return { ok: false, error: 'Saved location not found.' };
    if (!col.locationIds.includes(locationId)) {
      col.locationIds.push(locationId);
      col.updatedAt = new Date().toISOString();
      await this._putStore(STORAGE_STORES.ATLAS_COLLECTIONS, col);
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.ATLAS_COLLECTION_UPDATED, { collection: col });
    }
    return { ok: true, collection: col };
  }

  async removeLocationFromCollection(collectionId, locationId) {
    const col = this._collections.find((c) => c.id === collectionId);
    if (!col) return { ok: false, error: 'Collection not found.' };
    col.locationIds = col.locationIds.filter((id) => id !== locationId);
    col.updatedAt = new Date().toISOString();
    await this._putStore(STORAGE_STORES.ATLAS_COLLECTIONS, col);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_COLLECTION_UPDATED, { collection: col });
    return { ok: true, collection: col };
  }

  /**
   * Deleting a collection strictly preserves all saved locations inside it.
   */
  async deleteCollection(id) {
    const before = this._collections.length;
    this._collections = this._collections.filter((c) => c.id !== id);
    if (this._collections.length === before) return { ok: false, error: 'Collection not found.' };
    await this._deleteStore(STORAGE_STORES.ATLAS_COLLECTIONS, id);
    this._recordUpdate(`Deleted collection ${id} (saved locations preserved)`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_COLLECTION_DELETED, { collectionId: id });
    return { ok: true };
  }

  focusCollectionOnMap(collectionId) {
    const col = this._collections.find((c) => c.id === collectionId);
    if (!col) return { ok: false, error: 'Collection not found.' };
    const locs = this.getSavedLocations().filter((l) => col.locationIds.includes(l.id));
    if (locs.length === 0) return { ok: false, error: 'Collection has no saved locations to focus.' };
    const avgLat = locs.reduce((s, l) => s + l.latitude, 0) / locs.length;
    const avgLon = locs.reduce((s, l) => s + l.longitude, 0) / locs.length;
    this.setViewport({ latitude: avgLat, longitude: avgLon, zoom: 13 });
    return { ok: true, count: locs.length };
  }

  exportCollectionJson(collectionId) {
    const col = this._collections.find((c) => c.id === collectionId);
    if (!col) return { ok: false, error: 'Collection not found.' };
    const locs = this.getSavedLocations().filter((l) => col.locationIds.includes(l.id));
    return {
      ok: true,
      fileName: `arcanis-atlas-collection-${col.id.toLowerCase()}.json`,
      json: JSON.stringify({ exportedAt: new Date().toISOString(), collection: col, locations: locs }, null, 2),
    };
  }

  // ---- Selection, Mission Integration & Geo Detail Panel ----

  selectItem(kind, id) {
    if (kind === 'location') {
      const loc = this.getSavedLocations().find((l) => l.id === id);
      if (!loc) return null;
      this._selectedItem = { kind: 'location', id: loc.id, record: loc };
      this.locationEngine.selectLocation(loc.id);
    } else if (kind === 'marker') {
      const mk = this._markers.find((m) => m.id === id);
      if (!mk) return null;
      this._selectedItem = { kind: 'marker', id: mk.id, record: mk };
    } else {
      this._selectedItem = null;
    }
    this._syncState();
    return this.getSelectedDetails();
  }

  getSelectedDetails() {
    if (!this._selectedItem) return null;
    const { kind, id } = this._selectedItem;
    const record =
      kind === 'location'
        ? this.getSavedLocations().find((l) => l.id === id)
        : this._markers.find((m) => m.id === id);
    if (!record) return null;

    const mission = record.missionId && this.missionEngine?.getMission ? this.missionEngine.getMission(record.missionId) : null;
    const relatedMarkers = this._markers.filter((m) => {
      if (kind === 'marker' && m.id === record.id) return false;
      if (record.missionId && m.missionId === record.missionId) return true;
      const dLat = Math.abs(m.latitude - record.latitude);
      const dLon = Math.abs(m.longitude - record.longitude);
      return dLat < 0.02 && dLon < 0.02;
    });

    return {
      kind,
      id: record.id,
      name: record.name,
      latitude: record.latitude,
      longitude: record.longitude,
      address: record.address || GEO_INFO_PROVENANCE.UNAVAILABLE,
      category: record.category || 'Saved Places',
      description: record.description || '',
      notes: record.notes || '',
      tags: Array.isArray(record.tags) ? record.tags : [],
      sourceType: record.sourceType || record.source || GEO_INFO_PROVENANCE.USER_ENTERED,
      mission: mission ? { id: mission.id, name: mission.name, status: mission.status, priority: mission.priority } : null,
      relatedMarkers: relatedMarkers.slice(0, 10),
      createdAt: record.createdAt || null,
      updatedAt: record.updatedAt || null,
    };
  }

  focusMissionLocations(missionId) {
    this.setMissionFilter(missionId || 'all');
    const locs = this.getSavedLocations({ missionId });
    const mks = this.getMarkers({ missionId });
    const pts = [...locs, ...mks];
    if (pts.length > 0) {
      this.setViewport({ latitude: pts[0].latitude, longitude: pts[0].longitude, zoom: 14 });
      if (locs[0]) this.selectItem('location', locs[0].id);
      else if (mks[0]) this.selectItem('marker', mks[0].id);
    }
    return { ok: true, count: pts.length };
  }

  // ---- Geographical Search ----

  async search(query, { includeExternal = false } = {}) {
    const guard = this._guardActive();
    if (guard) return guard;

    const local = this.searchService.searchLocal(query, {
      savedLocations: this.getSavedLocations(),
      markers: this._markers,
    });

    let external = [];
    let message = local.length > 0 ? `Found ${local.length} local match(es).` : 'No matching saved locations or markers.';
    let status = local.length > 0 ? 'ready' : 'empty';

    if (includeExternal) {
      const online = Boolean(this.stateManager.getSlice('system')?.online);
      const extRes = await this.searchService.searchExternalPlaces(query, { online });
      if (extRes.ok) {
        external = extRes.results;
        status = 'ready';
        message = `${local.length} local + ${external.length} geocoded result(s) (OpenStreetMap Nominatim).`;
      } else {
        message = local.length > 0 ? `${local.length} local match(es). ${extRes.message}` : extRes.message;
        status = local.length > 0 ? 'partial' : 'error';
      }
    }

    this._searchResults = [...local, ...external];
    this._searchStatus = status;
    this._searchMessage = message;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_SEARCH_COMPLETED, {
      query: sanitizeText(query, 80),
      count: this._searchResults.length,
      status,
    });
    return { ok: this._searchResults.length > 0, status, message, results: this._searchResults };
  }

  // ---- Export, Import & Information Sharing ----

  exportAllAtlasJson() {
    const locations = this.getSavedLocations();
    const payload = {
      format: 'ARCANIS_ATLAS_EXPORT',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      locations,
      markers: this._markers,
      collections: this._collections,
    };
    return {
      ok: true,
      fileName: `arcanis-atlas-data-${new Date().toISOString().slice(0, 10)}.json`,
      json: JSON.stringify(payload, null, 2),
      counts: {
        locations: locations.length,
        markers: this._markers.length,
        collections: this._collections.length,
      },
    };
  }

  async importAtlasJson(rawOrString) {
    const guard = this._guardActive();
    if (guard) return guard;

    let parsed = rawOrString;
    if (typeof rawOrString === 'string') {
      try {
        parsed = JSON.parse(rawOrString);
      } catch {
        return { ok: false, error: 'Invalid JSON syntax in Atlas import file.' };
      }
    }

    const check = validateAtlasImportPayload(parsed);
    if (!check.valid) return { ok: false, error: check.error };

    let importedLocations = 0;
    let importedMarkers = 0;
    let importedCollections = 0;
    let skipped = 0;

    for (const loc of check.locations) {
      const res = await this.locationEngine.addSavedLocation({
        id: loc.id,
        name: loc.name,
        latitude: loc.latitude,
        longitude: loc.longitude,
        description: loc.description || '',
        category: loc.category || 'Saved Places',
        address: loc.address || '',
        tags: loc.tags || [],
        notes: loc.notes || '',
        missionId: loc.missionId && this._missionExists(loc.missionId) ? loc.missionId : null,
        source: loc.source || GEO_INFO_PROVENANCE.USER_ENTERED,
      });
      if (res.ok) importedLocations += 1;
      else skipped += 1;
    }

    for (const mk of check.markers) {
      const res = await this.createMarker({
        ...mk,
        id: null, // Prevent duplicate ID collision on import
        missionId: mk.missionId && this._missionExists(mk.missionId) ? mk.missionId : null,
      });
      if (res.ok) importedMarkers += 1;
      else skipped += 1;
    }

    for (const col of check.collections) {
      const res = await this.createCollection(col);
      if (res.ok) importedCollections += 1;
      else skipped += 1;
    }

    this._recordUpdate(`Imported Atlas data (${importedLocations} loc, ${importedMarkers} markers, ${importedCollections} collections)`);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ATLAS_DATA_IMPORTED, {
      importedLocations,
      importedMarkers,
      importedCollections,
      skipped,
    });
    return { ok: true, importedLocations, importedMarkers, importedCollections, skipped };
  }

  /**
   * Package selected location/marker into ARCANIS Information Sharing (explicit confirmation only).
   */
  async shareSelectedLocation({ confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation is required before sharing location data.' };
    }
    const details = this.getSelectedDetails();
    if (!details) return { ok: false, error: 'Select a saved location or marker first.' };
    if (!this.infoSharingManager?.createTextOrNotePackage) {
      return { ok: false, error: 'Information Sharing Manager is unavailable.' };
    }
    const payload = {
      name: details.name,
      kind: details.kind,
      category: details.category,
      latitude: details.latitude,
      longitude: details.longitude,
      address: details.address,
      description: details.description,
      notes: details.notes,
      missionId: details.mission?.id || null,
      sourceType: details.sourceType,
    };
    return this.infoSharingManager.createTextOrNotePackage({
      packageName: `Atlas Location — ${details.name}`,
      packageType: PACKAGE_TYPES.LOCATION_INFO,
      text: JSON.stringify(payload, null, 2),
      isSensitive: true,
    });
  }

  destroy() {
    this.searchService.destroy();
    for (const u of this._unsubs) u();
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal ----

  _missionExists(missionId) {
    if (!this.missionEngine?.getMission) return true;
    return Boolean(this.missionEngine.getMission(missionId));
  }

  _recordUpdate(summary) {
    this._recentUpdates = [
      { summary: sanitizeText(summary, 160), timestamp: new Date().toISOString() },
      ...this._recentUpdates,
    ].slice(0, MAX_RECENT_UPDATES);
  }

  _attachListeners() {
    const sync = () => this._syncState();
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.NETWORK_STATUS_CHANGED, sync));
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_MODULE_CHANGED, sync));
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_RECOVERY_EXECUTED, sync));
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.LOCATION_SAVED, sync));
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.LOCATION_DELETED, sync));
    this._unsubs.push(this.eventManager.on(SYSTEM_EVENTS.LOCATION_UPDATED, sync));
  }

  _registerAgent() {
    if (!this.communicationProtocol || this.communicationProtocol.registry?.getAgent('arcanis-atlas')) return;
    this.communicationProtocol.registerAgent(
      {
        id: 'arcanis-atlas',
        name: 'ARCANIS Atlas Agent',
        type: 'intelligence',
        description: 'Experimental geographical intelligence system managing saved locations, markers, collections, and mission mapping.',
        capabilities: ['interactive-map', 'saved-locations', 'custom-markers', 'collections', 'mission-mapping'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._markers.length} markers`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = {
          activeBaseLayer: this._prefs.activeBaseLayer,
          savedLocations: this.getSavedLocations().length,
          markers: this._markers.length,
          collections: this._collections.length,
        };
        ack('ARCANIS Atlas status returned');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'arcanis-atlas') {
          this.communicationProtocol.sendMessage({
            senderId: 'arcanis-atlas',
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

  async _putStore(store, record) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(store, record);
    } catch {
      // Non-fatal
    }
  }

  async _deleteStore(store, id) {
    if (!this.storageService) return;
    try {
      await this.storageService.deleteRecord(store, id);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersistedStores() {
    if (!this.storageService) return;
    try {
      const mks = await this.storageService.getAllRecords(STORAGE_STORES.ATLAS_MARKERS);
      if (Array.isArray(mks)) {
        this._markers = mks
          .filter((m) => m && typeof m.id === 'string')
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
          .slice(0, MAX_MARKERS);
      }
    } catch {
      this._markers = [];
    }
    try {
      const cols = await this.storageService.getAllRecords(STORAGE_STORES.ATLAS_COLLECTIONS);
      if (Array.isArray(cols)) {
        this._collections = cols
          .filter((c) => c && typeof c.id === 'string')
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
          .slice(0, MAX_COLLECTIONS);
      }
    } catch {
      this._collections = [];
    }
  }

  _loadPrefs() {
    if (!this.storageService) return;
    const raw = this.storageService.getLocal(STORAGE_KEYS.ATLAS_PREFS, null);
    this._prefs = validateAtlasPrefs(raw);
  }

  _savePrefs() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.ATLAS_PREFS, this._prefs);
    } catch {
      // Non-fatal
    }
  }

  _syncState() {
    const locSnap = this.locationEngine?.getSnapshot?.() || { savedLocations: [], history: [] };
    const savedLocations = locSnap.savedLocations || [];
    const missionLocationCount =
      savedLocations.filter((l) => l.missionId).length + this._markers.filter((m) => m.missionId).length;
    const online = Boolean(this.stateManager.getSlice('system')?.online);

    this.stateManager.updateSlice('atlas', {
      initialized: this._initialized,
      disabledByOverride: this.isDisabledByOverride(),
      connectivity: online ? 'online' : 'offline',
      tileStatus: this._tileStatus,
      viewport: { ...this._prefs.viewport },
      activeBaseLayer: this._prefs.activeBaseLayer,
      overlays: { ...this._prefs.overlays },
      missionFilterId: this._prefs.missionFilterId,
      selectedItem: this.getSelectedDetails(),
      markers: this._markers.map((m) => ({ ...m })),
      collections: this.getCollections(),
      customCategories: [...this._prefs.customCategories],
      searchResults: this._searchResults.slice(),
      searchStatus: this._searchStatus,
      searchMessage: this._searchMessage,
      recentUpdates: this._recentUpdates.slice(),
      stats: {
        savedLocations: savedLocations.length,
        totalMarkers: this._markers.length,
        collections: this._collections.length,
        missionLocations: missionLocationCount,
        historyCount: (locSnap.history || []).length,
      },
      lastError: this._lastError,
    });

    if (this.communicationProtocol?.registry?.getAgent('arcanis-atlas')) {
      this.communicationProtocol.updateAgentStatus(
        'arcanis-atlas',
        this.isDisabledByOverride() ? AGENT_STATES.PAUSED : AGENT_STATES.ONLINE,
        `${savedLocations.length} loc · ${this._markers.length} markers`
      );
    }
  }
}
