/**
 * ARCANIS — The Arcane Vision Engine
 * Primary Dashboard & Placeholder Page Renderer (Milestone 02)
 */

import {
  APP_MODES,
  DASHBOARD_DOMAIN_CARDS,
  MODE_METADATA,
  PWA_STATUSES,
  SERVICE_STATUS,
} from '../utils/constants.js';
import { getPerformanceProfile } from '../utils/performance.js';

export class DashboardView {
  /**
   * @param {{ stateManager: import('../core/state-manager.js').StateManager, eventManager: import('../core/event-manager.js').EventManager, onNavigate: (mode: string) => void, onOpenDiagnostics: () => void }} deps
   */
  constructor({
    stateManager,
    eventManager,
    onNavigate,
    onOpenDiagnostics,
    onInstallPwa = null,
    onUpdatePwa = null,
    onShowInstallGuide = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.onNavigate = onNavigate;
    this.onOpenDiagnostics = onOpenDiagnostics;
    this.onInstallPwa = onInstallPwa;
    this.onUpdatePwa = onUpdatePwa;
    this.onShowInstallGuide = onShowInstallGuide;

    this.elements = {};
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      overviewSystem: document.getElementById('overview-system-status'),
      overviewCamera: document.getElementById('overview-camera-status'),
      overviewVision: document.getElementById('overview-vision-status'),
      overviewAi: document.getElementById('overview-ai-status'),
      overviewActiveModule: document.getElementById('overview-active-module'),
      overviewVersion: document.getElementById('overview-app-version'),

      offlineBanner: document.getElementById('offline-banner'),
      pwaAppStatus: document.getElementById('pwa-app-status'),
      pwaNetworkStatus: document.getElementById('pwa-network-status'),
      pwaCacheStatus: document.getElementById('pwa-cache-status'),
      pwaSwStatus: document.getElementById('pwa-sw-status'),
      pwaCachedCount: document.getElementById('pwa-cached-count'),
      pwaInstallBtn: document.getElementById('btn-pwa-install'),
      pwaUpdateBtn: document.getElementById('btn-pwa-update'),
      pwaGuideBtn: document.getElementById('btn-pwa-install-guide'),

      heroModePill: document.getElementById('hero-mode-pill'),
      heroProfilePill: document.getElementById('hero-profile-pill'),
      heroMessage: document.getElementById('hero-status-message'),
      heroPrimaryBtn: document.getElementById('btn-hero-primary'),
      heroSecondaryBtn: document.getElementById('btn-hero-secondary'),

      domainCardsGrid: document.getElementById('domain-cards-grid'),

      placeholderEyebrow: document.getElementById('placeholder-stage'),
      placeholderTitle: document.getElementById('placeholder-title'),
      placeholderStatus: document.getElementById('placeholder-status-badge'),
      placeholderDesc: document.getElementById('placeholder-description'),
      placeholderList: document.getElementById('placeholder-planned-list'),
      placeholderBackBtn: document.getElementById('btn-placeholder-back'),
      placeholderDiagBtn: document.getElementById('btn-placeholder-diagnostics'),
    };

    this._renderDomainCards();
    this._bindActions();
    this.render(this.stateManager.getState());
  }

  /**
   * Update System Overview metrics, Hero status, and Placeholder content accurately.
   * Never reports READY for unimplemented modules.
   * @param {object} state
   */
  render(state) {
    const activeMeta = MODE_METADATA[state.mode.current] || MODE_METADATA[APP_MODES.DASHBOARD];
    const profile = getPerformanceProfile(state.performance.profileId);

    const sysLabel = !state.system.online
      ? SERVICE_STATUS.OFFLINE
      : state.system.statusLabel;
    const sysClass = sysLabel === SERVICE_STATUS.READY
      ? 'ready'
      : sysLabel === SERVICE_STATUS.OFFLINE || sysLabel === SERVICE_STATUS.ERROR
        ? 'error'
        : 'warn';

    const camStatus = state.camera.displayStatus;
    const camClass = camStatus === SERVICE_STATUS.LIVE
      ? 'ready'
      : camStatus === SERVICE_STATUS.INITIALIZING
        ? 'warn'
        : camStatus === SERVICE_STATUS.DENIED || camStatus === SERVICE_STATUS.ERROR
          ? 'error'
          : 'muted';

    this._setMetric(this.elements.overviewSystem, sysLabel, sysClass);
    this._setMetric(this.elements.overviewCamera, camStatus, camClass);
    this._setMetric(this.elements.overviewVision, state.system.visionEngineStatus, 'muted');
    this._setMetric(this.elements.overviewAi, state.system.aiProvider, 'muted');
    this._setMetric(this.elements.overviewActiveModule, activeMeta.label, 'cyan');
    this._setMetric(this.elements.overviewVersion, `v${state.app.version}`, 'warn');

    if (this.elements.heroModePill) {
      this.elements.heroModePill.textContent = `MODE: ${activeMeta.label.toUpperCase()}`;
    }

    if (this.elements.heroProfilePill) {
      this.elements.heroProfilePill.textContent = `PROFILE: ${profile.label.toUpperCase()}`;
    }

    if (this.elements.heroMessage) {
      if (!state.system.online) {
        this.elements.heroMessage.textContent =
          'Core HUD is running offline. The local Camera System remains usable on-device without network access.';
      } else if (state.camera.displayStatus === SERVICE_STATUS.LIVE) {
        this.elements.heroMessage.textContent =
          `Local camera stream is active (${state.camera.resolution.width}×${state.camera.resolution.height}). MediaPipe Vision AI tracking arrives in the next milestone.`;
      } else {
        this.elements.heroMessage.textContent =
          'Core architecture, Arcane HUD, and local Camera System are online. Open Vision to activate your camera on demand.';
      }
    }

    if (!activeMeta.available) {
      this._renderPlaceholder(activeMeta);
    }

    // Offline Mode Banner & Dashboard PWA Readiness Indicators
    if (this.elements.offlineBanner) {
      this.elements.offlineBanner.hidden = Boolean(state.system.online);
    }

    const pwa = state.pwa;
    if (pwa) {
      const appCls =
        pwa.appStatus === PWA_STATUSES.APP_INSTALLED
          ? 'ready'
          : pwa.appStatus === PWA_STATUSES.APP_UPDATE_AVAILABLE || pwa.appStatus === PWA_STATUSES.APP_INSTALL_AVAILABLE
            ? 'warn'
            : 'cyan';
      const netCls =
        pwa.networkStatus === PWA_STATUSES.NET_ONLINE
          ? 'ready'
          : pwa.networkStatus === PWA_STATUSES.NET_OFFLINE
            ? 'error'
            : 'muted';
      const cacheCls =
        pwa.cacheStatus === PWA_STATUSES.CACHE_READY
          ? 'ready'
          : pwa.cacheStatus === PWA_STATUSES.CACHE_ERROR
            ? 'error'
            : 'warn';
      const swCls =
        pwa.pwaStatus === PWA_STATUSES.SW_PWA_READY || pwa.pwaStatus === PWA_STATUSES.SW_ACTIVE
          ? 'ready'
          : 'muted';

      this._setMetric(this.elements.pwaAppStatus, pwa.appStatus, appCls);
      this._setMetric(this.elements.pwaNetworkStatus, pwa.networkStatus, netCls);
      this._setMetric(this.elements.pwaCacheStatus, pwa.cacheStatus, cacheCls);
      this._setMetric(this.elements.pwaSwStatus, pwa.pwaStatus, swCls);

      if (this.elements.pwaCachedCount) {
        this.elements.pwaCachedCount.textContent = `${pwa.cachedAssetCount || 0} CACHED`;
        this.elements.pwaCachedCount.className = `hud-status ${pwa.cachedAssetCount > 0 ? 'hud-status--cyan' : 'hud-status--muted'}`;
      }

      if (this.elements.pwaInstallBtn) {
        this.elements.pwaInstallBtn.hidden = !(pwa.installAvailable && !pwa.isInstalled);
      }
      if (this.elements.pwaUpdateBtn) {
        this.elements.pwaUpdateBtn.hidden = !pwa.updateAvailable;
      }
      if (this.elements.pwaGuideBtn) {
        this.elements.pwaGuideBtn.hidden = Boolean(pwa.isInstalled || pwa.installAvailable);
      }
    }
  }

  _renderDomainCards() {
    const grid = this.elements.domainCardsGrid;
    if (!grid) return;
    grid.replaceChildren();

    for (const card of DASHBOARD_DOMAIN_CARDS) {
      const article = document.createElement('article');
      article.className = `hud-card hud-card--interactive hud-card--${card.accent}`;

      const top = document.createElement('div');
      top.className = 'hud-card__top';

      const icon = document.createElement('span');
      icon.className = 'hud-card__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = card.icon;

      const status = document.createElement('span');
      const statusVariant =
        card.status === SERVICE_STATUS.READY
          ? 'hud-status--ready'
          : card.status === SERVICE_STATUS.COMING_SOON
            ? 'hud-status--warn'
            : 'hud-status--muted';
      status.className = `hud-status ${statusVariant}`;
      const dot = document.createElement('span');
      dot.className = 'hud-status__dot';
      dot.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = card.status;
      status.append(dot, label);

      top.append(icon, status);

      const title = document.createElement('h3');
      title.className = 'hud-card__title';
      title.textContent = card.title;

      const desc = document.createElement('p');
      desc.className = 'hud-card__desc';
      desc.textContent = card.description;

      const footer = document.createElement('div');
      footer.className = 'hud-card__footer';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      btn.dataset.cardTarget = card.id;
      btn.textContent = card.actionLabel;
      btn.addEventListener('click', () => {
        this.onNavigate(card.id);
      });

      footer.appendChild(btn);
      article.append(top, title, desc, footer);
      grid.appendChild(article);
    }
  }

  _renderPlaceholder(meta) {
    if (this.elements.placeholderEyebrow) {
      this.elements.placeholderEyebrow.textContent = meta.stage || 'Scheduled Module';
    }
    if (this.elements.placeholderTitle) {
      this.elements.placeholderTitle.textContent = meta.label;
    }
    if (this.elements.placeholderStatus) {
      const variant = meta.status === SERVICE_STATUS.COMING_SOON ? 'hud-status--warn' : 'hud-status--muted';
      this.elements.placeholderStatus.className = `hud-status ${variant}`;
      const labelSpan = this.elements.placeholderStatus.querySelector('.hud-status__text');
      if (labelSpan) labelSpan.textContent = meta.status;
    }
    if (this.elements.placeholderDesc) {
      this.elements.placeholderDesc.textContent = meta.description;
    }
    if (this.elements.placeholderList) {
      this.elements.placeholderList.replaceChildren();
      const features = meta.plannedFeatures || [];
      for (const feat of features) {
        const li = document.createElement('li');
        li.textContent = feat;
        this.elements.placeholderList.appendChild(li);
      }
    }
  }

  _bindActions() {
    if (this.elements.heroPrimaryBtn) {
      this.elements.heroPrimaryBtn.addEventListener('click', () => {
        this.onOpenDiagnostics();
      });
    }

    if (this.elements.heroSecondaryBtn) {
      this.elements.heroSecondaryBtn.addEventListener('click', () => {
        this.onNavigate(APP_MODES.VISION);
      });
    }

    if (this.elements.placeholderBackBtn) {
      this.elements.placeholderBackBtn.addEventListener('click', () => {
        this.onNavigate(APP_MODES.DASHBOARD);
      });
    }

    if (this.elements.placeholderDiagBtn) {
      this.elements.placeholderDiagBtn.addEventListener('click', () => {
        this.onOpenDiagnostics();
      });
    }

    if (this.elements.pwaInstallBtn && typeof this.onInstallPwa === 'function') {
      this.elements.pwaInstallBtn.addEventListener('click', () => this.onInstallPwa());
    }
    if (this.elements.pwaUpdateBtn && typeof this.onUpdatePwa === 'function') {
      this.elements.pwaUpdateBtn.addEventListener('click', () => this.onUpdatePwa());
    }
    if (this.elements.pwaGuideBtn && typeof this.onShowInstallGuide === 'function') {
      this.elements.pwaGuideBtn.addEventListener('click', () => this.onShowInstallGuide());
    }
  }

  _setMetric(el, value, variant) {
    if (!el) return;
    el.textContent = value;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}
