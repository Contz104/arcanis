/**
 * ARCANIS — The Arcane Vision Engine
 * Interactive Canvas 2D Web Mercator Map Renderer (Phase 06 — Milestone 02)
 *
 * Lightweight zero-framework slippy-tile + offline coordinate grid engine:
 * - Standard Web Mercator projection (zoom 2..18)
 * - Supports OpenStreetMap Standard, OpenTopoMap Terrain, Esri World Imagery,
 *   and 100% offline ARCANIS Coordinate Grid
 * - Bounded LRU tile cache (max 96 tiles) + failure circuit breaker (prevents
 *   repeated failed tile requests offline or under provider errors)
 * - Full desktop mouse (drag pan, wheel zoom, click hit-test) & Android touch
 *   support (1-finger pan, 2-finger pinch zoom, tap hit-test)
 * - Renders Saved Locations, Custom Markers, Mission Markers, Current User
 *   Location with accuracy ring, and Selected Target Reticle
 */

import { ATLAS_MAP_LAYERS, ATLAS_MARKER_ICONS } from './atlas-schema.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'AtlasMapRenderer',
  milestone: 'Phase 06 — Milestone 02',
  implemented: true,
});

const TILE_SIZE = 256;
const MAX_CACHED_TILES = 96;
const TILE_CIRCUIT_BREAKER_LIMIT = 6;
const ICON_GLYPH_MAP = Object.freeze(
  Object.fromEntries(ATLAS_MARKER_ICONS.map((i) => [i.id, i.glyph]))
);

export function clampLat(lat) {
  return Math.max(-85.0511, Math.min(85.0511, Number(lat) || 0));
}

export function wrapLon(lon) {
  let l = Number(lon) || 0;
  while (l > 180) l -= 360;
  while (l < -180) l += 360;
  return l;
}

export function latLonToWorldPx(lat, lon, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const x = ((wrapLon(lon) + 180) / 360) * scale;
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPxToLatLon(x, y, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lon = wrapLon((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lon.toFixed(6)),
  };
}

export class AtlasMapRenderer {
  /**
   * @param {{
   *   canvas: HTMLCanvasElement | null,
   *   onViewportChange?: (vp: { latitude: number, longitude: number, zoom: number }) => void,
   *   onSelectItem?: (item: object) => void,
   *   onMapClick?: (coords: { latitude: number, longitude: number }) => void,
   *   onCursorMove?: (coords: { latitude: number, longitude: number }) => void,
   *   onTileStatusChange?: (status: string, note: string) => void,
   * }} options
   */
  constructor(options = {}) {
    this.canvas = options.canvas || null;
    this.onViewportChange = options.onViewportChange || null;
    this.onSelectItem = options.onSelectItem || null;
    this.onMapClick = options.onMapClick || null;
    this.onCursorMove = options.onCursorMove || null;
    this.onTileStatusChange = options.onTileStatusChange || null;

    this.viewport = { latitude: 3.139, longitude: 101.6869, zoom: 12 };
    this.baseLayerId = 'standard';
    this.online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    this.pickCoordinateMode = false;

    this.data = {
      currentLocation: null,
      savedLocations: [],
      markers: [],
      overlays: { savedLocations: true, customMarkers: true, missionLayer: true },
      missionFilterId: 'all',
      selectedKey: null,
    };

    /** @type {Map<string, { status: 'loading'|'loaded'|'error', img?: HTMLImageElement }>} */
    this._tileCache = new Map();
    this._consecutiveTileErrors = 0;
    this._circuitBroken = false;
    this._tileStatus = 'idle';

    /** @type {Array<{ x: number, y: number, r: number, kind: string, record: object }>} */
    this._hitTargets = [];
    this._dragging = false;
    this._dragMoved = false;
    this._dragStart = { x: 0, y: 0 };
    this._dragWorldCenter = { x: 0, y: 0 };
    this._pinchStartDist = null;
    this._pinchStartZoom = 12;
    this._boundListeners = [];
    this._rafPending = false;
  }

  attach(canvas) {
    if (!canvas) return;
    this.detach();
    this.canvas = canvas;
    this._resizeCanvas();
    this._bindInteractions();
    this.scheduleRender();
  }

  detach() {
    for (const [el, evt, fn] of this._boundListeners) {
      el.removeEventListener(evt, fn);
    }
    this._boundListeners = [];
  }

  setViewport(vp = {}, { emit = false } = {}) {
    const layer = ATLAS_MAP_LAYERS[this.baseLayerId] || ATLAS_MAP_LAYERS.standard;
    const nextZoom = Math.max(layer.minZoom, Math.min(layer.maxZoom, Math.round(Number(vp.zoom ?? this.viewport.zoom))));
    this.viewport = {
      latitude: clampLat(vp.latitude ?? this.viewport.latitude),
      longitude: wrapLon(vp.longitude ?? this.viewport.longitude),
      zoom: nextZoom,
    };
    if (emit && typeof this.onViewportChange === 'function') {
      this.onViewportChange({ ...this.viewport });
    }
    this.scheduleRender();
  }

  setBaseLayer(layerId) {
    if (!ATLAS_MAP_LAYERS[layerId]) return;
    this.baseLayerId = layerId;
    this._consecutiveTileErrors = 0;
    this._circuitBroken = false;
    const layer = ATLAS_MAP_LAYERS[layerId];
    if (this.viewport.zoom > layer.maxZoom) {
      this.viewport.zoom = layer.maxZoom;
    }
    this.scheduleRender();
  }

  setOnline(isOnline) {
    this.online = Boolean(isOnline);
    if (this.online) {
      this._consecutiveTileErrors = 0;
      this._circuitBroken = false;
    }
    this.scheduleRender();
  }

  setPickCoordinateMode(active) {
    this.pickCoordinateMode = Boolean(active);
    if (this.canvas) {
      this.canvas.style.cursor = this.pickCoordinateMode ? 'crosshair' : 'grab';
    }
  }

  setData(patch = {}) {
    this.data = { ...this.data, ...patch };
    this.scheduleRender();
  }

  zoomIn() {
    this.setViewport({ zoom: this.viewport.zoom + 1 }, { emit: true });
  }

  zoomOut() {
    this.setViewport({ zoom: this.viewport.zoom - 1 }, { emit: true });
  }

  scheduleRender() {
    if (this._rafPending || !this.canvas) return;
    this._rafPending = true;
    const run = () => {
      this._rafPending = false;
      this.render();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      run();
    }
  }

  render() {
    if (!this.canvas || typeof this.canvas.getContext !== 'function') return;
    this._resizeCanvas();
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const z = this.viewport.zoom;
    const centerWorld = latLonToWorldPx(this.viewport.latitude, this.viewport.longitude, z);
    const originX = centerWorld.x - w / 2;
    const originY = centerWorld.y - h / 2;

    // 1. Almost Black Arcane Canvas backdrop
    ctx.fillStyle = '#0B0B16';
    ctx.fillRect(0, 0, w, h);

    // 2. Base Map Layer (Real Tiles when online & healthy, else Local Coordinate Grid)
    const layer = ATLAS_MAP_LAYERS[this.baseLayerId] || ATLAS_MAP_LAYERS['offline-grid'];
    const canFetchTiles = Boolean(layer.tileUrl && this.online && !this._circuitBroken && typeof Image !== 'undefined');

    if (canFetchTiles) {
      this._drawTiles(ctx, layer, z, originX, originY, w, h);
    } else {
      this._drawOfflineGrid(ctx, w, h, z, layer);
    }

    // 3. Collect visible overlay items & compute screen coordinates
    this._hitTargets = [];
    const items = this._collectVisibleItems();

    for (const item of items) {
      const pt = latLonToWorldPx(item.latitude, item.longitude, z);
      const sx = pt.x - originX;
      const sy = pt.y - originY;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      const isSelected = this.data.selectedKey === item.key;
      this._drawMarker(ctx, sx, sy, item, isSelected);
      this._hitTargets.push({ x: sx, y: sy, r: isSelected ? 18 : 14, kind: item.kind, record: item });
    }

    // 4. Current User Location Fix (if explicitly requested by user)
    if (this.data.currentLocation) {
      const cur = this.data.currentLocation;
      const pt = latLonToWorldPx(cur.latitude, cur.longitude, z);
      const sx = pt.x - originX;
      const sy = pt.y - originY;
      if (sx >= -50 && sx <= w + 50 && sy >= -50 && sy <= h + 50) {
        this._drawCurrentLocation(ctx, sx, sy, cur, z);
      }
    }

    // 5. Center Crosshair & HUD Attribution Strip
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 10, h / 2);
    ctx.lineTo(w / 2 + 10, h / 2);
    ctx.moveTo(w / 2, h / 2 - 10);
    ctx.lineTo(w / 2, h / 2 + 10);
    ctx.stroke();

    ctx.fillStyle = 'rgba(11, 11, 22, 0.82)';
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#E6E6F0';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    const modeNote = canFetchTiles
      ? `${layer.shortName} · ${layer.attribution}`
      : `Offline Grid Fallback (${!this.online ? 'Offline' : this._circuitBroken ? 'Tiles Unavailable' : 'Local Grid'})`;
    ctx.fillText(sanitizeText(modeNote, 90), 8, h - 8);

    ctx.fillStyle = '#D4AF37';
    ctx.textAlign = 'right';
    ctx.fillText(`Z${z} · ${this.viewport.latitude.toFixed(4)}, ${this.viewport.longitude.toFixed(4)}`, w - 8, h - 8);
  }

  _drawTiles(ctx, layer, z, originX, originY, w, h) {
    const maxTile = Math.pow(2, z);
    const minTx = Math.floor(originX / TILE_SIZE);
    const maxTx = Math.floor((originX + w) / TILE_SIZE);
    const minTy = Math.max(0, Math.floor(originY / TILE_SIZE));
    const maxTy = Math.min(maxTile - 1, Math.floor((originY + h) / TILE_SIZE));

    let anyLoading = false;
    let loadedCount = 0;

    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const wrappedTx = ((tx % maxTile) + maxTile) % maxTile;
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        const dx = Math.floor(tx * TILE_SIZE - originX);
        const dy = Math.floor(ty * TILE_SIZE - originY);
        const key = `${layer.id}:${z}:${wrappedTx}:${ty}`;
        let entry = this._tileCache.get(key);

        if (!entry) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          entry = { status: 'loading', img };
          this._putTileCache(key, entry);

          img.onload = () => {
            entry.status = 'loaded';
            this._consecutiveTileErrors = 0;
            this._setTileStatus('ready', `${layer.name} loaded.`);
            this.scheduleRender();
          };
          img.onerror = () => {
            entry.status = 'error';
            this._consecutiveTileErrors += 1;
            if (this._consecutiveTileErrors >= TILE_CIRCUIT_BREAKER_LIMIT) {
              this._circuitBroken = true;
              this._setTileStatus(
                'unavailable',
                `Map tiles unavailable from ${layer.name}. Switched to ARCANIS Offline Coordinate Grid to avoid repeated failed requests.`
              );
            }
            this.scheduleRender();
          };
          img.src = layer.tileUrl(z, wrappedTx, ty);
        }

        if (entry.status === 'loaded' && entry.img) {
          ctx.drawImage(entry.img, dx, dy, TILE_SIZE, TILE_SIZE);
          loadedCount += 1;
        } else {
          // Draw subtle grid cell placeholder while loading or on single tile failure
          ctx.fillStyle = '#121225';
          ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
          ctx.strokeRect(dx, dy, TILE_SIZE, TILE_SIZE);
          if (entry.status === 'loading') anyLoading = true;
        }
      }
    }

    // Subtle Arcane dark tint overlay on light map tiles for consistent HUD contrast
    if (layer.id === 'standard' || layer.id === 'terrain') {
      ctx.fillStyle = 'rgba(11, 11, 22, 0.16)';
      ctx.fillRect(0, 0, w, h);
    }

    if (loadedCount > 0) {
      this._setTileStatus('ready', `${layer.name} active.`);
    } else if (anyLoading) {
      this._setTileStatus('loading', `Loading tiles from ${layer.name}…`);
    }
  }

  _drawOfflineGrid(ctx, w, h, z) {
    const step = 40;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
    ctx.lineWidth = 1;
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

    // Concentric Arcane radar rings centered on viewport
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.24)';
    for (const r of [60, 130, 210]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(212, 175, 55, 0.75)';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`LOCAL MERCATOR PROJECTION · ZOOM ${z}`, 10, 18);
  }

  _collectVisibleItems() {
    const out = [];
    const ov = this.data.overlays || {};
    const missionFilter = this.data.missionFilterId || 'all';

    if (ov.savedLocations) {
      for (const loc of this.data.savedLocations || []) {
        if (missionFilter !== 'all' && loc.missionId !== missionFilter) continue;
        if (!ov.missionLayer && loc.missionId) continue;
        out.push({
          key: `loc:${loc.id}`,
          kind: 'location',
          id: loc.id,
          name: loc.name,
          latitude: loc.latitude,
          longitude: loc.longitude,
          color: loc.missionId ? '#D4AF37' : '#8B5CF6',
          glyph: loc.missionId ? '⌖' : '◈',
          isMission: Boolean(loc.missionId),
          raw: loc,
        });
      }
    }

    if (ov.customMarkers) {
      for (const mk of this.data.markers || []) {
        if (missionFilter !== 'all' && mk.missionId !== missionFilter) continue;
        if (!ov.missionLayer && mk.missionId) continue;
        out.push({
          key: `mk:${mk.id}`,
          kind: 'marker',
          id: mk.id,
          name: mk.name,
          latitude: mk.latitude,
          longitude: mk.longitude,
          color: mk.color || '#00E5FF',
          glyph: ICON_GLYPH_MAP[mk.icon] || '◈',
          isMission: Boolean(mk.missionId),
          raw: mk,
        });
      }
    }

    return out;
  }

  _drawMarker(ctx, sx, sy, item, isSelected) {
    const radius = isSelected ? 12 : 9;
    if (isSelected) {
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (item.isMission) {
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, radius + 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#0B0B16';
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = item.color;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.glyph, sx, sy + 0.5);

    // Label pill
    const label = sanitizeText(item.name, 22);
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(11, 11, 22, 0.84)';
    ctx.fillRect(sx + radius + 5, sy - 9, textW + 8, 17);
    ctx.fillStyle = '#E6E6F0';
    ctx.fillText(label, sx + radius + 9, sy + 3);
  }

  _drawCurrentLocation(ctx, sx, sy, cur, z) {
    // Approximate accuracy circle in pixels at current latitude/zoom
    const metersPerPx = (156543.03392 * Math.cos((cur.latitude * Math.PI) / 180)) / Math.pow(2, z);
    const accR = cur.accuracyMeters
      ? Math.max(12, Math.min(80, cur.accuracyMeters / Math.max(0.5, metersPerPx)))
      : 18;

    ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(sx, sy, accR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#00E5FF';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  _putTileCache(key, entry) {
    if (this._tileCache.size >= MAX_CACHED_TILES) {
      const oldest = this._tileCache.keys().next().value;
      if (oldest) this._tileCache.delete(oldest);
    }
    this._tileCache.set(key, entry);
  }

  _setTileStatus(status, note) {
    if (this._tileStatus === status) return;
    this._tileStatus = status;
    if (typeof this.onTileStatusChange === 'function') {
      this.onTileStatusChange(status, note);
    }
  }

  _resizeCanvas() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect?.();
    const w = Math.max(300, Math.round(rect?.width || this.canvas.width || 640));
    const h = Math.max(260, Math.round(rect?.height || this.canvas.height || 380));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _canvasPoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  _screenToLatLon(px, py) {
    const center = latLonToWorldPx(this.viewport.latitude, this.viewport.longitude, this.viewport.zoom);
    const wx = center.x - this.canvas.width / 2 + px;
    const wy = center.y - this.canvas.height / 2 + py;
    return worldPxToLatLon(wx, wy, this.viewport.zoom);
  }

  _handleTapAt(px, py) {
    // Hit-test topmost markers first
    for (let i = this._hitTargets.length - 1; i >= 0; i -= 1) {
      const t = this._hitTargets[i];
      const dist = Math.hypot(px - t.x, py - t.y);
      if (dist <= t.r) {
        if (typeof this.onSelectItem === 'function') this.onSelectItem(t.record);
        return;
      }
    }
    const coords = this._screenToLatLon(px, py);
    if (typeof this.onMapClick === 'function') {
      this.onMapClick(coords);
    }
  }

  _bindInteractions() {
    const c = this.canvas;
    const add = (el, evt, fn, opts) => {
      el.addEventListener(evt, fn, opts);
      this._boundListeners.push([el, evt, fn]);
    };

    add(c, 'mousedown', (e) => {
      this._dragging = true;
      this._dragMoved = false;
      this._dragStart = { x: e.clientX, y: e.clientY };
      this._dragWorldCenter = latLonToWorldPx(this.viewport.latitude, this.viewport.longitude, this.viewport.zoom);
      c.style.cursor = 'grabbing';
    });

    add(window, 'mousemove', (e) => {
      if (this._dragging) {
        const dx = e.clientX - this._dragStart.x;
        const dy = e.clientY - this._dragStart.y;
        if (Math.hypot(dx, dy) > 4) this._dragMoved = true;
        const next = worldPxToLatLon(
          this._dragWorldCenter.x - dx,
          this._dragWorldCenter.y - dy,
          this.viewport.zoom
        );
        this.setViewport(next, { emit: false });
      } else if (e.target === c && typeof this.onCursorMove === 'function') {
        const pt = this._canvasPoint(e.clientX, e.clientY);
        this.onCursorMove(this._screenToLatLon(pt.x, pt.y));
      }
    });

    add(window, 'mouseup', (e) => {
      if (!this._dragging) return;
      this._dragging = false;
      c.style.cursor = this.pickCoordinateMode ? 'crosshair' : 'grab';
      if (this._dragMoved) {
        if (typeof this.onViewportChange === 'function') this.onViewportChange({ ...this.viewport });
      } else if (e.target === c) {
        const pt = this._canvasPoint(e.clientX, e.clientY);
        this._handleTapAt(pt.x, pt.y);
      }
    });

    add(
      c,
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        this.setViewport({ zoom: this.viewport.zoom + delta }, { emit: true });
      },
      { passive: false }
    );

    // Mobile Touch Interactions (1-finger pan, 2-finger pinch zoom, tap hit-test)
    add(
      c,
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          this._dragging = true;
          this._dragMoved = false;
          this._dragStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          this._dragWorldCenter = latLonToWorldPx(this.viewport.latitude, this.viewport.longitude, this.viewport.zoom);
        } else if (e.touches.length === 2) {
          this._dragging = false;
          this._pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          this._pinchStartZoom = this.viewport.zoom;
        }
      },
      { passive: true }
    );

    add(
      c,
      'touchmove',
      (e) => {
        if (e.touches.length === 1 && this._dragging) {
          e.preventDefault();
          const dx = e.touches[0].clientX - this._dragStart.x;
          const dy = e.touches[0].clientY - this._dragStart.y;
          if (Math.hypot(dx, dy) > 6) this._dragMoved = true;
          const next = worldPxToLatLon(
            this._dragWorldCenter.x - dx,
            this._dragWorldCenter.y - dy,
            this.viewport.zoom
          );
          this.setViewport(next, { emit: false });
        } else if (e.touches.length === 2 && this._pinchStartDist) {
          e.preventDefault();
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          const ratio = dist / Math.max(1, this._pinchStartDist);
          const zoomDelta = Math.round(Math.log2(ratio));
          this.setViewport({ zoom: this._pinchStartZoom + zoomDelta }, { emit: false });
        }
      },
      { passive: false }
    );

    add(c, 'touchend', (e) => {
      if (this._dragging && !this._dragMoved && e.changedTouches.length === 1) {
        const pt = this._canvasPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        this._handleTapAt(pt.x, pt.y);
      } else if (this._dragMoved || this._pinchStartDist) {
        if (typeof this.onViewportChange === 'function') this.onViewportChange({ ...this.viewport });
      }
      this._dragging = false;
      this._pinchStartDist = null;
    });

    add(window, 'resize', () => this.scheduleRender());
  }
}
