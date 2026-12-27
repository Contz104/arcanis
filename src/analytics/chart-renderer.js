/**
 * ARCANIS — Lightweight Custom Canvas 2D Charts Renderer (Phase 05 — Milestone 02)
 *
 * Zero external library dependencies, crisp Arcane Dark visual identity,
 * responsive container sizing, hover tooltips, and honest empty states
 * ("No detection data available.") when datasets contain zero actual points.
 */

const PALETTE = Object.freeze({
  bg: '#0E0E1D',
  grid: 'rgba(230, 230, 240, 0.08)',
  axis: 'rgba(230, 230, 240, 0.25)',
  text: '#E6E6F0',
  muted: '#9AA0BC',
  gold: '#D4AF37',
  cyan: '#00E5FF',
  purple: '#8B5CF6',
  emerald: '#10F5A0',
  amber: '#F59E0B',
});

const SERIES_COLORS = [PALETTE.cyan, PALETTE.gold, PALETTE.purple, PALETTE.emerald, PALETTE.amber];

function prepareCanvas(canvas, fallbackW = 480, fallbackH = 210) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const rect = canvas.getBoundingClientRect?.();
  const w = Math.max(220, Math.round(rect?.width || canvas.width || fallbackW));
  const h = Math.max(150, Math.round(rect?.height || canvas.height || fallbackH));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawEmptyState(ctx, w, h, message = 'No detection data available.') {
  ctx.save();
  ctx.strokeStyle = PALETTE.grid;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, w / 2, h / 2);
  ctx.restore();
}

/**
 * Render a responsive single- or multi-series Line Chart on Canvas 2D.
 * @param {HTMLCanvasElement} canvas
 * @param {Array<{ name: string, color?: string, points: Array<{ label: string, value: number }> }>} seriesList
 * @param {{ emptyMessage?: string, yLabel?: string }} [options]
 */
export function renderLineChart(canvas, seriesList, options = {}) {
  const prep = prepareCanvas(canvas);
  if (!prep) return { rendered: false, empty: true };
  const { ctx, w, h } = prep;

  const validSeries = (Array.isArray(seriesList) ? seriesList : []).filter(
    (s) => Array.isArray(s.points) && s.points.length > 0
  );
  if (validSeries.length === 0) {
    drawEmptyState(ctx, w, h, options.emptyMessage || 'No detection data available.');
    return { rendered: true, empty: true };
  }

  const pad = { top: 26, right: 16, bottom: 30, left: 38 };
  const plotW = Math.max(40, w - pad.left - pad.right);
  const plotH = Math.max(40, h - pad.top - pad.bottom);

  let maxVal = 0;
  for (const s of validSeries) {
    for (const p of s.points) {
      if (Number(p.value) > maxVal) maxVal = Number(p.value);
    }
  }
  const yMax = maxVal <= 2 ? Math.max(2, Math.ceil(maxVal)) : Math.ceil(maxVal * 1.15);

  ctx.save();
  // Horizontal grid lines & unique integer Y-axis labels (zero duplicates)
  ctx.font = '500 10px monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const gridSteps = yMax <= 4 ? yMax : 4;
  let lastTickText = null;
  for (let i = 0; i <= gridSteps; i++) {
    const frac = i / gridSteps;
    const y = pad.top + plotH * (1 - frac);
    const val = Math.round(yMax * frac);
    ctx.strokeStyle = i === 0 ? PALETTE.axis : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();

    const tickText = String(val);
    if (tickText !== lastTickText) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(tickText, pad.left - 6, y);
      lastTickText = tickText;
    }
  }

  // Legend top-left
  let legX = pad.left;
  ctx.textAlign = 'left';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  validSeries.forEach((s, idx) => {
    const color = s.color || SERIES_COLORS[idx % SERIES_COLORS.length];
    ctx.fillStyle = color;
    ctx.fillRect(legX, 8, 10, 8);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(s.name, legX + 14, 12);
    legX += ctx.measureText(s.name).width + 28;
  });

  // Draw each series
  const primaryPts = validSeries[0].points;
  const hitTargets = [];

  validSeries.forEach((s, idx) => {
    const color = s.color || SERIES_COLORS[idx % SERIES_COLORS.length];
    const pts = s.points;
    const coords = pts.map((p, i) => {
      const x = pts.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (pts.length - 1)) * plotW;
      const y = pad.top + plotH * (1 - Math.max(0, Number(p.value || 0)) / yMax);
      hitTargets.push({ x, y, label: p.label, series: s.name, value: p.value });
      return { x, y };
    });

    // Subtle area fill for first series
    if (idx === 0 && coords.length >= 2) {
      ctx.fillStyle = 'rgba(0, 229, 255, 0.10)';
      ctx.beginPath();
      ctx.moveTo(coords[0].x, pad.top + plotH);
      for (const c of coords) ctx.lineTo(c.x, c.y);
      ctx.lineTo(coords[coords.length - 1].x, pad.top + plotH);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    coords.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.stroke();

    ctx.fillStyle = color;
    for (const c of coords) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // X-axis sparse deduplicated labels (start, middle, end)
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 10px monospace';
  ctx.textBaseline = 'top';
  const indices = [...new Set([0, Math.floor((primaryPts.length - 1) / 2), primaryPts.length - 1])];
  const seenXLabels = new Set();
  for (const i of indices) {
    const lblText = String(primaryPts[i].label || '').slice(0, 10);
    if (seenXLabels.has(lblText)) continue;
    seenXLabels.add(lblText);
    const x = primaryPts.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (primaryPts.length - 1)) * plotW;
    ctx.textAlign = i === 0 ? 'left' : i === primaryPts.length - 1 ? 'right' : 'center';
    ctx.fillText(lblText, x, pad.top + plotH + 8);
  }

  ctx.restore();
  canvas._arcanisChartTargets = hitTargets;
  return { rendered: true, empty: false, pointsCount: hitTargets.length };
}

/**
 * Render a responsive Bar Chart (vertical or horizontal) on Canvas 2D.
 * @param {HTMLCanvasElement} canvas
 * @param {Array<{ label: string, value: number, color?: string }>} items
 * @param {{ emptyMessage?: string, horizontal?: boolean, color?: string }} [options]
 */
export function renderBarChart(canvas, items, options = {}) {
  const prep = prepareCanvas(canvas);
  if (!prep) return { rendered: false, empty: true };
  const { ctx, w, h } = prep;

  const list = (Array.isArray(items) ? items : []).filter((d) => Number(d?.value) > 0);
  if (list.length === 0) {
    drawEmptyState(ctx, w, h, options.emptyMessage || 'No detection data available.');
    return { rendered: true, empty: true };
  }

  const maxVal = Math.max(1, ...list.map((d) => Number(d.value)));
  const hitTargets = [];

  ctx.save();
  if (options.horizontal) {
    const pad = { top: 14, right: 42, bottom: 14, left: 118 };
    const plotW = Math.max(40, w - pad.left - pad.right);
    const plotH = Math.max(40, h - pad.top - pad.bottom);
    const rowH = plotH / list.length;
    const barH = Math.max(10, Math.min(22, rowH * 0.65));

    list.forEach((item, idx) => {
      const y = pad.top + idx * rowH + (rowH - barH) / 2;
      const bw = Math.max(3, (Number(item.value) / maxVal) * plotW);
      const color = item.color || options.color || SERIES_COLORS[idx % SERIES_COLORS.length];

      ctx.fillStyle = PALETTE.text;
      ctx.font = '500 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const lbl = String(item.label).length > 16 ? `${String(item.label).slice(0, 15)}…` : String(item.label);
      ctx.fillText(lbl, pad.left - 8, y + barH / 2);

      ctx.fillStyle = color;
      ctx.fillRect(pad.left, y, bw, barH);

      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(item.value), pad.left + bw + 6, y + barH / 2);

      hitTargets.push({ x: pad.left + bw / 2, y: y + barH / 2, label: item.label, series: 'Count', value: item.value });
    });
  } else {
    const pad = { top: 28, right: 16, bottom: 38, left: 38 };
    const plotW = Math.max(40, w - pad.left - pad.right);
    const plotH = Math.max(40, h - pad.top - pad.bottom);
    const colW = plotW / list.length;
    const barW = Math.max(12, Math.min(48, colW * 0.55));
    const maxChars = Math.max(12, Math.min(24, Math.floor((colW - 6) / 6.5)));

    // Baseline
    ctx.strokeStyle = PALETTE.axis;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top + plotH);
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.stroke();

    list.forEach((item, idx) => {
      const bh = Math.max(3, (Number(item.value) / maxVal) * plotH);
      const x = pad.left + idx * colW + (colW - barW) / 2;
      const y = pad.top + plotH - bh;
      const color = item.color || options.color || SERIES_COLORS[idx % SERIES_COLORS.length];

      ctx.fillStyle = color;
      ctx.fillRect(x, y, barW, bh);

      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(item.value), x + barW / 2, y - 4);

      ctx.fillStyle = PALETTE.muted;
      ctx.font = '500 10px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'top';
      const rawLbl = String(item.label);
      const lbl = rawLbl.length > maxChars ? `${rawLbl.slice(0, maxChars - 1)}…` : rawLbl;
      ctx.fillText(lbl, x + barW / 2, pad.top + plotH + 8);

      hitTargets.push({ x: x + barW / 2, y: y + bh / 2, label: item.label, series: 'Count', value: item.value });
    });
  }
  ctx.restore();
  canvas._arcanisChartTargets = hitTargets;
  return { rendered: true, empty: false, barsCount: list.length };
}

/**
 * Capture a rendered Canvas chart as a PNG Data URL for Printable/PDF reports.
 */
export function captureChartDataUrl(canvas) {
  if (!canvas || typeof canvas.toDataURL !== 'function') return null;
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Attach lightweight native hover title tooltips to a rendered Canvas chart.
 */
export function attachChartTooltip(canvas) {
  if (!canvas || canvas._arcanisTooltipBound) return;
  canvas._arcanisTooltipBound = true;
  canvas.addEventListener('mousemove', (e) => {
    const targets = canvas._arcanisChartTargets;
    if (!Array.isArray(targets) || targets.length === 0) {
      canvas.title = 'No detection data available.';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    let nearest = null;
    let bestD = 36;
    for (const t of targets) {
      const d = Math.hypot(t.x - mx, t.y - my);
      if (d < bestD) {
        bestD = d;
        nearest = t;
      }
    }
    canvas.title = nearest ? `${nearest.label} · ${nearest.series}: ${nearest.value}` : '';
  });
}
