/**
 * ARCANIS — Analytical Report Generator & CSV / JSON / Print-PDF Exporter
 * Phase 05 — Milestone 03
 *
 * Generates factual analytical reports strictly from actual stored/filtered
 * ARCANIS detection, facial cue, and tracking data.
 * Supports:
 * - RFC-4180 CSV export for filtered detection records
 * - Structured JSON export with report summary + records
 * - Self-contained Printable HTML / Save-as-PDF analytical report (100% free,
 *   browser-native, works offline on Desktop & Android without paid PDF SDKs)
 */

import { APP_INFO } from '../utils/constants.js';

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function htmlEscape(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Build a complete analytical report object from filtered real data.
 */
export function buildSessionReport({
  title = 'ARCANIS Detection & Movement Analytical Report',
  sessionSummary = null,
  records = [],
  filters = {},
  chartImages = {},
} = {}) {
  const safeRecords = Array.isArray(records) ? records : [];
  const categoryDistribution = {};
  const facialCueStatistics = {};
  const movementStatistics = {};
  let confSum = 0;
  let confCount = 0;
  const trackIds = new Set();

  for (const r of safeRecords) {
    const cat = r.category || 'object';
    categoryDistribution[cat] = (categoryDistribution[cat] || 0) + 1;

    if (Number.isFinite(Number(r.confidence))) {
      confSum += Number(r.confidence);
      confCount += 1;
    }
    if (r.trackingId) trackIds.add(r.trackingId);
    if (r.movementStatus) {
      movementStatistics[r.movementStatus] = (movementStatistics[r.movementStatus] || 0) + 1;
    }
    if (Array.isArray(r.facialCues)) {
      for (const cue of r.facialCues) {
        facialCueStatistics[cue] = (facialCueStatistics[cue] || 0) + 1;
      }
    }
  }

  // Merge session-level cue & movement counts when a specific session summary was chosen
  if (sessionSummary) {
    for (const [k, v] of Object.entries(sessionSummary.facialCueSummary || {})) {
      if (!facialCueStatistics[k]) facialCueStatistics[k] = Number(v || 0);
    }
    for (const [k, v] of Object.entries(sessionSummary.movementSummary || {})) {
      if (!movementStatistics[k]) movementStatistics[k] = Number(v || 0);
    }
  }

  return {
    title,
    generatedAt: new Date().toISOString(),
    application: `${APP_INFO.FULL_NAME} v${APP_INFO.VERSION}`,
    developer: APP_INFO.DEVELOPER,
    appliedFilters: { ...filters },
    selectedSession: sessionSummary
      ? {
          sessionId: sessionSummary.sessionId,
          cameraSource: sessionSummary.cameraSource,
          deviceId: sessionSummary.deviceId,
          startTime: sessionSummary.startTime,
          endTime: sessionSummary.endTime,
          durationSec: sessionSummary.durationSec,
          status: sessionSummary.status,
        }
      : { sessionId: filters.sessionId && filters.sessionId !== 'all' ? filters.sessionId : 'All Filtered Sessions' },
    detectionStatistics: {
      totalRecordsInReport: safeRecords.length,
      uniqueTrackedIds: trackIds.size,
      averageConfidence: confCount > 0 ? Number((confSum / confCount).toFixed(3)) : null,
      categoriesObserved: Object.keys(categoryDistribution).length,
    },
    categoryDistribution,
    movementStatistics,
    facialCueStatistics,
    chartImages: { ...chartImages },
    dataLimitations: [
      'All counts reflect actual browser-local model observations within the selected filters; zero records are fabricated.',
      'Tracking IDs (TRK-XXXX) and Face IDs (FACE-XXXX) are strictly temporary session-local references — never biometric identities.',
      'Facial cue records represent observable visual characteristics only, never emotional, psychological, or medical diagnoses.',
      'Movement rates are uncalibrated image-space estimates (px/s), and trajectory predictions are short-term image-space estimates only.',
    ],
  };
}

/**
 * Export filtered detection records to RFC-4180 CSV.
 */
export function exportRecordsToCSV(records = []) {
  const headers = [
    'Detection ID',
    'Session ID',
    'Timestamp',
    'Device ID',
    'Camera Source',
    'Category',
    'Confidence',
    'Tracking ID',
    'Movement Status',
    'Facial Cues',
  ];

  const lines = [headers.map(csvEscape).join(',')];
  for (const r of Array.isArray(records) ? records : []) {
    const row = [
      r.detectionId || '',
      r.sessionId || '',
      r.timestamp || '',
      r.deviceId || '',
      r.cameraSource || '',
      r.category || '',
      r.confidence !== null && r.confidence !== undefined ? `${Math.round(Number(r.confidence) * 100)}%` : '',
      r.trackingId || '',
      r.movementStatus || '',
      Array.isArray(r.facialCues) && r.facialCues.length > 0 ? r.facialCues.join('; ') : '',
    ];
    lines.push(row.map(csvEscape).join(','));
  }

  return lines.join('\r\n');
}

/**
 * Export structured report + filtered records to formatted JSON.
 */
export function exportReportToJSON(report, records = []) {
  // Exclude large base64 chart images from raw JSON export so files remain clean & lightweight
  const { chartImages, ...cleanReport } = report || {};
  return JSON.stringify(
    {
      report: cleanReport,
      records: Array.isArray(records) ? records : [],
    },
    null,
    2
  );
}

/**
 * Generate a clean printable HTML document suitable for browser Print / Save as PDF.
 */
export function buildPrintableReportHTML(report) {
  const catRows = Object.entries(report.categoryDistribution || {})
    .map(([k, v]) => `<tr><td>${htmlEscape(k)}</td><td>${htmlEscape(v)}</td></tr>`)
    .join('') || '<tr><td colspan="2">No category data in selected range.</td></tr>';

  const moveRows = Object.entries(report.movementStatistics || {})
    .map(([k, v]) => `<tr><td>${htmlEscape(k)}</td><td>${htmlEscape(v)}</td></tr>`)
    .join('') || '<tr><td colspan="2">No movement records in selected range.</td></tr>';

  const cueRows = Object.entries(report.facialCueStatistics || {})
    .map(([k, v]) => `<tr><td>${htmlEscape(k)}</td><td>${htmlEscape(v)}</td></tr>`)
    .join('') || '<tr><td colspan="2">No observable facial cues in selected range.</td></tr>';

  const chartsHtml = Object.entries(report.chartImages || {})
    .filter(([, src]) => typeof src === 'string' && src.startsWith('data:image/png;base64,'))
    .map(
      ([label, src]) =>
        `<figure style="margin:12px 0;page-break-inside:avoid;"><figcaption style="font-weight:600;margin-bottom:4px;">${htmlEscape(label)}</figcaption><img src="${src}" alt="${htmlEscape(label)}" style="max-width:100%;border:1px solid #333;border-radius:6px;" /></figure>`
    )
    .join('');

  const limsHtml = (report.dataLimitations || []).map((l) => `<li>${htmlEscape(l)}</li>`).join('');
  const avgConf = report.detectionStatistics?.averageConfidence !== null && report.detectionStatistics?.averageConfidence !== undefined
    ? `${Math.round(report.detectionStatistics.averageConfidence * 100)}%`
    : 'N/A';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${htmlEscape(report.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 24px; line-height: 1.5; }
    h1 { color: #0B0B16; border-bottom: 2px solid #D4AF37; padding-bottom: 6px; }
    h2 { color: #1A1A2E; margin-top: 20px; font-size: 1.05rem; }
    .meta { font-size: 0.85rem; color: #4B5563; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
    .card { border: 1px solid #D1D5DB; border-radius: 6px; padding: 10px; }
    .card strong { display: block; font-size: 1.15rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 0.9rem; }
    th, td { border: 1px solid #D1D5DB; padding: 6px 8px; text-align: left; }
    th { background: #F3F4F6; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>${htmlEscape(report.title)}</h1>
  <div class="meta">
    <strong>Application:</strong> ${htmlEscape(report.application)} (${htmlEscape(report.developer)})<br>
    <strong>Generated:</strong> ${htmlEscape(report.generatedAt)}<br>
    <strong>Selected Session:</strong> ${htmlEscape(report.selectedSession?.sessionId || 'All')}
  </div>
  <div class="grid">
    <div class="card"><span>Records</span><strong>${htmlEscape(report.detectionStatistics?.totalRecordsInReport ?? 0)}</strong></div>
    <div class="card"><span>Tracked IDs</span><strong>${htmlEscape(report.detectionStatistics?.uniqueTrackedIds ?? 0)}</strong></div>
    <div class="card"><span>Categories</span><strong>${htmlEscape(report.detectionStatistics?.categoriesObserved ?? 0)}</strong></div>
    <div class="card"><span>Avg Confidence</span><strong>${htmlEscape(avgConf)}</strong></div>
  </div>
  <h2>Category Distribution</h2>
  <table><thead><tr><th>Category</th><th>Count</th></tr></thead><tbody>${catRows}</tbody></table>
  <h2>Movement Statistics</h2>
  <table><thead><tr><th>Movement Classification</th><th>Count</th></tr></thead><tbody>${moveRows}</tbody></table>
  <h2>Observable Facial Cue Statistics</h2>
  <table><thead><tr><th>Observable Cue</th><th>Count</th></tr></thead><tbody>${cueRows}</tbody></table>
  ${chartsHtml ? `<h2>Captured Analytics Charts</h2>${chartsHtml}` : ''}
  <h2>Data Limitations &amp; Privacy Notice</h2>
  <ul>${limsHtml}</ul>
</body>
</html>`;
}

/**
 * Trigger a browser file download cleanly (no-op in non-DOM environments).
 */
export function triggerBrowserDownload(content, filename, mimeType = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

/**
 * Open the printable HTML analytical report for browser Save-as-PDF.
 */
export function openPrintablePDFReport(report) {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return false;
  const html = buildPrintableReportHTML(report);
  const popup = window.open('', '_blank', 'width=960,height=720');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  setTimeout(() => {
    try {
      popup.print();
    } catch {
      // User can still press Ctrl+P / Save as PDF manually
    }
  }, 250);
  return true;
}
