/**
 * ARCANIS — The Arcane Vision Engine
 * Information Sharing & Synchronization Dashboard View (Phase 04 — Milestone 03)
 *
 * Binds the Information Sharing & Sync UI inside `data-view="communication"`:
 * - 8-card KPI Dashboard (Available Packages, Sent, Received, Pending Transfers,
 *   Failed Transfers, Active Syncs, Last Sync, Connected Devices)
 * - Package Creator (In-App Sources, Notes/Text, Validated File Sharing)
 * - Sharing Permissions Panel
 * - Available Packages list (Preview, Send to Paired Device, Clickable QR Share,
 *   Copy / Native Share, Export JSON, Delete)
 * - Active Transfers (Progress, Cancel, Retry) & Import Confirmation Preview
 * - Data Synchronization Panel (Manual Sync, Retry, Conflict Resolution)
 * - IndexedDB Sharing History (Search, Method/Status Filter, Retention, Clear)
 */

import { PACKAGE_STATUSES, PACKAGE_TYPES, PAIRING_STATUSES, SYNC_STATES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'InformationSharingView',
  milestone: 'Phase 04 — Milestone 03',
  implemented: true,
});

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return String(iso);
  }
}

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export class InformationSharingView {
  /**
   * @param {{
   *   sharingManager: import('../communication/info-sharing-manager.js').InformationSharingManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ sharingManager, stateManager, onConfirmAction = null }) {
    this.manager = sharingManager;
    this.stateManager = stateManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._cleanups = [];
    this._feedback = '';
    this._historyFilter = { search: '', method: 'all', status: 'all' };
    this._lastPkgSig = '';
    this._lastXferSig = '';
    this._lastHistSig = '';
    this._lastSyncSig = '';
    this._lastPendingSig = '';
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // 8 KPI Cards
      statAvailable: document.getElementById('share-stat-available'),
      statSent: document.getElementById('share-stat-sent'),
      statReceived: document.getElementById('share-stat-received'),
      statPending: document.getElementById('share-stat-pending'),
      statFailed: document.getElementById('share-stat-failed'),
      statActiveSyncs: document.getElementById('share-stat-active-syncs'),
      statLastSync: document.getElementById('share-stat-last-sync'),
      statConnectedDevices: document.getElementById('share-stat-connected-devices'),
      feedbackEl: document.getElementById('share-status-feedback'),

      // Package Creation (Source, Note/Text, File)
      sourceTypeSelect: document.getElementById('share-source-type'),
      sourceNameInput: document.getElementById('share-source-name'),
      sourceSensitiveCheck: document.getElementById('share-source-sensitive'),
      createSourceBtn: document.getElementById('btn-share-create-source'),

      noteTitleInput: document.getElementById('share-note-title'),
      noteBodyInput: document.getElementById('share-note-body'),
      createNoteBtn: document.getElementById('btn-share-create-note'),

      fileInput: document.getElementById('share-file-input'),
      chooseFileBtn: document.getElementById('btn-share-choose-file'),
      fileMetaLabel: document.getElementById('share-file-meta'),

      // Permissions
      permDevice: document.getElementById('share-perm-device'),
      permQr: document.getElementById('share-perm-qr'),
      permImport: document.getElementById('share-perm-import'),
      permSync: document.getElementById('share-perm-sync'),
      permMode: document.getElementById('share-perm-mode'),

      // Target Device & Available Packages
      targetDeviceSelect: document.getElementById('share-target-device'),
      packagesList: document.getElementById('share-packages-list'),
      packagesEmpty: document.getElementById('share-packages-empty'),

      // QR Share Box
      qrBox: document.getElementById('share-qr-box'),
      qrCanvas: document.getElementById('share-qr-canvas'),
      qrUrlInput: document.getElementById('share-qr-url'),

      // Import JSON / QR + Preview Confirmation
      importJsonInput: document.getElementById('share-import-json-file'),
      chooseImportJsonBtn: document.getElementById('btn-share-import-json'),
      importQrInput: document.getElementById('share-import-qr-input'),
      submitImportQrBtn: document.getElementById('btn-share-import-qr'),
      scanImportQrBtn: document.getElementById('btn-share-scan-qr'),
      pendingImportBox: document.getElementById('share-pending-import-box'),
      pendingImportMeta: document.getElementById('share-pending-import-meta'),
      pendingImportPreview: document.getElementById('share-pending-import-preview'),
      confirmImportBtn: document.getElementById('btn-share-confirm-import'),
      rejectImportBtn: document.getElementById('btn-share-reject-import'),

      // Active Transfers
      transfersList: document.getElementById('share-transfers-list'),
      transfersEmpty: document.getElementById('share-transfers-empty'),

      // Synchronization & Conflicts
      syncBadge: document.getElementById('share-sync-badge'),
      syncTargetSelect: document.getElementById('share-sync-target'),
      startSyncBtn: document.getElementById('btn-share-start-sync'),
      retrySyncBtn: document.getElementById('btn-share-retry-sync'),
      conflictsBox: document.getElementById('share-conflicts-box'),
      conflictsList: document.getElementById('share-conflicts-list'),
      syncHistoryList: document.getElementById('share-sync-history-list'),
      syncHistoryEmpty: document.getElementById('share-sync-history-empty'),

      // Sharing History
      histSearch: document.getElementById('share-hist-search'),
      histMethod: document.getElementById('share-hist-method'),
      histStatus: document.getElementById('share-hist-status'),
      histRetention: document.getElementById('share-hist-retention'),
      clearHistBtn: document.getElementById('btn-share-clear-history'),
      histList: document.getElementById('share-hist-list'),
      histEmpty: document.getElementById('share-hist-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _listen(el, ev, fn) {
    if (!el) return;
    el.addEventListener(ev, fn);
    this._cleanups.push(() => el.removeEventListener(ev, fn));
  }

  _setFeedback(msg) {
    this._feedback = msg;
    if (this.elements.feedbackEl) this.elements.feedbackEl.textContent = msg;
  }

  _bindEvents() {
    const e = this.elements;

    this._listen(e.createSourceBtn, 'click', async () => {
      const type = e.sourceTypeSelect?.value || PACKAGE_TYPES.SYSTEM_STATUS;
      const name = (e.sourceNameInput?.value || '').trim();
      const isSensitive = Boolean(e.sourceSensitiveCheck?.checked);
      const res = await this.manager.createFromAppSource(type, { customName: name, isSensitive });
      this._setFeedback(res.ok ? `Created package "${res.package.packageName}" (${fmtBytes(res.package.dataSize)}).` : res.error);
      if (res.ok && e.sourceNameInput) e.sourceNameInput.value = '';
    });

    this._listen(e.createNoteBtn, 'click', async () => {
      const title = (e.noteTitleInput?.value || '').trim();
      const body = (e.noteBodyInput?.value || '').trim();
      const res = await this.manager.createTextOrNotePackage({
        packageName: title || 'ARCANIS Field Note',
        packageType: PACKAGE_TYPES.NOTE,
        text: body,
        isSensitive: Boolean(e.sourceSensitiveCheck?.checked),
      });
      this._setFeedback(res.ok ? `Created note package "${res.package.packageName}".` : res.error);
      if (res.ok) {
        if (e.noteTitleInput) e.noteTitleInput.value = '';
        if (e.noteBodyInput) e.noteBodyInput.value = '';
      }
    });

    this._listen(e.chooseFileBtn, 'click', () => e.fileInput?.click());
    this._listen(e.fileInput, 'change', async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      let textPreview = null;
      let dataUrl = null;
      if (['json', 'txt', 'csv'].includes(ext)) {
        textPreview = await file.text();
      } else if (['png', 'jpg', 'jpeg'].includes(ext) && file.size <= 512 * 1024) {
        dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
      }
      const res = await this.manager.createFilePackage({
        name: file.name,
        size: file.size,
        mimeType: file.type,
        textPreview,
        dataUrl,
      });
      if (e.fileMetaLabel) {
        e.fileMetaLabel.textContent = res.ok ? `Packaged: ${file.name} (${fmtBytes(file.size)})` : res.error;
      }
      this._setFeedback(res.ok ? `File packaged locally: "${file.name}" (${fmtBytes(file.size)}).` : res.error);
      ev.target.value = '';
    });

    // Sharing Permissions
    const bindPerm = (el, key) => {
      this._listen(el, 'change', (ev) => {
        this.manager.updatePermissions({ [key]: Boolean(ev.target.checked) });
        this._setFeedback(`Sharing permission "${key}" updated.`);
      });
    };
    bindPerm(e.permDevice, 'allowDeviceSharing');
    bindPerm(e.permQr, 'allowQrSharing');
    bindPerm(e.permImport, 'allowImports');
    bindPerm(e.permSync, 'allowSync');
    this._listen(e.permMode, 'change', (ev) => {
      this.manager.updatePermissions({ persistenceMode: ev.target.value });
    });

    // Import JSON file & QR
    this._listen(e.chooseImportJsonBtn, 'click', () => e.importJsonInput?.click());
    this._listen(e.importJsonInput, 'change', async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = this.manager.stageJsonImport(text);
      this._setFeedback(res.ok ? `Validated "${res.preview.package.packageName}". Review preview & confirm import below.` : res.error);
      ev.target.value = '';
    });

    this._listen(e.submitImportQrBtn, 'click', () => {
      const val = (e.importQrInput?.value || '').trim();
      const res = this.manager.stageQrImport(val);
      this._setFeedback(res.ok ? `QR package validated: "${res.preview.package.packageName}". Confirm import below.` : res.error);
      if (res.ok && e.importQrInput) e.importQrInput.value = '';
    });

    this._listen(e.scanImportQrBtn, 'click', async () => {
      const videoEl = document.getElementById('camera-video');
      const res = await this.manager.scanQrImport(videoEl);
      this._setFeedback(res.ok ? `QR scanned: "${res.preview.package.packageName}". Confirm import below.` : res.error);
    });

    this._listen(e.confirmImportBtn, 'click', async () => {
      const res = await this.manager.confirmPendingImport();
      this._setFeedback(res.ok ? `Imported package "${res.package.packageName}" locally.` : res.error);
    });
    this._listen(e.rejectImportBtn, 'click', () => {
      this.manager.rejectPendingImport();
      this._setFeedback('Rejected incoming package.');
    });

    // Sync controls
    this._listen(e.startSyncBtn, 'click', async () => {
      const targetId = e.syncTargetSelect?.value;
      const res = await this.manager.syncEngine.startSync({ targetDeviceId: targetId });
      this._setFeedback(res.ok ? `Synchronized ${res.syncedCount} package(s) with ${targetId}.` : res.error);
    });
    this._listen(e.retrySyncBtn, 'click', async () => {
      const res = await this.manager.syncEngine.retryLastSync();
      this._setFeedback(res.ok ? `Retry sync completed (${res.syncedCount} package(s)).` : res.error);
    });

    // History filters
    this._listen(e.histSearch, 'input', (ev) => {
      this._historyFilter.search = ev.target.value;
      this._lastHistSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.histMethod, 'change', (ev) => {
      this._historyFilter.method = ev.target.value;
      this._lastHistSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.histStatus, 'change', (ev) => {
      this._historyFilter.status = ev.target.value;
      this._lastHistSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.histRetention, 'change', (ev) => {
      const next = this.manager.updateHistoryRetention(Number(ev.target.value));
      this._setFeedback(`Sharing history retention set to ${next} records.`);
    });
    this._listen(e.clearHistBtn, 'click', () => {
      const run = () => {
        void this.manager.clearHistory();
        this._setFeedback('Sharing history cleared.');
      };
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Sharing History',
          message: 'Remove all stored Information Sharing metadata records from IndexedDB?',
          confirmLabel: 'Clear History',
          onConfirm: run,
        });
      } else {
        run();
      }
    });
  }

  render(state) {
    if (!state || !state.sharing) return;
    const sh = state.sharing;
    const stats = sh.stats || {};
    const e = this.elements;

    if (e.statAvailable) e.statAvailable.textContent = String(stats.availablePackages ?? 0);
    if (e.statSent) e.statSent.textContent = String(stats.sentPackages ?? 0);
    if (e.statReceived) e.statReceived.textContent = String(stats.receivedPackages ?? 0);
    if (e.statPending) e.statPending.textContent = String(stats.pendingTransfers ?? 0);
    if (e.statFailed) e.statFailed.textContent = String(stats.failedTransfers ?? 0);
    if (e.statActiveSyncs) e.statActiveSyncs.textContent = String(stats.activeSyncs ?? 0);
    if (e.statLastSync) e.statLastSync.textContent = fmtTime(sh.sync?.lastSyncAt);
    if (e.statConnectedDevices) e.statConnectedDevices.textContent = String(state.remote?.stats?.connectedDevices ?? 0);

    if (e.feedbackEl && this._feedback) e.feedbackEl.textContent = this._feedback;

    // Permissions controls
    const p = sh.permissions || {};
    if (e.permDevice) e.permDevice.checked = Boolean(p.allowDeviceSharing);
    if (e.permQr) e.permQr.checked = Boolean(p.allowQrSharing);
    if (e.permImport) e.permImport.checked = Boolean(p.allowImports);
    if (e.permSync) e.permSync.checked = Boolean(p.allowSync);
    if (e.permMode && p.persistenceMode && e.permMode.value !== p.persistenceMode) {
      e.permMode.value = p.persistenceMode;
    }

    this._syncDeviceSelectors(state.remote?.devices || []);
    this._renderPackages(sh.packages || []);
    this._renderPendingImport(sh.pendingImport);
    this._renderTransfers(sh.activeTransfers || []);
    this._renderSync(sh.sync);
    this._renderHistory();
  }

  _syncDeviceSelectors(devices) {
    const paired = devices.filter((d) => d.pairingStatus === PAIRING_STATUSES.PAIRED);
    const sig = paired.map((d) => `${d.deviceId}:${d.connectionStatus}`).join('|');

    for (const sel of [this.elements.targetDeviceSelect, this.elements.syncTargetSelect]) {
      if (!sel || sel.dataset.sig === sig) continue;
      sel.dataset.sig = sig;
      const prev = sel.value;
      sel.replaceChildren();
      if (paired.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'No paired devices available';
        sel.appendChild(opt);
      } else {
        for (const d of paired) {
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = `${d.displayName} (${d.connectionStatus})`;
          sel.appendChild(opt);
        }
        if (paired.some((d) => d.deviceId === prev)) sel.value = prev;
      }
    }
  }

  _renderPackages(packages) {
    const list = this.elements.packagesList;
    const empty = this.elements.packagesEmpty;
    if (!list || !empty) return;

    const sig = packages.map((p) => `${p.packageId}:${p.status}:${p.dataSize}`).join('|');
    if (sig === this._lastPkgSig) return;
    this._lastPkgSig = sig;

    if (packages.length === 0) {
      list.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.hidden = false;
    list.replaceChildren();

    for (const pkg of packages) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = `${pkg.packageName} (${pkg.packageType})`;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${pkg.status === PACKAGE_STATUSES.SENT || pkg.status === PACKAGE_STATUSES.IMPORTED ? 'ready' : 'cyan'}`;
      badge.textContent = pkg.status;
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 8px';
      meta.textContent = `${pkg.packageId} · ${fmtBytes(pkg.dataSize)} · ${pkg.contentMetadata?.summary || ''}${pkg.isSensitive ? ' · [SENSITIVE]' : ''}`;

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const sendBtn = document.createElement('button');
      sendBtn.type = 'button';
      sendBtn.className = 'hud-btn hud-btn--primary hud-btn--sm';
      sendBtn.textContent = 'Send to Device';
      sendBtn.addEventListener('click', async () => {
        const target = this.elements.targetDeviceSelect?.value;
        const attempt = async (confirmed) => {
          const r = await this.manager.sendPackageToDevice(pkg.packageId, target, { confirmedSensitive: confirmed });
          if (r.requiresConfirmation && typeof this.onConfirmAction === 'function') {
            this.onConfirmAction({
              title: 'Confirm Sensitive Information Share',
              message: `Package "${pkg.packageName}" is marked sensitive. Confirm transmitting it to device ${target}?`,
              confirmLabel: 'Confirm & Send',
              onConfirm: () => void attempt(true),
            });
            return;
          }
          this._setFeedback(r.ok ? `Transfer ${r.transferId}: ${r.status} (${r.progressPct}%).` : r.error);
        };
        await attempt(false);
      });

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      qrBtn.textContent = 'QR Share';
      qrBtn.addEventListener('click', () => {
        const r = this.manager.generateQrForPackage(pkg.packageId, this.elements.qrCanvas);
        if (r.ok) {
          if (this.elements.qrBox) this.elements.qrBox.hidden = false;
          if (this.elements.qrUrlInput) this.elements.qrUrlInput.value = r.qrShare.qrUrl;
          this._setFeedback(`Generated clickable HTTPS Share QR (V${r.qrShare.version}) for "${pkg.packageName}".`);
        } else {
          this._setFeedback(r.error);
        }
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      copyBtn.textContent = 'Copy / Share';
      copyBtn.addEventListener('click', async () => {
        const r = await this.manager.copyOrNativeShare(pkg.packageId, { preferNative: true });
        this._setFeedback(r.ok ? `Shared "${pkg.packageName}" via ${r.method}.` : r.error);
      });

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      expBtn.textContent = 'Export JSON';
      expBtn.addEventListener('click', () => {
        const r = this.manager.exportPackageJson(pkg.packageId);
        if (r.ok && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
          const blob = new Blob([r.json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = r.fileName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this._setFeedback(`Exported ${r.fileName}.`);
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        void this.manager.deletePackage(pkg.packageId);
        this._setFeedback(`Deleted package "${pkg.packageName}".`);
      });

      actions.append(sendBtn, qrBtn, copyBtn, expBtn, delBtn);
      li.append(head, meta, actions);
      list.appendChild(li);
    }
  }

  _renderPendingImport(pending) {
    const e = this.elements;
    if (!e.pendingImportBox) return;
    const sig = pending ? `${pending.package.packageId}:${pending.stagedAt}` : 'none';
    if (sig === this._lastPendingSig) return;
    this._lastPendingSig = sig;

    if (!pending) {
      e.pendingImportBox.hidden = true;
      return;
    }

    e.pendingImportBox.hidden = false;
    const pkg = pending.package;
    if (e.pendingImportMeta) {
      e.pendingImportMeta.textContent = `${pkg.packageName} (${pkg.packageType}) · From: ${pkg.senderId} · Method: ${pending.method} · ${fmtBytes(pkg.dataSize)}`;
    }
    if (e.pendingImportPreview) {
      e.pendingImportPreview.textContent = JSON.stringify(pkg.content, null, 2).slice(0, 1200);
    }
  }

  _renderTransfers(transfers) {
    const list = this.elements.transfersList;
    const empty = this.elements.transfersEmpty;
    if (!list || !empty) return;

    const sig = transfers.map((t) => `${t.transferId}:${t.status}:${t.progressPct}`).join('|');
    if (sig === this._lastXferSig) return;
    this._lastXferSig = sig;

    if (transfers.length === 0) {
      list.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.hidden = false;
    list.replaceChildren();

    for (const t of transfers.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = `${t.packageName} → ${t.targetDeviceId} (${t.progressPct}%)`;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${t.status === PACKAGE_STATUSES.SENT ? 'ready' : t.status === PACKAGE_STATUSES.SENDING ? 'warn' : 'error'}`;
      badge.textContent = t.status;
      head.append(title, badge);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';
      if (t.status === PACKAGE_STATUSES.SENDING) {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => this.manager.cancelTransfer(t.transferId));
        actions.appendChild(cancelBtn);
      } else if (t.status === PACKAGE_STATUSES.FAILED || t.status === PACKAGE_STATUSES.CANCELLED) {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
        retryBtn.textContent = 'Retry';
        retryBtn.addEventListener('click', () => void this.manager.retryTransfer(t.transferId));
        actions.appendChild(retryBtn);
      }

      li.append(head);
      if (t.error) {
        const errP = document.createElement('p');
        errP.className = 'camera-privacy-note';
        errP.style.margin = '4px 0';
        errP.textContent = t.error;
        li.appendChild(errP);
      }
      if (actions.childNodes.length > 0) li.appendChild(actions);
      list.appendChild(li);
    }
  }

  _renderSync(sync) {
    const e = this.elements;
    if (!sync) return;

    const sig = `${sync.status}:${sync.conflicts?.length || 0}:${sync.history?.length || 0}`;
    if (sig === this._lastSyncSig) return;
    this._lastSyncSig = sig;

    if (e.syncBadge) {
      const sev =
        sync.status === SYNC_STATES.COMPLETED
          ? 'ready'
          : sync.status === SYNC_STATES.CONFLICT_DETECTED || sync.status === SYNC_STATES.SYNCING
            ? 'warn'
            : sync.status === SYNC_STATES.FAILED
              ? 'error'
              : 'muted';
      e.syncBadge.textContent = sync.status || SYNC_STATES.IDLE;
      e.syncBadge.className = `hud-status hud-status--${sev}`;
    }

    if (e.conflictsBox && e.conflictsList) {
      const conflicts = sync.conflicts || [];
      if (conflicts.length === 0) {
        e.conflictsBox.hidden = true;
        e.conflictsList.replaceChildren();
      } else {
        e.conflictsBox.hidden = false;
        e.conflictsList.replaceChildren();
        for (const c of conflicts) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          const title = document.createElement('strong');
          title.textContent = `Conflict: ${c.packageName} (${c.packageId})`;
          const note = document.createElement('p');
          note.className = 'camera-privacy-note';
          note.style.margin = '4px 0 8px';
          note.textContent = `From ${c.fromDeviceId} · ${c.localNewer ? 'Local copy is newer or equal' : 'Remote copy is newer'}. Choose resolution:`;

          const actions = document.createElement('div');
          actions.className = 'da-history-item__actions';
          for (const [resKey, label] of [
            ['keep-local', 'Keep Local'],
            ['accept-remote', 'Accept Remote'],
            ['keep-both', 'Keep Both'],
          ]) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
            btn.textContent = label;
            btn.addEventListener('click', () => {
              void this.manager.syncEngine.resolveConflict(c.conflictId, resKey);
              this._setFeedback(`Resolved conflict on ${c.packageId} (${label}).`);
            });
            actions.appendChild(btn);
          }
          li.append(title, note, actions);
          e.conflictsList.appendChild(li);
        }
      }
    }

    if (e.syncHistoryList && e.syncHistoryEmpty) {
      const hist = sync.history || [];
      if (hist.length === 0) {
        e.syncHistoryList.hidden = true;
        e.syncHistoryEmpty.hidden = false;
      } else {
        e.syncHistoryEmpty.hidden = true;
        e.syncHistoryList.hidden = false;
        e.syncHistoryList.replaceChildren();
        for (const h of hist.slice(0, 10)) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          li.textContent = `${h.status} · Target: ${h.targetDeviceId} · Synced: ${h.syncedCount} · ${fmtTime(h.timestamp)}`;
          e.syncHistoryList.appendChild(li);
        }
      }
    }
  }

  _renderHistory() {
    const e = this.elements;
    if (!e.histList || !e.histEmpty) return;

    const rows = this.manager.historyManager.query(this._historyFilter);
    const sig = `${rows.length}|${rows.slice(0, 10).map((r) => r.id).join('|')}`;
    if (sig === this._lastHistSig) return;
    this._lastHistSig = sig;

    if (rows.length === 0) {
      e.histList.hidden = true;
      e.histEmpty.hidden = false;
      return;
    }

    e.histEmpty.hidden = true;
    e.histList.hidden = false;
    e.histList.replaceChildren();

    for (const r of rows.slice(0, 20)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = `${r.packageName} (${r.sharingMethod})`;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${r.transferStatus === PACKAGE_STATUSES.FAILED ? 'error' : 'ready'}`;
      badge.textContent = r.transferStatus;
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 0';
      meta.textContent = `${r.packageId} · ${r.senderId} → ${r.receiverId} · ${fmtBytes(r.dataSize)} · ${fmtTime(r.timestamp)}`;
      li.append(head, meta);
      e.histList.appendChild(li);
    }
  }

  destroy() {
    for (const fn of this._cleanups) {
      try {
        fn();
      } catch {
        // Ignore
      }
    }
    this._cleanups = [];
  }
}
