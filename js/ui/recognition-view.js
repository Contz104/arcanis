/**
 * ARCANIS — The Arcane Vision Engine
 * Visual Recognition Dashboard UI Controller (Phase 02 — Milestone 02)
 *
 * Binds Live Camera Recognition controls, Image Upload Recognition,
 * Detected Objects & Categories list, Model Information, and IndexedDB
 * Recognition History cleanly to VisualRecognitionManager.
 */

import {
  APP_MODES,
  CAMERA_STATES,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { getRecognitionProfile } from '../intelligence/object-detector.js';
import { createFrequencyBarChart } from './visualizations.js';

export const MODULE_META = Object.freeze({
  name: 'RecognitionView',
  milestone: 'Phase 02 — Milestone 02',
  implemented: true,
});

export class RecognitionView {
  /**
   * @param {{
   *   recognitionManager: import('../intelligence/visual-recognition-manager.js').VisualRecognitionManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager: import('./modal-manager.js').ModalManager,
   *   onConfirmAction: (cfg: { title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void> | void }) => void,
   *   onSendToDataAnalysis?: (metadataJson: string) => void,
   * }} deps
   */
  constructor({
    recognitionManager,
    stateManager,
    eventManager,
    modalManager,
    onConfirmAction,
    onSendToDataAnalysis = null,
  }) {
    this.manager = recognitionManager;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;
    this.onSendToDataAnalysis = onSendToDataAnalysis;

    this.elements = {};
    this._hasUploadedImage = false;
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      video: document.getElementById('camera-video'),
      liveCanvas: document.getElementById('vision-canvas'),
      uploadCanvas: document.getElementById('recog-upload-canvas'),
      uploadWrap: document.getElementById('recog-upload-preview-wrap'),
      uploadEmpty: document.getElementById('recog-upload-empty'),
      uploadInput: document.getElementById('input-recog-upload'),

      statusVal: document.getElementById('recog-status-val'),
      modelStatusVal: document.getElementById('recog-model-status-val'),
      procTimeVal: document.getElementById('recog-time-val'),
      profileVal: document.getElementById('recog-profile-val'),
      objectCountVal: document.getElementById('recog-count-val'),
      errorBanner: document.getElementById('recog-error-banner'),

      initModelBtn: document.getElementById('btn-recog-init-model'),
      startLiveBtn: document.getElementById('btn-recog-start'),
      pauseLiveBtn: document.getElementById('btn-recog-pause'),
      stopLiveBtn: document.getElementById('btn-recog-stop'),

      chooseImageBtn: document.getElementById('btn-recog-choose-img'),
      runImageBtn: document.getElementById('btn-recog-run-img'),
      clearImageBtn: document.getElementById('btn-recog-clear-img'),

      objectsList: document.getElementById('recog-objects-list'),
      objectsEmpty: document.getElementById('recog-objects-empty'),
      categoriesChart: document.getElementById('recog-categories-chart'),
      sendToAnalysisBtn: document.getElementById('btn-recog-send-analysis'),

      historyList: document.getElementById('recog-history-list'),
      historyEmpty: document.getElementById('recog-history-empty'),
      clearHistoryBtn: document.getElementById('btn-recog-clear-history'),
    };

    this.manager.attachElements({
      videoEl: this.elements.video,
      liveCanvas: this.elements.liveCanvas,
      uploadCanvas: this.elements.uploadCanvas,
    });

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    const rec = state.recognition;
    if (!rec || !this.elements.statusVal) return;

    const camActive = state.camera.status === CAMERA_STATES.ACTIVE;
    const isLoading = rec.status === RECOGNITION_STATUSES.LOADING_MODEL;
    const isRunning = rec.status === RECOGNITION_STATUSES.RUNNING;
    const isPaused = rec.status === RECOGNITION_STATUSES.PAUSED;
    const profile = getRecognitionProfile(state.performance.profileId);

    this._setMetric(
      this.elements.statusVal,
      rec.status,
      isRunning ? 'ready' : isLoading || isPaused ? 'warn' : rec.status === RECOGNITION_STATUSES.ERROR ? 'error' : 'cyan'
    );
    this._setMetric(
      this.elements.modelStatusVal,
      rec.modelStatus,
      rec.modelStatus === SERVICE_STATUS.READY ? 'ready' : rec.modelStatus === SERVICE_STATUS.ERROR ? 'error' : 'warn'
    );
    this._setMetric(
      this.elements.procTimeVal,
      rec.lastProcessingMs > 0 ? `${rec.lastProcessingMs} ms` : '—',
      rec.lastProcessingMs > 0 ? 'cyan' : 'muted'
    );
    this._setMetric(
      this.elements.profileVal,
      `${profile.label.replace(' Mode', '')} (${profile.intervalMs}ms · max ${profile.maxResults})`,
      'warn'
    );
    this._setMetric(
      this.elements.objectCountVal,
      String(rec.objects?.length || 0),
      rec.objects?.length > 0 ? 'ready' : 'muted'
    );

    if (this.elements.errorBanner) {
      this.elements.errorBanner.hidden = !rec.error;
      this.elements.errorBanner.textContent = rec.error || '';
    }

    if (this.elements.initModelBtn) {
      this.elements.initModelBtn.disabled = isLoading || rec.modelStatus === SERVICE_STATUS.READY;
      this.elements.initModelBtn.textContent =
        rec.modelStatus === SERVICE_STATUS.READY
          ? 'Model Loaded'
          : isLoading
            ? 'Loading Model…'
            : 'Load Detection Model';
    }

    if (this.elements.startLiveBtn) {
      this.elements.startLiveBtn.disabled = !camActive || isLoading || isRunning;
    }
    if (this.elements.pauseLiveBtn) {
      this.elements.pauseLiveBtn.disabled = !isRunning && !isPaused;
      this.elements.pauseLiveBtn.textContent = isPaused ? 'Resume' : 'Pause';
    }
    if (this.elements.stopLiveBtn) {
      this.elements.stopLiveBtn.disabled = !isRunning && !isPaused;
    }

    if (this.elements.runImageBtn) {
      this.elements.runImageBtn.disabled = !this._hasUploadedImage || isLoading;
    }
    if (this.elements.clearImageBtn) {
      this.elements.clearImageBtn.disabled = !this._hasUploadedImage;
    }
    if (this.elements.sendToAnalysisBtn) {
      this.elements.sendToAnalysisBtn.disabled = !rec.lastResult;
    }

    this._renderObjects(rec.objects || [], rec.categories || []);
    this._renderHistory(rec.history || []);
  }

  _bindEvents() {
    this.elements.initModelBtn?.addEventListener('click', async () => {
      const res = await this.manager.initializeModel('IMAGE');
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: res.ok
          ? 'MediaPipe EfficientDet-Lite0 loaded locally.'
          : `Model load failed: ${res.error}`,
        variant: res.ok ? 'cyan' : 'error',
      });
    });

    this.elements.startLiveBtn?.addEventListener('click', () => {
      void this.manager.startCameraRecognition();
    });

    this.elements.pauseLiveBtn?.addEventListener('click', () => {
      const status = this.stateManager.getSlice('recognition').status;
      if (status === RECOGNITION_STATUSES.PAUSED) {
        this.manager.resumeCameraRecognition();
      } else {
        this.manager.pauseCameraRecognition();
      }
    });

    this.elements.stopLiveBtn?.addEventListener('click', () => {
      this.manager.stopCameraRecognition('user');
    });

    this.elements.chooseImageBtn?.addEventListener('click', () => {
      this.elements.uploadInput?.click();
    });

    this.elements.uploadInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const res = await this.manager.loadUploadedImage(file);
      this._hasUploadedImage = res.ok;
      if (this.elements.uploadWrap) this.elements.uploadWrap.hidden = !res.ok;
      if (this.elements.uploadEmpty) this.elements.uploadEmpty.hidden = res.ok;
      this.render(this.stateManager.getState());
    });

    this.elements.runImageBtn?.addEventListener('click', async () => {
      const res = await this.manager.recognizeImage();
      if (res.ok) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: res.result.summary,
          variant: 'cyan',
        });
      }
    });

    this.elements.clearImageBtn?.addEventListener('click', () => {
      this.manager.clearUploadedImage();
      this._hasUploadedImage = false;
      if (this.elements.uploadWrap) this.elements.uploadWrap.hidden = true;
      if (this.elements.uploadEmpty) this.elements.uploadEmpty.hidden = false;
      this.render(this.stateManager.getState());
    });

    this.elements.sendToAnalysisBtn?.addEventListener('click', () => {
      const last = this.stateManager.getSlice('recognition').lastResult;
      if (!last || typeof this.onSendToDataAnalysis !== 'function') return;
      this.onSendToDataAnalysis(JSON.stringify(last, null, 2));
    });

    this.elements.clearHistoryBtn?.addEventListener('click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Recognition History?',
          message: 'This will permanently delete all stored recognition metadata records in recognition_history.',
          confirmLabel: 'Clear History',
          onConfirm: async () => {
            await this.manager.clearHistory();
            this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
              message: 'Recognition history cleared.',
              variant: 'warn',
            });
          },
        });
      }
    });
  }

  _renderObjects(objects, categories) {
    const listEl = this.elements.objectsList;
    const emptyEl = this.elements.objectsEmpty;
    const chartEl = this.elements.categoriesChart;
    if (!listEl || !emptyEl) return;

    listEl.replaceChildren();
    if (chartEl) chartEl.replaceChildren();

    if (objects.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    for (const obj of objects) {
      const li = document.createElement('li');
      li.className = 'recog-object-item';

      const head = document.createElement('div');
      head.className = 'recog-object-item__head';

      const title = document.createElement('strong');
      title.textContent = `${obj.id} · ${obj.category}`;

      const conf = document.createElement('span');
      const confCls =
        obj.confidence !== null && obj.confidence >= 0.75
          ? 'hud-status--ready'
          : obj.confidence !== null && obj.confidence >= 0.5
            ? 'hud-status--warn'
            : 'hud-status--muted';
      conf.className = `hud-status ${confCls}`;
      conf.textContent =
        obj.confidencePercent !== null
          ? `${obj.confidencePercent}% · ${obj.certainty}`
          : obj.certainty;

      head.append(title, conf);

      const meta = document.createElement('p');
      meta.className = 'recog-object-item__meta';
      const b = obj.boundingBox;
      meta.textContent = `Box: x=${b.x}, y=${b.y}, ${b.width}×${b.height}px · Status: ${obj.status}`;

      li.append(head, meta);
      listEl.appendChild(li);
    }

    if (chartEl && categories.length > 0) {
      const total = objects.length || 1;
      const chartItems = categories.map((c) => ({
        label: c.category,
        count: c.count,
        percentage: Number(((c.count / total) * 100).toFixed(1)),
      }));
      chartEl.appendChild(createFrequencyBarChart(chartItems, 'Detected Object Categories'));
    }
  }

  _renderHistory(history) {
    const listEl = this.elements.historyList;
    const emptyEl = this.elements.historyEmpty;
    if (!listEl || !emptyEl) return;

    listEl.replaceChildren();
    if (history.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    for (const rec of history) {
      const item = document.createElement('li');
      item.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const typeLabel = document.createElement('strong');
      typeLabel.textContent = `${rec.inputType} · ${rec.objectCount} object(s)`;

      const time = document.createElement('span');
      time.className = 'hud-activity-item__time';
      time.textContent = rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString() : '—';
      top.append(typeLabel, time);

      const summary = document.createElement('p');
      summary.className = 'da-history-item__summary';
      const cats = Array.isArray(rec.categories) && rec.categories.length > 0 ? rec.categories.join(', ') : 'None';
      summary.textContent = `Categories: ${cats} · ${rec.processingDurationMs}ms`;

      info.append(top, summary);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detailBtn.textContent = 'Details';
      detailBtn.addEventListener('click', () => {
        const pre = document.createElement('pre');
        pre.className = 'intel-task-output';
        pre.textContent = JSON.stringify(rec, null, 2);
        this.modalManager.open({
          title: `Recognition Record · ${rec.inputType}`,
          content: pre,
          actions: [{ label: 'Close', variant: 'primary' }],
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete recognition record ${rec.id}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        void this.manager.deleteHistoryRecord(rec.id);
      });

      actions.append(detailBtn, delBtn);
      item.append(info, actions);
      listEl.appendChild(item);
    }
  }

  _setMetric(el, value, variant) {
    if (!el) return;
    el.textContent = value;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}

export { APP_MODES };
