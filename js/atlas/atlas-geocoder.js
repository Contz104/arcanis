/**
 * ARCANIS — The Arcane Vision Engine
 * Geographical Search & Rate-Limited Geocoding Service (Phase 06 — Milestone 02)
 *
 * Searches across:
 * 1. Saved Locations (local IndexedDB)
 * 2. Custom Map Markers (local IndexedDB)
 * 3. Direct Coordinate Input (e.g. "3.1390, 101.6869")
 * 4. Optional External Place Search via OpenStreetMap Nominatim (free public API,
 *    strictly throttled >= 1100ms per Nominatim usage policy, disabled when offline).
 *
 * Never claims a search succeeded when the provider returns zero results or errors.
 */

import { GEO_INFO_PROVENANCE, parseCoordinateQuery } from './atlas-schema.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { validateCoordinates } from '../missions/location-engine.js';

export const MODULE_META = Object.freeze({
  name: 'AtlasSearchService',
  milestone: 'Phase 06 — Milestone 02',
  implemented: true,
});

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MIN_EXTERNAL_INTERVAL_MS = 1100;

export class AtlasSearchService {
  /**
   * @param {{ fetchImpl?: typeof fetch | null }} [options]
   */
  constructor(options = {}) {
    this._fetch = options.fetchImpl !== undefined ? options.fetchImpl : typeof fetch === 'function' ? fetch.bind(globalThis) : null;
    this._lastExternalQueryAt = 0;
    this._debounceTimer = null;
  }

  /**
   * Search local Saved Locations, Custom Markers, and Direct Coordinates immediately.
   */
  searchLocal(query, { savedLocations = [], markers = [] } = {}) {
    const clean = sanitizeText(query || '', 120);
    if (!clean) return [];

    const results = [];

    // 1. Direct coordinate match
    const parsedCoords = parseCoordinateQuery(clean);
    if (parsedCoords) {
      results.push({
        id: `coord:${parsedCoords.latitude},${parsedCoords.longitude}`,
        kind: 'coordinate',
        name: `Coordinates (${parsedCoords.latitude.toFixed(5)}, ${parsedCoords.longitude.toFixed(5)})`,
        subtitle: 'Direct validated coordinate pair',
        latitude: parsedCoords.latitude,
        longitude: parsedCoords.longitude,
        sourceType: GEO_INFO_PROVENANCE.USER_ENTERED,
      });
    }

    const q = clean.toLowerCase();

    // 2. Saved Locations
    for (const loc of savedLocations) {
      const hay = `${loc.name} ${loc.category || ''} ${loc.address || ''} ${loc.description || ''} ${loc.notes || ''} ${(loc.tags || []).join(' ')}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: `loc:${loc.id}`,
          refId: loc.id,
          kind: 'location',
          name: loc.name,
          subtitle: `${loc.category || 'Saved Places'} · ${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`,
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: loc.address || '',
          sourceType: loc.source || GEO_INFO_PROVENANCE.USER_ENTERED,
        });
      }
    }

    // 3. Custom Markers
    for (const mk of markers) {
      const hay = `${mk.name} ${mk.category || ''} ${mk.description || ''} ${mk.notes || ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: `mk:${mk.id}`,
          refId: mk.id,
          kind: 'marker',
          name: mk.name,
          subtitle: `Marker (${mk.category || 'Saved Places'}) · ${mk.latitude.toFixed(4)}, ${mk.longitude.toFixed(4)}`,
          latitude: mk.latitude,
          longitude: mk.longitude,
          sourceType: mk.sourceType || GEO_INFO_PROVENANCE.USER_ENTERED,
        });
      }
    }

    return results.slice(0, 30);
  }

  /**
   * Optional online place lookup via free public OpenStreetMap Nominatim API.
   * Respects minimum 1.1s request interval and handles offline/network errors honestly.
   */
  async searchExternalPlaces(query, { online = true } = {}) {
    const clean = sanitizeText(query || '', 120);
    if (!clean || clean.length < 3) {
      return { ok: false, results: [], message: 'Enter at least 3 characters to query OpenStreetMap Nominatim.' };
    }
    if (!online) {
      return {
        ok: false,
        offline: true,
        results: [],
        message: 'External place search is unavailable offline. Local saved locations, markers, and coordinate entry remain available.',
      };
    }
    if (!this._fetch) {
      return { ok: false, results: [], message: 'Fetch API unavailable in this environment.' };
    }

    const now = Date.now();
    if (now - this._lastExternalQueryAt < MIN_EXTERNAL_INTERVAL_MS) {
      return {
        ok: false,
        throttled: true,
        results: [],
        message: 'Rate-limit guard active (respecting Nominatim 1 req/sec policy). Wait a moment and retry.',
      };
    }
    this._lastExternalQueryAt = now;

    try {
      const url = `${NOMINATIM_ENDPOINT}?format=jsonv2&limit=5&addressdetails=1&q=${encodeURIComponent(clean)}`;
      const res = await this._fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res || !res.ok) {
        return {
          ok: false,
          results: [],
          message: `Geocoding provider returned HTTP ${res ? res.status : 'error'}.`,
        };
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        return {
          ok: false,
          empty: true,
          results: [],
          message: `No matching places returned by Nominatim for "${clean}".`,
        };
      }

      const mapped = [];
      for (const r of rows) {
        const coords = validateCoordinates(r.lat, r.lon);
        if (!coords.valid) continue;
        const displayName = sanitizeText(r.display_name || r.name || 'Unnamed Place', 160);
        const shortName = sanitizeText(r.name || displayName.split(',')[0] || 'Place', 80);
        mapped.push({
          id: `geo:${r.place_id || `${coords.latitude},${coords.longitude}`}`,
          kind: 'geocoded',
          name: shortName,
          subtitle: displayName,
          address: displayName,
          latitude: coords.latitude,
          longitude: coords.longitude,
          sourceType: GEO_INFO_PROVENANCE.GEOCODED,
        });
      }

      if (mapped.length === 0) {
        return { ok: false, empty: true, results: [], message: 'Provider returned no valid coordinates.' };
      }

      return {
        ok: true,
        results: mapped,
        message: `Found ${mapped.length} place(s) via OpenStreetMap Nominatim (Geocoded Information).`,
      };
    } catch (err) {
      return {
        ok: false,
        results: [],
        message: `Geocoding request failed: ${err?.message || 'network error'}.`,
      };
    }
  }

  /**
   * Debounced helper for live UI search input.
   */
  debounce(fn, delayMs = 450) {
    if (this._debounceTimer !== null) clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => {
      this._debounceTimer = null;
      fn();
    }, delayMs);
  }

  destroy() {
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
  }
}
