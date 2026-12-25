/**
 * ARCANIS — The Arcane Vision Engine
 * Permission Service (Read-Only Capability & Consent Query Foundation)
 *
 * Inspects current browser permission states without activating hardware
 * or prompting the user. Explicit user-triggered permission requests are
 * handled strictly in later feature milestones.
 */

export class PermissionService {
  /**
   * Query a single Web Permissions API descriptor safely.
   * @param {'camera' | 'geolocation' | 'notifications'} name
   * @returns {Promise<'granted' | 'denied' | 'prompt' | 'unsupported'>}
   */
  async query(name) {
    if (typeof navigator === 'undefined' || !navigator.permissions || !navigator.permissions.query) {
      return 'unsupported';
    }

    try {
      const status = await navigator.permissions.query({ name });
      return status.state || 'prompt';
    } catch {
      // Safari / Firefox may reject certain permission descriptor names (e.g. 'camera')
      return 'unsupported';
    }
  }

  /**
   * Query all ARCANIS-relevant permissions in parallel without prompting.
   */
  async queryAll() {
    const [camera, geolocation, notifications] = await Promise.all([
      this.query('camera'),
      this.query('geolocation'),
      this.query('notifications'),
    ]);

    return { camera, geolocation, notifications };
  }
}
