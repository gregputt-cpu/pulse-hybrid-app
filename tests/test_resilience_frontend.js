'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'index.html');
const STYLES_CSS_PATH = path.join(ROOT_DIR, 'css', 'styles.css');
const TOKENS_CSS_PATH = path.join(ROOT_DIR, 'css', 'theme', 'resilienceTokens.css');
const CONSTANTS_JS_PATH = path.join(ROOT_DIR, 'js', 'resilience-constants.js');
const RESILIENCE_JS_PATH = path.join(ROOT_DIR, 'js', 'resilience.js');
const PY_CONSTANTS_PATH = path.join(ROOT_DIR, 'backend', 'resilience_constants.py');

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const stylesCss = fs.readFileSync(STYLES_CSS_PATH, 'utf8');
const tokensCss = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');
const constantsJsCode = fs.readFileSync(CONSTANTS_JS_PATH, 'utf8');
const resilienceJsCode = fs.readFileSync(RESILIENCE_JS_PATH, 'utf8');
const pyConstantsCode = fs.readFileSync(PY_CONSTANTS_PATH, 'utf8');

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function relLuminance([r, g, b]) {
  const srgb = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relLuminance(hexToRgb(fgHex));
  const l2 = relLuminance(hexToRgb(bgHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

class MockClassList {
  constructor(initial = []) { this._set = new Set(initial); }
  add(...c) { c.forEach((x) => x && this._set.add(String(x))); }
  remove(...c) { c.forEach((x) => this._set.delete(String(x))); }
  contains(c) { return this._set.has(String(c)); }
  toggle(c, force) {
    const s = String(c);
    if (force !== undefined) {
      if (force) this._set.add(s); else this._set.delete(s);
    } else if (this._set.has(s)) this._set.delete(s);
    else this._set.add(s);
    return this._set.has(s);
  }
}

function createMockElement(tagName, id = '') {
  return {
    tagName: String(tagName || 'DIV').toUpperCase(),
    id: id || '',
    innerHTML: '',
    innerText: '',
    textContent: '',
    value: '',
    style: {},
    attributes: {},
    children: [],
    classList: new MockClassList(),
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] ?? null; },
    appendChild(c) { this.children.push(c); return c; },
    remove() {},
    click() {}
  };
}

function createMockLocalStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
}

function makeMockResponse(bodyObj, opts = {}) {
  const status = opts.status !== undefined ? opts.status : 200;
  const textBody = typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj ?? {});
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    async json() { return JSON.parse(textBody); },
    async text() { return textBody; },
    async blob() { return { text: async () => textBody }; }
  };
}

function createHarness(initialPath = '/') {
  const elements = new Map();
  [
    'resilienceCheckinSlot',
    'resilienceDeloadBannerSlot',
    'clinicalSummaryContainer',
    'resilienceQuickEpisodeSheet',
    'tab-today',
    'tab-train',
    'tab-health',
    'tab-clinical-summary',
    'resilienceNoteCounter',
    'resilienceQuickEpTime',
    'resilienceQuickEpDuration',
    'resilienceQuickEpNotes'
  ].forEach((id) => {
    const el = createMockElement('div', id);
    if (id.startsWith('tab-')) el.classList.add('tab-panel');
    elements.set(id, el);
  });

  const localStorageMock = createMockLocalStorage();
  const fetchCalls = [];
  let fetchHandler = async () => makeMockResponse({ checkins: [] }, { status: 200 });
  const archetypeLoads = [];
  const toasts = [];
  const onlineListeners = [];
  let pushedPaths = [];

  const documentMock = {
    body: createMockElement('body', 'body'),
    readyState: 'complete',
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createMockElement('div', id));
      return elements.get(id);
    },
    createElement(tag) { return createMockElement(tag); },
    querySelectorAll(sel) {
      if (sel === '.tab-panel') {
        return Array.from(elements.values()).filter((e) => e.classList.contains('tab-panel'));
      }
      return [];
    },
    addEventListener() {}
  };

  const ctx = {
    console, Math, Date, JSON, Object, Array, Number, String, Boolean, RegExp, Map, Set, Promise, Error, Intl,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    document: documentMock,
    localStorage: localStorageMock,
    navigator: { onLine: true, language: 'en-GB' },
    location: { pathname: initialPath },
    history: {
      pushState: (_s, _t, u) => { pushedPaths.push(u); ctx.location.pathname = u; },
      replaceState: (_s, _t, u) => { pushedPaths.push(u); ctx.location.pathname = u; }
    },
    setTimeout,
    clearTimeout,
    showToast: (m) => toasts.push(m),
    pulseHaptic: () => {},
    loadDailyArchetype: (k) => { archetypeLoads.push(k); ctx.currentArchetypeKey = k; },
    currentArchetypeKey: 'option_a',
    switchTab: (tabKey) => {
      documentMock.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      const target = documentMock.getElementById(`tab-${tabKey}`);
      if (target) target.classList.add('active');
    },
    fetch: async (url, init = {}) => {
      fetchCalls.push({ url: String(url), opts: init });
      return fetchHandler(String(url), init);
    },
    addEventListener: (ev, fn) => {
      if (ev === 'online') onlineListeners.push(fn);
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  vm.runInContext(constantsJsCode, ctx, { filename: 'js/resilience-constants.js' });
  vm.runInContext(resilienceJsCode, ctx, { filename: 'js/resilience.js' });

  return {
    ctx,
    elements,
    localStorage: localStorageMock,
    fetchCalls,
    archetypeLoads,
    toasts,
    pushedPaths,
    triggerOnline: () => onlineListeners.forEach((fn) => fn()),
    setFetchHandler: (fn) => { fetchHandler = fn; },
    clearFetchCalls: () => { fetchCalls.length = 0; }
  };
}

async function runTests() {
  // [1] Zero-Hex CSS Invariant, Token Definitions & WCAG Contrast
  {
    const hexRx = /#[0-9a-fA-F]{3,8}\b/;
    const banner = '/* ==================== DAILY RESILIENCE PRESSURE GAUGE & CLINICAL SUMMARY (ZERO HARDCODED HEX) ==================== */';
    const cssIdx = stylesCss.indexOf(banner);
    assert(cssIdx > 0, 'Expected Resilience CSS section in styles.css');
    const resilienceCss = stylesCss.slice(cssIdx);
    assert.strictEqual(hexRx.test(resilienceCss), false, 'Resilience CSS rules must contain 0 hardcoded hex colors');
    assert.strictEqual(hexRx.test(constantsJsCode), false, 'js/resilience-constants.js must contain 0 hardcoded hex colors');
    assert.strictEqual(hexRx.test(resilienceJsCode), false, 'js/resilience.js must contain 0 hardcoded hex colors');

    // #tab-health link button must keep #tab-health hex-free
    const healthStart = indexHtml.indexOf('<!-- ==================== TAB 3: HEALTH');
    const healthEnd = indexHtml.indexOf('<!-- ==================== TAB 4: FUEL');
    assert.strictEqual(hexRx.test(indexHtml.slice(healthStart, healthEnd)), false, '#tab-health must remain hex-free');

    // Required token declarations
    for (const tok of [
      '--resilience-surface: #14181C',
      '--resilience-card: #1C2228',
      '--resilience-text-primary: #EEF2F6',
      '--resilience-text-on-fill: #14181C',
      '--resilience-pill-idle-bg: #252D35',
      '--resilience-pill-idle-border: #3A4550',
      '--resilience-focus-ring: #8AB4F8',
      '--resilience-steady: #6B9E8A',
      '--resilience-building: #D4A359',
      '--resilience-high-strain: #D9776C',
      '--resilience-steady: #2E6B56',
      '--resilience-building: #8A5A10',
      '--resilience-high-strain: #A63A32'
    ]) {
      assert(tokensCss.includes(tok), `resilienceTokens.css missing ${tok}`);
    }

    // WCAG AA/AAA contrast check for dark text (#14181C) on active pill fills and text on dark surface
    assert(contrastRatio('#14181C', '#6B9E8A') >= 4.5, 'Steady pill dark text must meet >= 4.5:1');
    assert(contrastRatio('#14181C', '#D4A359') >= 4.5, 'Building pill dark text must meet >= 4.5:1');
    assert(contrastRatio('#14181C', '#D9776C') >= 4.5, 'High Strain pill dark text must meet >= 4.5:1');
    assert(contrastRatio('#EEF2F6', '#1C2228') >= 7.0, 'Primary text on card must meet AAA >= 7.0:1');
    assert(contrastRatio('#EEF2F6', '#252D35') >= 7.0, 'Primary text on idle pill must meet AAA >= 7.0:1');

    // 44x44px minimum tap target rule
    assert(resilienceCss.includes('min-width: 44px;') && resilienceCss.includes('min-height: 44px;'), 'Pills must enforce 44x44px minimum tap target');
    console.log('PASS [1] Zero-Hex CSS, Resilience Tokens, 44x44px Targets & WCAG Contrast');
  }

  // [2] Canonical Dictionary Parity Between Python & JS
  {
    const jsConst = require(CONSTANTS_JS_PATH);
    assert.strictEqual(jsConst.RESILIENCE_METRICS.length, 6);
    for (const m of jsConst.RESILIENCE_METRICS) {
      assert(pyConstantsCode.includes(`"${m.key}"`), `Python constants missing key ${m.key}`);
      assert(pyConstantsCode.includes(`"${m.label}"`), `Python constants missing label ${m.label}`);
    }
    assert.strictEqual(jsConst.getResilienceBand(6).label, 'Steady');
    assert.strictEqual(jsConst.getResilienceBand(12).label, 'Steady');
    assert.strictEqual(jsConst.getResilienceBand(13).label, 'Building');
    assert.strictEqual(jsConst.getResilienceBand(19).label, 'Building');
    assert.strictEqual(jsConst.getResilienceBand(20).label, 'High Strain');
    assert.strictEqual(jsConst.getResilienceBand(30).label, 'High Strain');
    console.log('PASS [2] Canonical RESILIENCE_METRICS Parity & Band Classification');
  }

  // [3] Smart Late-Night Default (00:00-03:59 -> Yesterday) & Zero-Streak Policy
  {
    const app = createHarness('/');
    const lateNight = app.ctx.getSmartDefaultCheckinDate(new Date('2026-12-18T02:15:00Z'), 'Europe/London');
    assert.strictEqual(lateNight.isLateNight, true);
    assert.strictEqual(lateNight.defaultDate, '2026-12-17');
    assert.strictEqual(lateNight.todayDate, '2026-12-18');

    const daytime = app.ctx.getSmartDefaultCheckinDate(new Date('2026-12-18T19:30:00Z'), 'Europe/London');
    assert.strictEqual(daytime.isLateNight, false);
    assert.strictEqual(daytime.isMorningCatchup, false);
    assert.strictEqual(daytime.defaultDate, '2026-12-18');

    const morningMissing = app.ctx.getSmartDefaultCheckinDate(new Date('2027-01-01T07:30:00Z'), 'Europe/London', {});
    assert.strictEqual(morningMissing.isMorningCatchup, true);
    assert.strictEqual(morningMissing.defaultDate, '2026-12-31');

    const morningLogged = app.ctx.getSmartDefaultCheckinDate(
      new Date('2027-01-01T07:30:00Z'),
      'Europe/London',
      { '2026-12-31': { checkin_date: '2026-12-31', pressure_score: 6 } }
    );
    assert.strictEqual(morningLogged.isMorningCatchup, false);
    assert.strictEqual(morningLogged.defaultDate, '2027-01-01');

    const afternoonMissing = app.ctx.getSmartDefaultCheckinDate(new Date('2027-01-01T14:00:00Z'), 'Europe/London', {});
    assert.strictEqual(afternoonMissing.isMorningCatchup, false);
    assert.strictEqual(afternoonMissing.defaultDate, '2027-01-01');

    const cardHtml = app.elements.get('resilienceCheckinSlot').innerHTML;
    assert(cardHtml.includes('6 / 30') && cardHtml.includes('Steady'));
    assert.strictEqual(/streak|🔥|completion|missed/i.test(cardHtml), false, 'Zero-Streak policy violated in check-in card');

    // Selecting metrics updates live pressure score & band badge
    app.ctx.setResilienceMetric('broken_sleep', 5);
    app.ctx.setResilienceMetric('deep_fatigue', 5);
    app.ctx.setResilienceMetric('push_through_urge', 5);
    app.ctx.setResilienceMetric('mask_withdrawal', 3);
    const updatedHtml = app.elements.get('resilienceCheckinSlot').innerHTML;
    assert(updatedHtml.includes('20 / 30'));
    assert(updatedHtml.includes('High Strain'));
    console.log('PASS [3] Smart Late-Night Default, Live Score/Band Badge & Zero-Streak Policy');
  }

  // [4] Episode Quick-Log Bottom Sheet, Offline Queue Retry & 409 Conflict Hydration
  {
    const app = createHarness('/');
    app.ctx.selectResilienceCheckinDate('2026-12-18');
    app.ctx.setResilienceMetric('broken_sleep', 4);
    app.ctx.setResilienceEpisodeToggle(true);

    let putCount = 0;
    app.setFetchHandler(async (url, opts) => {
      if (url.includes('/api/v1/resilience/checkins/2026-12-18') && opts.method === 'PUT') {
        putCount++;
        return makeMockResponse({
          id: 'c1',
          checkin_date: '2026-12-18',
          broken_sleep: 4, deep_fatigue: 1, push_through_urge: 1, mask_withdrawal: 1, brain_fog_edge: 1, inner_critic: 1,
          pressure_score: 9, band: 'steady', band_label: 'Steady',
          unlogged_episode_flag: true, linked_episode_count: 0, episode_occurred: true,
          short_note: null, client_updated_at: '2026-12-18T22:00:00Z'
        }, { status: 201 });
      }
      if (url.includes('/quick-log-episode')) {
        return makeMockResponse({
          success: true,
          episode: { id: 'ep_q1' },
          checkin: {
            id: 'c1', checkin_date: '2026-12-18',
            broken_sleep: 4, deep_fatigue: 1, push_through_urge: 1, mask_withdrawal: 1, brain_fog_edge: 1, inner_critic: 1,
            pressure_score: 9, band: 'steady', band_label: 'Steady',
            unlogged_episode_flag: false, linked_episode_count: 1, episode_occurred: true,
            short_note: null, client_updated_at: '2026-12-18T22:00:00Z'
          }
        }, { status: 200 });
      }
      return makeMockResponse({ deload_suggested: false, deload_overridden: false }, { status: 200 });
    });

    await app.ctx.saveResilienceCheckin();
    assert.strictEqual(putCount, 1);
    const sheetEl = app.elements.get('resilienceQuickEpisodeSheet');
    assert(sheetEl.classList.contains('open'), 'Saving Episode=Yes with 0 linked episodes must open quick-log sheet');
    assert(sheetEl.innerHTML.includes('Quick-log episode time &amp; duration?'));

    await app.ctx.submitQuickEpisodeSheet();
    assert.strictEqual(sheetEl.classList.contains('open'), false, 'Submitting quick-log must close sheet');
    assert(app.elements.get('resilienceCheckinSlot').innerHTML.includes('Linked to 1 logged episode'));

    // Offline queue + 409 conflict hydration on reconnect
    app.ctx.navigator.onLine = false;
    app.ctx.setResilienceMetric('inner_critic', 5);
    await app.ctx.saveResilienceCheckin();
    const queued = await app.ctx.getQueuedResilienceCheckins();
    assert.strictEqual(queued.length, 1);

    app.ctx.navigator.onLine = true;
    app.setFetchHandler(async (url, opts) => {
      if (opts && opts.method === 'PUT') {
        return makeMockResponse({
          error: 'stale_write',
          server_record: {
            id: 'c1', checkin_date: '2026-12-18',
            broken_sleep: 2, deep_fatigue: 2, push_through_urge: 2, mask_withdrawal: 2, brain_fog_edge: 2, inner_critic: 2,
            pressure_score: 12, band: 'steady', band_label: 'Steady',
            unlogged_episode_flag: false, linked_episode_count: 1, episode_occurred: true,
            short_note: 'From server', client_updated_at: '2026-12-18T23:59:00Z'
          }
        }, { status: 409 });
      }
      return makeMockResponse({}, { status: 200 });
    });

    await app.ctx.flushResilienceQueue(true);
    const remaining = await app.ctx.getQueuedResilienceCheckins();
    assert.strictEqual(remaining.length, 0, '409 Conflict must discard stale queued item');
    assert(app.elements.get('resilienceCheckinSlot').innerHTML.includes('12 / 30'));
    assert(app.elements.get('resilienceCheckinSlot').innerHTML.includes('From server'));
    console.log('PASS [4] Quick-Log Episode Sheet, Offline Queue & 409 Server Hydration');
  }

  // [5] Passive Workout Deload Banner ("Use Deload" & Silent "Train as Planned")
  {
    const app = createHarness('/');
    app.setFetchHandler(async (url) => {
      if (url.includes('/api/v1/resilience/deload-status')) {
        return makeMockResponse({
          workout_date: '2026-12-18',
          deload_suggested: true,
          deload_overridden: false,
          yesterday_pressure_score: 22
        });
      }
      return makeMockResponse({ success: true, deload_overridden: true });
    });

    await app.ctx.refreshWorkoutDeloadBanner('2026-12-18');
    const slot = app.elements.get('resilienceDeloadBannerSlot');
    assert.strictEqual(slot.style.display, 'block');
    assert(slot.innerHTML.includes('Strain elevated (22/30). Recovery session suggested—your call.'));
    assert(slot.innerHTML.includes('Use Deload'));
    assert(slot.innerHTML.includes('Train as Planned'));

    app.ctx.useResilienceDeload();
    assert(app.archetypeLoads.includes('option_c'), 'Use Deload must swap to recovery/mobility option_c');

    app.clearFetchCalls();
    await app.ctx.overrideResilienceDeload();
    assert.strictEqual(slot.style.display, 'none', 'Train as Planned must hide banner without confirmation modal');
    assert(app.fetchCalls.some((c) => c.url.includes('/api/v1/resilience/deload-override') && c.opts.method === 'POST'));
    assert.strictEqual(app.archetypeLoads[app.archetypeLoads.length - 1], 'option_a', 'Train as Planned must restore prior workout');
    console.log('PASS [5] Passive Workout Deload Banner & Silent Override');
  }

  // [6] Clinical Summary View, Dual-Axis SVG Chart (Clean Gaps + Markers) & XSS Escaping
  {
    const app = createHarness('/');
    app.setFetchHandler(async (url) => {
      if (url.includes('/api/v1/resilience/clinical-summary')) {
        return makeMockResponse({
          days: 30,
          from_date: '2026-11-19',
          to_date: '2026-12-18',
          timezone: 'Europe/London',
          totals: { checkins_count: 5, episode_days_count: 1, high_strain_days_count: 1, deload_overridden_count: 1 },
          pre_episode_analysis: {
            status: 'ok',
            episode_days_count: 1,
            pre_episode_days_count: 2,
            baseline_days_count: 3,
            pre_episode_avg: {
              pressure_score: 21.0, broken_sleep: 4.0, deep_fatigue: 4.0, push_through_urge: 3.5,
              mask_withdrawal: 3.5, brain_fog_edge: 3.0, inner_critic: 3.0, hrv_overnight: 37.0, avg_stress: 44.0
            },
            baseline_avg: {
              pressure_score: 9.0, broken_sleep: 1.5, deep_fatigue: 1.5, push_through_urge: 1.5,
              mask_withdrawal: 1.5, brain_fog_edge: 1.5, inner_critic: 1.5, hrv_overnight: 52.0, avg_stress: 21.0
            },
            deltas: {
              pressure_score: 12.0, broken_sleep: 2.5, deep_fatigue: 2.5, push_through_urge: 2.0,
              mask_withdrawal: 2.0, brain_fog_edge: 1.5, inner_critic: 1.5, hrv_overnight: -15.0, avg_stress: 23.0
            }
          },
          top_strain_drivers: [{ key: 'broken_sleep', label: 'Broken Sleep', high_days_count: 2 }],
          deload_stats: { suggested_count: 2, overridden_count: 1 },
          episode_log: [{
            date: '2026-12-17',
            linked_episode_count: 1,
            pressure_score: 22,
            band_label: 'High Strain',
            short_note: '<img src=x onerror=alert(1)>'
          }],
          daily_series: [
            { date: '2026-12-14', has_checkin: true, pressure_score: 9, band_label: 'Steady', hrv_overnight: 52, avg_stress: 21, episode_occurred: false },
            { date: '2026-12-15', has_checkin: false, pressure_score: null, band_label: null, hrv_overnight: null, avg_stress: null, episode_occurred: false },
            { date: '2026-12-16', has_checkin: true, pressure_score: 21, band_label: 'High Strain', hrv_overnight: 37, avg_stress: 44, episode_occurred: false },
            { date: '2026-12-17', has_checkin: true, pressure_score: 22, band_label: 'High Strain', hrv_overnight: 35, avg_stress: 48, episode_occurred: true }
          ]
        });
      }
      return makeMockResponse({}, { status: 200 });
    });

    await app.ctx.openClinicalSummary(30, true);
    assert.strictEqual(app.ctx.location.pathname, '/clinical-summary');
    const html = app.elements.get('clinicalSummaryContainer').innerHTML;
    assert(html.includes('14d') && html.includes('30d') && html.includes('60d'));
    assert(html.includes('stroke-dasharray="5 4"'), 'Garmin line must be dashed');
    assert(html.includes('resilienceEpisodeHatch'), 'Episode band must use hatched pattern');
    assert(html.includes('<circle'), 'Pressure score points must use circles');
    assert(html.includes('<polygon'), 'Garmin diamonds / episode triangles must render');
    assert(html.includes('M') && html.split('M').length >= 3, 'Skipped day must create clean break (multiple M subpaths)');
    assert(html.includes('Export PDF (For Therapist)') && html.includes('Export CSV'));
    assert.strictEqual(html.includes('<img src=x'), false, 'Short note XSS must be escaped');
    assert(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.strictEqual(/streak|🔥|completion|missed/i.test(html), false, 'Zero-Streak policy violated in Clinical Summary');
    console.log('PASS [6] Clinical Summary View, Dual-Axis SVG Chart, Clean Breaks & XSS Escaping');
  }

  console.log('ALL 6 RESILIENCE FRONTEND SUITES PASSED');
}

runTests().catch((err) => {
  console.error('RESILIENCE FRONTEND TEST FAILED:', err);
  process.exit(1);
});
