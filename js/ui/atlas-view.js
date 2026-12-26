/**
 * ARCANIS — The Arcane Vision Engine
 * ARCANIS Atlas Dashboard & Interactive Map UI Controller (Phase 06 — Milestone 02)
 *
 * Manages the unlocked `data-view="atlas"` view:
 * 1. Atlas Dashboard Stats & Interactive Canvas 2D Web Mercator Map HUD
 * 2. Map Controls (Zoom, Pan, Touch Pinch, Reset, Current Location, Pick Mode, Fullscreen)
 * 3. Map Layer Selector (Standard OSM, OpenTopoMap Terrain, Esri Aerial, Offline Grid) & Overlays
 * 4. Debounced Geographical Search (Local + Direct Coords + Rate-Limited Nominatim)
 * 5. Geographical Information Panel with Explicit Provenance & Share Button
 * 6. Saved Location Manager (CRUD, Search/Filter/Sort, JSON Export/Import)
 * 7. Custom Map Marker Manager (CRUD, Icons, Colors, Custom Categories, Filter)
 * 8. Location Collections Manager (Create, Rename, Add/Remove, Focus, Export, Safe Delete)
 * 9. Opt-In Location History & Recent Updates
 */

import { APP_MODES, SYSTEM_EVENTS } from '../utils/constants.js';
import {
  ATLAS_MAP_LAYERS,
  ATLAS_MARKER_COLORS,
  ATLAS_MARKER_ICONS,
  GEO_INFO_PROVENANCE,
} from '../atlas/atlas-schema.js';
import { AtlasMapRenderer } from '../atlas/atlas-map-renderer.js';

export const MODULE_META = Object.freeze({
  name: 'AtlasView',
  milestone: 'Phase 06 — Milestone 02',
  implemented: true,
});

function formatShortTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 8)}`;
}

function downloadJson(fileName, json) {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class AtlasView {
  /**
   * @param {{
   *   atlasEngine: import('../atlas/atlas-engine.js').AtlasEngine,
   *   missionEngine?: import('../missions/mission-info-engine.js').MissionInformationEngine | null,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   onNavigate?: (mode: string) => void,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ atlasEngine, missionEngine = null, stateManager, eventManager, onNavigate = null, onConfirmAction = null }) {
    this.atlasEngine = atlasEngine;
    this.missionEngine = missionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.onNavigate = onNavigate;
    this.onConfirmAction = onConfirmAction;

    this.el = {};
    this.renderer = null;
    this._mounted = false;
    this._pickMode = false;
    this._locFilters = { search: '', category: 'all', sortBy: 'date-desc' };
    this._mkFilterCat = 'all';
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      connectivityBadge: $('atl-connectivity-badge'),
      overrideNotice: $('atl-override-notice'),
      statLocations: $('atl-stat-locations'),
      statMarkers: $('atl-stat-markers'),
      statCollections: $('atl-stat-collections'),
      statMissions: $('atl-stat-missions'),
      statLayer: $('atl-stat-layer'),
      statCurLoc: $('atl-stat-curloc'),

      mapWrapper: $('atl-map-wrapper'),
      mapCanvas: $('atl-map-canvas'),
      mapCoords: $('atl-map-coords'),
      tileStatusNote: $('atl-tile-status-note'),
      btnZoomIn: $('atl-btn-zoom-in'),
      btnZoomOut: $('atl-btn-zoom-out'),
      btnResetMap: $('atl-btn-reset-map'),
      btnCurLoc: $('atl-btn-cur-loc'),
      btnStopLoc: $('atl-btn-stop-loc'),
      btnPickMode: $('atl-btn-pick-mode'),
      btnFullscreen: $('atl-btn-fullscreen'),

      baseLayer: $('atl-base-layer'),
      layerProviderNote: $('atl-layer-provider-note'),
      ovSaved: $('atl-ov-saved'),
      ovMarkers: $('atl-ov-markers'),
      ovMissions: $('atl-ov-missions'),
      missionFilter: $('atl-mission-filter'),

      searchInput: $('atl-search-input'),
      btnSearchLocal: $('atl-btn-search-local'),
      btnSearchExternal: $('atl-btn-search-external'),
      searchStatus: $('atl-search-status'),
      searchResults: $('atl-search-results'),

      detailEmpty: $('atl-detail-empty'),
      detailCard: $('atl-detail-card'),
      detailName: $('atl-detail-name'),
      detailProvenance: $('atl-detail-provenance'),
      detailCoords: $('atl-detail-coords'),
      detailAddress: $('atl-detail-address'),
      detailCategory: $('atl-detail-category'),
      detailMission: $('atl-detail-mission'),
      detailNotes: $('atl-detail-notes'),
      detailRelated: $('atl-detail-related'),
      detailMeta: $('atl-detail-meta'),
      btnShareSelected: $('atl-btn-share-selected'),
      btnFocusSelected: $('atl-btn-focus-selected'),

      locForm: $('atl-loc-form'),
      locEditId: $('atl-loc-edit-id'),
      locName: $('atl-loc-name'),
      locLat: $('atl-loc-lat'),
      locLon: $('atl-loc-lon'),
      locCategory: $('atl-loc-category'),
      locMission: $('atl-loc-mission'),
      locAddress: $('atl-loc-address'),
      locTags: $('atl-loc-tags'),
      locDesc: $('atl-loc-desc'),
      locNotes: $('atl-loc-notes'),
      locBtnSubmit: $('atl-loc-btn-submit'),
      locBtnCancel: $('atl-loc-btn-cancel'),
      locFilterSearch: $('atl-loc-filter-search'),
      locFilterCat: $('atl-loc-filter-cat'),
      locSort: $('atl-loc-sort'),
      btnExportAll: $('atl-btn-export-all'),
      btnImportAll: $('atl-btn-import-all'),
      inputImportAll: $('atl-input-import-all'),
      locList: $('atl-loc-list'),
      locEmpty: $('atl-loc-empty'),

      mkForm: $('atl-mk-form'),
      mkEditId: $('atl-mk-edit-id'),
      mkName: $('atl-mk-name'),
      mkLat: $('atl-mk-lat'),
      mkLon: $('atl-mk-lon'),
      mkCategory: $('atl-mk-category'),
      mkIcon: $('atl-mk-icon'),
      mkColor: $('atl-mk-color'),
      mkMission: $('atl-mk-mission'),
      mkDesc: $('atl-mk-desc'),
      mkNotes: $('atl-mk-notes'),
      mkBtnSubmit: $('atl-mk-btn-submit'),
      mkBtnCancel: $('atl-mk-btn-cancel'),
      customCatInput: $('atl-custom-cat-input'),
      btnAddCustomCat: $('atl-btn-add-custom-cat'),
      mkFilterCat: $('atl-mk-filter-cat'),
      mkList: $('atl-mk-list'),
      mkEmpty: $('atl-mk-empty'),

      colForm: $('atl-col-form'),
      colName: $('atl-col-name'),
      colCategory: $('atl-col-category'),
      colDesc: $('atl-col-desc'),
      colList: $('atl-col-list'),
      colEmpty: $('atl-col-empty'),

      histToggle: $('atl-hist-toggle'),
      histRetention: $('atl-hist-retention'),
      btnExportHist: $('atl-btn-export-hist'),
      btnClearHist: $('atl-btn-clear-hist'),
      histList: $('atl-hist-list'),
      histEmpty: $('atl-hist-empty'),

      recentList: $('atl-recent-list'),
      recentEmpty: $('atl-recent-empty'),
    };

    this._initMapRenderer();
    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _initMapRenderer() {
    if (!this.el.mapCanvas) return;
    this.renderer = new AtlasMapRenderer({
      canvas: this.el.mapCanvas,
      onViewportChange: (vp) => {
        this.atlasEngine.setViewport(vp);
      },
      onSelectItem: (item) => {
        this.atlasEngine.selectItem(item.kind, item.id);
        this._toast(`Selected ${item.kind}: ${item.name}`, 'cyan');
      },
      onMapClick: (coords) => {
        if (this._pickMode) {
          if (this.el.locLat) this.el.locLat.value = String(coords.latitude);
          if (this.el.locLon) this.el.locLon.value = String(coords.longitude);
          if (this.el.mkLat) this.el.mkLat.value = String(coords.latitude);
          if (this.el.mkLon) this.el.mkLon.value = String(coords.longitude);
          this._setPickMode(false);
          this._toast(`Picked coordinates: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`, 'cyan');
        }
      },
      onCursorMove: (coords) => {
        if (this.el.mapCoords) {
          this.el.mapCoords.textContent = `Cursor: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
        }
      },
      onTileStatusChange: (status, note) => {
        this.atlasEngine.setTileStatus(status);
        if (this.el.tileStatusNote && note) this.el.tileStatusNote.textContent = note;
      },
    });
    this.renderer.attach(this.el.mapCanvas);
  }

  _setPickMode(active) {
    this._pickMode = Boolean(active);
    this.renderer?.setPickCoordinateMode(this._pickMode);
    if (this.el.btnPickMode) {
      this.el.btnPickMode.textContent = this._pickMode ? 'Cancel Pick Mode' : 'Tap Map for Coords';
      this.el.btnPickMode.classList.toggle('hud-btn--primary', this._pickMode);
    }
  }

  _toast(message, variant = 'cyan') {
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, { message, variant });
  }

  _confirm(cfg) {
    if (typeof this.onConfirmAction === 'function') this.onConfirmAction(cfg);
    else if (typeof cfg.onConfirm === 'function') void cfg.onConfirm();
  }

  _bindEvents() {
    this.el.btnZoomIn?.addEventListener('click', () => this.renderer?.zoomIn());
    this.el.btnZoomOut?.addEventListener('click', () => this.renderer?.zoomOut());
    this.el.btnResetMap?.addEventListener('click', () => {
      const vp = this.atlasEngine.resetViewport();
      this.renderer?.setViewport(vp);
      this._toast('Map viewport reset to default.', 'default');
    });

    this.el.btnCurLoc?.addEventListener('click', async () => {
      const res = await this.atlasEngine.requestCurrentLocation();
      if (res.ok && res.location) {
        this._toast(`Current location updated (±${res.location.accuracyMeters ?? '?'}m).`, 'cyan');
      } else {
        this._toast(res.error || 'Unable to fetch current location.', 'warn');
      }
    });

    this.el.btnStopLoc?.addEventListener('click', () => {
      this.atlasEngine.stopLocationUpdates();
      this._toast('Location updates stopped.', 'default');
    });

    this.el.btnPickMode?.addEventListener('click', () => {
      this._setPickMode(!this._pickMode);
      if (this._pickMode) this._toast('Tap anywhere on the map to fill Latitude & Longitude.', 'cyan');
    });

    this.el.btnFullscreen?.addEventListener('click', async () => {
      const target = this.el.mapWrapper;
      if (!target) return;
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else if (typeof target.requestFullscreen === 'function') {
          await target.requestFullscreen();
          setTimeout(() => this.renderer?.scheduleRender(), 150);
        } else {
          this._toast('Fullscreen API is not supported on this browser.', 'warn');
        }
      } catch {
        this._toast('Unable to toggle fullscreen mode.', 'warn');
      }
    });

    this.el.baseLayer?.addEventListener('change', (e) => {
      const res = this.atlasEngine.setBaseLayer(e.target.value);
      if (res.ok) {
        this.renderer?.setBaseLayer(e.target.value);
        this._toast(`Switched map layer: ${res.layer.name}`, 'cyan');
      } else {
        this._toast(res.error, 'error');
      }
    });

    this.el.ovSaved?.addEventListener('change', (e) => this.atlasEngine.setOverlayVisibility('savedLocations', e.target.checked));
    this.el.ovMarkers?.addEventListener('change', (e) => this.atlasEngine.setOverlayVisibility('customMarkers', e.target.checked));
    this.el.ovMissions?.addEventListener('change', (e) => this.atlasEngine.setOverlayVisibility('missionLayer', e.target.checked));
    this.el.missionFilter?.addEventListener('change', (e) => {
      const val = e.target.value || 'all';
      if (val === 'all') this.atlasEngine.setMissionFilter('all');
      else this.atlasEngine.focusMissionLocations(val);
    });

    // Debounced Geographical Search
    this.el.searchInput?.addEventListener('input', () => {
      this.atlasEngine.searchService.debounce(() => {
        const q = this.el.searchInput?.value || '';
        if (q.trim()) void this.atlasEngine.search(q, { includeExternal: false });
      }, 400);
    });
    this.el.btnSearchLocal?.addEventListener('click', async () => {
      const q = this.el.searchInput?.value || '';
      await this.atlasEngine.search(q, { includeExternal: false });
    });
    this.el.btnSearchExternal?.addEventListener('click', async () => {
      const q = this.el.searchInput?.value || '';
      const res = await this.atlasEngine.search(q, { includeExternal: true });
      if (!res.ok) this._toast(res.message || 'No geocoded places found.', 'warn');
    });

    // Selected Item Actions
    this.el.btnFocusSelected?.addEventListener('click', () => {
      const d = this.atlasEngine.getSelectedDetails();
      if (!d) return;
      this.atlasEngine.setViewport({ latitude: d.latitude, longitude: d.longitude, zoom: 15 });
      this.renderer?.setViewport({ latitude: d.latitude, longitude: d.longitude, zoom: 15 });
    });

    this.el.btnShareSelected?.addEventListener('click', () => {
      const d = this.atlasEngine.getSelectedDetails();
      if (!d) return;
      this._confirm({
        title: `Share Location "${d.name}"`,
        message: 'Create a shareable ARCANIS Information Package containing these coordinates and notes?',
        confirmLabel: 'Create Share Package',
        onConfirm: async () => {
          const res = await this.atlasEngine.shareSelectedLocation({ confirmed: true });
          this._toast(
            res.ok ? 'Location packaged into Communication → Information Sharing.' : res.error || 'Unable to share location.',
            res.ok ? 'cyan' : 'error'
          );
          if (res.ok && typeof this.onNavigate === 'function') this.onNavigate(APP_MODES.COMMUNICATION);
        },
      });
    });

    // Saved Locations Form & Filters
    this.el.locForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = this.el.locEditId?.value || '';
      const payload = {
        name: this.el.locName?.value || '',
        latitude: this.el.locLat?.value,
        longitude: this.el.locLon?.value,
        category: this.el.locCategory?.value || 'Saved Places',
        missionId: this.el.locMission?.value || null,
        address: this.el.locAddress?.value || '',
        tags: this.el.locTags?.value || '',
        description: this.el.locDesc?.value || '',
        notes: this.el.locNotes?.value || '',
        source: GEO_INFO_PROVENANCE.USER_ENTERED,
      };
      const res = editId
        ? await this.atlasEngine.updateLocation(editId, payload)
        : await this.atlasEngine.addLocation(payload);
      if (res.ok) {
        this._resetLocForm();
        this._toast(editId ? 'Saved location updated.' : `Saved location "${res.location.name}".`, 'cyan');
      } else {
        this._toast(res.error || 'Invalid location details.', 'error');
      }
    });
    this.el.locBtnCancel?.addEventListener('click', () => this._resetLocForm());

    this.el.locFilterSearch?.addEventListener('input', (e) => {
      this._locFilters.search = e.target.value || '';
      this._renderSavedLocations();
    });
    this.el.locFilterCat?.addEventListener('change', (e) => {
      this._locFilters.category = e.target.value || 'all';
      this._renderSavedLocations();
    });
    this.el.locSort?.addEventListener('change', (e) => {
      this._locFilters.sortBy = e.target.value || 'date-desc';
      this._renderSavedLocations();
    });

    this.el.btnExportAll?.addEventListener('click', () => {
      const exp = this.atlasEngine.exportAllAtlasJson();
      downloadJson(exp.fileName, exp.json);
      this._toast(`Exported ${exp.fileName} (${exp.counts.locations} loc, ${exp.counts.markers} markers).`, 'cyan');
    });
    this.el.btnImportAll?.addEventListener('click', () => this.el.inputImportAll?.click());
    this.el.inputImportAll?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = await this.atlasEngine.importAtlasJson(text);
        this._toast(
          res.ok
            ? `Imported ${res.importedLocations} locations, ${res.importedMarkers} markers, ${res.importedCollections} collections.`
            : res.error,
          res.ok ? 'cyan' : 'error'
        );
      } catch {
        this._toast('Failed reading selected Atlas JSON file.', 'error');
      } finally {
        e.target.value = '';
      }
    });

    // Custom Markers Form & Custom Categories
    this.el.mkForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = this.el.mkEditId?.value || '';
      const payload = {
        name: this.el.mkName?.value || '',
        latitude: this.el.mkLat?.value,
        longitude: this.el.mkLon?.value,
        category: this.el.mkCategory?.value || 'Saved Places',
        icon: this.el.mkIcon?.value || 'pin',
        color: this.el.mkColor?.value || '#00E5FF',
        missionId: this.el.mkMission?.value || null,
        description: this.el.mkDesc?.value || '',
        notes: this.el.mkNotes?.value || '',
      };
      const res = editId
        ? await this.atlasEngine.updateMarker(editId, payload)
        : await this.atlasEngine.createMarker(payload);
      if (res.ok) {
        this._resetMarkerForm();
        this._toast(editId ? 'Custom marker updated.' : `Created marker "${res.marker.name}".`, 'cyan');
      } else {
        this._toast(res.error || 'Invalid marker input.', 'error');
      }
    });
    this.el.mkBtnCancel?.addEventListener('click', () => this._resetMarkerForm());

    this.el.btnAddCustomCat?.addEventListener('click', () => {
      const val = this.el.customCatInput?.value || '';
      const res = this.atlasEngine.addCustomCategory(val);
      if (res.ok) {
        if (this.el.customCatInput) this.el.customCatInput.value = '';
        this._toast(`Added custom category "${val.trim()}".`, 'cyan');
      } else {
        this._toast(res.error, 'error');
      }
    });

    this.el.mkFilterCat?.addEventListener('change', (e) => {
      this._mkFilterCat = e.target.value || 'all';
      this._renderMarkers();
    });

    // Location Collections
    this.el.colForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await this.atlasEngine.createCollection({
        name: this.el.colName?.value || '',
        category: this.el.colCategory?.value || 'Custom',
        description: this.el.colDesc?.value || '',
      });
      if (res.ok) {
        this.el.colForm.reset();
        this._toast(`Created collection "${res.collection.name}".`, 'cyan');
      } else {
        this._toast(res.error, 'error');
      }
    });

    // Opt-In Location History
    this.el.histToggle?.addEventListener('change', (e) => {
      const enabled = this.atlasEngine.setHistoryEnabled(e.target.checked);
      this._toast(`Opt-in Location History ${enabled ? 'enabled' : 'disabled'}.`, enabled ? 'warn' : 'default');
    });
    this.el.histRetention?.addEventListener('change', (e) => {
      const n = this.atlasEngine.setHistoryRetentionLimit(e.target.value);
      this._toast(`History retention limit set to ${n} entries.`, 'default');
    });
    this.el.btnExportHist?.addEventListener('click', () => {
      const exp = this.atlasEngine.exportLocationHistoryJson();
      downloadJson(exp.fileName, exp.json);
      this._toast(`Exported ${exp.fileName}.`, 'cyan');
    });
    this.el.btnClearHist?.addEventListener('click', () => {
      this._confirm({
        title: 'Clear Opt-In Location History',
        message: 'Remove all recorded browser location fixes from local IndexedDB? Saved locations and markers are preserved.',
        confirmLabel: 'Clear History',
        onConfirm: async () => {
          await this.atlasEngine.clearLocationHistory();
          this._toast('Location history cleared.', 'warn');
        },
      });
    });
  }

  _resetLocForm() {
    this.el.locForm?.reset();
    if (this.el.locEditId) this.el.locEditId.value = '';
    if (this.el.locBtnSubmit) this.el.locBtnSubmit.textContent = 'Save Location';
    if (this.el.locBtnCancel) this.el.locBtnCancel.hidden = true;
  }

  _resetMarkerForm() {
    this.el.mkForm?.reset();
    if (this.el.mkEditId) this.el.mkEditId.value = '';
    if (this.el.mkBtnSubmit) this.el.mkBtnSubmit.textContent = 'Create Marker';
    if (this.el.mkBtnCancel) this.el.mkBtnCancel.hidden = true;
  }

  render(state) {
    if (!this._mounted || !this.atlasEngine) return;
    const atl = state?.atlas;
    if (!atl) return;
    const locSnap = this.atlasEngine.locationEngine?.getSnapshot?.() || {};

    this._renderHeaderAndStats(atl, locSnap);
    this._syncSelectors(state, atl);
    this._syncMapCanvas(atl, locSnap);
    this._renderSearchResults(atl);
    this._renderDetailPanel(atl.selectedItem);
    this._renderSavedLocations();
    this._renderMarkers();
    this._renderCollections(atl);
    this._renderHistoryAndRecent(atl, locSnap);
  }

  _renderHeaderAndStats(atl, locSnap) {
    if (this.el.connectivityBadge) {
      const online = atl.connectivity === 'online';
      this.el.connectivityBadge.textContent = atl.disabledByOverride
        ? 'DISABLED BY OVERRIDE'
        : online
          ? 'ONLINE · TILES READY'
          : 'OFFLINE · LOCAL GRID';
      this.el.connectivityBadge.className = `hud-status hud-status--${
        atl.disabledByOverride ? 'error' : online ? 'ready' : 'warn'
      }`;
    }
    if (this.el.overrideNotice) {
      this.el.overrideNotice.hidden = !atl.disabledByOverride;
    }

    if (this.el.statLocations) this.el.statLocations.textContent = String(atl.stats?.savedLocations ?? 0);
    if (this.el.statMarkers) this.el.statMarkers.textContent = String(atl.stats?.totalMarkers ?? 0);
    if (this.el.statCollections) this.el.statCollections.textContent = String(atl.stats?.collections ?? 0);
    if (this.el.statMissions) this.el.statMissions.textContent = String(atl.stats?.missionLocations ?? 0);

    const layer = ATLAS_MAP_LAYERS[atl.activeBaseLayer] || ATLAS_MAP_LAYERS.standard;
    if (this.el.statLayer) this.el.statLayer.textContent = layer.shortName;
    if (this.el.layerProviderNote) this.el.layerProviderNote.textContent = layer.providerNote;

    if (this.el.statCurLoc) {
      this.el.statCurLoc.textContent = locSnap.current
        ? `${locSnap.current.latitude.toFixed(4)}, ${locSnap.current.longitude.toFixed(4)} (±${locSnap.current.accuracyMeters ?? '?'}m)`
        : `Permission: ${locSnap.permission || 'unknown'}`;
    }
  }

  _syncSelectors(state, atl) {
    if (this.el.baseLayer && this.el.baseLayer.value !== atl.activeBaseLayer) {
      this.el.baseLayer.value = atl.activeBaseLayer;
    }
    if (this.el.ovSaved) this.el.ovSaved.checked = atl.overlays?.savedLocations !== false;
    if (this.el.ovMarkers) this.el.ovMarkers.checked = atl.overlays?.customMarkers !== false;
    if (this.el.ovMissions) this.el.ovMissions.checked = atl.overlays?.missionLayer !== false;

    // Populate Category selectors dynamically
    const categories = this.atlasEngine.getAllCategories();
    const fillCats = (selectEl, includeAll) => {
      if (!selectEl) return;
      const prev = selectEl.value;
      const expectedLen = categories.length + (includeAll ? 1 : 0);
      if (selectEl.options.length === expectedLen) return;
      selectEl.replaceChildren();
      if (includeAll) {
        const opt = document.createElement('option');
        opt.value = 'all';
        opt.textContent = 'All Categories';
        selectEl.appendChild(opt);
      }
      for (const c of categories) {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        selectEl.appendChild(opt);
      }
      if (prev && [...selectEl.options].some((o) => o.value === prev)) selectEl.value = prev;
    };
    fillCats(this.el.locCategory, false);
    fillCats(this.el.mkCategory, false);
    fillCats(this.el.locFilterCat, true);
    fillCats(this.el.mkFilterCat, true);

    // Populate Mission selectors from Phase 05 Mission Engine
    const missions = state?.missions?.records || [];
    const missionSig = missions.map((m) => `${m.id}:${m.name}:${m.status}`).join('|');
    const fillMissions = (selectEl, noneLabel, noneVal) => {
      if (!selectEl) return;
      // Only rebuild when the mission list actually changed (avoids closing open dropdowns on mobile)
      if (selectEl.dataset.missionSig === missionSig && selectEl.options.length > 0) return;
      selectEl.dataset.missionSig = missionSig;
      const prev = selectEl.value;
      selectEl.replaceChildren();
      const def = document.createElement('option');
      def.value = noneVal;
      def.textContent = noneLabel;
      selectEl.appendChild(def);
      for (const m of missions) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.status})`;
        selectEl.appendChild(opt);
      }
      if (prev && [...selectEl.options].some((o) => o.value === prev)) selectEl.value = prev;
    };
    fillMissions(this.el.missionFilter, 'All Missions', 'all');
    if (this.el.missionFilter && atl.missionFilterId) this.el.missionFilter.value = atl.missionFilterId;
    fillMissions(this.el.locMission, 'None (Unassigned)', '');
    fillMissions(this.el.mkMission, 'None (Unassigned)', '');

    // Populate Marker Icons & Colors once
    if (this.el.mkIcon && this.el.mkIcon.options.length === 0) {
      for (const ic of ATLAS_MARKER_ICONS) {
        const opt = document.createElement('option');
        opt.value = ic.id;
        opt.textContent = `${ic.glyph} ${ic.label}`;
        this.el.mkIcon.appendChild(opt);
      }
    }
    if (this.el.mkColor && this.el.mkColor.options.length === 0) {
      for (const col of ATLAS_MARKER_COLORS) {
        const opt = document.createElement('option');
        opt.value = col.hex;
        opt.textContent = col.label;
        this.el.mkColor.appendChild(opt);
      }
    }
  }

  _syncMapCanvas(atl, locSnap) {
    if (!this.renderer) return;
    this.renderer.setOnline(atl.connectivity === 'online');
    if (this.renderer.baseLayerId !== atl.activeBaseLayer) {
      this.renderer.setBaseLayer(atl.activeBaseLayer);
    }
    this.renderer.setViewport(atl.viewport, { emit: false });
    const selKey = atl.selectedItem ? `${atl.selectedItem.kind === 'location' ? 'loc' : 'mk'}:${atl.selectedItem.id}` : null;
    this.renderer.setData({
      currentLocation: locSnap.current || null,
      savedLocations: locSnap.savedLocations || [],
      markers: atl.markers || [],
      overlays: atl.overlays,
      missionFilterId: atl.missionFilterId,
      selectedKey: selKey,
    });
  }

  _renderSearchResults(atl) {
    if (this.el.searchStatus) {
      this.el.searchStatus.textContent = atl.searchMessage || 'Search saved locations, custom markers, coordinates ("3.139, 101.687"), or Nominatim places.';
    }
    if (!this.el.searchResults) return;
    const list = Array.isArray(atl.searchResults) ? atl.searchResults : [];
    this.el.searchResults.replaceChildren();
    this.el.searchResults.hidden = list.length === 0;

    for (const r of list) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'ovr-profile-card__head';
      const title = document.createElement('strong');
      title.textContent = r.name;
      const tag = document.createElement('span');
      tag.className = 'hud-status hud-status--muted';
      tag.textContent = r.sourceType;
      head.append(title, tag);

      const sub = document.createElement('p');
      sub.className = 'setting-row__desc';
      sub.textContent = r.subtitle;

      const actions = document.createElement('div');
      actions.className = 'intel-actions-row';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      viewBtn.textContent = 'Focus on Map';
      viewBtn.addEventListener('click', () => {
        this.atlasEngine.setViewport({ latitude: r.latitude, longitude: r.longitude, zoom: 15 });
        if (r.kind === 'location' && r.refId) this.atlasEngine.selectItem('location', r.refId);
        if (r.kind === 'marker' && r.refId) this.atlasEngine.selectItem('marker', r.refId);
      });
      actions.appendChild(viewBtn);

      if (r.kind === 'geocoded' || r.kind === 'coordinate') {
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'hud-btn hud-btn--primary hud-btn--sm';
        saveBtn.textContent = 'Save Location';
        saveBtn.addEventListener('click', async () => {
          const saved = await this.atlasEngine.addLocation({
            name: r.name,
            latitude: r.latitude,
            longitude: r.longitude,
            address: r.address || '',
            source: r.sourceType,
          });
          this._toast(saved.ok ? `Saved "${r.name}".` : saved.error, saved.ok ? 'cyan' : 'error');
        });
        actions.appendChild(saveBtn);
      }

      li.append(head, sub, actions);
      this.el.searchResults.appendChild(li);
    }
  }

  _renderDetailPanel(detail) {
    if (!this.el.detailCard || !this.el.detailEmpty) return;
    if (!detail) {
      this.el.detailCard.hidden = true;
      this.el.detailEmpty.hidden = false;
      return;
    }
    this.el.detailEmpty.hidden = true;
    this.el.detailCard.hidden = false;

    if (this.el.detailName) this.el.detailName.textContent = `${detail.name} (${detail.kind === 'location' ? 'Saved Location' : 'Marker'})`;
    if (this.el.detailProvenance) this.el.detailProvenance.textContent = detail.sourceType;
    if (this.el.detailCoords) this.el.detailCoords.textContent = `${detail.latitude.toFixed(6)}, ${detail.longitude.toFixed(6)}`;
    if (this.el.detailAddress) this.el.detailAddress.textContent = detail.address;
    if (this.el.detailCategory) this.el.detailCategory.textContent = detail.category;
    if (this.el.detailMission) {
      this.el.detailMission.textContent = detail.mission
        ? `${detail.mission.name} (${detail.mission.status} · ${detail.mission.priority})`
        : 'None associated';
    }
    if (this.el.detailNotes) {
      this.el.detailNotes.textContent = [detail.description, detail.notes].filter(Boolean).join(' — ') || 'No notes saved.';
    }
    if (this.el.detailRelated) {
      this.el.detailRelated.textContent = detail.relatedMarkers?.length
        ? detail.relatedMarkers.map((m) => m.name).join(', ')
        : 'None nearby or linked';
    }
    if (this.el.detailMeta) {
      this.el.detailMeta.textContent = `ID: ${detail.id} · Updated: ${formatShortTime(detail.updatedAt)}`;
    }
  }

  _renderSavedLocations() {
    if (!this.el.locList || !this.el.locEmpty) return;
    const items = this.atlasEngine.getSavedLocations(this._locFilters);
    this.el.locList.replaceChildren();
    if (items.length === 0) {
      this.el.locList.hidden = true;
      this.el.locEmpty.hidden = false;
      return;
    }
    this.el.locEmpty.hidden = true;
    this.el.locList.hidden = false;

    for (const loc of items) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'ovr-profile-card__head';
      const title = document.createElement('strong');
      title.textContent = loc.name;
      const cat = document.createElement('span');
      cat.className = 'hud-status hud-status--muted';
      cat.textContent = loc.category || 'Saved Places';
      head.append(title, cat);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.textContent = `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${loc.missionId ? ` · Mission: ${loc.missionId}` : ''}`;

      const actions = document.createElement('div');
      actions.className = 'intel-actions-row';

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      focusBtn.textContent = 'View on Map';
      focusBtn.addEventListener('click', () => {
        this.atlasEngine.selectItem('location', loc.id);
        this.atlasEngine.setViewport({ latitude: loc.latitude, longitude: loc.longitude, zoom: 15 });
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        if (this.el.locEditId) this.el.locEditId.value = loc.id;
        if (this.el.locName) this.el.locName.value = loc.name;
        if (this.el.locLat) this.el.locLat.value = String(loc.latitude);
        if (this.el.locLon) this.el.locLon.value = String(loc.longitude);
        if (this.el.locCategory) this.el.locCategory.value = loc.category || 'Saved Places';
        if (this.el.locMission) this.el.locMission.value = loc.missionId || '';
        if (this.el.locAddress) this.el.locAddress.value = loc.address || '';
        if (this.el.locTags) this.el.locTags.value = (loc.tags || []).join(', ');
        if (this.el.locDesc) this.el.locDesc.value = loc.description || '';
        if (this.el.locNotes) this.el.locNotes.value = loc.notes || '';
        if (this.el.locBtnSubmit) this.el.locBtnSubmit.textContent = 'Update Location';
        if (this.el.locBtnCancel) this.el.locBtnCancel.hidden = false;
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        this._confirm({
          title: `Delete Location "${loc.name}"`,
          message: 'Permanently delete this saved location from local IndexedDB?',
          confirmLabel: 'Delete Location',
          onConfirm: async () => {
            const res = await this.atlasEngine.deleteLocation(loc.id);
            this._toast(res.ok ? 'Saved location deleted.' : res.error, res.ok ? 'warn' : 'error');
          },
        });
      });

      actions.append(focusBtn, editBtn, delBtn);
      li.append(head, meta, actions);
      this.el.locList.appendChild(li);
    }
  }

  _renderMarkers() {
    if (!this.el.mkList || !this.el.mkEmpty) return;
    const markers = this.atlasEngine.getMarkers({ category: this._mkFilterCat });
    this.el.mkList.replaceChildren();
    if (markers.length === 0) {
      this.el.mkList.hidden = true;
      this.el.mkEmpty.hidden = false;
      return;
    }
    this.el.mkEmpty.hidden = true;
    this.el.mkList.hidden = false;

    for (const mk of markers) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'ovr-profile-card__head';
      const title = document.createElement('strong');
      title.textContent = mk.name;
      title.style.color = mk.color || '#00E5FF';
      const cat = document.createElement('span');
      cat.className = 'hud-status hud-status--muted';
      cat.textContent = mk.category;
      head.append(title, cat);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.textContent = `${mk.latitude.toFixed(5)}, ${mk.longitude.toFixed(5)}${mk.missionId ? ` · Mission: ${mk.missionId}` : ''}`;

      const actions = document.createElement('div');
      actions.className = 'intel-actions-row';

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      goBtn.textContent = 'Navigate';
      goBtn.addEventListener('click', () => {
        this.atlasEngine.selectItem('marker', mk.id);
        this.atlasEngine.setViewport({ latitude: mk.latitude, longitude: mk.longitude, zoom: 15 });
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        if (this.el.mkEditId) this.el.mkEditId.value = mk.id;
        if (this.el.mkName) this.el.mkName.value = mk.name;
        if (this.el.mkLat) this.el.mkLat.value = String(mk.latitude);
        if (this.el.mkLon) this.el.mkLon.value = String(mk.longitude);
        if (this.el.mkCategory) this.el.mkCategory.value = mk.category;
        if (this.el.mkIcon) this.el.mkIcon.value = mk.icon;
        if (this.el.mkColor) this.el.mkColor.value = mk.color;
        if (this.el.mkMission) this.el.mkMission.value = mk.missionId || '';
        if (this.el.mkDesc) this.el.mkDesc.value = mk.description || '';
        if (this.el.mkNotes) this.el.mkNotes.value = mk.notes || '';
        if (this.el.mkBtnSubmit) this.el.mkBtnSubmit.textContent = 'Update Marker';
        if (this.el.mkBtnCancel) this.el.mkBtnCancel.hidden = false;
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        this._confirm({
          title: `Delete Marker "${mk.name}"`,
          message: 'Remove this custom map marker from local IndexedDB?',
          confirmLabel: 'Delete Marker',
          onConfirm: async () => {
            const res = await this.atlasEngine.deleteMarker(mk.id);
            this._toast(res.ok ? 'Marker deleted.' : res.error, res.ok ? 'warn' : 'error');
          },
        });
      });

      actions.append(goBtn, editBtn, delBtn);
      li.append(head, meta, actions);
      this.el.mkList.appendChild(li);
    }
  }

  _renderCollections(atl) {
    if (!this.el.colList || !this.el.colEmpty) return;
    const cols = Array.isArray(atl.collections) ? atl.collections : [];
    const savedLocs = this.atlasEngine.getSavedLocations();

    this.el.colList.replaceChildren();
    if (cols.length === 0) {
      this.el.colList.hidden = true;
      this.el.colEmpty.hidden = false;
      return;
    }
    this.el.colEmpty.hidden = true;
    this.el.colList.hidden = false;

    for (const col of cols) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'ovr-profile-card__head';
      const title = document.createElement('strong');
      title.textContent = `${col.name} (${col.locationIds.length} locations)`;
      const badge = document.createElement('span');
      badge.className = 'hud-status hud-status--muted';
      badge.textContent = col.category;
      head.append(title, badge);

      const desc = document.createElement('p');
      desc.className = 'setting-row__desc';
      desc.textContent = col.description || 'No description.';

      const actions = document.createElement('div');
      actions.className = 'intel-actions-row';

      if (savedLocs.length > 0) {
        const sel = document.createElement('select');
        sel.className = 'hud-select';
        sel.style.maxWidth = '180px';
        for (const loc of savedLocs) {
          const opt = document.createElement('option');
          opt.value = loc.id;
          opt.textContent = loc.name;
          sel.appendChild(opt);
        }
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
        addBtn.textContent = '+ Add Place';
        addBtn.addEventListener('click', async () => {
          const res = await this.atlasEngine.addLocationToCollection(col.id, sel.value);
          this._toast(res.ok ? `Added location to "${col.name}".` : res.error, res.ok ? 'cyan' : 'error');
        });
        actions.append(sel, addBtn);
      }

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      viewBtn.textContent = 'View on Map';
      viewBtn.addEventListener('click', () => {
        const res = this.atlasEngine.focusCollectionOnMap(col.id);
        this._toast(res.ok ? `Centered map on "${col.name}".` : res.error, res.ok ? 'cyan' : 'warn');
      });

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      expBtn.textContent = 'Export';
      expBtn.addEventListener('click', () => {
        const res = this.atlasEngine.exportCollectionJson(col.id);
        if (res.ok) downloadJson(res.fileName, res.json);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        this._confirm({
          title: `Delete Collection "${col.name}"`,
          message: 'Delete this collection? All saved locations inside it will remain preserved.',
          confirmLabel: 'Delete Collection',
          onConfirm: async () => {
            await this.atlasEngine.deleteCollection(col.id);
            this._toast(`Deleted collection "${col.name}" (locations preserved).`, 'warn');
          },
        });
      });

      actions.append(viewBtn, expBtn, delBtn);
      li.append(head, desc, actions);
      this.el.colList.appendChild(li);
    }
  }

  _renderHistoryAndRecent(atl, locSnap) {
    if (this.el.histToggle) this.el.histToggle.checked = Boolean(locSnap.historyEnabled);
    if (this.el.histRetention && locSnap.historyRetentionLimit) {
      this.el.histRetention.value = String(locSnap.historyRetentionLimit);
    }

    if (this.el.histList && this.el.histEmpty) {
      const hist = Array.isArray(locSnap.history) ? locSnap.history : [];
      this.el.histList.replaceChildren();
      if (hist.length === 0) {
        this.el.histList.hidden = true;
        this.el.histEmpty.hidden = false;
      } else {
        this.el.histEmpty.hidden = true;
        this.el.histList.hidden = false;
        for (const h of hist.slice(0, 20)) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          li.textContent = `${h.latitude.toFixed(5)}, ${h.longitude.toFixed(5)} (±${h.accuracyMeters ?? '?'}m) · ${formatShortTime(h.timestamp)}`;
          this.el.histList.appendChild(li);
        }
      }
    }

    if (this.el.recentList && this.el.recentEmpty) {
      const updates = Array.isArray(atl.recentUpdates) ? atl.recentUpdates : [];
      this.el.recentList.replaceChildren();
      if (updates.length === 0) {
        this.el.recentList.hidden = true;
        this.el.recentEmpty.hidden = false;
      } else {
        this.el.recentEmpty.hidden = true;
        this.el.recentList.hidden = false;
        for (const u of updates.slice(0, 12)) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          li.textContent = `${u.summary} · ${formatShortTime(u.timestamp)}`;
          this.el.recentList.appendChild(li);
        }
      }
    }
  }

  destroy() {
    this.renderer?.detach();
    this._mounted = false;
  }
}
