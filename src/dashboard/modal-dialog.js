/**
 * ARCANIS — Reusable Accessible Confirmation Modal (Phase 01)
 */

export class ModalDialog {
  constructor() {
    this.backdrop = null;
    this.titleEl = null;
    this.bodyEl = null;
    this.confirmBtn = null;
    this.cancelBtn = null;
    this._onConfirm = null;
  }

  init() {
    if (typeof document === 'undefined') return;
    this.backdrop = document.getElementById('arcanis-modal-backdrop');
    this.titleEl = document.getElementById('arcanis-modal-title');
    this.bodyEl = document.getElementById('arcanis-modal-body');
    this.confirmBtn = document.getElementById('arcanis-modal-confirm');
    this.cancelBtn = document.getElementById('arcanis-modal-cancel');

    this.cancelBtn?.addEventListener('click', () => this.close());
    this.backdrop?.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.confirmBtn?.addEventListener('click', () => {
      const fn = this._onConfirm;
      this.close();
      if (typeof fn === 'function') void fn();
    });
  }

  open({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm = null }) {
    if (!this.backdrop) {
      if (typeof onConfirm === 'function') void onConfirm();
      return;
    }
    this._onConfirm = onConfirm;
    if (this.titleEl) this.titleEl.textContent = title || 'Confirm Action';
    if (this.bodyEl) this.bodyEl.textContent = message || '';
    if (this.confirmBtn) {
      this.confirmBtn.textContent = confirmLabel;
      this.confirmBtn.classList.toggle('btn--danger', Boolean(danger));
      this.confirmBtn.classList.toggle('btn--primary', !danger);
    }
    this.backdrop.hidden = false;
  }

  close() {
    if (this.backdrop) this.backdrop.hidden = true;
    this._onConfirm = null;
  }
}
