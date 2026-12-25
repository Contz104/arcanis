/**
 * ARCANIS — The Arcane Vision Engine
 * Responsive Navigation Manager (Desktop Sidebar + Mobile Bottom Bar & Drawer)
 */

import { APP_MODES, MODE_METADATA, NAV_ITEMS, SYSTEM_EVENTS } from '../utils/constants.js';

export class NavigationManager {
  /**
   * @param {{ stateManager: import('../core/state-manager.js').StateManager, eventManager: import('../core/event-manager.js').EventManager }} deps
   */
  constructor({ stateManager, eventManager }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;

    this.sidebarList = null;
    this.bottomNavList = null;
    this.drawerList = null;
    this.drawerEl = null;
    this.drawerBackdrop = null;
    this.drawerCloseBtn = null;
    this.headerSettingsBtn = null;
    this.headerModeBadge = null;
    this.viewSections = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.sidebarList = document.getElementById('sidebar-nav-list');
    this.bottomNavList = document.getElementById('bottom-nav-list');
    this.drawerList = document.getElementById('mobile-drawer-list');
    this.drawerEl = document.getElementById('mobile-nav-drawer');
    this.drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
    this.drawerCloseBtn = document.getElementById('btn-close-drawer');
    this.headerSettingsBtn = document.getElementById('btn-header-settings');
    this.headerModeBadge = document.getElementById('hud-mode-badge');
    this.viewSections = Array.from(document.querySelectorAll('.view-section[data-view]'));

    this._buildDesktopSidebar();
    this._buildMobileBottomNav();
    this._buildMobileDrawer();
    this._bindShortcuts();

    this.render(this.stateManager.getState());
  }

  /**
   * Switch active application view without reloading the page.
   * @param {string} targetMode
   */
  navigate(targetMode) {
    const meta = MODE_METADATA[targetMode];
    if (!meta) return;

    const current = this.stateManager.getSlice('mode').current;
    this.closeDrawer();

    if (current !== targetMode) {
      this.stateManager.updateSlice('mode', {
        previous: current,
        current: targetMode,
      });

      this.eventManager.emit(SYSTEM_EVENTS.MODE_CHANGED, {
        previous: current,
        current: targetMode,
        label: meta.label,
      });

      if (!meta.available) {
        this.eventManager.emit(SYSTEM_EVENTS.MODULE_UNAVAILABLE, {
          id: meta.id,
          label: meta.label,
          status: meta.status,
        });
      }
    }

    if (typeof document !== 'undefined') {
      const mainEl = document.getElementById('app-main');
      if (mainEl) {
        mainEl.scrollTop = 0;
      }
    }
  }

  openDrawer() {
    if (this.drawerEl) this.drawerEl.hidden = false;
    if (this.drawerBackdrop) this.drawerBackdrop.hidden = false;
  }

  closeDrawer() {
    if (this.drawerEl) this.drawerEl.hidden = true;
    if (this.drawerBackdrop) this.drawerBackdrop.hidden = true;
  }

  /**
   * Synchronize active buttons, header mode badge, and visible view section.
   * @param {object} state
   */
  render(state) {
    const activeId = state.mode.current;
    const activeMeta = MODE_METADATA[activeId] || NAV_ITEMS[0];

    if (this.headerModeBadge) {
      this.headerModeBadge.textContent = activeMeta.label;
    }

    if (this.headerSettingsBtn) {
      const isSettings = activeId === APP_MODES.SETTINGS;
      this.headerSettingsBtn.classList.toggle('is-active', isSettings);
      this.headerSettingsBtn.setAttribute('aria-pressed', String(isSettings));
    }

    const navButtons = document.querySelectorAll('[data-nav-target]');
    for (const btn of navButtons) {
      const isActive = btn.dataset.navTarget === activeId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    }

    for (const section of this.viewSections) {
      const targetView = section.dataset.view;
      if (activeMeta.available) {
        section.hidden = targetView !== activeId;
      } else {
        section.hidden = targetView !== 'placeholder';
      }
    }
  }

  _buildDesktopSidebar() {
    if (!this.sidebarList) return;
    this.sidebarList.replaceChildren();

    for (const item of NAV_ITEMS) {
      const li = document.createElement('li');
      const btn = this._createFullNavButton(item);
      li.appendChild(btn);
      this.sidebarList.appendChild(li);
    }
  }

  _buildMobileDrawer() {
    if (!this.drawerList) return;
    this.drawerList.replaceChildren();

    for (const item of NAV_ITEMS) {
      const li = document.createElement('li');
      const btn = this._createFullNavButton(item);
      li.appendChild(btn);
      this.drawerList.appendChild(li);
    }
  }

  _buildMobileBottomNav() {
    if (!this.bottomNavList) return;
    this.bottomNavList.replaceChildren();

    const primaryItems = NAV_ITEMS.filter((item) => item.mobilePrimary);
    for (const item of primaryItems) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bottom-nav-btn';
      btn.dataset.navTarget = item.id;
      btn.setAttribute('aria-label', item.label);

      const icon = document.createElement('span');
      icon.className = 'bottom-nav-btn__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = item.icon;

      const label = document.createElement('span');
      label.className = 'bottom-nav-btn__label';
      label.textContent = item.shortLabel;

      btn.append(icon, label);
      btn.addEventListener('click', () => this.navigate(item.id));
      li.appendChild(btn);
      this.bottomNavList.appendChild(li);
    }

    // 5th slot: Compact "Menu" button opening the full 7-item mobile drawer
    const moreLi = document.createElement('li');
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.id = 'btn-mobile-menu';
    moreBtn.className = 'bottom-nav-btn';
    moreBtn.setAttribute('aria-label', 'Open full navigation menu');

    const moreIcon = document.createElement('span');
    moreIcon.className = 'bottom-nav-btn__icon';
    moreIcon.setAttribute('aria-hidden', 'true');
    moreIcon.textContent = '☰';

    const moreLabel = document.createElement('span');
    moreLabel.className = 'bottom-nav-btn__label';
    moreLabel.textContent = 'Menu';

    moreBtn.append(moreIcon, moreLabel);
    moreBtn.addEventListener('click', () => this.openDrawer());
    moreLi.appendChild(moreBtn);
    this.bottomNavList.appendChild(moreLi);
  }

  _createFullNavButton(item) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-nav-item';
    btn.dataset.navTarget = item.id;

    const icon = document.createElement('span');
    icon.className = 'hud-nav-item__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.icon;

    const label = document.createElement('span');
    label.className = 'hud-nav-item__label';
    label.textContent = item.label;

    btn.append(icon, label);

    if (!item.available) {
      const tag = document.createElement('span');
      tag.className = 'hud-nav-item__tag';
      tag.textContent = item.status === 'COMING SOON' ? 'Soon' : 'Locked';
      btn.appendChild(tag);
    }

    btn.addEventListener('click', () => this.navigate(item.id));
    return btn;
  }

  _bindShortcuts() {
    if (this.headerSettingsBtn) {
      this.headerSettingsBtn.addEventListener('click', () => {
        this.navigate(APP_MODES.SETTINGS);
      });
    }

    if (this.drawerCloseBtn) {
      this.drawerCloseBtn.addEventListener('click', () => this.closeDrawer());
    }

    if (this.drawerBackdrop) {
      this.drawerBackdrop.addEventListener('click', () => this.closeDrawer());
    }
  }
}
