/**
 * ARCANIS — The Arcane Vision Engine
 * ARCANIS Atlas Schema, Map Layer Registry & Validation (Phase 06 — Milestone 02)
 *
 * Defines official location/marker categories, map tile layer providers with
 * honest usage restrictions, geographical information provenance tags, and
 * strict input/import validators (coordinate ranges + script-injection guards).
 */

import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { validateCoordinates } from '../missions/location-engine.js';

export const MODULE_META = Object.freeze({
  name: 'AtlasSchema',
  milestone: 'Phase 06 — Milestone 02',
  implemented: true,
});

const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

export const GEO_INFO_PROVENANCE = Object.freeze({
  USER_ENTERED: 'User-Entered Information',
  MAP_PROVIDER: 'Map Provider Information',
  GEOCODED: 'Geocoded Information',
  ESTIMATED: 'Estimated Information',
  UNAVAILABLE: 'Unavailable Information',
});

export const ATLAS_MARKER_CATEGORIES = Object.freeze([
  'Personal Places',
  'Academic Locations',
  'Research Locations',
  'Saved Places',
  'Mission Locations',
]);

export const ATLAS_COLLECTION_CATEGORIES = Object.freeze([
  'University Locations',
  'Research Places',
  'Personal Favorites',
  'Development Projects',
  'Mission Locations',
  'Custom',
]);

export const ATLAS_MARKER_ICONS = Object.freeze([
  { id: 'pin', glyph: '◈', label: 'Arcane Diamond' },
  { id: 'star', glyph: '✦', label: 'Star Marker' },
  { id: 'target', glyph: '⊕', label: 'Atlas Crosshair' },
  { id: 'mission', glyph: '⌖', label: 'Mission Beacon' },
  { id: 'flag', glyph: '⚑', label: 'Waypoint Flag' },
  { id: 'book', glyph: '❖', label: 'Research Node' },
]);

export const ATLAS_MARKER_COLORS = Object.freeze([
  { id: 'cyan', hex: '#00E5FF', label: 'Electric Cyan' },
  { id: 'gold', hex: '#D4AF37', label: 'Arcane Gold' },
  { id: 'purple', hex: '#8B5CF6', label: 'Mystic Purple' },
  { id: 'emerald', hex: '#10B981', label: 'Emerald Signal' },
  { id: 'amber', hex: '#F59E0B', label: 'Amber Alert' },
  { id: 'rose', hex: '#F43F5E', label: 'Crimson Pin' },
]);

/**
 * Official map layers with explicit provider terms & limitations.
 * Never claims archival satellite tiles are live/real-time imagery.
 */
export const ATLAS_MAP_LAYERS = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    name: 'Standard Map (OpenStreetMap)',
    shortName: 'Standard',
    requiresOnline: true,
    minZoom: 2,
    maxZoom: 18,
    tileUrl: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    attribution: '© OpenStreetMap contributors',
    providerNote: 'Free public OpenStreetMap community tiles. Subject to fair-use rate limits; requires internet connectivity.',
    available: true,
  }),
  terrain: Object.freeze({
    id: 'terrain',
    name: 'Terrain (OpenTopoMap)',
    shortName: 'Terrain',
    requiresOnline: true,
    minZoom: 2,
    maxZoom: 17,
    tileUrl: (z, x, y) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`,
    attribution: '© OpenTopoMap (CC-BY-SA) · SRTM · © OpenStreetMap contributors',
    providerNote: 'Free public topographic tiles (max zoom 17). Community hosted with strict fair-use limits; requires internet.',
    available: true,
  }),
  satellite: Object.freeze({
    id: 'satellite',
    name: 'Aerial Imagery (Esri World Imagery)',
    shortName: 'Satellite',
    requiresOnline: true,
    minZoom: 2,
    maxZoom: 18,
    tileUrl: (z, x, y) =>
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    providerNote: 'Public archival aerial imagery (NOT live real-time satellite feed). Subject to Esri service availability and terms.',
    available: true,
  }),
  'offline-grid': Object.freeze({
    id: 'offline-grid',
    name: 'ARCANIS Offline Coordinate Grid',
    shortName: 'Offline Grid',
    requiresOnline: false,
    minZoom: 2,
    maxZoom: 18,
    tileUrl: null,
    attribution: 'ARCANIS Local Web Mercator Grid (100% Offline)',
    providerNote: 'Local Canvas 2D coordinate projection. Always available offline without external network requests.',
    available: true,
  }),
});

export const DEFAULT_ATLAS_VIEWPORT = Object.freeze({
  latitude: 3.139,
  longitude: 101.6869,
  zoom: 12,
});

export const DEFAULT_ATLAS_PREFS = Object.freeze({
  activeBaseLayer: 'standard',
  overlays: Object.freeze({
    savedLocations: true,
    customMarkers: true,
    missionLayer: true,
  }),
  missionFilterId: 'all',
  viewport: DEFAULT_ATLAS_VIEWPORT,
  customCategories: Object.freeze([]),
});

/**
 * Parse a direct coordinate query string such as "3.1390, 101.6869" or "3.1390 101.6869".
 */
export function parseCoordinateQuery(query) {
  const raw = String(query || '').trim();
  const match = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!match) return null;
  const check = validateCoordinates(match[1], match[2]);
  if (!check.valid) return null;
  return {
    latitude: check.latitude,
    longitude: check.longitude,
  };
}

export function validateMarkerInput(raw, existingIds = new Set()) {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Marker data must be an object.' };
  }
  const combined = `${raw.name || ''} ${raw.description || ''} ${raw.notes || ''} ${raw.category || ''}`;
  if (SCRIPT_GUARD.test(combined)) {
    return { valid: false, error: 'Executable script content is not allowed in marker fields.' };
  }
  const name = sanitizeText(raw.name || '', 100);
  if (!name) return { valid: false, error: 'Marker Name is required.' };

  const coords = validateCoordinates(raw.latitude, raw.longitude);
  if (!coords.valid) return { valid: false, error: coords.error };

  const validIconIds = new Set(ATLAS_MARKER_ICONS.map((i) => i.id));
  const icon = validIconIds.has(raw.icon) ? raw.icon : 'pin';

  const colorHex = /^#[0-9A-Fa-f]{6}$/.test(String(raw.color || '')) ? String(raw.color) : '#00E5FF';
  const requestedId = raw.id ? sanitizeText(raw.id, 64) : null;
  if (requestedId && existingIds.has(requestedId)) {
    return { valid: false, error: `Duplicate Marker ID "${requestedId}" rejected.` };
  }

  return {
    valid: true,
    data: {
      id: requestedId,
      name,
      latitude: coords.latitude,
      longitude: coords.longitude,
      category: sanitizeText(raw.category || 'Saved Places', 48) || 'Saved Places',
      description: sanitizeText(raw.description || '', 300),
      icon,
      color: colorHex,
      missionId: raw.missionId ? sanitizeText(raw.missionId, 64) : null,
      notes: sanitizeText(raw.notes || '', 400),
      sourceType: sanitizeText(raw.sourceType || GEO_INFO_PROVENANCE.USER_ENTERED, 48),
    },
  };
}

export function validateCollectionInput(raw, validLocationIds = null) {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Collection data must be an object.' };
  }
  if (SCRIPT_GUARD.test(`${raw.name || ''} ${raw.description || ''} ${raw.category || ''}`)) {
    return { valid: false, error: 'Executable script content is not allowed in collection fields.' };
  }
  const name = sanitizeText(raw.name || '', 80);
  if (!name) return { valid: false, error: 'Collection Name is required.' };

  const rawIds = Array.isArray(raw.locationIds) ? raw.locationIds : [];
  const locationIds = [
    ...new Set(
      rawIds
        .map((id) => sanitizeText(id, 64))
        .filter((id) => id && (!validLocationIds || validLocationIds.has(id)))
    ),
  ];

  return {
    valid: true,
    data: {
      name,
      description: sanitizeText(raw.description || '', 240),
      category: sanitizeText(raw.category || 'Custom', 48) || 'Custom',
      locationIds,
    },
  };
}

export function validateAtlasPrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const activeBaseLayer = ATLAS_MAP_LAYERS[src.activeBaseLayer] ? src.activeBaseLayer : 'standard';
  const ov = src.overlays && typeof src.overlays === 'object' ? src.overlays : {};

  const vp = src.viewport && typeof src.viewport === 'object' ? src.viewport : DEFAULT_ATLAS_VIEWPORT;
  const coords = validateCoordinates(vp.latitude, vp.longitude);
  const zoom = Math.max(2, Math.min(18, Math.round(Number(vp.zoom) || DEFAULT_ATLAS_VIEWPORT.zoom)));

  const customCategories = Array.isArray(src.customCategories)
    ? [
        ...new Set(
          src.customCategories
            .map((c) => sanitizeText(c, 40))
            .filter((c) => c && !SCRIPT_GUARD.test(c))
        ),
      ].slice(0, 20)
    : [];

  return {
    activeBaseLayer,
    overlays: {
      savedLocations: ov.savedLocations !== false,
      customMarkers: ov.customMarkers !== false,
      missionLayer: ov.missionLayer !== false,
    },
    missionFilterId: sanitizeText(src.missionFilterId || 'all', 64) || 'all',
    viewport: {
      latitude: coords.valid ? coords.latitude : DEFAULT_ATLAS_VIEWPORT.latitude,
      longitude: coords.valid ? coords.longitude : DEFAULT_ATLAS_VIEWPORT.longitude,
      zoom,
    },
    customCategories,
  };
}

export function validateAtlasImportPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Imported JSON must be a valid ARCANIS Atlas export object.' };
  }
  const locations = Array.isArray(raw.locations) ? raw.locations : [];
  const markers = Array.isArray(raw.markers) ? raw.markers : [];
  const collections = Array.isArray(raw.collections) ? raw.collections : [];

  if (locations.length === 0 && markers.length === 0 && collections.length === 0) {
    return { valid: false, error: 'Import file contains no locations, markers, or collections.' };
  }
  if (locations.length > 200 || markers.length > 300 || collections.length > 100) {
    return { valid: false, error: 'Import file exceeds safe local record limits.' };
  }
  return { valid: true, locations, markers, collections };
}
