/**
 * ARCANIS — The Arcane Vision Engine
 * Reusable Accessible Modal / Dialog Manager (Milestone 02)
 */

export class ModalManager {
  constructor() {
    this.backdrop = document.getElementById('hud-modal-backdrop');
    this.titleEl = document.getElementById('hud-modal-title');
    this.bodyEl = document.getElementById('hud-modal-body');
    this.footerEl = document.getElementById('hud-modal-footer');
    this.closeBtn = document.getElementById('hud-modal-close');
    this._lastFocused = null;
    this._boundKeydown = (event) => {
      if (event.key === 'Escape' && this.isOpen()) {
        this.close();
      }
    };
  }

  init() {
    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.close());
    }

    if (this.backdrop) {
      this.backdrop.addEventListener('click', (event) => {
        if (event.target === this.backdrop) {
          this.close();
        }
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this._boundKeydown);
    }
  }

  isOpen() {
    return Boolean(this.backdrop && !this.backdrop.hidden);
  }

  /**
   * Open the reusable modal dialog with structured content and action buttons.
   * @param {{ title: string, content: Node | string, actions?: Array<{ label: string, variant?: 'primary' | 'secondary' | 'ghost', onClick?: () => void }> }} config
   */
  open({ title, content, actions = [{ label: 'Close', variant: 'primary' }] }) {
    if (!this.backdrop || !this.titleEl || !this.bodyEl || !this.footerEl) return;

    this._lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.titleEl.textContent = title;
    this.bodyEl.replaceChildren();

    if (typeof content === 'string') {
      const p = document.createElement('p');
      p.textContent = content;
      this.bodyEl.appendChild(p);
    } else if (content instanceof Node) {
      this.bodyEl.appendChild(content);
    }

    this.footerEl.replaceChildren();
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-btn hud-btn--${action.variant || 'secondary'} hud-btn--sm`;
      btn.textContent = action.label;
      btn.addEventListener('click', () => {
        if (typeof action.onClick === 'function') {
          action.onClick();
        }
        this.close();
      });
      this.footerEl.appendChild(btn);
    }

    this.backdrop.hidden = false;
    if (this.closeBtn) {
      this.closeBtn.focus();
    }
  }

  close() {
    if (!this.backdrop) return;
    this.backdrop.hidden = true;
    if (this._lastFocused && typeof this._lastFocused.focus === 'function') {
      this._lastFocused.focus();
    }
    this._lastFocused = null;
  }
}
