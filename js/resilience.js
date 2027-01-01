// ==================== DAILY RESILIENCE PRESSURE GAUGE, DELOAD HOOK & CLINICAL SUMMARY ====================
(function () {
  'use strict';

  const IDB_NAME = 'pulse_resilience_offline_db';
  const IDB_VERSION = 1;
  const IDB_STORE = 'checkin_queue';
  const LS_QUEUE_FALLBACK_KEY = 'pulse_resilience_offline_queue_v1';
  const LS_CHECKINS_CACHE_KEY = 'pulse_resilience_checkins_cache_v1';
  const MAX_RETRY_BACKOFF_MS = 60000;
  const BASE_RETRY_BACKOFF_MS = 2000;

  let _selectedDate = '';
  let _userSelectedDateManually = false;
  let _smartDateInfo = null;
  let _draftMetrics = {};
  let _draftNote = '';
  let _draftEpisodeToggle = false;
  let _draftSyncedRecord = null;
  let _cachedCheckinsByDate = {};
  let _saveInFlight = false;
  let _lastSaveStatus = '';

  let _deloadStatus = null;
  let _deloadAppliedToday = false;
  let _preDeloadArchetype = null;

  let _clinicalDays = 30;
  let _clinicalMetricMode = 'hrv_overnight';
  let _clinicalSummaryData = null;
  let _clinicalLoading = false;
  let _clinicalError = '';

  let _retryTimer = null;
  let _flushInFlight = false;
  let _quickSheetOpen = false;
  let _quickSheetDate = '';

  function _esc(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val === null || val === undefined ? '' : val)
      .replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _metricsCatalog() {
    if (typeof window !== 'undefined' && Array.isArray(window.RESILIENCE_METRICS)) {
      return window.RESILIENCE_METRICS;
    }
    return [];
  }

  function _getBand(score) {
    if (typeof window !== 'undefined' && typeof window.getResilienceBand === 'function') {
      return window.getResilienceBand(score);
    }
    const n = Number(score);
    if (n <= 12) return { key: 'steady', label: 'Steady' };
    if (n <= 19) return { key: 'building', label: 'Building' };
    return { key: 'high_strain', label: 'High Strain' };
  }

  function _getPillTone(val) {
    if (typeof window !== 'undefined' && typeof window.getResiliencePillTone === 'function') {
      return window.getResiliencePillTone(val);
    }
    const n = Number(val);
    if (n <= 2) return 'steady';
    if (n === 3) return 'building';
    return 'high_strain';
  }

  function getBrowserTimeZone() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && typeof tz === 'string') return tz;
    } catch (e) {}
    return 'Europe/London';
  }

  function _shiftIsoDate(dateStr, deltaDays) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + Number(deltaDays || 0)));
    return d.toISOString().slice(0, 10);
  }

  function getLocalClockParts(nowDate = new Date(), tz = getBrowserTimeZone()) {
    const safeDate = nowDate instanceof Date && !isNaN(nowDate.getTime()) ? nowDate : new Date();
    try {
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23'
      });
      const parts = fmt.formatToParts(safeDate);
      const map = {};
      parts.forEach((p) => { map[p.type] = p.value; });
      const dateStr = `${map.year}-${map.month}-${map.day}`;
      const hour = Number(map.hour);
      return {
        dateStr,
        hour: Number.isFinite(hour) ? hour % 24 : safeDate.getHours()
      };
    } catch (e) {
      const pad = (n) => String(n).padStart(2, '0');
      return {
        dateStr: `${safeDate.getFullYear()}-${pad(safeDate.getMonth() + 1)}-${pad(safeDate.getDate())}`,
        hour: safeDate.getHours()
      };
    }
  }

  function getSmartDefaultCheckinDate(nowDate = new Date(), tz = getBrowserTimeZone(), cachedByDate = null) {
    const { dateStr: todayDate, hour } = getLocalClockParts(nowDate, tz);
    const yesterdayDate = _shiftIsoDate(todayDate, -1);
    const isLateNight = hour >= 0 && hour <= 3;
    const yesterdayMissing = cachedByDate ? !cachedByDate[yesterdayDate] : true;
    const isMorningCatchup = hour >= 4 && hour < 12 && yesterdayMissing;
    return {
      defaultDate: (isLateNight || isMorningCatchup) ? yesterdayDate : todayDate,
      isLateNight,
      isMorningCatchup,
      todayDate,
      yesterdayDate
    };
  }

  function _readLocalFallbackQueue() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      }
    } catch (e) {}
    return [];
  }

  function _writeLocalFallbackQueue(items) {
    try {
      if (!items || items.length === 0) localStorage.removeItem(LS_QUEUE_FALLBACK_KEY);
      else localStorage.setItem(LS_QUEUE_FALLBACK_KEY, JSON.stringify(items));
    } catch (e) {}
  }

  function _openIdb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const dbObj = req.result;
          if (!dbObj.objectStoreNames.contains(IDB_STORE)) {
            dbObj.createObjectStore(IDB_STORE, { keyPath: 'checkin_date' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function enqueueResilienceCheckin(checkinDate, payload) {
    const entry = {
      checkin_date: String(checkinDate),
      payload: payload,
      attempts: 0,
      queued_at: Date.now(),
      next_retry_at: Date.now()
    };
    try {
      const dbObj = await _openIdb();
      await new Promise((resolve, reject) => {
        const tx = dbObj.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      if (dbObj && typeof dbObj.close === 'function') dbObj.close();
      return entry;
    } catch (e) {
      const items = _readLocalFallbackQueue().filter((it) => it.checkin_date !== entry.checkin_date);
      items.push(entry);
      _writeLocalFallbackQueue(items);
      return entry;
    }
  }

  async function getQueuedResilienceCheckins() {
    try {
      const dbObj = await _openIdb();
      const rows = await new Promise((resolve, reject) => {
        const tx = dbObj.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
      if (dbObj && typeof dbObj.close === 'function') dbObj.close();
      return rows;
    } catch (e) {
      return _readLocalFallbackQueue();
    }
  }

  async function removeQueuedResilienceCheckin(checkinDate) {
    const key = String(checkinDate);
    try {
      const dbObj = await _openIdb();
      await new Promise((resolve, reject) => {
        const tx = dbObj.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      if (dbObj && typeof dbObj.close === 'function') dbObj.close();
    } catch (e) {
      const items = _readLocalFallbackQueue().filter((it) => it.checkin_date !== key);
      _writeLocalFallbackQueue(items);
    }
  }

  async function _updateQueuedEntry(entry) {
    try {
      const dbObj = await _openIdb();
      await new Promise((resolve, reject) => {
        const tx = dbObj.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      if (dbObj && typeof dbObj.close === 'function') dbObj.close();
    } catch (e) {
      const items = _readLocalFallbackQueue().filter((it) => it.checkin_date !== entry.checkin_date);
      items.push(entry);
      _writeLocalFallbackQueue(items);
    }
  }

  function _readCachedCheckinsMap() {
    try {
      const raw = localStorage.getItem(LS_CHECKINS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return {};
  }

  function _writeCachedCheckin(record) {
    if (!record || !record.checkin_date) return;
    _cachedCheckinsByDate[record.checkin_date] = record;
    try {
      localStorage.setItem(LS_CHECKINS_CACHE_KEY, JSON.stringify(_cachedCheckinsByDate));
    } catch (e) {}
  }

  function _apiFetch(url, opts = {}) {
    const tz = getBrowserTimeZone();
    const headers = Object.assign({ 'X-Timezone': tz }, opts.headers || {});
    const mergedOpts = Object.assign({}, opts, { headers });
    if (typeof pulseApiFetch === 'function') {
      return pulseApiFetch(url, mergedOpts);
    }
    return fetch(url, mergedOpts);
  }

  function _resetDraftFromRecord(rec) {
    const metrics = _metricsCatalog();
    _draftMetrics = {};
    metrics.forEach((m) => {
      const v = rec && rec[m.key] !== undefined && rec[m.key] !== null ? Number(rec[m.key]) : 1;
      _draftMetrics[m.key] = (v >= 1 && v <= 5) ? v : 1;
    });
    _draftNote = (rec && rec.short_note) ? String(rec.short_note) : '';
    _draftEpisodeToggle = Boolean(rec && rec.unlogged_episode_flag);
    _draftSyncedRecord = rec || null;
  }

  function _ensureSelectedDateInitialized() {
    if (!_selectedDate) {
      _cachedCheckinsByDate = _readCachedCheckinsMap();
      _smartDateInfo = getSmartDefaultCheckinDate(new Date(), getBrowserTimeZone(), _cachedCheckinsByDate);
      _selectedDate = _smartDateInfo.defaultDate;
      _resetDraftFromRecord(_cachedCheckinsByDate[_selectedDate] || null);
    } else {
      _smartDateInfo = getSmartDefaultCheckinDate(new Date(), getBrowserTimeZone(), _cachedCheckinsByDate);
    }
  }

  function _computeDraftScore() {
    const metrics = _metricsCatalog();
    return metrics.reduce((acc, m) => acc + (Number(_draftMetrics[m.key]) || 1), 0);
  }

  function _hydrateFromServerRecord(serverRecord) {
    if (!serverRecord || !serverRecord.checkin_date) return;
    _writeCachedCheckin(serverRecord);
    if (_selectedDate === serverRecord.checkin_date) {
      _resetDraftFromRecord(serverRecord);
      renderResilienceCheckinCard();
    }
  }

  function _scheduleRetry(delayMs) {
    if (_retryTimer) {
      clearTimeout(_retryTimer);
      _retryTimer = null;
    }
    _retryTimer = setTimeout(() => {
      _retryTimer = null;
      flushResilienceQueue();
    }, delayMs);
  }

  async function flushResilienceQueue(force = false) {
    if (_flushInFlight) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const items = await getQueuedResilienceCheckins();
    if (!items || items.length === 0) return;

    _flushInFlight = true;
    const now = Date.now();
    let minNextDelay = null;
    try {
      for (const item of items) {
        if (!force && item.next_retry_at && item.next_retry_at > now) {
          const rem = item.next_retry_at - now;
          minNextDelay = minNextDelay === null ? rem : Math.min(minNextDelay, rem);
          continue;
        }
        try {
          const tz = encodeURIComponent(getBrowserTimeZone());
          const res = await _apiFetch(`/api/v1/resilience/checkins/${encodeURIComponent(item.checkin_date)}?tz=${tz}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
            timeoutMs: 8000,
            promptAuthOn401: false
          });
          if (res && res.ok) {
            const record = await res.json();
            await removeQueuedResilienceCheckin(item.checkin_date);
            _hydrateFromServerRecord(record);
            _lastSaveStatus = 'Synced';
            renderResilienceCheckinCard();
            refreshWorkoutDeloadBanner();
          } else if (res && res.status === 409) {
            const body = await res.json().catch(() => ({}));
            await removeQueuedResilienceCheckin(item.checkin_date);
            if (body && body.server_record) {
              _hydrateFromServerRecord(body.server_record);
            }
            _lastSaveStatus = 'Updated from server';
            if (typeof showToast === 'function') showToast('Check-in updated with newer server record');
          } else if (res && res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 408 && res.status !== 429) {
            await removeQueuedResilienceCheckin(item.checkin_date);
          } else {
            const nextAttempts = Number(item.attempts || 0) + 1;
            const backoff = Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * Math.pow(2, nextAttempts - 1));
            await _updateQueuedEntry({
              ...item,
              attempts: nextAttempts,
              next_retry_at: Date.now() + backoff
            });
            minNextDelay = minNextDelay === null ? backoff : Math.min(minNextDelay, backoff);
          }
        } catch (err) {
          const nextAttempts = Number(item.attempts || 0) + 1;
          const backoff = Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * Math.pow(2, nextAttempts - 1));
          await _updateQueuedEntry({
            ...item,
            attempts: nextAttempts,
            next_retry_at: Date.now() + backoff
          });
          minNextDelay = minNextDelay === null ? backoff : Math.min(minNextDelay, backoff);
        }
      }
    } finally {
      _flushInFlight = false;
    }

    if (minNextDelay !== null) {
      _scheduleRetry(minNextDelay);
    }
  }

  async function loadRecentResilienceCheckins() {
    _ensureSelectedDateInitialized();
    const tz = getBrowserTimeZone();
    const toDate = _smartDateInfo.todayDate;
    const fromDate = _shiftIsoDate(toDate, -14);
    try {
      const res = await _apiFetch(
        `/api/v1/resilience/checkins?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}&tz=${encodeURIComponent(tz)}`,
        { method: 'GET', timeoutMs: 8000, promptAuthOn401: false }
      );
      if (res && res.ok) {
        const data = await res.json();
        const rows = Array.isArray(data.checkins) ? data.checkins : [];
        const serverDates = new Set();
        rows.forEach((r) => {
          if (r && r.checkin_date) {
            serverDates.add(r.checkin_date);
            _cachedCheckinsByDate[r.checkin_date] = r;
          }
        });
        const queued = await getQueuedResilienceCheckins().catch(() => []);
        const queuedDates = new Set((queued || []).map((q) => q && q.checkin_date).filter(Boolean));
        Object.keys(_cachedCheckinsByDate).forEach((d) => {
          if (d >= fromDate && d <= toDate && !serverDates.has(d) && !queuedDates.has(d)) {
            delete _cachedCheckinsByDate[d];
          }
        });
        try {
          localStorage.setItem(LS_CHECKINS_CACHE_KEY, JSON.stringify(_cachedCheckinsByDate));
        } catch (e) {}
        _smartDateInfo = getSmartDefaultCheckinDate(new Date(), tz, _cachedCheckinsByDate);
        if (!_userSelectedDateManually) {
          _selectedDate = _smartDateInfo.defaultDate;
        }
        _resetDraftFromRecord(_cachedCheckinsByDate[_selectedDate] || null);
        renderResilienceCheckinCard();
        if (typeof window !== 'undefined' && typeof window.renderResilienceReminderBanner === 'function') {
          window.renderResilienceReminderBanner();
        }
      }
    } catch (e) {}
  }

  function selectResilienceCheckinDate(dateStr, isManual = true) {
    _ensureSelectedDateInitialized();
    const clean = String(dateStr || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return;
    if (isManual) _userSelectedDateManually = true;
    _selectedDate = clean;
    _lastSaveStatus = '';
    _resetDraftFromRecord(_cachedCheckinsByDate[_selectedDate] || null);
    renderResilienceCheckinCard();
  }

  function setResilienceMetric(metricKey, value) {
    _ensureSelectedDateInitialized();
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1 || num > 5) return;
    _draftMetrics[metricKey] = num;
    _lastSaveStatus = '';
    renderResilienceCheckinCard();
    if (typeof pulseHaptic === 'function') pulseHaptic(10);
  }

  function setResilienceEpisodeToggle(flag) {
    _draftEpisodeToggle = Boolean(flag);
    _lastSaveStatus = '';
    renderResilienceCheckinCard();
  }

  function updateResilienceShortNote(val) {
    _draftNote = String(val || '').slice(0, 140);
    const cntEl = document.getElementById('resilienceNoteCounter');
    if (cntEl) cntEl.textContent = `${_draftNote.length}/140`;
  }

  function openQuickEpisodeSheet(checkinDate) {
    _quickSheetOpen = true;
    _quickSheetDate = checkinDate || _selectedDate;
    const sheet = document.getElementById('resilienceQuickEpisodeSheet');
    if (!sheet) return;
    const tz = getBrowserTimeZone();
    const nowClock = getLocalClockParts(new Date(), tz);
    const pad = (n) => String(n).padStart(2, '0');
    const defaultTime = _quickSheetDate === nowClock.dateStr
      ? `${pad(nowClock.hour)}:${pad(new Date().getMinutes())}`
      : '21:00';

    sheet.innerHTML = `
      <div class="resilience-sheet-card" role="document">
        <div class="resilience-sheet-header">
          <div>
            <h3 class="resilience-sheet-title">Quick-log episode time &amp; duration?</h3>
            <p class="resilience-sheet-sub">Log for ${_esc(_quickSheetDate)} or dismiss to keep a lightweight flag.</p>
          </div>
          <button type="button" class="resilience-sheet-close" onclick="dismissQuickEpisodeSheet()" aria-label="Dismiss quick-log sheet">✕</button>
        </div>
        <div class="resilience-sheet-fields">
          <label class="resilience-field-label" for="resilienceQuickEpTime">
            <span>Onset time</span>
            <input id="resilienceQuickEpTime" type="time" value="${_esc(defaultTime)}" class="resilience-input" />
          </label>
          <label class="resilience-field-label" for="resilienceQuickEpDuration">
            <span>Duration (minutes, optional)</span>
            <input id="resilienceQuickEpDuration" type="number" min="0" max="1440" placeholder="e.g. 15" class="resilience-input" />
          </label>
          <label class="resilience-field-label" for="resilienceQuickEpNotes">
            <span>Episode notes (optional)</span>
            <input id="resilienceQuickEpNotes" type="text" maxlength="200" placeholder="Brief context" class="resilience-input" />
          </label>
        </div>
        <div class="resilience-sheet-actions">
          <button type="button" class="resilience-btn-secondary" onclick="dismissQuickEpisodeSheet()">Dismiss</button>
          <button type="button" class="resilience-btn-primary" id="btnSubmitQuickEpisode" onclick="submitQuickEpisodeSheet()">Save Episode</button>
        </div>
      </div>
    `;
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  }

  function dismissQuickEpisodeSheet() {
    _quickSheetOpen = false;
    const sheet = document.getElementById('resilienceQuickEpisodeSheet');
    if (sheet) {
      sheet.classList.remove('open');
      sheet.setAttribute('aria-hidden', 'true');
    }
  }

  async function submitQuickEpisodeSheet() {
    const timeEl = document.getElementById('resilienceQuickEpTime');
    const durEl = document.getElementById('resilienceQuickEpDuration');
    const notesEl = document.getElementById('resilienceQuickEpNotes');
    const onsetTime = timeEl ? String(timeEl.value || '').trim() : '';
    const durRaw = durEl ? String(durEl.value || '').trim() : '';
    const notes = notesEl ? String(notesEl.value || '').trim() : '';
    const targetDate = _quickSheetDate || _selectedDate;
    const tz = getBrowserTimeZone();

    const payload = {
      onset_time: onsetTime || undefined,
      duration_mins: durRaw !== '' ? Number(durRaw) : undefined,
      notes: notes || undefined,
      client_event_id: `res_ep_${targetDate}_${Date.now()}`
    };

    try {
      const res = await _apiFetch(
        `/api/v1/resilience/checkins/${encodeURIComponent(targetDate)}/quick-log-episode?tz=${encodeURIComponent(tz)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeoutMs: 8000
        }
      );
      if (res && res.ok) {
        const data = await res.json();
        if (data && data.checkin) {
          _hydrateFromServerRecord(data.checkin);
        }
        dismissQuickEpisodeSheet();
        if (typeof fetchAnalyticsSummary === 'function') {
          try { fetchAnalyticsSummary(true); } catch (e) {}
        }
        refreshWorkoutDeloadBanner();
        if (typeof showToast === 'function') showToast('Episode logged & linked to check-in');
      } else {
        if (typeof showToast === 'function') showToast('Could not log episode — please try again');
      }
    } catch (e) {
      if (typeof showToast === 'function') showToast('Offline — episode could not be logged');
    }
  }

  async function saveResilienceCheckin() {
    if (_saveInFlight) return null;
    _ensureSelectedDateInitialized();
    _saveInFlight = true;
    const targetDate = _selectedDate;
    const tz = getBrowserTimeZone();
    const syncedRec = _cachedCheckinsByDate[targetDate] || _draftSyncedRecord || null;
    const linkedEpCount = Number(syncedRec && syncedRec.linked_episode_count) || 0;
    const shouldOfferQuickLog = linkedEpCount === 0 && Boolean(_draftEpisodeToggle);

    const payload = {
      broken_sleep: Number(_draftMetrics.broken_sleep || 1),
      deep_fatigue: Number(_draftMetrics.deep_fatigue || 1),
      push_through_urge: Number(_draftMetrics.push_through_urge || 1),
      mask_withdrawal: Number(_draftMetrics.mask_withdrawal || 1),
      brain_fog_edge: Number(_draftMetrics.brain_fog_edge || 1),
      inner_critic: Number(_draftMetrics.inner_critic || 1),
      unlogged_episode_flag: linkedEpCount > 0 ? false : Boolean(_draftEpisodeToggle),
      short_note: String(_draftNote || '').trim() || null,
      client_updated_at: new Date().toISOString()
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await enqueueResilienceCheckin(targetDate, payload);
        _lastSaveStatus = 'Queued offline';
        renderResilienceCheckinCard();
        if (typeof showToast === 'function') showToast('Saved offline — will sync automatically');
        return { offline: true };
      }

      const res = await _apiFetch(
        `/api/v1/resilience/checkins/${encodeURIComponent(targetDate)}?tz=${encodeURIComponent(tz)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeoutMs: 8000
        }
      );

      if (res && res.ok) {
        const record = await res.json();
        await removeQueuedResilienceCheckin(targetDate);
        _hydrateFromServerRecord(record);
        _lastSaveStatus = 'Saved';
        renderResilienceCheckinCard();
        refreshWorkoutDeloadBanner();
        if (typeof window !== 'undefined' && typeof window.renderResilienceReminderBanner === 'function') {
          window.renderResilienceReminderBanner();
        }
        if (shouldOfferQuickLog) {
          openQuickEpisodeSheet(targetDate);
        } else if (typeof showToast === 'function') {
          showToast(`Evening check-in saved (${record.pressure_score}/30 · ${record.band_label})`);
        }
        return record;
      }

      if (res && res.status === 409) {
        const conflictBody = await res.json().catch(() => ({}));
        await removeQueuedResilienceCheckin(targetDate);
        if (conflictBody && conflictBody.server_record) {
          _hydrateFromServerRecord(conflictBody.server_record);
        }
        _lastSaveStatus = 'Updated from server';
        renderResilienceCheckinCard();
        if (typeof window !== 'undefined' && typeof window.renderResilienceReminderBanner === 'function') {
          window.renderResilienceReminderBanner();
        }
        if (typeof showToast === 'function') showToast('Newer record found on server — hydrated latest values');
        return conflictBody;
      }

      if (res && res.status === 422) {
        const errBody = await res.json().catch(() => ({}));
        _lastSaveStatus = 'Check fields';
        renderResilienceCheckinCard();
        if (typeof showToast === 'function') showToast(errBody.detail || 'Validation error');
        return null;
      }

      await enqueueResilienceCheckin(targetDate, payload);
      _lastSaveStatus = 'Queued offline';
      _scheduleRetry(BASE_RETRY_BACKOFF_MS);
      renderResilienceCheckinCard();
      if (typeof window !== 'undefined' && typeof window.renderResilienceReminderBanner === 'function') {
        window.renderResilienceReminderBanner();
      }
      return { queued: true };
    } catch (err) {
      await enqueueResilienceCheckin(targetDate, payload);
      _lastSaveStatus = 'Queued offline';
      _scheduleRetry(BASE_RETRY_BACKOFF_MS);
      renderResilienceCheckinCard();
      if (typeof window !== 'undefined' && typeof window.renderResilienceReminderBanner === 'function') {
        window.renderResilienceReminderBanner();
      }
      return { queued: true };
    } finally {
      _saveInFlight = false;
    }
  }

  function renderResilienceCheckinCard() {
    const slot = document.getElementById('resilienceCheckinSlot');
    if (!slot) return;
    _ensureSelectedDateInitialized();

    const metrics = _metricsCatalog();
    const score = _computeDraftScore();
    const band = _getBand(score);
    const rec = _cachedCheckinsByDate[_selectedDate] || _draftSyncedRecord || null;
    const linkedCount = Number(rec && rec.linked_episode_count) || 0;

    const isViewingYesterday = _selectedDate === _smartDateInfo.yesterdayDate;
    const toggleTargetDate = isViewingYesterday ? _smartDateInfo.todayDate : _smartDateInfo.yesterdayDate;
    const toggleLabel = isViewingYesterday ? 'Switch to Today' : 'Log Yesterday';
    const dateBadgeText = _selectedDate === _smartDateInfo.todayDate
      ? `Today · ${_selectedDate}`
      : (_selectedDate === _smartDateInfo.yesterdayDate
        ? (_smartDateInfo.isMorningCatchup ? `Yesterday · ${_selectedDate} · Morning catch-up` : `Yesterday · ${_selectedDate}`)
        : _selectedDate);

    const metricRowsHtml = metrics.map((m) => {
      const currentVal = Number(_draftMetrics[m.key] || 1);
      const pillsHtml = [1, 2, 3, 4, 5].map((n) => {
        const active = n === currentVal;
        const tone = _getPillTone(n);
        const cls = active ? `resilience-pill is-active tone-${tone}` : 'resilience-pill';
        return `<button type="button" class="${cls}" aria-pressed="${active ? 'true' : 'false'}" aria-label="${_esc(m.label)} ${n} of 5" onclick="setResilienceMetric('${_esc(m.key)}', ${n})">${n}</button>`;
      }).join('');

      return `
        <div class="resilience-metric-row">
          <div class="resilience-metric-head">
            <span class="resilience-metric-label">${_esc(m.label)}</span>
          </div>
          <div class="resilience-pill-group" role="group" aria-label="${_esc(m.label)}">
            ${pillsHtml}
          </div>
          <div class="resilience-metric-anchors">
            <span>1: ${_esc(m.low_label)}</span>
            <span>5: ${_esc(m.high_label)}</span>
          </div>
        </div>
      `;
    }).join('');

    const episodeControlHtml = linkedCount > 0
      ? `<div class="resilience-episode-linked" role="status">Linked to ${linkedCount} logged episode${linkedCount === 1 ? '' : 's'}</div>`
      : `
        <div class="resilience-episode-toggle-row">
          <span class="resilience-metric-label">Episode today?</span>
          <div class="resilience-yn-group" role="group" aria-label="Episode occurred today">
            <button type="button" class="resilience-yn-btn ${!_draftEpisodeToggle ? 'is-active' : ''}" aria-pressed="${!_draftEpisodeToggle ? 'true' : 'false'}" onclick="setResilienceEpisodeToggle(false)">No</button>
            <button type="button" class="resilience-yn-btn ${_draftEpisodeToggle ? 'is-active is-yes' : ''}" aria-pressed="${_draftEpisodeToggle ? 'true' : 'false'}" onclick="setResilienceEpisodeToggle(true)">Yes</button>
          </div>
        </div>
      `;

    slot.innerHTML = `
      <section class="resilience-card" aria-label="Daily Resilience Check-In">
        <div class="resilience-card-header">
          <div class="resilience-card-title-wrap">
            <div class="resilience-card-kicker">EVENING RESILIENCE GAUGE</div>
            <div class="resilience-date-row">
              <span class="resilience-date-chip">${_esc(dateBadgeText)}</span>
              <button type="button" class="resilience-date-toggle-btn" onclick="selectResilienceCheckinDate('${_esc(toggleTargetDate)}')">${_esc(toggleLabel)}</button>
            </div>
          </div>
          <div class="resilience-score-wrap">
            <span class="resilience-score-value">${score} / 30</span>
            <span class="resilience-band-badge tone-${_esc(band.key)}">${_esc(band.label)}</span>
          </div>
        </div>

        <div class="resilience-metrics-list">
          ${metricRowsHtml}
        </div>

        <div class="resilience-episode-section">
          ${episodeControlHtml}
        </div>

        <div class="resilience-note-section">
          <div class="resilience-note-head">
            <label for="resilienceShortNote" class="resilience-note-label">Short context note (optional)</label>
            <span id="resilienceNoteCounter" class="resilience-note-counter">${_draftNote.length}/140</span>
          </div>
          <input id="resilienceShortNote" type="text" maxlength="140" value="${_esc(_draftNote)}" oninput="updateResilienceShortNote(this.value)" placeholder="Sleep disruption, workload, travel..." class="resilience-input" />
        </div>

        <div class="resilience-card-footer">
          <button type="button" class="resilience-btn-link" onclick="openClinicalSummary()">Clinical Summary →</button>
          <div class="resilience-save-wrap">
            ${_lastSaveStatus ? `<span class="resilience-save-status">${_esc(_lastSaveStatus)}</span>` : ''}
            <button type="button" id="btnSaveResilienceCheckin" class="resilience-btn-primary" onclick="saveResilienceCheckin()">Save Check-In</button>
          </div>
        </div>
      </section>
    `;
  }

  // ==================== PASSIVE WORKOUT DELOAD BANNER ====================

  async function refreshWorkoutDeloadBanner(dateOverride = null) {
    const tz = getBrowserTimeZone();
    const targetDate = dateOverride || getLocalClockParts(new Date(), tz).dateStr;
    try {
      const res = await _apiFetch(
        `/api/v1/resilience/deload-status?date=${encodeURIComponent(targetDate)}&tz=${encodeURIComponent(tz)}`,
        { method: 'GET', timeoutMs: 6000, promptAuthOn401: false }
      );
      if (res && res.ok) {
        _deloadStatus = await res.json();
        renderWorkoutDeloadBanner();
        return _deloadStatus;
      }
    } catch (e) {}
    renderWorkoutDeloadBanner();
    return _deloadStatus;
  }

  function renderWorkoutDeloadBanner() {
    const slot = document.getElementById('resilienceDeloadBannerSlot');
    if (!slot) return;
    if (!_deloadStatus || !_deloadStatus.deload_suggested || _deloadStatus.deload_overridden) {
      slot.innerHTML = '';
      slot.style.display = 'none';
      return;
    }

    const score = _deloadStatus.yesterday_pressure_score;
    const msg = (score !== null && score !== undefined)
      ? `Strain elevated (${score}/30). Recovery session suggested—your call.`
      : 'Recent strain or episode logged. Recovery session suggested—your call.';

    slot.style.display = 'block';
    slot.innerHTML = `
      <div class="resilience-deload-banner" role="region" aria-label="Recovery suggestion">
        <div class="resilience-deload-copy">
          <span class="resilience-deload-text">${_esc(msg)}</span>
          ${_deloadAppliedToday ? '<span class="resilience-deload-active-pill">Recovery view active</span>' : ''}
        </div>
        <div class="resilience-deload-actions">
          <button type="button" class="resilience-btn-deload" onclick="useResilienceDeload()">Use Deload</button>
          <button type="button" class="resilience-btn-override" onclick="overrideResilienceDeload()">Train as Planned</button>
        </div>
      </div>
    `;
  }

  function useResilienceDeload() {
    if (typeof currentArchetypeKey !== 'undefined' && currentArchetypeKey && currentArchetypeKey !== 'option_c') {
      _preDeloadArchetype = currentArchetypeKey;
    } else if (!_preDeloadArchetype) {
      _preDeloadArchetype = 'option_a';
    }
    _deloadAppliedToday = true;
    if (typeof window !== 'undefined') window._userManualArchetype = true;
    if (typeof loadDailyArchetype === 'function') {
      loadDailyArchetype('option_c');
    }
    renderWorkoutDeloadBanner();
    if (typeof showToast === 'function') showToast('Recovery / mobility session loaded');
  }

  async function overrideResilienceDeload() {
    const tz = getBrowserTimeZone();
    const workoutDate = (_deloadStatus && _deloadStatus.workout_date) || getLocalClockParts(new Date(), tz).dateStr;

    if (_deloadStatus) {
      _deloadStatus.deload_overridden = true;
    }
    const wasApplied = _deloadAppliedToday;
    _deloadAppliedToday = false;
    renderWorkoutDeloadBanner();

    if (wasApplied && _preDeloadArchetype && typeof loadDailyArchetype === 'function') {
      loadDailyArchetype(_preDeloadArchetype);
    }

    try {
      await _apiFetch('/api/v1/resilience/deload-override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workout_date: workoutDate }),
        timeoutMs: 6000,
        promptAuthOn401: false
      });
    } catch (e) {}
  }

  // ==================== CLINICAL SUMMARY VIEW (/clinical-summary) ====================

  function buildClinicalSummaryChartSvg(summary, metricMode = 'hrv_overnight') {
    const series = Array.isArray(summary && summary.daily_series) ? summary.daily_series : [];
    const width = 620;
    const height = 240;
    const padL = 38;
    const padR = 40;
    const padT = 24;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const n = Math.max(1, series.length);

    const xAt = (idx) => (n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW);
    const yPressure = (score) => padT + ((30 - Number(score)) / 24) * plotH;

    const garminKey = metricMode === 'avg_stress' ? 'avg_stress' : 'hrv_overnight';
    const garminVals = series
      .map((r) => r[garminKey])
      .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
      .map(Number);

    let gMin = garminKey === 'avg_stress' ? 0 : 20;
    let gMax = garminKey === 'avg_stress' ? 100 : 100;
    if (garminVals.length > 0) {
      const rawMin = Math.min(...garminVals);
      const rawMax = Math.max(...garminVals);
      if (garminKey === 'hrv_overnight') {
        gMin = Math.max(0, Math.floor((rawMin - 8) / 5) * 5);
        gMax = Math.max(gMin + 20, Math.ceil((rawMax + 8) / 5) * 5);
      } else {
        gMin = 0;
        gMax = Math.max(100, Math.ceil(rawMax / 10) * 10);
      }
    }
    const yGarmin = (val) => padT + ((gMax - Number(val)) / Math.max(1, gMax - gMin)) * plotH;

    // Grid lines for Pressure Score ticks (6, 12, 20, 30)
    const gridTicks = [6, 12, 20, 30];
    const gridSvg = gridTicks.map((tick) => {
      const y = yPressure(tick).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" class="resilience-chart-grid-line" /><text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" class="resilience-chart-axis-text">${tick}</text>`;
    }).join('');

    // Right axis ticks
    const rTicks = [gMin, Math.round((gMin + gMax) / 2), gMax];
    const rAxisSvg = rTicks.map((tick) => {
      const y = yGarmin(tick).toFixed(1);
      return `<text x="${width - padR + 6}" y="${Number(y) + 3}" text-anchor="start" class="resilience-chart-axis-text">${tick}</text>`;
    }).join('');

    // Episode vertical hatched bands + top triangle markers
    const bandW = Math.max(8, Math.min(18, plotW / n));
    const episodeBandsSvg = series.map((r, idx) => {
      if (!r.episode_occurred) return '';
      const cx = xAt(idx);
      const bx = (cx - bandW / 2).toFixed(1);
      const triPts = `${cx.toFixed(1)},${(padT + 1).toFixed(1)} ${(cx - 4.5).toFixed(1)},${(padT - 8).toFixed(1)} ${(cx + 4.5).toFixed(1)},${(padT - 8).toFixed(1)}`;
      return `
        <rect x="${bx}" y="${padT}" width="${bandW.toFixed(1)}" height="${plotH}" fill="url(#resilienceEpisodeHatch)" class="resilience-chart-episode-band" />
        <polygon points="${triPts}" class="resilience-chart-episode-marker" />
      `;
    }).join('');

    // Solid line + circle markers for Pressure Score (clean breaks on null)
    const pressureSegments = [];
    let currentPath = [];
    const pressureCircles = [];
    series.forEach((r, idx) => {
      if (r.pressure_score === null || r.pressure_score === undefined) {
        if (currentPath.length > 0) {
          pressureSegments.push(currentPath);
          currentPath = [];
        }
        return;
      }
      const x = xAt(idx);
      const y = yPressure(r.pressure_score);
      currentPath.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      const tone = _getBand(r.pressure_score).key;
      pressureCircles.push(
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" class="resilience-chart-point tone-${tone}"><title>${_esc(r.date)}: ${r.pressure_score}/30 (${_esc(r.band_label)})</title></circle>`
      );
    });
    if (currentPath.length > 0) pressureSegments.push(currentPath);
    const pressurePathD = pressureSegments
      .map((seg) => seg.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt}`).join(' '))
      .join(' ');

    // Dashed line + diamond markers for Garmin HRV / Avg Stress (clean breaks on null)
    const garminSegments = [];
    let curGPath = [];
    const garminDiamonds = [];
    series.forEach((r, idx) => {
      const val = r[garminKey];
      if (val === null || val === undefined || !Number.isFinite(Number(val))) {
        if (curGPath.length > 0) {
          garminSegments.push(curGPath);
          curGPath = [];
        }
        return;
      }
      const x = xAt(idx);
      const y = yGarmin(val);
      curGPath.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      const pts = `${x.toFixed(1)},${(y - 4).toFixed(1)} ${(x + 4).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${(y + 4).toFixed(1)} ${(x - 4).toFixed(1)},${y.toFixed(1)}`;
      garminDiamonds.push(
        `<polygon points="${pts}" class="resilience-chart-garmin-marker mode-${garminKey}"><title>${_esc(r.date)}: ${Number(val).toFixed(1)}</title></polygon>`
      );
    });
    if (curGPath.length > 0) garminSegments.push(curGPath);
    const garminPathD = garminSegments
      .map((seg) => seg.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt}`).join(' '))
      .join(' ');

    // X-axis sparse labels (start, mid, end)
    const labelIdxs = Array.from(new Set([0, Math.floor((n - 1) / 2), n - 1]));
    const xLabelsSvg = labelIdxs.map((idx) => {
      const r = series[idx];
      if (!r) return '';
      const anchor = idx === 0 ? 'start' : (idx === n - 1 ? 'end' : 'middle');
      return `<text x="${xAt(idx).toFixed(1)}" y="${height - 10}" text-anchor="${anchor}" class="resilience-chart-axis-text">${_esc(String(r.date || '').slice(5))}</text>`;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" class="resilience-chart-svg" role="img" aria-label="Resilience Pressure Score and Garmin Biometric Dual-Axis Chart">
        <defs>
          <pattern id="resilienceEpisodeHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" class="resilience-chart-episode-bg" />
            <line x1="0" y1="0" x2="0" y2="6" stroke-width="2" class="resilience-chart-episode-stripe" />
          </pattern>
        </defs>
        ${episodeBandsSvg}
        ${gridSvg}
        ${rAxisSvg}
        ${garminPathD ? `<path d="${garminPathD}" fill="none" stroke-dasharray="5 4" stroke-width="2" class="resilience-chart-garmin-line mode-${garminKey}" />` : ''}
        ${pressurePathD ? `<path d="${pressurePathD}" fill="none" stroke-width="2.4" class="resilience-chart-pressure-line" />` : ''}
        ${garminDiamonds.join('')}
        ${pressureCircles.join('')}
        ${xLabelsSvg}
      </svg>
    `;
  }

  function _fmtMetricVal(v, suffix = '') {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
    return `${Number(v).toFixed(1)}${suffix}`;
  }

  function _fmtDelta(v, suffix = '') {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
    const n = Number(v);
    return n > 0 ? `+${n.toFixed(1)}${suffix}` : `${n.toFixed(1)}${suffix}`;
  }

  function renderClinicalSummaryView() {
    const container = document.getElementById('clinicalSummaryContainer');
    if (!container) return;

    const rangeBtns = [14, 30, 60].map((d) => {
      const active = d === _clinicalDays;
      return `<button type="button" class="resilience-range-btn ${active ? 'is-active' : ''}" aria-pressed="${active ? 'true' : 'false'}" onclick="setClinicalSummaryDays(${d})">${d}d</button>`;
    }).join('');

    const headerHtml = `
      <div class="resilience-clinical-header">
        <div class="resilience-clinical-title-row">
          <button type="button" class="resilience-btn-secondary resilience-no-print" onclick="closeClinicalSummary()">← Back</button>
          <div>
            <h2 class="resilience-clinical-title">Clinical Summary</h2>
            <p class="resilience-clinical-sub">Non-diagnostic resilience &amp; Garmin biometric correlation report</p>
          </div>
        </div>
        <div class="resilience-range-group resilience-no-print" role="group" aria-label="Date range">
          ${rangeBtns}
        </div>
      </div>
    `;

    if (_clinicalLoading) {
      container.innerHTML = `${headerHtml}<div class="resilience-card">Loading clinical summary...</div>`;
      return;
    }

    if (_clinicalError) {
      container.innerHTML = `${headerHtml}<div class="resilience-card">${_esc(_clinicalError)}</div>`;
      return;
    }

    const summary = _clinicalSummaryData;
    if (!summary) {
      container.innerHTML = `${headerHtml}<div class="resilience-card">No resilience summary loaded yet.</div>`;
      return;
    }

    const pre = summary.pre_episode_analysis || {};
    let preCardBody = '';
    if (pre.status === 'no_episodes') {
      preCardBody = '<p class="resilience-empty-copy">No episode days logged in this period. Baseline check-ins remain available for review.</p>';
    } else if (pre.status === 'insufficient_data') {
      preCardBody = `<p class="resilience-empty-copy">Insufficient check-ins for 72h comparison yet (need at least 2 pre-episode days [currently ${pre.pre_episode_days_count || 0}] and 3 baseline days [currently ${pre.baseline_days_count || 0}]).</p>`;
    } else {
      const preAvg = pre.pre_episode_avg || {};
      const baseAvg = pre.baseline_avg || {};
      const deltas = pre.deltas || {};
      const rows = [
        { label: 'Composite Pressure (6–30)', key: 'pressure_score', unit: '' },
        ..._metricsCatalog().map((m) => ({ label: m.label, key: m.key, unit: '/5' })),
        { label: 'Garmin Overnight HRV', key: 'hrv_overnight', unit: ' ms' },
        { label: 'Garmin Avg Stress', key: 'avg_stress', unit: '' }
      ];
      preCardBody = `
        <div class="resilience-table-wrap">
          <table class="resilience-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>72h Pre-Episode (n=${pre.pre_episode_days_count || 0})</th>
                <th>Baseline (n=${pre.baseline_days_count || 0})</th>
                <th>Delta</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td>${_esc(r.label)}</td>
                  <td>${_esc(_fmtMetricVal(preAvg[r.key], r.unit))}</td>
                  <td>${_esc(_fmtMetricVal(baseAvg[r.key], r.unit))}</td>
                  <td>${_esc(_fmtDelta(deltas[r.key], r.unit))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    const drivers = Array.isArray(summary.top_strain_drivers) ? summary.top_strain_drivers : [];
    const deloadStats = summary.deload_stats || {};
    const epLog = Array.isArray(summary.episode_log) ? summary.episode_log : [];

    const metricToggleHtml = `
      <div class="resilience-chart-controls resilience-no-print" role="group" aria-label="Garmin overlay metric">
        <button type="button" class="resilience-range-btn ${_clinicalMetricMode === 'hrv_overnight' ? 'is-active' : ''}" onclick="setClinicalChartMetric('hrv_overnight')">HRV (ms)</button>
        <button type="button" class="resilience-range-btn ${_clinicalMetricMode === 'avg_stress' ? 'is-active' : ''}" onclick="setClinicalChartMetric('avg_stress')">Avg Stress</button>
      </div>
    `;

    const garminLegendText = _clinicalMetricMode === 'avg_stress'
      ? 'Garmin Avg Stress (dashed + diamond)'
      : 'Garmin Overnight HRV (dashed + diamond)';

    container.innerHTML = `
      ${headerHtml}

      <div class="resilience-card">
        <div class="resilience-section-head">
          <div>
            <h3 class="resilience-section-title">Pressure &amp; Biometric Timeline (${_esc(summary.from_date)} to ${_esc(summary.to_date)})</h3>
            <p class="resilience-section-sub">Skipped days appear as clean breaks.</p>
          </div>
          ${metricToggleHtml}
        </div>
        ${buildClinicalSummaryChartSvg(summary, _clinicalMetricMode)}
        <div class="resilience-chart-legend" aria-label="Chart legend">
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-solid"></span> Pressure Score (solid + circle)</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-dashed mode-${_esc(_clinicalMetricMode)}"></span> ${_esc(garminLegendText)}</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-hatched"></span> Episode Day (hatched + triangle)</span>
        </div>
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">72-Hour Pre-Episode Pattern</h3>
        ${preCardBody}
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">Top Strain Drivers &amp; Deload Overrides</h3>
        <div class="resilience-drivers-list">
          ${drivers.map((d) => `
            <div class="resilience-driver-row">
              <span class="resilience-driver-name">${_esc(d.label)}</span>
              <span class="resilience-driver-count">${Number(d.high_days_count || 0)} high-strain day(s) (4–5)</span>
            </div>
          `).join('')}
        </div>
        <div class="resilience-deload-summary">
          <span>Deloads suggested: <strong>${Number(deloadStats.suggested_count || 0)}</strong></span>
          <span>Trained as planned: <strong>${Number(deloadStats.overridden_count || 0)}</strong></span>
        </div>
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">Episode Log (${epLog.length})</h3>
        ${epLog.length === 0
          ? '<p class="resilience-empty-copy">No episodes recorded in this range.</p>'
          : `<ul class="resilience-episode-log-list">${epLog.map((ep) => {
              const scoreTxt = ep.pressure_score !== null && ep.pressure_score !== undefined
                ? `${ep.pressure_score}/30 (${ep.band_label})`
                : 'No check-in';
              const noteTxt = ep.short_note || ep.episode_notes || '';
              return `
                <li class="resilience-episode-log-item">
                  <div class="resilience-episode-log-head">
                    <strong>${_esc(ep.date)}</strong>
                    <span>${_esc(scoreTxt)}</span>
                  </div>
                  ${noteTxt ? `<div class="resilience-episode-log-note">${_esc(noteTxt)}</div>` : ''}
                </li>
              `;
            }).join('')}</ul>`
        }
      </div>

      <div class="resilience-export-bar resilience-no-print">
        <button type="button" class="resilience-btn-primary" onclick="downloadClinicalExport('pdf')">Export PDF (For Therapist)</button>
        <button type="button" class="resilience-btn-secondary" onclick="downloadClinicalExport('csv')">Export CSV</button>
        <button type="button" class="resilience-btn-secondary" onclick="window.print()">Print</button>
      </div>
    `;
  }

  async function loadClinicalSummary(days = _clinicalDays) {
    _clinicalDays = [14, 30, 60].includes(Number(days)) ? Number(days) : 30;
    _clinicalLoading = true;
    _clinicalError = '';
    renderClinicalSummaryView();

    const tz = getBrowserTimeZone();
    try {
      const res = await _apiFetch(
        `/api/v1/resilience/clinical-summary?days=${_clinicalDays}&tz=${encodeURIComponent(tz)}`,
        { method: 'GET', timeoutMs: 10000 }
      );
      if (res && res.ok) {
        _clinicalSummaryData = await res.json();
      } else {
        _clinicalError = 'Could not load clinical summary.';
      }
    } catch (e) {
      _clinicalError = 'Offline — unable to load clinical summary.';
    } finally {
      _clinicalLoading = false;
      renderClinicalSummaryView();
    }
  }

  function setClinicalSummaryDays(days) {
    loadClinicalSummary(days);
  }

  function setClinicalChartMetric(mode) {
    _clinicalMetricMode = mode === 'avg_stress' ? 'avg_stress' : 'hrv_overnight';
    renderClinicalSummaryView();
  }

  function openClinicalSummary(days = _clinicalDays, pushHistory = true) {
    if (typeof switchTab === 'function') {
      switchTab('clinical-summary');
    } else {
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      const panel = document.getElementById('tab-clinical-summary');
      if (panel) panel.classList.add('active');
    }
    if (pushHistory && typeof history !== 'undefined' && typeof history.pushState === 'function' && typeof window !== 'undefined' && window.location && window.location.pathname !== '/clinical-summary') {
      try { history.pushState({ view: 'clinical-summary' }, '', '/clinical-summary'); } catch (e) {}
    }
    return loadClinicalSummary(days);
  }

  function closeClinicalSummary() {
    if (typeof history !== 'undefined' && typeof history.replaceState === 'function' && typeof window !== 'undefined' && window.location && window.location.pathname === '/clinical-summary') {
      try { history.replaceState({}, '', '/'); } catch (e) {}
    }
    if (typeof switchTab === 'function') switchTab('today');
  }

  async function downloadClinicalExport(format) {
    const fmt = format === 'csv' ? 'csv' : 'pdf';
    const tz = getBrowserTimeZone();
    const url = `/api/v1/resilience/clinical-summary/export?days=${_clinicalDays}&format=${fmt}&tz=${encodeURIComponent(tz)}`;
    try {
      const res = await _apiFetch(url, { method: 'GET', timeoutMs: 15000 });
      if (!res || !res.ok) {
        if (typeof showToast === 'function') showToast(`Export ${fmt.toUpperCase()} failed`);
        return;
      }
      const blob = await res.blob();
      const todayIso = getLocalClockParts(new Date(), tz).dateStr;
      const filename = `pulse-clinical-summary-${todayIso}.${fmt}`;
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    } catch (e) {
      if (typeof showToast === 'function') showToast('Offline — export unavailable');
    }
  }

  function isTodayResilienceLogged() {
    _ensureSelectedDateInitialized();
    const targetDate = _smartDateInfo.isLateNight ? _smartDateInfo.yesterdayDate : _smartDateInfo.todayDate;
    return Boolean(_cachedCheckinsByDate[targetDate]);
  }

  let _highlightTimer = null;
  function focusResilienceCheckinCard() {
    _ensureSelectedDateInitialized();
    if (typeof switchTab === 'function') {
      try { switchTab('today'); } catch (e) {}
    }
    if (typeof switchTodayView === 'function') {
      try { switchTodayView('action'); } catch (e) {}
    }
    const targetDate = _smartDateInfo.isLateNight ? _smartDateInfo.yesterdayDate : _smartDateInfo.todayDate;
    selectResilienceCheckinDate(targetDate, false);
    if (typeof document === 'undefined') return;
    const slot = document.getElementById('resilienceCheckinSlot');
    if (!slot) return;
    if (typeof slot.scrollIntoView === 'function') {
      try { slot.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }
    const card = (typeof slot.querySelector === 'function' ? slot.querySelector('.resilience-card') : null) || slot;
    if (card && card.classList) {
      card.classList.add('resilience-card-highlight');
      if (_highlightTimer) clearTimeout(_highlightTimer);
      _highlightTimer = setTimeout(() => {
        if (card && card.classList) card.classList.remove('resilience-card-highlight');
        _highlightTimer = null;
      }, 2600);
    }
  }

  function _initResilienceModule() {
    _ensureSelectedDateInitialized();
    renderResilienceCheckinCard();
    flushResilienceQueue(true);
    loadRecentResilienceCheckins();
    refreshWorkoutDeloadBanner();

    if (typeof window !== 'undefined' && window.location && window.location.pathname === '/clinical-summary') {
      openClinicalSummary(_clinicalDays, false);
    }
  }

  if (typeof window !== 'undefined') {
    window.getBrowserTimeZone = getBrowserTimeZone;
    window.getSmartDefaultCheckinDate = getSmartDefaultCheckinDate;
    window.selectResilienceCheckinDate = selectResilienceCheckinDate;
    window.setResilienceMetric = setResilienceMetric;
    window.setResilienceEpisodeToggle = setResilienceEpisodeToggle;
    window.updateResilienceShortNote = updateResilienceShortNote;
    window.saveResilienceCheckin = saveResilienceCheckin;
    window.renderResilienceCheckinCard = renderResilienceCheckinCard;
    window.openQuickEpisodeSheet = openQuickEpisodeSheet;
    window.dismissQuickEpisodeSheet = dismissQuickEpisodeSheet;
    window.submitQuickEpisodeSheet = submitQuickEpisodeSheet;
    window.flushResilienceQueue = flushResilienceQueue;
    window.enqueueResilienceCheckin = enqueueResilienceCheckin;
    window.getQueuedResilienceCheckins = getQueuedResilienceCheckins;
    window.refreshWorkoutDeloadBanner = refreshWorkoutDeloadBanner;
    window.renderWorkoutDeloadBanner = renderWorkoutDeloadBanner;
    window.useResilienceDeload = useResilienceDeload;
    window.overrideResilienceDeload = overrideResilienceDeload;
    window.openClinicalSummary = openClinicalSummary;
    window.closeClinicalSummary = closeClinicalSummary;
    window.setClinicalSummaryDays = setClinicalSummaryDays;
    window.setClinicalChartMetric = setClinicalChartMetric;
    window.downloadClinicalExport = downloadClinicalExport;
    window.buildClinicalSummaryChartSvg = buildClinicalSummaryChartSvg;
    window.renderClinicalSummaryView = renderClinicalSummaryView;
    window.isTodayResilienceLogged = isTodayResilienceLogged;
    window.focusResilienceCheckinCard = focusResilienceCheckinCard;
    window._getResilienceDebugState = () => ({
      selectedDate: _selectedDate,
      draftMetrics: { ..._draftMetrics },
      draftNote: _draftNote,
      draftEpisodeToggle: _draftEpisodeToggle,
      cachedCheckinsByDate: { ..._cachedCheckinsByDate },
      deloadStatus: _deloadStatus,
      deloadAppliedToday: _deloadAppliedToday,
      clinicalSummaryData: _clinicalSummaryData
    });

    window.addEventListener('online', () => {
      flushResilienceQueue(true);
    });
    window.addEventListener('popstate', () => {
      if (window.location && window.location.pathname === '/clinical-summary') {
        openClinicalSummary(_clinicalDays, false);
      }
    });

    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _initResilienceModule);
      } else {
        _initResilienceModule();
      }
    }
  }
})();
