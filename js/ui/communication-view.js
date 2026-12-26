/**
 * ARCANIS — The Arcane Vision Engine
 * Agent Communication Dashboard UI Controller (Phase 04 — Milestone 01)
 *
 * Binds the Communication workspace (`data-view="communication"`):
 * - Agent Dashboard statistics (Total, Online, Offline, Busy, Active/Failed Messages)
 * - Agent Registry with live filtering, searching, and Agent Details inspection
 * - Direct & Broadcast Message Composer (all 9 official message types, priorities, ack)
 * - Message Activity & Communication Errors inspector
 * - IndexedDB Communication Log (search, filter, retention, clear with confirmation)
 * - Communication Diagnostics panel
 */

import { AGENT_STATES, MESSAGE_PRIORITIES, MESSAGE_STATUSES, MESSAGE_TYPES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'CommunicationView',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return String(iso);
  }
}

function agentSeverity(status) {
  if (status === AGENT_STATES.ONLINE) return 'ready';
  if (status === AGENT_STATES.BUSY) return 'cyan';
  if (status === AGENT_STATES.PAUSED || status === AGENT_STATES.INITIALIZING) return 'warn';
  if (status === AGENT_STATES.ERROR) return 'error';
  return 'muted';
}

function msgSeverity(status) {
  if (status === MESSAGE_STATUSES.ACKNOWLEDGED) return 'ready';
  if (status === MESSAGE_STATUSES.DELIVERED) return 'cyan';
  if (status === MESSAGE_STATUSES.PENDING) return 'warn';
  return 'error';
}

export class CommunicationView {
  /**
   * @param {{
   *   protocol: import('../communication/communication-protocol.js').AgentCommunicationProtocol,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ protocol, stateManager, onConfirmAction = null }) {
    this.protocol = protocol;
    this.stateManager = stateManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._cleanups = [];
    this._agentFilter = { status: 'all', query: '' };
    this._logFilter = { search: '', type: 'all', status: 'all' };
    this._lastAgentSig = '';
    this._lastMsgSig = '';
    this._lastLogSig = '';
    this._lastDiagSig = '';
    this._composerStatus = '';
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Dashboard KPI Cards
      statusBadge: document.getElementById('comm-system-badge'),
      statTotal: document.getElementById('comm-stat-total'),
      statOnline: document.getElementById('comm-stat-online'),
      statOffline: document.getElementById('comm-stat-offline'),
      statBusy: document.getElementById('comm-stat-busy'),
      statActiveMsgs: document.getElementById('comm-stat-active-msgs'),
      statDeliveredMsgs: document.getElementById('comm-stat-delivered-msgs'),
      statAckMsgs: document.getElementById('comm-stat-ack-msgs'),
      statFailedMsgs: document.getElementById('comm-stat-failed-msgs'),

      // Agent Registry & Details
      agentSearch: document.getElementById('comm-agent-search'),
      agentStatusFilter: document.getElementById('comm-agent-status-filter'),
      agentList: document.getElementById('comm-agent-list'),
      agentEmpty: document.getElementById('comm-agent-empty'),

      detailsPanel: document.getElementById('comm-agent-details'),
      detailsEmpty: document.getElementById('comm-agent-details-empty'),
      detailName: document.getElementById('comm-detail-name'),
      detailId: document.getElementById('comm-detail-id'),
      detailType: document.getElementById('comm-detail-type'),
      detailStatus: document.getElementById('comm-detail-status'),
      detailDesc: document.getElementById('comm-detail-desc'),
      detailRegistered: document.getElementById('comm-detail-registered'),
      detailLastActive: document.getElementById('comm-detail-last-active'),
      detailCapabilities: document.getElementById('comm-detail-capabilities'),
      detailPingBtn: document.getElementById('btn-comm-detail-ping'),

      // Message Composer
      senderSelect: document.getElementById('comm-msg-sender'),
      receiverSelect: document.getElementById('comm-msg-receiver'),
      typeSelect: document.getElementById('comm-msg-type'),
      prioritySelect: document.getElementById('comm-msg-priority'),
      payloadInput: document.getElementById('comm-msg-payload'),
      expectAckCheck: document.getElementById('comm-msg-expect-ack'),
      sendBtn: document.getElementById('btn-comm-send-msg'),
      broadcastBtn: document.getElementById('btn-comm-broadcast-msg'),
      composerFeedback: document.getElementById('comm-composer-feedback'),

      // Recent Activity & Errors
      activityList: document.getElementById('comm-activity-list'),
      activityEmpty: document.getElementById('comm-activity-empty'),
      errorsList: document.getElementById('comm-errors-list'),
      errorsEmpty: document.getElementById('comm-errors-empty'),

      // Communication Logs (IndexedDB)
      logSearch: document.getElementById('comm-log-search'),
      logTypeFilter: document.getElementById('comm-log-type-filter'),
      logStatusFilter: document.getElementById('comm-log-status-filter'),
      logRetentionSelect: document.getElementById('comm-log-retention'),
      clearLogsBtn: document.getElementById('btn-comm-clear-logs'),
      logList: document.getElementById('comm-log-list'),
      logEmpty: document.getElementById('comm-log-empty'),

      // Communication Diagnostics
      runDiagBtn: document.getElementById('btn-comm-run-diagnostics'),
      diagBadge: document.getElementById('comm-diag-badge'),
      diagSummary: document.getElementById('comm-diag-summary'),
      diagTimestamp: document.getElementById('comm-diag-timestamp'),
      diagList: document.getElementById('comm-diag-list'),
      diagEmpty: document.getElementById('comm-diag-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _listen(el, event, handler) {
    if (!el) return;
    el.addEventListener(event, handler);
    this._cleanups.push(() => el.removeEventListener(event, handler));
  }

  _setComposerFeedback(msg) {
    this._composerStatus = msg;
    if (this.elements.composerFeedback) {
      this.elements.composerFeedback.textContent = msg;
    }
  }

  _bindEvents() {
    const e = this.elements;

    this._listen(e.agentSearch, 'input', (ev) => {
      this._agentFilter.query = ev.target.value;
      this._lastAgentSig = '';
      this.render(this.stateManager.getState());
    });

    this._listen(e.agentStatusFilter, 'change', (ev) => {
      this._agentFilter.status = ev.target.value;
      this._lastAgentSig = '';
      this.render(this.stateManager.getState());
    });

    this._listen(e.detailPingBtn, 'click', () => {
      const selectedId = this.stateManager.getSlice('communication')?.selectedAgentId;
      if (!selectedId) return;
      const res = this.protocol.sendMessage({
        senderId: 'core-system',
        receiverId: selectedId,
        type: MESSAGE_TYPES.DATA_REQUEST,
        priority: MESSAGE_PRIORITIES.NORMAL,
        payload: { request: 'status-snapshot' },
        expectAck: true,
      });
      this._setComposerFeedback(
        res.ok
          ? `Ping core-system → ${selectedId}: ${res.message.status} (${res.message.id}).`
          : `Ping to ${selectedId} failed: ${res.message.error}`
      );
    });

    const dispatchFromComposer = (forceBroadcast = false) => {
      const senderId = e.senderSelect?.value || 'core-system';
      const receiverId = forceBroadcast ? '*' : (e.receiverSelect?.value || '*');
      const type = e.typeSelect?.value || MESSAGE_TYPES.INFORMATION;
      const priority = e.prioritySelect?.value || MESSAGE_PRIORITIES.NORMAL;
      const expectAck = Boolean(e.expectAckCheck?.checked);
      const rawText = (e.payloadInput?.value || '').trim();

      let payload = { note: rawText || 'Local agent status signal' };
      if (rawText.startsWith('{') || rawText.startsWith('[')) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          this._setComposerFeedback('Invalid JSON payload — enter valid JSON or plain text.');
          return;
        }
      }

      const outcome = this.protocol.sendMessage({
        senderId,
        receiverId,
        type,
        priority,
        payload,
        expectAck: receiverId !== '*' && expectAck,
      });

      if (outcome.ok) {
        const targetLabel = receiverId === '*' ? `${outcome.deliveries.length} online agent(s)` : receiverId;
        this._setComposerFeedback(
          `Message ${outcome.message.id} (${outcome.message.status}) delivered from ${senderId} → ${targetLabel}.`
        );
      } else {
        this._setComposerFeedback(`Message rejected/failed: ${outcome.message.error}`);
      }
    };

    this._listen(e.sendBtn, 'click', () => dispatchFromComposer(false));
    this._listen(e.broadcastBtn, 'click', () => dispatchFromComposer(true));

    // Log filters & clear
    this._listen(e.logSearch, 'input', (ev) => {
      this._logFilter.search = ev.target.value;
      this._lastLogSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.logTypeFilter, 'change', (ev) => {
      this._logFilter.type = ev.target.value;
      this._lastLogSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.logStatusFilter, 'change', (ev) => {
      this._logFilter.status = ev.target.value;
      this._lastLogSig = '';
      this.render(this.stateManager.getState());
    });
    this._listen(e.logRetentionSelect, 'change', (ev) => {
      const next = this.protocol.updateConfig({ logRetention: Number(ev.target.value) });
      this._setComposerFeedback(`Communication log retention updated to ${next.logRetention} records.`);
    });

    this._listen(e.clearLogsBtn, 'click', () => {
      const execute = () => {
        void this.protocol.clearLogs();
        this._setComposerFeedback('Local communication logs cleared.');
      };
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Communication Logs',
          message: 'Remove all stored agent communication metadata records from IndexedDB?',
          confirmLabel: 'Clear Logs',
          onConfirm: execute,
        });
      } else {
        execute();
      }
    });

    this._listen(e.runDiagBtn, 'click', () => {
      const diag = this.protocol.runDiagnostics();
      this._setComposerFeedback(
        `Communication diagnostics complete: ${diag.summary.pass}/${diag.summary.total} checks passed (${diag.overallHealth}).`
      );
    });
  }

  render(state) {
    if (!state || !state.communication) return;
    const comm = state.communication;
    const stats = comm.stats || {};
    const e = this.elements;

    if (e.statusBadge) {
      e.statusBadge.textContent = comm.active ? 'LOCAL BUS ACTIVE' : 'SHUT DOWN';
      e.statusBadge.className = `hud-status hud-status--${comm.active ? 'ready' : 'error'}`;
    }

    if (e.statTotal) e.statTotal.textContent = String(stats.totalAgents ?? 0);
    if (e.statOnline) e.statOnline.textContent = String(stats.onlineAgents ?? 0);
    if (e.statOffline) e.statOffline.textContent = String(stats.offlineAgents ?? 0);
    if (e.statBusy) e.statBusy.textContent = String(stats.busyAgents ?? 0);
    if (e.statActiveMsgs) e.statActiveMsgs.textContent = String(stats.activeMessages ?? 0);
    if (e.statDeliveredMsgs) e.statDeliveredMsgs.textContent = String(stats.deliveredMessages ?? 0);
    if (e.statAckMsgs) e.statAckMsgs.textContent = String(stats.acknowledgedMessages ?? 0);
    if (e.statFailedMsgs) e.statFailedMsgs.textContent = String(stats.failedMessages ?? 0);

    if (e.composerFeedback && this._composerStatus) {
      e.composerFeedback.textContent = this._composerStatus;
    }

    if (e.logRetentionSelect && comm.config?.logRetention) {
      const val = String(comm.config.logRetention);
      if (e.logRetentionSelect.value !== val) e.logRetentionSelect.value = val;
    }

    this._syncAgentSelectors(comm.agents || []);
    this._renderAgentList(comm.agents || [], comm.selectedAgentId);
    this._renderAgentDetails(comm.agents || [], comm.selectedAgentId);
    this._renderRecentActivityAndErrors(comm.recentMessages || []);
    this._renderLogs();
    this._renderDiagnostics(comm.diagnostics);
  }

  _syncAgentSelectors(agents) {
    const e = this.elements;
    if (!e.senderSelect || !e.receiverSelect) return;

    const sig = agents.map((a) => `${a.id}:${a.status}`).join('|');
    if (e.senderSelect.dataset.sig === sig) return;
    e.senderSelect.dataset.sig = sig;

    const prevSender = e.senderSelect.value || 'core-system';
    const prevReceiver = e.receiverSelect.value || '*';

    e.senderSelect.replaceChildren();
    for (const a of agents) {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `${a.name} (${a.status})`;
      e.senderSelect.appendChild(opt);
    }
    if (agents.some((a) => a.id === prevSender)) {
      e.senderSelect.value = prevSender;
    }

    e.receiverSelect.replaceChildren();
    const bOpt = document.createElement('option');
    bOpt.value = '*';
    bOpt.textContent = 'All Online Agents (Broadcast *)';
    e.receiverSelect.appendChild(bOpt);
    for (const a of agents) {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `${a.name} (${a.status})`;
      e.receiverSelect.appendChild(opt);
    }
    if (prevReceiver === '*' || agents.some((a) => a.id === prevReceiver)) {
      e.receiverSelect.value = prevReceiver;
    }
  }

  _renderAgentList(agents, selectedId) {
    const list = this.elements.agentList;
    const empty = this.elements.agentEmpty;
    if (!list || !empty) return;

    const filtered = this.protocol.registry.listAgents(this._agentFilter);
    const sig = `${selectedId || ''}|${filtered.map((a) => `${a.id}:${a.status}:${a.lastActiveAt || ''}`).join('|')}`;
    if (sig === this._lastAgentSig) return;
    this._lastAgentSig = sig;

    if (filtered.length === 0) {
      list.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.hidden = false;
    list.replaceChildren();

    for (const agent of filtered) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      if (agent.id === selectedId) {
        li.style.borderColor = 'var(--color-gold)';
      }

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';

      const title = document.createElement('strong');
      title.textContent = `${agent.name} (${agent.id})`;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${agentSeverity(agent.status)}`;
      badge.textContent = agent.status;

      head.append(title, badge);

      const desc = document.createElement('p');
      desc.className = 'camera-privacy-note';
      desc.style.margin = '4px 0 6px';
      desc.textContent = `${agent.description}${agent.statusNote ? ` · ${agent.statusNote}` : ''}`;

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const capInfo = document.createElement('span');
      capInfo.className = 'camera-privacy-note';
      capInfo.style.margin = '0';
      capInfo.textContent = `Type: ${agent.type} · Capabilities: ${agent.capabilities.length}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = agent.id === selectedId ? 'hud-btn hud-btn--primary hud-btn--sm' : 'hud-btn hud-btn--secondary hud-btn--sm';
      btn.textContent = agent.id === selectedId ? 'Inspecting' : 'Inspect';
      btn.addEventListener('click', () => {
        this.protocol.selectAgent(agent.id);
      });

      actions.append(capInfo, btn);
      li.append(head, desc, actions);
      list.appendChild(li);
    }
  }

  _renderAgentDetails(agents, selectedId) {
    const e = this.elements;
    if (!e.detailsPanel || !e.detailsEmpty) return;

    const agent = agents.find((a) => a.id === selectedId) || null;
    if (!agent) {
      e.detailsPanel.hidden = true;
      e.detailsEmpty.hidden = false;
      return;
    }

    e.detailsEmpty.hidden = true;
    e.detailsPanel.hidden = false;

    if (e.detailName) e.detailName.textContent = agent.name;
    if (e.detailId) e.detailId.textContent = agent.id;
    if (e.detailType) e.detailType.textContent = agent.type;
    if (e.detailStatus) {
      e.detailStatus.textContent = agent.status;
      e.detailStatus.className = `hud-status hud-status--${agentSeverity(agent.status)}`;
    }
    if (e.detailDesc) e.detailDesc.textContent = agent.description || '—';
    if (e.detailRegistered) e.detailRegistered.textContent = formatTime(agent.registeredAt);
    if (e.detailLastActive) e.detailLastActive.textContent = formatTime(agent.lastActiveAt);
    if (e.detailCapabilities) {
      e.detailCapabilities.textContent = agent.capabilities.length > 0 ? agent.capabilities.join(', ') : 'None';
    }
  }

  _renderRecentActivityAndErrors(messages) {
    const e = this.elements;
    const sig = messages.slice(0, 15).map((m) => `${m.id}:${m.status}`).join('|');
    if (sig === this._lastMsgSig) return;
    this._lastMsgSig = sig;

    if (e.activityList && e.activityEmpty) {
      const recent = messages.slice(0, 12);
      if (recent.length === 0) {
        e.activityList.hidden = true;
        e.activityEmpty.hidden = false;
      } else {
        e.activityEmpty.hidden = true;
        e.activityList.hidden = false;
        e.activityList.replaceChildren();
        for (const m of recent) {
          const li = document.createElement('li');
          li.className = 'da-history-item';

          const head = document.createElement('div');
          head.className = 'da-history-item__meta';
          const title = document.createElement('strong');
          title.textContent = `${m.senderId} → ${m.receiverId} · ${m.type}`;
          const pill = document.createElement('span');
          pill.className = `hud-status hud-status--${msgSeverity(m.status)}`;
          pill.textContent = m.status;
          head.append(title, pill);

          const meta = document.createElement('p');
          meta.className = 'camera-privacy-note';
          meta.style.margin = '4px 0 0';
          meta.textContent = `${m.id} · Priority: ${m.priority} · ${formatTime(m.timestamp)}${m.error ? ` · Error: ${m.error}` : ''}`;

          li.append(head, meta);
          e.activityList.appendChild(li);
        }
      }
    }

    if (e.errorsList && e.errorsEmpty) {
      const failed = messages.filter(
        (m) =>
          m.status === MESSAGE_STATUSES.FAILED ||
          m.status === MESSAGE_STATUSES.REJECTED ||
          m.status === MESSAGE_STATUSES.TIMED_OUT ||
          m.status === MESSAGE_STATUSES.EXPIRED
      );
      if (failed.length === 0) {
        e.errorsList.hidden = true;
        e.errorsEmpty.hidden = false;
      } else {
        e.errorsEmpty.hidden = true;
        e.errorsList.hidden = false;
        e.errorsList.replaceChildren();
        for (const m of failed.slice(0, 10)) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          const title = document.createElement('strong');
          title.textContent = `[${m.status}] ${m.senderId} → ${m.receiverId} (${m.messageType || m.type})`;
          const errText = document.createElement('p');
          errText.className = 'camera-privacy-note';
          errText.style.margin = '4px 0 0';
          errText.textContent = `${m.error || 'Delivery error'} · ${formatTime(m.timestamp)}`;
          li.append(title, errText);
          e.errorsList.appendChild(li);
        }
      }
    }
  }

  _renderLogs() {
    const e = this.elements;
    if (!e.logList || !e.logEmpty) return;

    const logs = this.protocol.logManager.queryLogs(this._logFilter);
    const sig = `${logs.length}|${logs.slice(0, 12).map((l) => `${l.id}:${l.deliveryStatus}`).join('|')}`;
    if (sig === this._lastLogSig) return;
    this._lastLogSig = sig;

    if (logs.length === 0) {
      e.logList.hidden = true;
      e.logEmpty.hidden = false;
      return;
    }

    e.logEmpty.hidden = true;
    e.logList.hidden = false;
    e.logList.replaceChildren();

    for (const log of logs.slice(0, 25)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = `${log.messageId} · ${log.senderId} → ${log.receiverId}`;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${msgSeverity(log.deliveryStatus)}`;
      badge.textContent = log.deliveryStatus;
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 0';
      meta.textContent = `Type: ${log.messageType} · Priority: ${log.priority} · ${formatTime(log.timestamp)}${log.error ? ` · ${log.error}` : ''}`;

      li.append(head, meta);
      e.logList.appendChild(li);
    }
  }

  _renderDiagnostics(diag) {
    const e = this.elements;
    if (!diag) return;

    const sig = `${diag.lastRunAt || ''}:${diag.checks?.length || 0}`;
    if (sig === this._lastDiagSig) return;
    this._lastDiagSig = sig;

    if (e.diagBadge) {
      const v = diag.overallHealth === 'HEALTHY' ? 'ready' : diag.overallHealth === 'DEGRADED' ? 'warn' : diag.overallHealth === 'ISSUES_FOUND' ? 'error' : 'muted';
      e.diagBadge.textContent = diag.overallHealth || 'NOT RUN';
      e.diagBadge.className = `hud-status hud-status--${v}`;
    }
    if (e.diagTimestamp) e.diagTimestamp.textContent = formatTime(diag.lastRunAt);
    if (e.diagSummary) {
      const s = diag.summary || { pass: 0, warn: 0, fail: 0, total: 0 };
      e.diagSummary.textContent =
        s.total > 0 ? `${s.pass} Pass · ${s.warn} Warn · ${s.fail} Fail (${s.total} checks)` : 'Not run yet';
    }

    if (!e.diagList || !e.diagEmpty) return;
    const checks = Array.isArray(diag.checks) ? diag.checks : [];
    if (checks.length === 0) {
      e.diagList.hidden = true;
      e.diagEmpty.hidden = false;
      return;
    }

    e.diagEmpty.hidden = true;
    e.diagList.hidden = false;
    e.diagList.replaceChildren();

    for (const c of checks) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = c.name;
      const pill = document.createElement('span');
      const sev = c.status === 'PASS' ? 'ready' : c.status === 'WARN' ? 'warn' : 'error';
      pill.className = `hud-status hud-status--${sev}`;
      pill.textContent = c.status;
      head.append(title, pill);

      const desc = document.createElement('p');
      desc.className = 'camera-privacy-note';
      desc.style.margin = '4px 0 0';
      desc.textContent = c.detail;

      li.append(head, desc);
      e.diagList.appendChild(li);
    }
  }

  destroy() {
    for (const fn of this._cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
    this._cleanups = [];
  }
}
