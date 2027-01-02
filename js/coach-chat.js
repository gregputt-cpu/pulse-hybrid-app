// ==================== IN-APP PERFORMANCE COACH CHAT (PHASE 1 + 2) ====================
(function () {
  let _coachMessages = [];
  let _coachAiConfigured = false;
  let _coachModelId = null;
  let _coachLoadedOnce = false;
  let _coachSending = false;
  let _coachPendingImage = null; // { base64, mime, previewUrl, name }
  let _coachVoiceRec = null;
  let _coachVoiceActive = false;
  let _coachUiMounted = false;

  const _QUICK_PROMPTS = [
    { label: "Assess today's workout", text: "Give me an assessment of today's workout based on the exercises and heart rate data." },
    { label: "Train or rest today?", text: "Should I train hard, go easy, or rest today based on my live vitals and autonomic status?" },
    { label: "Review my macros", text: "How are my calories and macros looking today, and what should I eat next?" },
    { label: "Missing resilience days?", text: "Which days are missing from my Resilience Gauge in the last week?" }
  ];

  function _escCoach(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function _formatCoachText(rawText) {
    const escaped = _escCoach(String(rawText ?? ''));
    const withBold = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    const lines = withBold.split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*-\s+/.test(line)) {
        out.push(`<div class="coach-msg-bullet">• ${line.replace(/^\s*-\s+/, '')}</div>`);
      } else if (line.trim() === '') {
        out.push('<div class="coach-msg-gap"></div>');
      } else {
        out.push(`<div>${line}</div>`);
      }
    }
    return out.join('');
  }

  function _apiFetch(url, opts) {
    if (typeof authFetch === 'function') return authFetch(url, opts);
    return fetch(url, opts);
  }

  function _coachToast(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function _isSpeechSupported() {
    if (typeof window === 'undefined') return false;
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    return Boolean(Rec && window.isSecureContext !== false);
  }

  function _renderCoachShell() {
    const slot = typeof document !== 'undefined' ? document.getElementById('todayCoachChatSlot') : null;
    if (!slot) return;
    if (_coachUiMounted && document.getElementById('coachChatMessages')) {
      _renderCoachStatusBadge();
      return;
    }

    const chipsHtml = _QUICK_PROMPTS.map((q, idx) =>
      `<button type="button" class="coach-quick-chip" onclick="sendCoachQuickPrompt(${idx})">${_escCoach(q.label)}</button>`
    ).join('');

    slot.innerHTML = `
      <div class="card coach-chat-card" id="coachChatCard">
        <div class="coach-chat-header">
          <div class="coach-chat-title-wrap">
            <span class="coach-chat-dot"></span>
            <div>
              <div class="coach-chat-title">PULSE Performance Coach</div>
              <div class="coach-chat-sub">Live Garmin, Fuel, Resilience &amp; Autonomic context</div>
            </div>
          </div>
          <div class="coach-chat-header-actions">
            <span id="coachChatStatusPill" class="coach-status-pill">Checking…</span>
            <button type="button" class="coach-clear-btn" onclick="clearCoachChatHistory()" title="Clear chat history">Clear</button>
          </div>
        </div>

        <div class="coach-quick-chips" id="coachQuickChips">${chipsHtml}</div>

        <div class="coach-chat-thread" id="coachChatMessages" aria-live="polite"></div>

        <div id="coachPhotoPreviewBar" class="coach-photo-preview" style="display:none;"></div>

        <div class="coach-composer">
          <input type="file" id="coachChatPhotoInput" accept="image/*" style="display:none;" onchange="handleCoachChatPhotoSelect(event)">
          <button type="button" class="coach-tool-btn" id="btnCoachChatPhoto" onclick="document.getElementById('coachChatPhotoInput')?.click()" title="Attach photo (e.g. food label)" aria-label="Attach photo">📷</button>
          <button type="button" class="coach-tool-btn" id="btnCoachChatVoice" onclick="toggleCoachChatVoice()" title="Voice dictation" aria-label="Voice dictation">🎤</button>
          <textarea id="coachChatInput" class="coach-chat-input" rows="1" maxlength="3000" placeholder="Ask about your workout, HR trace, macros, elbow…"></textarea>
          <button type="button" class="coach-send-btn" id="btnCoachChatSend" onclick="sendCoachChatMessage()">Send</button>
        </div>
      </div>
    `;

    const inputEl = document.getElementById('coachChatInput');
    if (inputEl && !inputEl._coachBound) {
      inputEl._coachBound = true;
      inputEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
          ev.preventDefault();
          sendCoachChatMessage();
        }
      });
      inputEl.addEventListener('input', () => {
        inputEl.style.height = 'auto';
        inputEl.style.height = `${Math.min(110, Math.max(38, inputEl.scrollHeight || 38))}px`;
      });
    }

    const micBtn = document.getElementById('btnCoachChatVoice');
    if (micBtn && !_isSpeechSupported()) {
      micBtn.disabled = true;
      micBtn.setAttribute('aria-disabled', 'true');
      micBtn.title = 'Voice dictation unavailable on this browser';
    }

    _coachUiMounted = true;
    _renderCoachStatusBadge();
    _renderCoachMessages();
  }

  function _renderCoachStatusBadge() {
    const pill = typeof document !== 'undefined' ? document.getElementById('coachChatStatusPill') : null;
    if (!pill) return;
    if (_coachAiConfigured) {
      pill.textContent = 'AI Ready';
      pill.className = 'coach-status-pill is-ready';
      pill.title = _coachModelId ? `Connected (${_coachModelId})` : 'Gemini AI ready';
    } else {
      pill.textContent = 'Add GEMINI_API_KEY';
      pill.className = 'coach-status-pill is-pending';
      pill.title = 'Set GEMINI_API_KEY in Railway Variables to enable live AI replies & photo analysis';
    }
  }

  function _renderActionCard(msg, action) {
    const appliedMap = (msg && msg.applied_actions && typeof msg.applied_actions === 'object') ? msg.applied_actions : {};
    const appliedInfo = appliedMap[action.id] || null;
    const isApplied = Boolean(appliedInfo);
    const titleHtml = _escCoach(action.title || action.action_type || 'Apply Change');
    const summaryHtml = _escCoach(action.summary || '');
    const msgIdAttr = _escCoach(msg.id);
    const actIdAttr = _escCoach(action.id);

    if (isApplied) {
      const appliedSummary = appliedInfo.summary ? ` — ${_escCoach(appliedInfo.summary)}` : '';
      return `
        <div class="coach-action-card is-applied">
          <div class="coach-action-info">
            <div class="coach-action-title">${titleHtml}</div>
            <div class="coach-action-summary">✓ Applied${appliedSummary}</div>
          </div>
          <span class="coach-action-badge">✓ Applied</span>
        </div>
      `;
    }

    return `
      <div class="coach-action-card">
        <div class="coach-action-info">
          <div class="coach-action-title">${titleHtml}</div>
          <div class="coach-action-summary">${summaryHtml}</div>
        </div>
        <button type="button" class="coach-action-apply-btn" data-msg-id="${msgIdAttr}" data-act-id="${actIdAttr}" onclick="applyCoachChatAction('${msgIdAttr}', '${actIdAttr}')">Apply</button>
      </div>
    `;
  }

  function _renderCoachMessages() {
    const thread = typeof document !== 'undefined' ? document.getElementById('coachChatMessages') : null;
    if (!thread) return;

    if (!_coachMessages.length && !_coachSending) {
      thread.innerHTML = `
        <div class="coach-empty-state">
          Ask about today's workout, HR recovery, fasting, elbow irritation, broken MyNetDiary labels, or missing Resilience Gauge days. Attach a photo or use the mic anytime.
        </div>
      `;
      return;
    }

    const parts = _coachMessages.map((msg) => {
      const isUser = msg.role === 'user';
      const cls = isUser ? 'coach-msg coach-msg-user' : 'coach-msg coach-msg-assistant';
      const photoBadge = msg.has_image
        ? `<div class="coach-msg-photo-badge">📷 Photo attached${msg.image_mime ? ` (${_escCoach(msg.image_mime.replace('image/', '').toUpperCase())})` : ''}</div>`
        : '';
      const actions = (!isUser && Array.isArray(msg.proposed_actions) && msg.proposed_actions.length)
        ? `<div class="coach-action-list">${msg.proposed_actions.map((a) => _renderActionCard(msg, a)).join('')}</div>`
        : '';
      const timeStr = msg.created_at ? String(msg.created_at).slice(11, 16) : '';
      const metaLabel = isUser
        ? (timeStr ? `You • ${timeStr}` : 'You')
        : (msg.engine === 'ai' ? `Coach AI${timeStr ? ` • ${timeStr}` : ''}` : `Live Snapshot${timeStr ? ` • ${timeStr}` : ''}`);
      return `
        <div class="${cls}">
          <div class="coach-msg-meta">${_escCoach(metaLabel)}</div>
          ${photoBadge}
          <div class="coach-msg-body">${_formatCoachText(msg.content)}</div>
          ${actions}
        </div>
      `;
    });

    if (_coachSending) {
      parts.push(`
        <div class="coach-msg coach-msg-assistant coach-msg-typing">
          <div class="coach-msg-meta">Coach</div>
          <div class="coach-msg-body">Analyzing live telemetry…</div>
        </div>
      `);
    }

    thread.innerHTML = parts.join('');
    try { thread.scrollTop = thread.scrollHeight; } catch (e) {}
  }

  function _renderPhotoPreview() {
    const bar = typeof document !== 'undefined' ? document.getElementById('coachPhotoPreviewBar') : null;
    if (!bar) return;
    if (!_coachPendingImage) {
      bar.style.display = 'none';
      bar.innerHTML = '';
      return;
    }
    const label = _escCoach(_coachPendingImage.name || 'Attached photo');
    const thumb = _coachPendingImage.previewUrl
      ? `<img src="${_coachPendingImage.previewUrl}" alt="Preview" class="coach-photo-thumb">`
      : '<span>📷</span>';
    bar.style.display = 'flex';
    bar.innerHTML = `
      ${thumb}
      <span class="coach-photo-name">${label}</span>
      <button type="button" class="coach-photo-remove" onclick="clearCoachChatPhoto()" aria-label="Remove photo">✕</button>
    `;
  }

  function clearCoachChatPhoto() {
    _coachPendingImage = null;
    const input = typeof document !== 'undefined' ? document.getElementById('coachChatPhotoInput') : null;
    if (input) input.value = '';
    _renderPhotoPreview();
  }

  function handleCoachChatPhotoSelect(event) {
    const file = event && event.target && event.target.files ? event.target.files[0] : null;
    if (!file) return;
    if (!/^image\//i.test(String(file.type || ''))) {
      _coachToast('Please select an image file (JPEG, PNG, or WebP).');
      clearCoachChatPhoto();
      return;
    }

    const reader = new FileReader();
    reader.onload = function () {
      const dataUrl = String(reader.result || '');
      if (typeof Image === 'undefined' || typeof document === 'undefined' || !document.createElement) {
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        _coachPendingImage = {
          base64: b64,
          mime: file.type || 'image/jpeg',
          previewUrl: dataUrl,
          name: file.name || 'photo.jpg'
        };
        _renderPhotoPreview();
        return;
      }

      const img = new Image();
      img.onload = function () {
        try {
          const maxDim = 1280;
          let w = img.naturalWidth || img.width || 800;
          let h = img.naturalHeight || img.height || 800;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const jpegUrl = canvas.toDataURL('image/jpeg', 0.82);
          _coachPendingImage = {
            base64: jpegUrl.split(',')[1],
            mime: 'image/jpeg',
            previewUrl: jpegUrl,
            name: file.name || 'photo.jpg'
          };
        } catch (err) {
          const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          _coachPendingImage = {
            base64: b64,
            mime: file.type || 'image/jpeg',
            previewUrl: dataUrl,
            name: file.name || 'photo.jpg'
          };
        }
        _renderPhotoPreview();
      };
      img.onerror = function () {
        _coachToast('Could not read that image.');
        clearCoachChatPhoto();
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function _stopCoachVoice() {
    _coachVoiceActive = false;
    if (_coachVoiceRec) {
      try { _coachVoiceRec.stop(); } catch (e) {}
      _coachVoiceRec = null;
    }
    const btn = typeof document !== 'undefined' ? document.getElementById('btnCoachChatVoice') : null;
    if (btn) {
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  function toggleCoachChatVoice() {
    if (_coachVoiceActive) {
      _stopCoachVoice();
      return;
    }
    if (!_isSpeechSupported()) {
      _coachToast('Voice dictation is not supported on this browser.');
      return;
    }
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new Rec();
    rec.lang = 'en-GB';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    _coachVoiceRec = rec;
    _coachVoiceActive = true;
    const btn = document.getElementById('btnCoachChatVoice');
    if (btn) {
      btn.classList.add('is-listening');
      btn.setAttribute('aria-pressed', 'true');
    }
    rec.onresult = (ev) => {
      const transcript = ev && ev.results && ev.results[0] && ev.results[0][0]
        ? String(ev.results[0][0].transcript || '').trim()
        : '';
      const inputEl = document.getElementById('coachChatInput');
      if (inputEl && transcript) {
        inputEl.value = inputEl.value ? `${inputEl.value.trim()} ${transcript}` : transcript;
        inputEl.dispatchEvent(new Event('input'));
      }
    };
    rec.onerror = () => { _stopCoachVoice(); };
    rec.onend = () => { _stopCoachVoice(); };
    try {
      rec.start();
    } catch (e) {
      _stopCoachVoice();
    }
  }

  async function loadCoachChatHistory(force = false) {
    if (_coachLoadedOnce && !force) return _coachMessages;
    try {
      const resp = await _apiFetch('/api/coach/chat/history?limit=40', { method: 'GET' });
      if (!resp || !resp.ok) return _coachMessages;
      const data = await resp.json();
      _coachAiConfigured = Boolean(data.ai_configured);
      _coachModelId = data.model_id || null;
      _coachMessages = Array.isArray(data.messages) ? data.messages : [];
      _coachLoadedOnce = true;
      _renderCoachStatusBadge();
      _renderCoachMessages();
    } catch (e) {}
    return _coachMessages;
  }

  async function sendCoachChatMessage(explicitText = null) {
    if (_coachSending) return null;
    _stopCoachVoice();
    const inputEl = typeof document !== 'undefined' ? document.getElementById('coachChatInput') : null;
    const rawText = explicitText !== null ? String(explicitText) : String(inputEl ? inputEl.value : '');
    const message = rawText.trim();
    if (!message) {
      _coachToast('Type or dictate a message first.');
      return null;
    }

    const pendingImg = _coachPendingImage;
    const payload = { message };
    if (pendingImg && pendingImg.base64 && pendingImg.mime) {
      payload.image_base64 = pendingImg.base64;
      payload.image_mime = pendingImg.mime;
    }

    const tempId = `temp_u_${Date.now()}`;
    _coachMessages.push({
      id: tempId,
      created_at: new Date().toISOString(),
      role: 'user',
      content: message,
      has_image: Boolean(pendingImg),
      image_mime: pendingImg ? pendingImg.mime : null,
      proposed_actions: [],
      applied_actions: {}
    });
    _coachSending = true;
    if (inputEl && explicitText === null) {
      inputEl.value = '';
      inputEl.style.height = '38px';
    }
    clearCoachChatPhoto();

    const sendBtn = typeof document !== 'undefined' ? document.getElementById('btnCoachChatSend') : null;
    if (sendBtn) sendBtn.disabled = true;
    _renderCoachMessages();

    try {
      const resp = await _apiFetch('/api/coach/chat/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        timeoutMs: 45000
      });
      const data = resp ? await resp.json().catch(() => ({})) : {};
      if (!resp || !resp.ok) {
        _coachMessages = _coachMessages.filter((m) => m.id !== tempId);
        _coachToast(data.detail || 'Could not reach Coach Chat.');
        return null;
      }
      _coachAiConfigured = Boolean(data.ai_configured);
      _coachModelId = data.model_id || null;
      _coachMessages = _coachMessages.filter((m) => m.id !== tempId);
      if (data.user_message) _coachMessages.push(data.user_message);
      if (data.assistant_message) _coachMessages.push(data.assistant_message);
      _coachLoadedOnce = true;
      _renderCoachStatusBadge();
      return data;
    } catch (err) {
      _coachMessages = _coachMessages.filter((m) => m.id !== tempId);
      _coachToast('Network error sending Coach message.');
      return null;
    } finally {
      _coachSending = false;
      if (sendBtn) sendBtn.disabled = false;
      _renderCoachMessages();
    }
  }

  function sendCoachQuickPrompt(idx) {
    const item = _QUICK_PROMPTS[Number(idx)];
    if (!item) return null;
    return sendCoachChatMessage(item.text);
  }

  async function applyCoachChatAction(messageId, actionId) {
    if (!messageId || !actionId) return null;
    const escAttr = (v) => (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&');
    const btnSelector = `.coach-action-apply-btn[data-msg-id="${escAttr(messageId)}"][data-act-id="${escAttr(actionId)}"]`;
    const btn = typeof document !== 'undefined' && document.querySelector ? document.querySelector(btnSelector) : null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Applying…';
    }

    try {
      const resp = await _apiFetch('/api/coach/chat/apply-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message_id: messageId, action_id: actionId })
      });
      const data = resp ? await resp.json().catch(() => ({})) : {};
      if (!resp || !resp.ok) {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Apply';
        }
        _coachToast(data.detail || 'Could not apply action.');
        return null;
      }

      if (data.message && data.message.id) {
        const idx = _coachMessages.findIndex((m) => m.id === data.message.id);
        if (idx >= 0) _coachMessages[idx] = data.message;
      }
      _renderCoachMessages();

      if (data.state && typeof window !== 'undefined') {
        window.BAKED_LIVE_STATE = data.state;
        try {
          if (typeof applyLiveStateToDom === 'function') applyLiveStateToDom(data.state);
          if (typeof renderMyNetDiaryEngine === 'function') renderMyNetDiaryEngine();
          if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary();
          if (typeof fetchResilienceData === 'function') fetchResilienceData();
        } catch (e) {}
      }

      _coachToast(data.summary ? `✓ ${data.summary}` : '✓ Change applied');
      return data;
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Apply';
      }
      _coachToast('Network error applying action.');
      return null;
    }
  }

  async function clearCoachChatHistory() {
    try {
      const resp = await _apiFetch('/api/coach/chat/clear', { method: 'POST' });
      if (!resp || !resp.ok) {
        _coachToast('Could not clear chat history.');
        return false;
      }
      _coachMessages = [];
      _renderCoachMessages();
      _coachToast('Coach chat cleared.');
      return true;
    } catch (e) {
      _coachToast('Network error clearing chat.');
      return false;
    }
  }

  function initCoachChatUi() {
    _renderCoachShell();
    loadCoachChatHistory(false);
  }

  if (typeof window !== 'undefined') {
    window.initCoachChatUi = initCoachChatUi;
    window.loadCoachChatHistory = loadCoachChatHistory;
    window.sendCoachChatMessage = sendCoachChatMessage;
    window.applyCoachChatAction = applyCoachChatAction;
    window.clearCoachChatHistory = clearCoachChatHistory;
    window.toggleCoachChatVoice = toggleCoachChatVoice;
    window.handleCoachChatPhotoSelect = handleCoachChatPhotoSelect;
    window.clearCoachChatPhoto = clearCoachChatPhoto;
    window.sendCoachQuickPrompt = sendCoachQuickPrompt;
  }
})();
