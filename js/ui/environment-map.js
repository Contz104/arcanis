/**
 * ARCANIS — The Arcane Vision Engine
 * 2D Environmental Mapping Component (Phase 02 — Milestone 04)
 *
 * Renders a lightweight, interactive 2D visual-frame coordinate map of
 * currently observed objects using normalized image bounding boxes.
 * Explicitly indicates that this is a 2D frame representation — NEVER a 3D map
 * or physical distance estimate.
 */

export const MODULE_META = Object.freeze({
  name: 'EnvironmentalMap',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

export class EnvironmentalMap {
  /**
   * @param {{
   *   containerEl: HTMLElement | null,
   *   inspectorEl: HTMLElement | null,
   * }} deps
   */
  constructor({ containerEl = null, inspectorEl = null } = {}) {
    this.containerEl = containerEl;
    this.inspectorEl = inspectorEl;
    this._selectedTempId = null;
  }

  /**
   * Render plotted 2D image-frame markers for the current observation, filtered by category.
   * @param {object | null} observation
   * @param {string} [categoryFilter='all']
   */
  render(observation, categoryFilter = 'all') {
    if (!this.containerEl) return;
    this.containerEl.replaceChildren();

    const positions = Array.isArray(observation?.positions) ? observation.positions : [];
    const filtered =
      categoryFilter && categoryFilter !== 'all'
        ? positions.filter((p) => p.category === categoryFilter)
        : positions;

    // Subtle 2D grid overlay labels
    const cornerLabel = document.createElement('span');
    cornerLabel.className = 'env-map__badge';
    cornerLabel.textContent = '2D IMAGE FRAME (NO DEPTH / 3D)';
    this.containerEl.appendChild(cornerLabel);

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'env-map__empty';
      empty.textContent = observation
        ? 'No detected objects match the selected category filter in this 2D frame.'
        : 'Run Live Environmental Scan or Upload Image Scan to plot 2D frame coordinates.';
      this.containerEl.appendChild(empty);
      this._renderInspector(null);
      return;
    }

    let selectedObj = filtered.find((p) => p.tempId === this._selectedTempId) || filtered[0];

    for (const obj of filtered) {
      const n = obj.normalized2D || { centerX: 0.5, centerY: 0.5, width: 0.1, height: 0.1, region: 'Center Frame' };
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `env-map__marker${selectedObj && selectedObj.tempId === obj.tempId ? ' is-selected' : ''}`;
      btn.style.left = `${Math.max(4, Math.min(96, Math.round(n.centerX * 100)))}%`;
      btn.style.top = `${Math.max(8, Math.min(92, Math.round(n.centerY * 100)))}%`;
      btn.setAttribute(
        'aria-label',
        `Inspect ${obj.tempId} (${obj.category}) at ${n.region}`
      );

      const dot = document.createElement('span');
      dot.className = 'env-map__dot';
      dot.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'env-map__label';
      label.textContent = obj.category;

      btn.append(dot, label);
      btn.addEventListener('click', () => {
        this._selectedTempId = obj.tempId;
        this.render(observation, categoryFilter);
      });

      this.containerEl.appendChild(btn);
    }

    this._renderInspector(selectedObj);
  }

  _renderInspector(obj) {
    if (!this.inspectorEl) return;
    if (!obj) {
      this.inspectorEl.textContent = 'Tap any 2D marker above to inspect its temporary label, bounding box, and frame region.';
      return;
    }

    const conf = typeof obj.confidencePct === 'number' ? `${obj.confidencePct}% (${obj.certainty})` : obj.certainty;
    const box = obj.boundingBox || { x: 0, y: 0, width: 0, height: 0 };
    const region = obj.normalized2D?.region || 'Unknown Region';
    const normX = Math.round((obj.normalized2D?.centerX || 0) * 100);
    const normY = Math.round((obj.normalized2D?.centerY || 0) * 100);

    this.inspectorEl.textContent =
      `Selected: ${obj.tempId} · Category: ${obj.category} · Confidence: ${conf} · ` +
      `2D Region: ${region} (X:${normX}%, Y:${normY}%) · Box: ${box.width}×${box.height}px`;
  }
}
