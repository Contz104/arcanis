/**
 * ARCANIS — The Arcane Vision Engine
 * Intelligence Report Generator (Phase 02 — Milestone 05)
 *
 * Generates structured intelligence reports with strict source attribution,
 * data limitations, and clear separation between actual data, calculated results,
 * and simulated information. Supports in-app preview, JSON export, CSV export,
 * and print-friendly HTML layout. Never exports private camera images.
 */

import { APP_CONFIG, PRIORITY_LEVELS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'IntelligenceReportGenerator',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

function escapeCsvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class IntelligenceReportGenerator {
  constructor() {
    this._reportCounter = 0;
  }

  /**
   * Build a standardized ARCANIS Intelligence Report from fused and analyzed outputs.
   * @param {{
   *   title?: string,
   *   fusedSnapshot: object,
   *   correlations: Array<object>,
   *   priorityResult: object,
   *   recommendations: Array<object>,
   *   historicalComparison?: object | null,
   *   timelineSample?: Array<object>,
   *   includeSimulated?: boolean,
   * }} params
   */
  generate({
    title = '',
    fusedSnapshot,
    correlations = [],
    priorityResult = null,
    recommendations = [],
    historicalComparison = null,
    timelineSample = [],
    includeSimulated = true,
  }) {
    this._reportCounter += 1;
    const nowIso = new Date().toISOString();
    const reportId = `RPT-${nowIso.slice(0, 10).replace(/-/g, '')}-${String(this._reportCounter).padStart(3, '0')}`;

    const timestamps = (fusedSnapshot?.records || [])
      .map((r) => r.timestamp)
      .filter(Boolean)
      .sort();
    const analysisPeriod = {
      start: timestamps[0] || nowIso,
      end: timestamps[timestamps.length - 1] || nowIso,
    };

    const rawAnomalies = fusedSnapshot?.modules?.anomalySystem?.activeAlerts || [];
    const anomalies = includeSimulated ? rawAnomalies : rawAnomalies.filter((a) => !a.simulated);

    const dataAnalysis = fusedSnapshot?.modules?.dataAnalysis || { available: false };
    const visualRecog = fusedSnapshot?.modules?.visualRecognition || { available: false };
    const envAware = fusedSnapshot?.modules?.environmentalAwareness || { available: false };

    const simulatedCount = anomalies.filter((a) => a.simulated).length;

    return {
      id: reportId,
      reportId,
      title: title && title.trim() ? title.trim().slice(0, 100) : `ARCANIS Tactical Intelligence Report (${reportId})`,
      createdAt: nowIso,
      analysisPeriod,
      sourceModules: fusedSnapshot?.activeSources || [],
      missingSources: fusedSnapshot?.missingSources || [],
      overallPriority: priorityResult?.overallPriority || PRIORITY_LEVELS.INFORMATIONAL,
      summary: {
        headline:
          fusedSnapshot?.summary ||
          'No active module records were fused into this report.',
        dataOriginBreakdown: {
          actualObservedRecords: (fusedSnapshot?.records || []).filter((r) => !r.simulated).length,
          calculatedCorrelations: correlations.length,
          ruleBasedRecommendations: recommendations.length,
          simulatedRecords: simulatedCount,
        },
        conflictsDetected: (fusedSnapshot?.conflicts || []).length,
        historicalComparison: historicalComparison || null,
      },
      dataAnalysisResults: {
        source: 'DataAnalysisEngine (Rule-Based / Statistical Calculation)',
        totalTasks: dataAnalysis.totalTasks ?? 0,
        completedTasks: dataAnalysis.completedTasks ?? 0,
        failedTasks: dataAnalysis.failedTasks ?? 0,
        latestSummary: dataAnalysis.latestSummary || 'No data analysis executed.',
      },
      visualRecognitionSummary: {
        source: 'VisualRecognitionManager (Local Model Prediction — Non-Biometric)',
        status: visualRecog.status || 'IDLE',
        objectCount: visualRecog.objectCount ?? 0,
        categories: visualRecog.categories || [],
        note: 'No private camera images or raw video frames are included in reports.',
      },
      environmentalSummary: {
        source: 'EnvironmentalScanner (2D Image Frame Observation)',
        status: envAware.status || 'Scanner Offline',
        observationId: envAware.currentObservation?.observationId || null,
        summary: envAware.currentObservation?.summary || 'No environmental observation recorded.',
        recentChangesCount: envAware.recentChangesCount ?? 0,
      },
      systemAnomalies: anomalies.map((a) => ({
        id: a.id,
        ruleId: a.ruleId,
        title: a.title,
        severity: a.severity,
        simulated: Boolean(a.simulated),
        explanation: a.explanation,
        timestamp: a.timestamp,
      })),
      correlations: correlations.map((c) => ({
        id: c.id,
        type: c.type,
        sources: c.sources,
        explanation: c.explanation,
        simulated: Boolean(c.simulated),
      })),
      priorityAssessment: {
        overallPriority: priorityResult?.overallPriority || PRIORITY_LEVELS.INFORMATIONAL,
        counts: priorityResult?.counts || {},
        topItems: (priorityResult?.assessed || []).slice(0, 10),
      },
      recommendations: recommendations.map((r) => ({
        id: r.id,
        title: r.title,
        priority: r.priority,
        informationQuality: r.informationQuality,
        suggestedAction: r.suggestedAction,
        ruleApplied: r.ruleApplied,
      })),
      timelineSample: (timelineSample || []).slice(0, 15).map((e) => ({
        id: e.id,
        timestamp: e.timestamp,
        module: e.module,
        category: e.category,
        title: e.title,
        summary: e.summary,
      })),
      dataLimitations: [
        'All analysis in this report is deterministic, rule-based, or derived from local browser-side EfficientDet-Lite0 (80 COCO categories).',
        'No external paid AI APIs were used, and no biometric identification or real-world threat classification was performed.',
        'Environmental coordinates represent 2D image-frame positions only without depth sensors or physical distances.',
        'No raw camera footage or uploaded images are embedded or exported in this report.',
      ],
      processingMetadata: {
        appVersion: APP_CONFIG.VERSION,
        milestone: APP_CONFIG.MILESTONE,
        processingMethod: 'Local Rule-Based Fusion & Statistical Summary',
        freeAiPolicyCompliant: true,
        generatedAt: nowIso,
      },
    };
  }

  /**
   * Serialize a report to clean, formatted JSON text.
   * @param {object} report
   */
  toJSON(report) {
    return JSON.stringify(report, null, 2);
  }

  /**
   * Convert a report's structured sections into RFC-4180 CSV text (safe, zero images).
   * @param {object} report
   */
  toCSV(report) {
    const header = ['Section', 'RecordID', 'SourceModule', 'CategoryOrType', 'PriorityOrSeverity', 'DataOrigin', 'Timestamp', 'Summary'];
    const rows = [header.map(escapeCsvCell).join(',')];

    const pushRow = (arr) => rows.push(arr.map(escapeCsvCell).join(','));

    pushRow([
      'Overview',
      report.reportId,
      (report.sourceModules || []).join('; '),
      'Tactical Summary',
      report.overallPriority,
      'Calculated',
      report.createdAt,
      report.summary?.headline || '',
    ]);

    for (const item of report.priorityAssessment?.topItems || []) {
      pushRow([
        'Priority',
        item.itemId,
        item.sourceModule,
        item.category,
        item.level,
        item.simulated ? 'Simulated' : 'Actual',
        item.timestamp,
        `${item.summary} (${(item.reasons || []).join('; ')})`,
      ]);
    }

    for (const corr of report.correlations || []) {
      pushRow([
        'Correlation',
        corr.id,
        (corr.sources || []).join('; '),
        corr.type,
        'Normal Priority',
        corr.simulated ? 'Simulated' : 'Calculated',
        report.createdAt,
        corr.explanation,
      ]);
    }

    for (const anom of report.systemAnomalies || []) {
      pushRow([
        'Anomaly',
        anom.id,
        anom.ruleId,
        'System Anomaly',
        anom.severity,
        anom.simulated ? 'Simulated' : 'Actual',
        anom.timestamp,
        `${anom.title}: ${anom.explanation}`,
      ]);
    }

    for (const rec of report.recommendations || []) {
      pushRow([
        'DecisionSupport',
        rec.id,
        rec.ruleApplied,
        'Recommendation',
        rec.priority,
        'Rule-Based',
        report.createdAt,
        `${rec.title} — ${rec.suggestedAction}`,
      ]);
    }

    return rows.join('\r\n');
  }

  /**
   * Generate a self-contained, print-friendly HTML document using strict HTML escaping.
   * @param {object} report
   */
  toPrintableHtml(report) {
    const anomaliesHtml = (report.systemAnomalies || []).length
      ? report.systemAnomalies
          .map(
            (a) =>
              `<li><strong>${escapeHtml(a.simulated ? '[SIMULATED] ' : '')}${escapeHtml(a.title)}</strong> (${escapeHtml(a.severity)}): ${escapeHtml(a.explanation)}</li>`
          )
          .join('')
      : '<li>No system anomalies recorded.</li>';

    const corrHtml = (report.correlations || []).length
      ? report.correlations.map((c) => `<li><strong>${escapeHtml(c.type)}</strong>: ${escapeHtml(c.explanation)}</li>`).join('')
      : '<li>No cross-module correlations detected.</li>';

    const recHtml = (report.recommendations || []).length
      ? report.recommendations
          .map(
            (r) =>
              `<li><strong>${escapeHtml(r.title)}</strong> (${escapeHtml(r.priority)}): ${escapeHtml(r.suggestedAction)}</li>`
          )
          .join('')
      : '<li>No recommendations generated.</li>';

    const limHtml = (report.dataLimitations || []).map((l) => `<li>${escapeHtml(l)}</li>`).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(report.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 28px; line-height: 1.5; }
  h1 { margin: 0 0 4px; font-size: 20px; border-bottom: 2px solid #D4AF37; padding-bottom: 6px; }
  h2 { margin: 18px 0 6px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: #374151; }
  .meta { font-size: 12px; color: #4B5563; margin-bottom: 14px; }
  .box { border: 1px solid #D1D5DB; border-radius: 6px; padding: 10px 14px; margin-bottom: 10px; }
  ul { margin: 4px 0; padding-left: 20px; font-size: 13px; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>${escapeHtml(report.title)}</h1>
  <div class="meta">
    Report ID: <strong>${escapeHtml(report.reportId)}</strong> · Created: ${escapeHtml(report.createdAt)} · Overall Priority: <strong>${escapeHtml(report.overallPriority)}</strong> · Sources: ${escapeHtml((report.sourceModules || []).join(', ') || 'None')}
  </div>
  <div class="box"><strong>Summary:</strong> ${escapeHtml(report.summary?.headline || '')}</div>
  <h2>Module Summaries</h2>
  <ul>
    <li><strong>Data Analysis:</strong> ${escapeHtml(report.dataAnalysisResults?.latestSummary || '')} (Completed: ${escapeHtml(report.dataAnalysisResults?.completedTasks ?? 0)}, Failed: ${escapeHtml(report.dataAnalysisResults?.failedTasks ?? 0)})</li>
    <li><strong>Visual Recognition:</strong> Status ${escapeHtml(report.visualRecognitionSummary?.status || 'IDLE')}, ${escapeHtml(report.visualRecognitionSummary?.objectCount ?? 0)} object(s)</li>
    <li><strong>Environmental Awareness:</strong> ${escapeHtml(report.environmentalSummary?.summary || '')}</li>
  </ul>
  <h2>Correlations</h2>
  <ul>${corrHtml}</ul>
  <h2>System Anomalies &amp; Simulations</h2>
  <ul>${anomaliesHtml}</ul>
  <h2>Decision Support Recommendations</h2>
  <ul>${recHtml}</ul>
  <h2>Data Limitations &amp; Privacy</h2>
  <ul>${limHtml}</ul>
</body>
</html>`;
  }
}
