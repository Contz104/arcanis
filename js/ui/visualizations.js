/**
 * ARCANIS — The Arcane Vision Engine
 * Reusable Lightweight Visualization Components (Phase 02 — Milestone 01)
 *
 * Pure Vanilla DOM & inline SVG visualizations (zero external libraries,
 * mobile & desktop responsive, strictly textContent-safe against XSS).
 */

export const MODULE_META = Object.freeze({
  name: 'Visualizations',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Render a responsive grid of numeric/metric summary cards.
 * @param {Array<{ label: string, value: string | number, variant?: string }>} items
 * @param {string} [heading]
 */
export function createSummaryCards(items, heading = '') {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  if (heading) {
    const title = document.createElement('h4');
    title.className = 'viz-title';
    title.textContent = heading;
    wrapper.appendChild(title);
  }

  const grid = document.createElement('div');
  grid.className = 'overview-grid';

  for (const item of items) {
    const cell = document.createElement('div');
    cell.className = 'overview-metric';

    const label = document.createElement('span');
    label.className = 'overview-metric__label';
    label.textContent = item.label;

    const val = document.createElement('span');
    val.className = `overview-metric__value overview-metric__value--${item.variant || 'cyan'}`;
    val.textContent = item.value === null || item.value === undefined ? '—' : String(item.value);

    cell.append(label, val);
    grid.appendChild(cell);
  }

  wrapper.appendChild(grid);
  return wrapper;
}

/**
 * Render a horizontal frequency distribution / simple bar chart.
 * @param {Array<{ label: string, count: number, percentage?: number }>} items
 * @param {string} [heading]
 */
export function createFrequencyBarChart(items, heading = 'Frequency Distribution') {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  const title = document.createElement('h4');
  title.className = 'viz-title';
  title.textContent = heading;
  wrapper.appendChild(title);

  if (!Array.isArray(items) || items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'camera-privacy-note';
    empty.textContent = 'No frequency items to visualize.';
    wrapper.appendChild(empty);
    return wrapper;
  }

  const maxCount = Math.max(...items.map((it) => Number(it.count) || 0), 1);
  const list = document.createElement('div');
  list.className = 'viz-bars';

  for (const item of items.slice(0, 10)) {
    const row = document.createElement('div');
    row.className = 'viz-bar-row';

    const meta = document.createElement('div');
    meta.className = 'viz-bar-row__meta';

    const label = document.createElement('span');
    label.className = 'viz-bar-row__label';
    label.textContent = String(item.label).slice(0, 44);

    const stat = document.createElement('span');
    stat.className = 'viz-bar-row__stat';
    stat.textContent =
      typeof item.percentage === 'number'
        ? `${item.count} (${item.percentage}%)`
        : String(item.count);

    meta.append(label, stat);

    const track = document.createElement('div');
    track.className = 'viz-bar-track';

    const fill = document.createElement('div');
    fill.className = 'viz-bar-fill';
    const widthPct = Math.max(4, Math.round(((Number(item.count) || 0) / maxCount) * 100));
    fill.style.width = `${widthPct}%`;

    track.appendChild(fill);
    row.append(meta, track);
    list.appendChild(row);
  }

  wrapper.appendChild(list);
  return wrapper;
}

/**
 * Render a lightweight inline SVG trend chart for ordered numeric series.
 * @param {number[]} values
 * @param {string} [heading]
 */
export function createTrendChart(values, heading = 'Numeric Trend') {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  const title = document.createElement('h4');
  title.className = 'viz-title';
  title.textContent = heading;
  wrapper.appendChild(title);

  if (!Array.isArray(values) || values.length < 2) {
    const note = document.createElement('p');
    note.className = 'camera-privacy-note';
    note.textContent = 'At least 2 numeric points are required to plot a trend line.';
    wrapper.appendChild(note);
    return wrapper;
  }

  const width = 320;
  const height = 96;
  const padX = 14;
  const padY = 14;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'viz-trend-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${heading} across ${values.length} points`);

  // Subtle horizontal baseline
  const gridLine = document.createElementNS(SVG_NS, 'line');
  gridLine.setAttribute('x1', String(padX));
  gridLine.setAttribute('x2', String(width - padX));
  gridLine.setAttribute('y1', String(height - padY));
  gridLine.setAttribute('y2', String(height - padY));
  gridLine.setAttribute('stroke', 'rgba(212, 175, 55, 0.25)');
  gridLine.setAttribute('stroke-width', '1');
  svg.appendChild(gridLine);

  const coords = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - minVal) / range) * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const polyline = document.createElementNS(SVG_NS, 'polyline');
  polyline.setAttribute('fill', 'none');
  polyline.setAttribute('stroke', '#00E5FF');
  polyline.setAttribute('stroke-width', '2');
  polyline.setAttribute('points', coords.map((p) => `${p.x},${p.y}`).join(' '));
  svg.appendChild(polyline);

  // Plot gold points (capped for cleanliness on dense datasets)
  const step = Math.max(1, Math.floor(coords.length / 20));
  for (let i = 0; i < coords.length; i += step) {
    const pt = coords[i];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(pt.x));
    dot.setAttribute('cy', String(pt.y));
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', '#D4AF37');
    svg.appendChild(dot);
  }

  const caption = document.createElement('div');
  caption.className = 'viz-trend-caption';
  const minSpan = document.createElement('span');
  minSpan.textContent = `Min: ${minVal}`;
  const countSpan = document.createElement('span');
  countSpan.textContent = `${values.length} points`;
  const maxSpan = document.createElement('span');
  maxSpan.textContent = `Max: ${maxVal}`;
  caption.append(minSpan, countSpan, maxSpan);

  wrapper.append(svg, caption);
  return wrapper;
}

/**
 * Render a mobile-scrollable structured information table safely using textContent.
 * @param {string[]} columns
 * @param {Array<Record<string, unknown>>} rows
 * @param {string} [heading]
 */
export function createStructuredTable(columns, rows, heading = 'Structured Records') {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  const title = document.createElement('h4');
  title.className = 'viz-title';
  title.textContent = heading;
  wrapper.appendChild(title);

  if (!Array.isArray(columns) || columns.length === 0 || !Array.isArray(rows) || rows.length === 0) {
    const note = document.createElement('p');
    note.className = 'camera-privacy-note';
    note.textContent = 'No tabular rows available.';
    wrapper.appendChild(note);
    return wrapper;
  }

  const scrollWrap = document.createElement('div');
  scrollWrap.className = 'viz-table-wrap';

  const table = document.createElement('table');
  table.className = 'viz-table';

  const thead = document.createElement('thead');
  const headTr = document.createElement('tr');
  for (const col of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = col;
    headTr.appendChild(th);
  }
  thead.appendChild(headTr);

  const tbody = document.createElement('tbody');
  for (const row of rows.slice(0, 20)) {
    const tr = document.createElement('tr');
    for (const col of columns) {
      const td = document.createElement('td');
      const raw = row[col];
      td.textContent =
        raw === null || raw === undefined
          ? '—'
          : typeof raw === 'object'
            ? JSON.stringify(raw).slice(0, 64)
            : String(raw).slice(0, 80);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  table.append(thead, tbody);
  scrollWrap.appendChild(table);
  wrapper.appendChild(scrollWrap);
  return wrapper;
}

/**
 * Render an accessible progress indicator bar with percentage label (Phase 02 — Milestone 03).
 * Handles missing/empty values gracefully without fabricating percentages.
 * @param {{ label: string, value: number | null, max?: number, unit?: string, variant?: 'gold' | 'cyan' | 'purple' | 'ready' }} config
 */
export function createProgressIndicator({ label, value, max = 100, unit = '%', variant = 'cyan' }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-progress';

  const head = document.createElement('div');
  head.className = 'viz-progress__head';

  const labelEl = document.createElement('span');
  labelEl.className = 'viz-progress__label';
  labelEl.textContent = String(label || 'Metric');

  const safeMax = Number(max) > 0 ? Number(max) : 100;
  const hasValue = typeof value === 'number' && Number.isFinite(value);
  const clampedPct = hasValue ? Math.max(0, Math.min(100, Math.round((value / safeMax) * 100))) : 0;

  const valEl = document.createElement('span');
  valEl.className = 'viz-progress__value';
  valEl.textContent = hasValue
    ? unit === '%'
      ? `${clampedPct}%`
      : `${value}${unit} (${clampedPct}%)`
    : 'No data';

  head.append(labelEl, valEl);

  const track = document.createElement('div');
  track.className = 'viz-bar-track';
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', String(label || 'Progress'));
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  track.setAttribute('aria-valuenow', String(clampedPct));

  const fill = document.createElement('div');
  fill.className = `viz-bar-fill viz-bar-fill--${variant}`;
  fill.style.width = `${hasValue ? Math.max(3, clampedPct) : 0}%`;

  track.appendChild(fill);
  wrapper.append(head, track);
  return wrapper;
}

/**
 * Render a lightweight inline SVG line chart for real measured series (e.g. processing latency ms).
 * Gracefully displays an empty state when fewer than 2 measured points exist.
 * @param {Array<{ label: string, value: number }>} points
 * @param {{ heading?: string, unit?: string, emptyMessage?: string }} [options]
 */
export function createLineChart(points, options = {}) {
  const {
    heading = 'Performance Line Chart',
    unit = 'ms',
    emptyMessage = 'Run at least 2 local analysis, pipeline, or recognition tasks to plot real measured latency.',
  } = options;

  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  const title = document.createElement('h4');
  title.className = 'viz-title';
  title.textContent = heading;
  wrapper.appendChild(title);

  const valid = Array.isArray(points)
    ? points.filter((p) => p && typeof p.value === 'number' && Number.isFinite(p.value))
    : [];

  if (valid.length < 2) {
    const note = document.createElement('p');
    note.className = 'camera-privacy-note';
    note.textContent =
      valid.length === 1
        ? `1 measured sample recorded (${valid[0].value}${unit}). ${emptyMessage}`
        : emptyMessage;
    wrapper.appendChild(note);
    return wrapper;
  }

  const values = valid.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const avgVal = Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1));
  const range = maxVal - minVal || 1;

  const width = 340;
  const height = 110;
  const padX = 16;
  const padY = 16;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'viz-trend-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${heading}: ${valid.length} measured points`);

  // Horizontal guide lines
  for (const frac of [0, 0.5, 1]) {
    const y = padY + frac * (height - padY * 2);
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', String(padX));
    line.setAttribute('x2', String(width - padX));
    line.setAttribute('y1', String(y.toFixed(1)));
    line.setAttribute('y2', String(y.toFixed(1)));
    line.setAttribute('stroke', 'rgba(212, 175, 55, 0.16)');
    line.setAttribute('stroke-width', '1');
    svg.appendChild(line);
  }

  const coords = valid.map((pt, i) => {
    const x = padX + (i / (valid.length - 1)) * (width - padX * 2);
    const y = height - padY - ((pt.value - minVal) / range) * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), pt };
  });

  // Subtle area polygon under line
  const areaPoints = [
    `${coords[0].x},${height - padY}`,
    ...coords.map((c) => `${c.x},${c.y}`),
    `${coords[coords.length - 1].x},${height - padY}`,
  ].join(' ');
  const area = document.createElementNS(SVG_NS, 'polygon');
  area.setAttribute('fill', 'rgba(0, 229, 255, 0.10)');
  area.setAttribute('points', areaPoints);
  svg.appendChild(area);

  const polyline = document.createElementNS(SVG_NS, 'polyline');
  polyline.setAttribute('fill', 'none');
  polyline.setAttribute('stroke', '#00E5FF');
  polyline.setAttribute('stroke-width', '2');
  polyline.setAttribute('points', coords.map((c) => `${c.x},${c.y}`).join(' '));
  svg.appendChild(polyline);

  for (const c of coords) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(c.x));
    dot.setAttribute('cy', String(c.y));
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', '#D4AF37');
    svg.appendChild(dot);
  }

  const caption = document.createElement('div');
  caption.className = 'viz-trend-caption';
  const minSpan = document.createElement('span');
  minSpan.textContent = `Min: ${minVal}${unit}`;
  const avgSpan = document.createElement('span');
  avgSpan.textContent = `Avg: ${avgVal}${unit} (${valid.length} pts)`;
  const maxSpan = document.createElement('span');
  maxSpan.textContent = `Max: ${maxVal}${unit}`;
  caption.append(minSpan, avgSpan, maxSpan);

  wrapper.append(svg, caption);
  return wrapper;
}

/**
 * Render an activity summary chip strip grouped by genuine category counts.
 * @param {Array<{ label: string, count: number, variant?: string }>} items
 * @param {string} [heading]
 */
export function createActivitySummary(items, heading = 'Activity Summary') {
  const wrapper = document.createElement('div');
  wrapper.className = 'viz-block';

  const title = document.createElement('h4');
  title.className = 'viz-title';
  title.textContent = heading;
  wrapper.appendChild(title);

  if (!Array.isArray(items) || items.length === 0) {
    const note = document.createElement('p');
    note.className = 'camera-privacy-note';
    note.textContent = 'No activity metrics recorded yet.';
    wrapper.appendChild(note);
    return wrapper;
  }

  const row = document.createElement('div');
  row.className = 'viz-chip-row';

  for (const item of items) {
    const chip = document.createElement('span');
    chip.className = `hud-status hud-status--${item.variant || 'cyan'}`;
    chip.textContent = `${item.label}: ${item.count}`;
    row.appendChild(chip);
  }

  wrapper.appendChild(row);
  return wrapper;
}
