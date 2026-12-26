/**
 * ARCANIS — The Arcane Vision Engine
 * Application Entry Point (Phase 01 — Milestone 01; Resilient Boot Hardened)
 *
 * Dynamically imports and boots ArcanisApp with automatic transient retry
 * so cold-cache CDN bursts (e.g. GitHub Pages HTTP 503 on unbundled ES modules)
 * recover automatically instead of stalling on INITIALIZING.
 */

const MAX_BOOT_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function showBootRecoveryBanner(errorMsg) {
  if (typeof document === 'undefined') return;
  const heroDesc = document.getElementById('hero-status-text');
  if (heroDesc) {
    heroDesc.textContent = `Module load interrupted (${errorMsg}). Tap Reload to retry cleanly.`;
  }
  const sysBadge = document.getElementById('hud-system-status');
  if (sysBadge) {
    sysBadge.textContent = 'RETRY REQUIRED';
  }
}

async function startArcanis() {
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_BOOT_ATTEMPTS; attempt += 1) {
    try {
      const suffix = attempt > 1 ? `?retry=${attempt}&t=${Date.now()}` : '';
      const [{ ArcanisApp }, { EventManager }, { appState }] = await Promise.all([
        import(`./core/app.js${suffix}`),
        import(`./core/event-manager.js${suffix}`),
        import(`./state.js${suffix}`),
      ]);

      const eventManager = new EventManager();
      const app = new ArcanisApp({
        stateManager: appState,
        eventManager,
      });

      await app.init();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_BOOT_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  const msg = lastError instanceof Error ? lastError.message : String(lastError || 'Network error');
  console.error('[ARCANIS] Failed to boot after retries:', lastError);
  showBootRecoveryBanner(msg);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void startArcanis();
  }, { once: true });
} else {
  void startArcanis();
}
