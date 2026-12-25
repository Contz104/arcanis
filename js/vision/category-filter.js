/**
 * ARCANIS — The Arcane Vision Engine
 * Object Category Filter System (Phase 03 — Milestone 04)
 *
 * Filters selectable objects by COCO-supported category groups or specific
 * detected categories without ever mutating original detection results or
 * fabricating unsupported model categories.
 */

import { SELECTION_CATEGORY_GROUPS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'CategoryFilterManager',
  milestone: 'Phase 03 — Milestone 04',
  implemented: true,
});

const CLASS_TO_GROUP = new Map();
for (const group of SELECTION_CATEGORY_GROUPS) {
  if (Array.isArray(group.classes)) {
    for (const cls of group.classes) {
      CLASS_TO_GROUP.set(cls.toLowerCase(), group.id);
    }
  }
}

/**
 * Resolve a model-detected COCO object label to its logical category group ID.
 * @param {string} categoryName
 */
export function classifyCocoCategoryGroup(categoryName) {
  const key = String(categoryName || '').trim().toLowerCase();
  return CLASS_TO_GROUP.get(key) || 'other';
}

export function getCategoryGroupLabel(filterId) {
  const found = SELECTION_CATEGORY_GROUPS.find((g) => g.id === filterId);
  if (found) return found.label;
  if (typeof filterId === 'string' && filterId.startsWith('class:')) {
    return filterId.slice(6);
  }
  return 'Show All';
}

/**
 * Filter a list of detected/tracked objects without mutating the source array.
 * Supports `all`, group IDs (`person`, `vehicle`, `animal`, `electronic`, `furniture`, `everyday`, `other`),
 * or exact detected class filter (`class:<CategoryName>`).
 * @param {Array<object>} objects
 * @param {string} filterId
 */
export function filterObjectsByCategory(objects, filterId = 'all') {
  if (!Array.isArray(objects)) return [];
  if (!filterId || filterId === 'all') return objects.slice();

  if (filterId.startsWith('class:')) {
    const targetClass = filterId.slice(6).toLowerCase();
    return objects.filter((obj) => String(obj.category || '').toLowerCase() === targetClass);
  }

  return objects.filter((obj) => classifyCocoCategoryGroup(obj.category) === filterId);
}

/**
 * Build the list of actually available filter options for the currently detected objects
 * (never fabricating categories that aren't supported by the model).
 * @param {Array<object>} objects
 */
export function buildAvailableFilterOptions(objects) {
  const presentGroups = new Set();
  const presentClasses = new Set();

  for (const obj of objects || []) {
    if (!obj?.category) continue;
    presentGroups.add(classifyCocoCategoryGroup(obj.category));
    presentClasses.add(String(obj.category));
  }

  const options = [{ id: 'all', label: 'Show All', count: (objects || []).length }];
  for (const group of SELECTION_CATEGORY_GROUPS) {
    if (group.id === 'all') continue;
    const count = (objects || []).filter((o) => classifyCocoCategoryGroup(o.category) === group.id).length;
    if (count > 0) {
      options.push({ id: group.id, label: group.label, count });
    }
  }

  for (const cls of Array.from(presentClasses).sort()) {
    const count = (objects || []).filter((o) => o.category === cls).length;
    options.push({ id: `class:${cls}`, label: cls, count });
  }

  return options;
}
