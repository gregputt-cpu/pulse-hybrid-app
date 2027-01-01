// ==================== EVENING RESILIENCE PUSH REMINDERS & BANNER (v6.50) ====================
(function () {
  'use strict';

  const DISMISS_DATE_KEY = 'pulse_resilience_banner_dismissed_date';
  const DEFAULT_TIME_UK = '20:30';

  let _reminderConfig = {
    enabled: true,
    time_uk: DEFAULT_TIME_UK,
    skip_if_logged: true
  };
  let _vapidPublicKey = '';
  let _isSubscribed = false;
  let _subscriptionCount = 0;
  let _serverTodayLogged = false;
  let _busy = false;
  let _intervalId = null;

  function _esc(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val === null || val === undefined ? '' : val)
      .replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _apiFetch(path, options = {}) {
    const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : '';
    const fn = (typeof pulseApiFetch === 'function') ? pulseApiFetch : (typeof fetch === 'function' ? fetch : null);
    if (!fn) return Promise.reject(new Error('fetch unavailable'));
    return fn(`${apiBase}${path}`, options);
  }

  function _isPushSupported() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return (
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      typeof Notification !== 'undefined'
    );
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function _shiftIsoDate(dateStr, deltaDays) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + Number(deltaDays || 0)));
    return d.toISOString().slice(0, 10);
  }

  function _getUkClockParts(nowDate = new Date()) {
    const safeDate = nowDate instanceof Date && !isNaN(nowDate.getTime()) ? nowDate : new Date();
    try {
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      });
      const map = {};
      fmt.formatToParts(safeDate).forEach((p) => { map[p.type] = p.value; });
      const dateStr = `${map.year}-${map.month}-${map.day}`;
      const hour = Number(map.hour) % 24;
      const minute = Number(map.minute) % 60;
      const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      return {
        dateStr,
        defaultDate: (hour >= 0 && hour <= 3) ? _shiftIsoDate(dateStr, -1) : dateStr,
        hour,
        minute,
        hhmm
      };
    } catch (e) {
      const pad = (n) => String(n).padStart(2, '0');
      const hour = safeDate.getUTCHours();
      const minute = safeDate.getUTCMinutes();
      const dateStr = `${safeDate.getUTCFullYear()}-${pad(safeDate.getUTCMonth() + 1)}-${pad(safeDate.getUTCDate())}`;
      return {
        dateStr,
        defaultDate: (hour >= 0 && hour <= 3) ? _shiftIsoDate(dateStr, -1) : dateStr,
        hour,
        minute,
        hhmm: `${pad(hour)}:${pad(minute)}`
      };
    }
  }

  function _getDismissedDate() {
    try {
      if (typeof localStorage !== 'undefined') {
        return String(localStorage.getItem(DISMISS_DATE_KEY) || '');
      }
    } catch (e) {}
    return '';
  }

  function shouldShowEveningResilienceBanner(nowDate = new Date()) {
    if (_reminderConfig && _reminderConfig.enabled === false) return false;
    const uk = _getUkClockParts(nowDate);
    const target = (_reminderConfig && _reminderConfig.time_uk) ? String(_reminderConfig.time_uk) : DEFAULT_TIME_UK;
    const inWindow = (uk.hhmm >= target) || (uk.hour >= 0 && uk.hour <= 3);
    if (!inWindow) return false;
    if (typeof window !== 'undefined' && typeof window.isTodayResilienceLogged === 'function' && window.isTodayResilienceLogged()) {
      return false;
    }
    if (_serverTodayLogged === true) return false;
    if (_getDismissedDate() === uk.defaultDate) return false;
    return true;
  }

  function dismissResilienceReminderBanner(nowDate = new Date()) {
    const uk = _getUkClockParts(nowDate);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DISMISS_DATE_KEY, uk.defaultDate);
      }
    } catch (e) {}
    renderResilienceReminderBanner(nowDate);
  }

  function renderResilienceReminderBanner(nowDate = new Date()) {
    if (typeof document === 'undefined') return;
    const slot = document.getElementById('resilienceEveningReminderBanner');
    if (!slot) return;
    if (!shouldShowEveningResilienceBanner(nowDate)) {
      slot.innerHTML = '';
      slot.style.display = 'none';
      return;
    }
    const timeLabel = (_reminderConfig && _reminderConfig.time_uk) ? String(_reminderConfig.time_uk) : DEFAULT_TIME_UK;
    slot.style.display = 'block';
    slot.innerHTML = `
      <div class="resilience-reminder-banner" role="alert">
        <div class="resilience-reminder-banner-copy">
          <div class="resilience-reminder-banner-title">Evening Check-In Due (${_esc(timeLabel)} UK)</div>
          <div class="resilience-reminder-banner-sub">Take 20 seconds to log today's 6 resilience stats before bed.</div>
        </div>
        <div class="resilience-reminder-banner-actions">
          <button type="button" class="resilience-reminder-cta-btn" onclick="if (typeof focusResilienceCheckinCard === 'function') focusResilienceCheckinCard();">Log Now →</button>
          <button type="button" class="resilience-reminder-dismiss-btn" aria-label="Dismiss reminder for tonight" onclick="dismissResilienceReminderBanner()">✕</button>
        </div>
      </div>
    `;
  }

  function renderSettingsReminderCard() {
    if (typeof document === 'undefined') return;
    const slot = document.getElementById('settingsResilienceReminderSlot');
    if (!slot) return;

    const supported = _isPushSupported();
    const permission = (supported && typeof Notification !== 'undefined') ? Notification.permission : 'default';
    const timeLabel = (_reminderConfig && _reminderConfig.time_uk) ? String(_reminderConfig.time_uk) : DEFAULT_TIME_UK;
    const skipLogged = Boolean(_reminderConfig.skip_if_logged !== false);

    let statusText = `Off • tap Enable for ${timeLabel} UK Android alerts`;
    let btnLabel = '🔔 Enable Push';
    let btnClass = 'header-pill-btn resilience-push-btn';
    if (!supported) {
      statusText = 'Install PULSE to phone to enable Web Push alerts';
      btnLabel = 'Not Supported';
    } else if (permission === 'denied') {
      statusText = 'Blocked in browser settings — allow notifications for PULSE';
      btnLabel = '🔔 Blocked';
    } else if (_isSubscribed) {
      statusText = `Active on this phone • ${skipLogged ? 'skips if logged' : 'always sends'}`;
      btnLabel = '🔔 Push ON';
      btnClass = 'header-pill-btn resilience-push-btn is-active';
    }

    const controlsHtml = (_isSubscribed || _subscriptionCount > 0) ? `
      <div class="resilience-reminder-settings-controls">
        <label class="resilience-reminder-skip-label">
          <input type="checkbox" ${skipLogged ? 'checked' : ''} ${_busy ? 'disabled' : ''} onchange="toggleResilienceReminderSkipLogged(this.checked)" />
          <span>Skip if already logged</span>
        </label>
        <button type="button" class="header-pill-btn resilience-test-push-btn" ${_busy ? 'disabled' : ''} onclick="sendTestResiliencePush()">Send Test</button>
      </div>
    ` : '';

    slot.innerHTML = `
      <div class="resilience-reminder-settings-card">
        <div class="resilience-reminder-settings-row">
          <div class="resilience-reminder-settings-info">
            <div class="resilience-reminder-settings-title">Evening Check-In Push (${_esc(timeLabel)} UK)</div>
            <div class="resilience-reminder-settings-sub">${_esc(statusText)}</div>
          </div>
          <button type="button" id="btnResiliencePushToggle" class="${btnClass}" ${(!supported || _busy) ? 'disabled' : ''} onclick="toggleResiliencePushSubscription()">${_esc(btnLabel)}</button>
        </div>
        ${controlsHtml}
      </div>
    `;
  }

  async function refreshPushReminderState() {
    try {
      const res = await _apiFetch('/api/push/config', {
        method: 'GET',
        timeoutMs: 8000,
        promptAuthOn401: false
      });
      if (res && res.ok) {
        const data = await res.json();
        if (data.public_key) _vapidPublicKey = String(data.public_key);
        if (data.settings && typeof data.settings === 'object') {
          _reminderConfig = {
            enabled: data.settings.enabled !== false,
            time_uk: String(data.settings.time_uk || DEFAULT_TIME_UK),
            skip_if_logged: data.settings.skip_if_logged !== false
          };
        }
        _subscriptionCount = Number(data.subscription_count) || 0;
        _serverTodayLogged = Boolean(data.today_logged);
      }
    } catch (e) {}

    if (_isPushSupported()) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
        _isSubscribed = Boolean(sub);
      } catch (e) {
        _isSubscribed = false;
      }
    } else {
      _isSubscribed = false;
    }

    renderSettingsReminderCard();
    renderResilienceReminderBanner();
    return {
      reminderConfig: { ..._reminderConfig },
      isSubscribed: _isSubscribed,
      subscriptionCount: _subscriptionCount,
      serverTodayLogged: _serverTodayLogged
    };
  }

  async function toggleResiliencePushSubscription() {
    if (_busy) return;
    if (!_isPushSupported()) {
      if (typeof showToast === 'function') showToast('Push notifications require Chrome / installed PWA on Android');
      return;
    }
    _busy = true;
    renderSettingsReminderCard();

    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;

      if (_isSubscribed || existing) {
        const endpoint = existing ? existing.endpoint : '';
        if (existing) {
          try { await existing.unsubscribe(); } catch (e) {}
        }
        if (endpoint) {
          await _apiFetch('/api/push/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint }),
            timeoutMs: 8000
          });
        }
        _isSubscribed = false;
        await refreshPushReminderState();
        if (typeof showToast === 'function') showToast('Evening push reminders turned off');
        return;
      }

      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        if (typeof showToast === 'function') {
          showToast(perm === 'denied'
            ? 'Notifications blocked — enable them for PULSE in Android Chrome settings'
            : 'Notification permission dismissed');
        }
        return;
      }

      if (!_vapidPublicKey) {
        await refreshPushReminderState();
      }
      if (!_vapidPublicKey) {
        if (typeof showToast === 'function') showToast('Could not load push key from server — try again');
        return;
      }

      const newSub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(_vapidPublicKey)
      });
      const subJson = typeof newSub.toJSON === 'function' ? newSub.toJSON() : {};
      const res = await _apiFetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subJson.endpoint || newSub.endpoint,
          keys: subJson.keys || {},
          user_agent: (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : ''
        }),
        timeoutMs: 8000
      });

      if (!res || !res.ok) {
        throw new Error('Failed to save push subscription on server');
      }

      await _apiFetch('/api/reminders/resilience', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
        timeoutMs: 8000
      });

      _isSubscribed = true;
      await refreshPushReminderState();
      if (typeof showToast === 'function') showToast('8:30 PM Resilience push reminders enabled!');
    } catch (err) {
      if (typeof showToast === 'function') showToast(`Push setup error: ${err && err.message ? err.message : 'try again'}`);
    } finally {
      _busy = false;
      renderSettingsReminderCard();
    }
  }

  async function toggleResilienceReminderSkipLogged(checked) {
    if (_busy) return;
    _busy = true;
    try {
      const res = await _apiFetch('/api/reminders/resilience', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skip_if_logged: Boolean(checked) }),
        timeoutMs: 8000
      });
      if (res && res.ok) {
        const data = await res.json();
        if (data.settings) {
          _reminderConfig = {
            enabled: data.settings.enabled !== false,
            time_uk: String(data.settings.time_uk || DEFAULT_TIME_UK),
            skip_if_logged: data.settings.skip_if_logged !== false
          };
        }
        if (typeof showToast === 'function') {
          showToast(_reminderConfig.skip_if_logged ? 'Will skip push if already logged' : 'Will always remind at 8:30 PM');
        }
      }
    } catch (e) {
      if (typeof showToast === 'function') showToast('Could not update reminder setting');
    } finally {
      _busy = false;
      renderSettingsReminderCard();
    }
  }

  async function sendTestResiliencePush() {
    if (_busy) return;
    _busy = true;
    renderSettingsReminderCard();
    try {
      const res = await _apiFetch('/api/reminders/resilience/test', {
        method: 'POST',
        timeoutMs: 12000
      });
      const data = res ? await res.json().catch(() => ({})) : {};
      if (res && res.ok && data.dispatched) {
        if (typeof showToast === 'function') showToast('Test notification sent — check your status bar!');
      } else {
        const reason = data.reason || 'delivery_failed';
        if (typeof showToast === 'function') showToast(`Test push not delivered (${reason})`);
      }
    } catch (e) {
      if (typeof showToast === 'function') showToast('Could not send test push notification');
    } finally {
      _busy = false;
      renderSettingsReminderCard();
    }
  }

  function _setPushReminderTestState(overrides = {}) {
    if (overrides.reminderConfig) _reminderConfig = { ..._reminderConfig, ...overrides.reminderConfig };
    if (typeof overrides.isSubscribed === 'boolean') _isSubscribed = overrides.isSubscribed;
    if (typeof overrides.subscriptionCount === 'number') _subscriptionCount = overrides.subscriptionCount;
    if (typeof overrides.serverTodayLogged === 'boolean') _serverTodayLogged = overrides.serverTodayLogged;
    if (typeof overrides.vapidPublicKey === 'string') _vapidPublicKey = overrides.vapidPublicKey;
  }

  function _initPushRemindersModule() {
    renderSettingsReminderCard();
    renderResilienceReminderBanner();
    refreshPushReminderState();

    if (typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event && event.data ? event.data : {};
        if (data.type === 'PULSE_OPEN_RESILIENCE_CHECKIN' && typeof window.focusResilienceCheckinCard === 'function') {
          window.focusResilienceCheckinCard();
        }
      });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          refreshPushReminderState();
        }
      });
    }

    if (typeof setInterval === 'function' && !_intervalId) {
      _intervalId = setInterval(() => {
        renderResilienceReminderBanner();
      }, 60000);
    }
  }

  if (typeof window !== 'undefined') {
    window.urlBase64ToUint8Array = urlBase64ToUint8Array;
    window.refreshPushReminderState = refreshPushReminderState;
    window.toggleResiliencePushSubscription = toggleResiliencePushSubscription;
    window.toggleResilienceReminderSkipLogged = toggleResilienceReminderSkipLogged;
    window.sendTestResiliencePush = sendTestResiliencePush;
    window.renderResilienceReminderBanner = renderResilienceReminderBanner;
    window.dismissResilienceReminderBanner = dismissResilienceReminderBanner;
    window.shouldShowEveningResilienceBanner = shouldShowEveningResilienceBanner;
    window.renderSettingsReminderCard = renderSettingsReminderCard;
    window._setPushReminderTestState = _setPushReminderTestState;

    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _initPushRemindersModule);
      } else {
        _initPushRemindersModule();
      }
    }
  }
})();
