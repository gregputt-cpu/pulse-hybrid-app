'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'index.html');
const STYLES_CSS_PATH = path.join(ROOT_DIR, 'css', 'styles.css');
const SW_JS_PATH = path.join(ROOT_DIR, 'sw.js');

const SCRIPT_ORDER = [
  'js/state.js',
  'js/workout-catalog.js',
  'js/workout-verdict.js',
  'js/workout-player.js',
  'js/workout-timers.js',
  'js/workout-programs.js',
  'js/charts.js',
  'js/fuel-engine.js',
  'js/telemetry.js',
  'js/diagnostics.js',
  'js/autonomic-tracker.js',
  'js/resilience-constants.js',
  'js/resilience.js',
  'js/coach-chat.js',
  'js/push-reminders.js'
];

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const stylesCss = fs.readFileSync(STYLES_CSS_PATH, 'utf8');
const swJsCode = fs.readFileSync(SW_JS_PATH, 'utf8');

// ==================== MOCK INFRASTRUCTURE ====================
class MockClassList {
  constructor(initial = []) {
    this._set = new Set(initial);
  }
  add(...classes) {
    for (const c of classes) {
      if (c) this._set.add(String(c));
    }
  }
  remove(...classes) {
    for (const c of classes) {
      if (c) this._set.delete(String(c));
    }
  }
  contains(c) {
    return this._set.has(String(c));
  }
  toggle(c, force) {
    const cls = String(c);
    if (force !== undefined) {
      if (force) this._set.add(cls);
      else this._set.delete(cls);
    } else if (this._set.has(cls)) {
      this._set.delete(cls);
    } else {
      this._set.add(cls);
    }
    return this._set.has(cls);
  }
  toString() {
    return Array.from(this._set).join(' ');
  }
}

function _matchesSimpleSelector(el, sel) {
  const s = String(sel || '').trim();
  if (!s) return false;
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return Boolean(el.classList && el.classList.contains(s.slice(1)));
  if (s.includes('[')) {
    const m = s.match(/^([a-zA-Z0-9-]+)?\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
    if (m) {
      const tagOk = !m[1] || el.tagName === m[1].toUpperCase();
      const attrVal = el.getAttribute(m[2]);
      if (!tagOk) return false;
      if (m[3] !== undefined) return attrVal === m[3];
      return attrVal !== null;
    }
  }
  return el.tagName === s.toUpperCase();
}

function createMockElement(tagName, id = '', registry = null) {
  const listeners = new Map();
  let _innerHTML = '';
  let _classList = new MockClassList();

  const el = {
    tagName: String(tagName || 'DIV').toUpperCase(),
    id: id || '',
    _innerHTML: '',
    innerText: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    open: false,
    type: '',
    style: {},
    dataset: {},
    attributes: {},
    children: [],
    parentElement: null,
    classList: _classList,
    get className() {
      return _classList.toString();
    },
    set className(val) {
      _classList = new MockClassList(String(val || '').split(/\s+/).filter(Boolean));
      el.classList = _classList;
    },
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(val) {
      _innerHTML = String(val ?? '');
      el._innerHTML = _innerHTML;
      el.children = [];
      if (registry && _innerHTML) {
        registerElementsFromHtml(_innerHTML, registry, el);
      }
    },
    appendChild(child) {
      if (!child) return child;
      child.parentElement = el;
      el.children.push(child);
      if (registry) {
        if (child.id) registry.set(child.id, child);
        if (child._innerHTML) registerElementsFromHtml(child._innerHTML, registry, child);
      }
      return child;
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      if (child) child.parentElement = null;
      return child;
    },
    remove() {
      if (el.parentElement) el.parentElement.removeChild(el);
    },
    setAttribute(k, v) {
      el.attributes[k] = String(v);
      if (k === 'id') {
        el.id = String(v);
        if (registry) registry.set(el.id, el);
      } else if (k === 'class') {
        el.className = String(v);
      } else if (k === 'value') {
        el.value = String(v);
      }
    },
    getAttribute(k) {
      if (k === 'id') return el.id || null;
      if (k === 'class') return el.className || null;
      return Object.prototype.hasOwnProperty.call(el.attributes, k) ? el.attributes[k] : null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const arr = listeners.get(evt && evt.type) || [];
      for (const fn of arr.slice()) fn(evt);
    },
    closest(selector) {
      let cur = el;
      const sel = String(selector || '').trim();
      while (cur) {
        if (_matchesSimpleSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(sel) {
      const all = el.querySelectorAll(sel);
      return all.length > 0 ? all[0] : null;
    },
    querySelectorAll(sel) {
      const parts = String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length === 0) return [];
      const found = [];
      const walk = (node) => {
        for (const child of node.children || []) {
          if (parts.some((p) => _matchesSimpleSelector(child, p))) {
            found.push(child);
          }
          walk(child);
        }
      };
      walk(el);
      if (found.length === 0 && parts.length === 1 && parts[0].startsWith('#') && registry) {
        const byId = registry.get(parts[0].slice(1));
        if (byId) return [byId];
      }
      return found;
    },
    focus() {},
    blur() {},
    click() {
      el.dispatchEvent({ type: 'click', target: el, stopPropagation() {} });
    }
  };
  return el;
}

function registerElementsFromHtml(html, registry, parentEl = null) {
  const tagRegex = /<([a-zA-Z0-9-]+)([^>]*)>/g;
  let match;
  while ((match = tagRegex.exec(html)) !== null) {
    const tag = match[1];
    const attrs = match[2] || '';
    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const classMatch = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
    const valMatch = attrs.match(/\bvalue\s*=\s*["']([^"']*)["']/i);
    const detailsMatch = attrs.match(/\bdata-details-key\s*=\s*["']([^"']+)["']/i);
    if (!idMatch && !classMatch && !detailsMatch) continue;
    const id = idMatch ? idMatch[1] : '';
    const child = createMockElement(tag, id, registry);
    if (classMatch) child.className = classMatch[1];
    if (valMatch) child.value = valMatch[1];
    if (detailsMatch) child.setAttribute('data-details-key', detailsMatch[1]);
    if (parentEl) {
      child.parentElement = parentEl;
      parentEl.children.push(child);
    }
    if (id) registry.set(id, child);
  }
}

function createMockLocalStorage(initial = null) {
  const store = new Map();
  if (initial && typeof initial === 'object') {
    for (const [k, v] of Object.entries(initial)) {
      store.set(String(k), String(v));
    }
  }
  return {
    get length() {
      return store.size;
    },
    key(idx) {
      return Array.from(store.keys())[idx] ?? null;
    },
    getItem(k) {
      const key = String(k);
      return store.has(key) ? store.get(key) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
    clear() {
      store.clear();
    }
  };
}

function makeMockResponse(bodyObj, init = {}) {
  const status = init.status !== undefined ? init.status : 200;
  const ok = status >= 200 && status < 300;
  const textBody = typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj ?? {});
  const headers = init.headers || {};
  return {
    ok,
    status,
    statusText: init.statusText || (ok ? 'OK' : 'Error'),
    headers,
    async json() {
      return typeof bodyObj === 'string' ? JSON.parse(bodyObj) : bodyObj;
    },
    async text() {
      return textBody;
    },
    clone() {
      return makeMockResponse(typeof bodyObj === 'string' ? bodyObj : JSON.parse(textBody), {
        status,
        statusText: this.statusText,
        headers: { ...headers }
      });
    }
  };
}

function createMockCaches() {
  const stores = new Map();
  function makeCacheObj(map) {
    return {
      async addAll(urls) {
        for (const u of urls) {
          const fullUrl = u.startsWith('http') ? u : `https://pulse.local${u.startsWith('/') ? '' : '/'}${u}`;
          map.set(fullUrl, makeMockResponse('', { status: 200 }));
        }
      },
      async put(req, res) {
        const url = typeof req === 'string' ? req : req.url;
        const fullUrl = url.startsWith('http') ? url : `https://pulse.local${url.startsWith('/') ? '' : '/'}${url}`;
        map.set(fullUrl, res);
      },
      async match(req, opts = {}) {
        const url = typeof req === 'string' ? req : req.url;
        const fullUrl = url.startsWith('http') ? url : `https://pulse.local${url.startsWith('/') ? '' : '/'}${url}`;
        if (map.has(fullUrl)) return map.get(fullUrl);
        if (opts && opts.ignoreSearch) {
          const base = fullUrl.split('?')[0];
          for (const [k, v] of map.entries()) {
            if (k.split('?')[0] === base) return v;
          }
        }
        return undefined;
      },
      async delete(req) {
        const url = typeof req === 'string' ? req : req.url;
        const fullUrl = url.startsWith('http') ? url : `https://pulse.local${url.startsWith('/') ? '' : '/'}${url}`;
        return map.delete(fullUrl);
      },
      async keys() {
        return Array.from(map.keys()).map((u) => ({ url: u }));
      }
    };
  }
  return {
    _stores: stores,
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      return makeCacheObj(stores.get(name));
    },
    async keys() {
      return Array.from(stores.keys());
    },
    async delete(name) {
      return stores.delete(name);
    },
    async match(req, opts = {}) {
      for (const map of stores.values()) {
        const hit = await makeCacheObj(map).match(req, opts);
        if (hit) return hit;
      }
      return undefined;
    }
  };
}

function createAppHarness(opts = {}) {
  const elementsById = new Map();

  // Pre-populate all static IDs from index.html
  const staticTagRegex = /<([a-zA-Z0-9-]+)([^>]*\bid\s*=\s*["'][^"']+["'][^>]*)>/g;
  let m;
  while ((m = staticTagRegex.exec(indexHtml)) !== null) {
    const tag = m[1];
    const attrs = m[2] || '';
    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (!elementsById.has(id)) {
      const el = createMockElement(tag, id, elementsById);
      const classMatch = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
      if (classMatch) el.className = classMatch[1];
      const valMatch = attrs.match(/\bvalue\s*=\s*["']([^"']*)["']/i);
      if (valMatch) el.value = valMatch[1];
      if (id.startsWith('tab-')) el.classList.add('tab-panel');
      if (id.startsWith('nav-')) el.classList.add('nav-btn');
      elementsById.set(id, el);
    }
  }

  // Ensure dynamic workout/player test elements exist cleanly up front
  const ensureIds = [
    'wIn_0_1', 'wIn_0_2', 'wIn_0_3', 'wIn_0_4',
    'rIn_0_1', 'rIn_0_2', 'rIn_0_3', 'rIn_0_4',
    'autoregBanner', 'autoregTag', 'autoregMessage',
    'e1rmMetric', 'transferMessage', 'prBadgeSlot', 'restDigits', 'restNextCue',
    'floatingRestPill', 'floatingRestDigits', 'floatingRestNext', 'saveStatusIndicator',
    'exPlateCalcRow', 'btnWorkoutFocusMode', 'syncFreshnessStrip', 'macroGapCloserCard',
    'weeklyPatternBalance', 'telemetryOverrideErr', 'pulseAuthError', 'fuelBaseActiveSub',
    'sliderProtein', 'sliderFat', 'sliderValProtein', 'sliderValFat', 'proDialCals', 'sliderValCarbs',
    'renphoTrendChartContainer', 'strengthProgressionContainer', 'assessmentResultCard'
  ];
  for (const id of ensureIds) {
    if (!elementsById.has(id)) {
      elementsById.set(id, createMockElement('div', id, elementsById));
    }
  }

  // Populate <details data-details-key="..."> elements from index.html
  const detailsEls = [];
  const detailsMap = new Map();
  const detailsRegex = /<details\b([^>]*)>/g;
  let dm;
  while ((dm = detailsRegex.exec(indexHtml)) !== null) {
    const attrs = dm[1] || '';
    const keyMatch = attrs.match(/\bdata-details-key\s*=\s*["']([^"']+)["']/i);
    if (!keyMatch) continue;
    const key = keyMatch[1];
    const det = createMockElement('details', '', elementsById);
    det.setAttribute('data-details-key', key);
    det.open = /\bopen\b/i.test(attrs);
    detailsEls.push(det);
    detailsMap.set(key, det);
  }

  // Train subview buttons + an unrelated .btn-subview outside .train-subview-nav
  const btnTrainPrescribed = elementsById.get('btnTrainPrescribed');
  const btnTrainPrograms = elementsById.get('btnTrainPrograms');
  const btnTrainHistory = elementsById.get('btnTrainHistory');
  const trainSubviewBtns = [btnTrainPrescribed, btnTrainPrograms, btnTrainHistory].filter(Boolean);
  for (const b of trainSubviewBtns) b.classList.add('btn-subview');
  const unrelatedSubviewBtn = createMockElement('button', 'unrelatedSubviewBtn', elementsById);
  unrelatedSubviewBtn.classList.add('btn-subview', 'active');

  const bodyEl = createMockElement('body', '', elementsById);
  const htmlEl = createMockElement('html', '', elementsById);
  const restBarBoxEl = createMockElement('div', '', elementsById);
  restBarBoxEl.classList.add('rest-bar-box');
  const exTargetPillEl = createMockElement('div', '', elementsById);
  exTargetPillEl.classList.add('ex-target-pill');
  const bodyCardEl = createMockElement('div', '', elementsById);
  bodyCardEl.classList.add('card');

  const tabPanels = ['tab-today', 'tab-train', 'tab-health', 'tab-fuel', 'tab-body']
    .map((id) => elementsById.get(id))
    .filter(Boolean);
  const navBtns = ['nav-today', 'nav-train', 'nav-health', 'nav-fuel', 'nav-body']
    .map((id) => elementsById.get(id))
    .filter(Boolean);
  const goalOptionCards = ['opt_recomp', 'opt_lean_cut', 'opt_surplus', 'opt_custom']
    .map((id) => elementsById.get(id))
    .filter(Boolean);

  const docListeners = new Map();
  const documentMock = {
    readyState: 'loading',
    visibilityState: 'hidden',
    body: bodyEl,
    documentElement: htmlEl,
    createElement(tag) {
      return createMockElement(tag, '', elementsById);
    },
    getElementById(id) {
      return elementsById.get(id) || null;
    },
    querySelector(sel) {
      if (sel === '#trainViewPrescribed .rest-bar-box') return restBarBoxEl;
      if (sel === '#trainViewPrescribed .ex-target-pill') return exTargetPillEl;
      if (sel === '#tab-body .card' || sel === '.card') return bodyCardEl;
      if (sel && sel.startsWith('#') && !sel.includes(' ')) {
        return elementsById.get(sel.slice(1)) || null;
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.tab-panel') return tabPanels;
      if (sel === '.nav-btn') return navBtns;
      if (sel === '.train-subview-nav .btn-subview') return trainSubviewBtns;
      if (sel === '.goal-option-card') return goalOptionCards;
      if (sel === 'details[data-details-key]') {
        const dynamicDetails = [];
        for (const el of elementsById.values()) {
          if (!el || !el.querySelectorAll) continue;
          for (const d of el.querySelectorAll('details[data-details-key]')) {
            if (!detailsEls.includes(d)) dynamicDetails.push(d);
          }
        }
        return [...detailsEls, ...dynamicDetails];
      }
      if (sel === '.modal-overlay.open') {
        const openModals = [];
        for (const el of elementsById.values()) {
          if (el.classList && el.classList.contains('modal-overlay') && el.classList.contains('open')) {
            openModals.push(el);
          }
        }
        return openModals;
      }
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    }
  };

  const localStorageMock = createMockLocalStorage(opts.preInitLocalStorage || null);
  const cachesMock = createMockCaches();

  const swPostMessages = [];
  const swEventListeners = new Map();
  let swUpdateCalls = 0;
  const navigatorMock = {
    onLine: opts.onLine !== undefined ? opts.onLine : true,
    vibrate: () => {},
    serviceWorker: {
      controller: {
        postMessage(msg) {
          swPostMessages.push(msg);
        }
      },
      async register() {
        return {
          async update() {
            swUpdateCalls++;
          },
          installing: null,
          onupdatefound: null
        };
      },
      addEventListener(type, fn) {
        if (!swEventListeners.has(type)) swEventListeners.set(type, []);
        swEventListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = swEventListeners.get(type);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      }
    }
  };

  let fetchCalls = [];
  let fetchHandler = async () => makeMockResponse({ success: true }, { status: 200 });
  const fetchMock = async (url, options = {}) => {
    fetchCalls.push({ url: String(url), options });
    return fetchHandler(String(url), options);
  };

  let nextTimerId = 1;
  const activeTimeouts = new Map();
  const activeIntervals = new Map();

  function mockSetTimeout(fn, delay = 0, ...args) {
    const id = nextTimerId++;
    const handle = setTimeout(() => {
      activeTimeouts.delete(id);
      if (typeof fn === 'function') fn(...args);
    }, Math.min(Number(delay) || 0, 50));
    if (typeof handle.unref === 'function') handle.unref();
    activeTimeouts.set(id, handle);
    return id;
  }
  function mockClearTimeout(id) {
    const handle = activeTimeouts.get(id);
    if (handle) {
      clearTimeout(handle);
      activeTimeouts.delete(id);
    }
  }
  function mockSetInterval(fn, delay = 250, ...args) {
    const id = nextTimerId++;
    const handle = setInterval(() => {
      if (typeof fn === 'function') fn(...args);
    }, Math.max(25, Number(delay) || 250));
    if (typeof handle.unref === 'function') handle.unref();
    activeIntervals.set(id, handle);
    return id;
  }
  function mockClearInterval(id) {
    const handle = activeIntervals.get(id);
    if (handle) {
      clearInterval(handle);
      activeIntervals.delete(id);
    }
  }
  function cleanupTimers() {
    for (const h of activeTimeouts.values()) clearTimeout(h);
    activeTimeouts.clear();
    for (const h of activeIntervals.values()) clearInterval(h);
    activeIntervals.clear();
  }

  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() {
      return Promise.resolve();
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {} },
        connect() {},
        start() {},
        stop() {}
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      };
    }
  }

  let reloadCount = 0;
  const winListeners = new Map();
  const context = {
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    Map,
    Set,
    Promise,
    Error,
    Intl,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    URL,
    URLSearchParams,
    AbortController,
    Response: function (body, init) {
      return makeMockResponse(body, init);
    },
    document: documentMock,
    localStorage: localStorageMock,
    navigator: navigatorMock,
    caches: cachesMock,
    fetch: fetchMock,
    AudioContext: MockAudioContext,
    webkitAudioContext: MockAudioContext,
    speechSynthesis: {
      speak() {},
      cancel() {},
      getVoices() { return []; }
    },
    SpeechSynthesisUtterance: function (text) {
      this.text = text;
    },
    setTimeout: mockSetTimeout,
    clearTimeout: mockClearTimeout,
    setInterval: mockSetInterval,
    clearInterval: mockClearInterval,
    location: {
      protocol: 'https:',
      search: opts.search || '',
      hash: '',
      href: 'https://pulse.local/',
      origin: 'https://pulse.local',
      pathname: '/',
      reload() {
        reloadCount++;
      }
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    matchMedia() {
      return { matches: false, addEventListener() {} };
    },
    requestAnimationFrame(cb) {
      return mockSetTimeout(cb, 0);
    },
    cancelAnimationFrame(id) {
      mockClearTimeout(id);
    }
  };
  context.window = context;
  context.globalThis = context;
  context.self = context;

  vm.createContext(context);
  for (const relPath of SCRIPT_ORDER) {
    const absPath = path.join(ROOT_DIR, relPath);
    const code = fs.readFileSync(absPath, 'utf8');
    vm.runInContext(code, context, { filename: relPath });
  }

  return {
    ctx: context,
    document: documentMock,
    elementsById,
    detailsEls,
    detailsMap,
    unrelatedSubviewBtn,
    restBarBoxEl,
    localStorage: localStorageMock,
    navigator: navigatorMock,
    caches: cachesMock,
    swPostMessages,
    eval(code) {
      return vm.runInContext(code, context);
    },
    setFetchHandler(fn) {
      fetchHandler = fn;
    },
    getFetchCalls() {
      return fetchCalls;
    },
    clearFetchCalls() {
      fetchCalls = [];
    },
    getReloadCount() {
      return reloadCount;
    },
    resetReloadCount() {
      reloadCount = 0;
    },
    getSwUpdateCalls() {
      return swUpdateCalls;
    },
    triggerWindowEvent(type, evt = {}) {
      for (const fn of (winListeners.get(type) || []).slice()) {
        fn(evt);
      }
    },
    triggerSwEvent(type, evt = {}) {
      for (const fn of (swEventListeners.get(type) || []).slice()) {
        fn(evt);
      }
    },
    cleanupTimers
  };
}

async function flushMicrotasks(ticks = 30) {
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function getTodayUkIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

// ==================== TEST SUITE ====================
async function runAllTests() {
  const todayIso = getTodayUkIso();

  // [1] UK Midnight Rollover (js/state.js)
  {
    const staleDate = '2020-01-01';
    const rolloverApp = createAppHarness({
      preInitLocalStorage: {
        pulse_cached_live_state: JSON.stringify({
          date: staleDate,
          last_synced: `${staleDate}T22:00:00Z`,
          athlete: { weight_kg: 80.5 },
          nutrition: {
            base_calorie_target: 2092,
            calorie_target: 2650,
            base_protein_target_g: 200,
            protein_target_g: 210
          },
          garmin: {
            source: 'garmin_oauth',
            steps: 9400,
            active_calories: 558,
            inapp_burn_today: 240,
            today_activities: [{ id: 'old1' }],
            sleep_score: 88,
            training_readiness: 79,
            mnd_logged: { calories: 1900, date: staleDate },
            mnd_meals: { breakfast: { calories: 500, items: [{ name: 'Eggs' }] } },
            oauth_date: staleDate,
            oauth_failed_at: `${staleDate}T12:00:00Z`
          }
        }),
        pulse_inapp_burn_today: JSON.stringify([
          { id: 'old_entry', date: staleDate, calories: 300, kind: 'strength' },
          { id: 'today_entry', date: todayIso, calories: 180, kind: 'conditioning' }
        ])
      }
    });
    try {
      const baked = rolloverApp.eval('window.BAKED_LIVE_STATE');
      assert.strictEqual(baked.date, todayIso, 'Rollover must advance BAKED_LIVE_STATE.date to today UK ISO');
      assert.strictEqual(baked.garmin.mnd_logged, null, 'Rollover must clear garmin.mnd_logged');
      assert.strictEqual(baked.garmin.mnd_meals, null, 'Rollover must clear garmin.mnd_meals');
      assert.strictEqual(baked.garmin.oauth_date, null, 'Rollover must clear garmin.oauth_date');
      assert.strictEqual(baked.garmin.oauth_failed_at, null, 'Rollover must clear garmin.oauth_failed_at');
      assert.strictEqual(baked.garmin.steps, 0);
      assert.strictEqual(baked.garmin.active_calories, 0);
      assert.deepStrictEqual(Array.from(baked.garmin.today_activities), []);
      assert.strictEqual(baked.nutrition.calorie_target, 2092, 'Rollover must reset calorie_target to base_calorie_target');
      assert.strictEqual(baked.nutrition.protein_target_g, 200);

      const keptBurn = JSON.parse(rolloverApp.localStorage.getItem('pulse_inapp_burn_today'));
      assert.strictEqual(keptBurn.length, 1, 'Prior-date entries in pulse_inapp_burn_today must be dropped');
      assert.strictEqual(keptBurn[0].id, 'today_entry');
    } finally {
      rolloverApp.cleanupTimers();
    }

    // Legacy object format on prior date must also be removed on rollover
    const legacyBurnApp = createAppHarness({
      preInitLocalStorage: {
        pulse_inapp_burn_today: JSON.stringify({ date: staleDate, calories: 250 })
      }
    });
    try {
      assert.strictEqual(legacyBurnApp.localStorage.getItem('pulse_inapp_burn_today'), null);
    } finally {
      legacyBurnApp.cleanupTimers();
    }

    console.log('PASS [1] UK Midnight Rollover (state.js)');
  }

  const app = createAppHarness();
  try {
    // [2] computeMacroTargets() Parity & Live Goal/Strategy Recomputation
    {
      // Balanced: base 2092 + 0 active, 200P -> remCals = 1292 -> C=round(1292*0.62/4)=200, F=round(1292*0.38/9)=55
      const bal = plain(app.ctx.computeMacroTargets({
        baseCalories: 2092, activeCalories: 0, baseProtein: 200, dietStrategy: 'balanced'
      }));
      assert.deepStrictEqual(bal, { calorie_target: 2092, protein_target_g: 200, carbs_target_g: 200, fat_target_g: 55 });

      // Low-carb: 75g carbs, remCals = 2400 - 800 = 1600 -> F = round((1600-300)/9) = 144
      const lc = plain(app.ctx.computeMacroTargets({
        baseCalories: 2100, activeCalories: 300, baseProtein: 200, dietStrategy: 'lowcarb'
      }));
      assert.deepStrictEqual(lc, { calorie_target: 2400, protein_target_g: 200, carbs_target_g: 75, fat_target_g: 144 });

      // Carb cycling: high=300, mod=200, low=80
      const ccHigh = plain(app.ctx.computeMacroTargets({
        baseCalories: 2200, activeCalories: 300, baseProtein: 200, dietStrategy: 'carbcycle', carbCycleLevel: 'high'
      }));
      assert.deepStrictEqual(ccHigh, { calorie_target: 2500, protein_target_g: 200, carbs_target_g: 300, fat_target_g: 56 });
      const ccMod = plain(app.ctx.computeMacroTargets({
        baseCalories: 2200, activeCalories: 300, baseProtein: 200, dietStrategy: 'carbcycle', carbCycleLevel: 'mod'
      }));
      assert.deepStrictEqual(ccMod, { calorie_target: 2500, protein_target_g: 200, carbs_target_g: 200, fat_target_g: 100 });
      const ccLow = plain(app.ctx.computeMacroTargets({
        baseCalories: 2200, activeCalories: 300, baseProtein: 200, dietStrategy: 'carbcycle', carbCycleLevel: 'low'
      }));
      assert.deepStrictEqual(ccLow, { calorie_target: 2500, protein_target_g: 200, carbs_target_g: 80, fat_target_g: 153 });

      // Fasting: 55% carbs / 45% fat of remCals
      const fast = plain(app.ctx.computeMacroTargets({
        baseCalories: 2092, activeCalories: 0, baseProtein: 200, dietStrategy: 'fasting'
      }));
      assert.deepStrictEqual(fast, { calorie_target: 2092, protein_target_g: 200, carbs_target_g: 178, fat_target_g: 65 });

      // Custom Pro Dial: fat_pct clamped [15, 65], default 30
      const pdDefault = plain(app.ctx.computeMacroTargets({
        baseCalories: 2000, activeCalories: 0, baseProtein: 180, dietStrategy: 'custom', proDialMacros: { protein: 180 }
      }));
      // fat_pct=30 => fat=round(600/9)=67, carbs=round((2000-720-600)/4)=170
      assert.deepStrictEqual(pdDefault, { calorie_target: 2000, protein_target_g: 180, carbs_target_g: 170, fat_target_g: 67 });

      const pdClampLow = plain(app.ctx.computeMacroTargets({
        baseCalories: 2000, activeCalories: 0, baseProtein: 180, dietStrategy: 'custom', proDialMacros: { protein: 180, fat_pct: 5 }
      }));
      // clamped to 15 => fat=round(300/9)=33, carbs=round((2000-720-300)/4)=245
      assert.deepStrictEqual(pdClampLow, { calorie_target: 2000, protein_target_g: 180, carbs_target_g: 245, fat_target_g: 33 });

      const pdClampHigh = plain(app.ctx.computeMacroTargets({
        baseCalories: 2000, activeCalories: 0, baseProtein: 180, dietStrategy: 'custom', proDialMacros: { protein: 180, fat_pct: 90 }
      }));
      // clamped to 65 => fat=round(1300/9)=144, carbs=max(20, round((2000-720-1300)/4))=20
      assert.deepStrictEqual(pdClampHigh, { calorie_target: 2000, protein_target_g: 180, carbs_target_g: 20, fat_target_g: 144 });

      // Live target recomputation across selectGoal / selectDietStrategy / setCarbCycleLevel / applyCustomProDial (no stale 2437)
      app.localStorage.clear();
      app.eval(`
        window.BAKED_LIVE_STATE.date = '${todayIso}';
        window.BAKED_LIVE_STATE.garmin = { active_calories: 0, today_activities: [] };
        window.BAKED_LIVE_STATE.nutrition = { base_calorie_target: 2092, calorie_target: 2092, base_protein_target_g: 200, protein_target_g: 200 };
      `);
      app.setFetchHandler(async () => makeMockResponse({ success: true, preferences: { fields: {} }, field_resolutions: {} }, { status: 200 }));

      app.ctx.selectGoal('recomp');
      assert.notStrictEqual(app.eval('myNetDiaryData.targets.calories'), 2437);
      assert.strictEqual(app.eval('myNetDiaryData.targets.calories'), 2092);

      app.ctx.selectDietStrategy('lowcarb');
      assert.strictEqual(app.eval('myNetDiaryData.targets.carbs'), 75);

      app.ctx.selectDietStrategy('carbcycle');
      app.ctx.setCarbCycleLevel('high');
      assert.strictEqual(app.eval('myNetDiaryData.targets.carbs'), 300);

      app.document.getElementById('sliderProtein').value = '190';
      app.document.getElementById('sliderFat').value = '35';
      app.ctx.applyCustomProDial();
      const expectedPd = app.ctx.computeMacroTargets({
        baseCalories: 2092, activeCalories: 0, baseProtein: 200, dietStrategy: 'custom', proDialMacros: { protein: 190, fat_pct: 35 }
      });
      assert.strictEqual(app.eval('myNetDiaryData.targets.protein'), expectedPd.protein_target_g);
      assert.strictEqual(app.eval('myNetDiaryData.targets.carbs'), expectedPd.carbs_target_g);
      assert.strictEqual(app.eval('myNetDiaryData.targets.fat'), expectedPd.fat_target_g);
      assert.notStrictEqual(app.eval('myNetDiaryData.targets.calories'), 2437);

      await flushMicrotasks();
      console.log('PASS [2] computeMacroTargets() Parity & Live Target Recomputation');
    }

    // [3] pro_dial_macros Cloud Sync, Hydration Order & _pendingPrefFields Protection
    {
      app.localStorage.clear();
      app.eval('if (_prefDebounceTimer) { clearTimeout(_prefDebounceTimer); _prefDebounceTimer = null; } _pendingPrefFields = {};');
      const prefMap = app.eval('PULSE_PREF_MAP');
      assert(prefMap.pro_dial_macros, 'PULSE_PREF_MAP must contain pro_dial_macros');
      assert.strictEqual(prefMap.pro_dial_macros.lsKey, 'pulse_pro_dial_macros');
      assert.strictEqual(prefMap.pro_dial_macros.json, true);

      // Protect _pendingPrefFields during hydrateClientPreferencesFromCloud
      app.localStorage.setItem('pulse_diet_strategy', 'balanced');
      app.localStorage.setItem('pulse_pro_dial_macros', JSON.stringify({ protein: 215, fat_pct: 28 }));
      app.ctx.syncClientPreferencesToCloud('diet_strategy', false); // puts diet_strategy in _pendingPrefFields
      assert(Object.prototype.hasOwnProperty.call(app.eval('_pendingPrefFields'), 'diet_strategy'));

      app.setFetchHandler(async (url) => {
        if (url.includes('/api/preferences/state')) {
          return makeMockResponse({
            success: true,
            preferences: {
              fields: {
                diet_strategy: { value: 'lowcarb', updated_at_ms: Date.now() + 999999 },
                pro_dial_macros: { value: { protein: 230, fat_pct: 25 }, updated_at_ms: Date.now() + 999999 }
              }
            }
          }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });

      await app.ctx.hydrateClientPreferencesFromCloud();
      assert.strictEqual(app.localStorage.getItem('pulse_diet_strategy'), 'balanced', '_pendingPrefFields must protect diet_strategy');
      assert.strictEqual(app.document.getElementById('sliderProtein').value, '230');
      assert.strictEqual(app.document.getElementById('sliderFat').value, '25');
      assert.deepStrictEqual(JSON.parse(app.localStorage.getItem('pulse_pro_dial_macros')), { protein: 230, fat_pct: 25 });

      // Clear pending debounce timer
      app.eval('if (_prefDebounceTimer) { clearTimeout(_prefDebounceTimer); _prefDebounceTimer = null; } _pendingPrefFields = {};');

      // Verify pro_dial_macros hydrates BEFORE diet_strategy when both arrive from cloud
      app.localStorage.clear();
      app.document.getElementById('sliderProtein').value = '200';
      app.document.getElementById('sliderFat').value = '30';
      app.setFetchHandler(async (url) => {
        if (url.includes('/api/preferences/state')) {
          return makeMockResponse({
            success: true,
            preferences: {
              fields: {
                diet_strategy: { value: 'custom', updated_at_ms: 5000 },
                pro_dial_macros: { value: { protein: 225, fat_pct: 20 }, updated_at_ms: 5000 }
              }
            }
          }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      await app.ctx.hydrateClientPreferencesFromCloud();
      assert.strictEqual(app.document.getElementById('sliderProtein').value, '225');
      assert.strictEqual(app.document.getElementById('sliderFat').value, '20');
      assert.strictEqual(app.eval('activeDietStrategy'), 'custom');

      console.log('PASS [3] pro_dial_macros Cloud Sync, Hydration Order & _pendingPrefFields Protection');
    }

    // [4] Offline Queue Rules & Offline Callers (Hydration, Weight, Injuries)
    {
      app.localStorage.clear();
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse(null), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 0 }), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 500 }), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 401 }), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 408 }), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 429 }), true);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 400 }), false);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: false, status: 422 }), false);
      assert.strictEqual(app.ctx._shouldQueueOfflineResponse({ ok: true, status: 200 }), false);

      // Enqueue /api/preferences/state omits client_event_id and client_date
      app.ctx.enqueueOfflineWrite('/api/preferences/state', { fields: { goal_key: { value: 'recomp', updated_at_ms: 1 } } }, 'POST');
      app.ctx.enqueueOfflineWrite('/api/hydration/add', { amount_ml: 500 }, 'POST');
      const q1 = JSON.parse(app.localStorage.getItem('pulse_offline_write_queue'));
      assert.strictEqual(q1.length, 2);
      assert.strictEqual(q1[0].body.client_event_id, undefined, '/api/preferences/state must omit client_event_id');
      assert.strictEqual(q1[0].body.client_date, undefined, '/api/preferences/state must omit client_date');
      assert(q1[1].body.client_event_id, 'Non-pref write must include client_event_id');
      assert.strictEqual(q1[1].body.client_date, todayIso, 'Non-pref write must include client_date');

      // TTL (>72h), attempts cap (>=10), non-retryable 400 & 422 drop, fast-abort on 401 and 0
      const nowMs = Date.now();
      app.localStorage.setItem('pulse_offline_write_queue', JSON.stringify([
        { id: 'expired_ttl', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 100 }, queued_at: nowMs - (73 * 3600 * 1000), attempts: 0 },
        { id: 'max_attempts', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 100 }, queued_at: nowMs, attempts: 10 },
        { id: 'drop_400', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 100 }, queued_at: nowMs, attempts: 0 },
        { id: 'drop_422', endpoint: '/api/sync_set', method: 'POST', body: { weight: 600 }, queued_at: nowMs, attempts: 0 },
        { id: 'abort_401', endpoint: '/api/renpho/manual', method: 'POST', body: { weight_kg: 80 }, queued_at: nowMs, attempts: 0 },
        { id: 'after_abort', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 250 }, queued_at: nowMs, attempts: 0 }
      ]));
      const flushedEndpoints = [];
      app.setFetchHandler(async (url, opts) => {
        flushedEndpoints.push(url);
        if (url.includes('/api/hydration/add')) return makeMockResponse({ error: 'bad' }, { status: 400 });
        if (url.includes('/api/sync_set')) return makeMockResponse({ error: 'unprocessable' }, { status: 422 });
        if (url.includes('/api/renpho/manual')) return makeMockResponse({ error: 'unauth' }, { status: 401 });
        return makeMockResponse({ success: true }, { status: 200 });
      });
      await app.ctx.flushOfflineQueue();
      assert.strictEqual(flushedEndpoints.length, 3, 'Must abort on 401 and NOT send after_abort');
      const remAfter401 = JSON.parse(app.localStorage.getItem('pulse_offline_write_queue'));
      assert.deepStrictEqual(remAfter401.map((x) => x.id), ['abort_401', 'after_abort']);
      assert.strictEqual(remAfter401[0].attempts, 1);
      assert.strictEqual(remAfter401[1].attempts, 0);

      // Fast-abort on status 0
      app.setFetchHandler(async () => makeMockResponse({}, { status: 0 }));
      await app.ctx.flushOfflineQueue();
      const remAfter0 = JSON.parse(app.localStorage.getItem('pulse_offline_write_queue'));
      assert.strictEqual(remAfter0.length, 2);
      assert.strictEqual(remAfter0[0].attempts, 2);
      assert.strictEqual(remAfter0[1].attempts, 0);

      // Verify offline handling on quickAddHydration, saveManualWeight, saveInjuries
      app.localStorage.clear();
      app.navigator.onLine = false;
      await app.ctx.quickAddHydration(500);
      app.document.getElementById('inputManualWeight').value = '80.5';
      app.document.getElementById('inputManualBf').value = '17.0';
      app.ctx.saveManualWeight();
      app.eval('athleteInjuries = { lumbar: true, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false, notes: "test" };');
      await app.ctx.saveInjuries();
      const offlineQ = JSON.parse(app.localStorage.getItem('pulse_offline_write_queue'));
      assert.deepStrictEqual(
        offlineQ.map((x) => x.endpoint),
        ['/api/hydration/add', '/api/renpho/manual', '/api/athlete/injuries']
      );
      app.navigator.onLine = true;

      console.log('PASS [4] Offline Queue Rules & Offline Callers');
    }

    // [5] applyLiveStateToDom() Overrides, Queue Protection, ml.date & null Body Fat
    {
      app.localStorage.clear();
      const nowMs = Date.now();
      // Preserve override when updated_at_ms > oauth_last_synced; expire when <= oauth_last_synced or stale date
      app.localStorage.setItem('pulse_body_battery_override_obj', JSON.stringify({ value: 88, date: todayIso, updated_at_ms: nowMs + 60000 }));
      app.localStorage.setItem('pulse_readiness_override_obj', JSON.stringify({ value: 91, date: todayIso, updated_at_ms: nowMs - 60000 }));
      app.localStorage.setItem('pulse_sleep_score_override_obj', JSON.stringify({ value: 85, date: '2020-01-01', updated_at_ms: nowMs + 60000 }));

      // Queue /api/athlete/injuries, /api/mnd/manual, and /api/hydration/add (today + yesterday)
      app.localStorage.setItem('pulse_offline_write_queue', JSON.stringify([
        { id: 'inj1', endpoint: '/api/athlete/injuries', method: 'POST', body: { lumbar: true }, queued_at: nowMs, attempts: 0 },
        { id: 'mnd1', endpoint: '/api/mnd/manual', method: 'POST', body: { calories: 500 }, queued_at: nowMs, attempts: 0 },
        { id: 'hyd_today', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 500, client_date: todayIso }, queued_at: nowMs, attempts: 0 },
        { id: 'hyd_old', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 750, client_date: '2020-01-01' }, queued_at: nowMs, attempts: 0 }
      ]));

      app.eval(`
        athleteInjuries = { lumbar: true, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false, notes: 'keep' };
        myNetDiaryData.totals = { calories: 999, protein: 99, carbs: 80, fat: 30, fiber: 15, sodium: 500, water: 1.5 };
      `);

      app.ctx.applyLiveStateToDom({
        date: todayIso,
        last_synced: new Date(nowMs).toISOString(),
        garmin: {
          source: 'garmin_oauth',
          oauth_last_synced: new Date(nowMs).toISOString(),
          body_battery: 50,
          training_readiness: 60,
          sleep_score: 70,
          steps: 1000,
          active_calories: 100
        },
        injuries: { lumbar: false, shoulders: true },
        mnd_logged: { date: todayIso, calories: 1500, protein_g: 150, carbs_g: 120, fat_g: 40, water_l: 1.0 },
        renpho: { weight_kg: 80.2, body_fat_pct: null, fat_to_lose_kg: null, last_synced: new Date(nowMs).toISOString() }
      });

      assert.strictEqual(app.eval('window.BAKED_LIVE_STATE.garmin.body_battery'), 88, 'Newer override must be preserved');
      assert.strictEqual(app.eval('window.BAKED_LIVE_STATE.garmin.training_readiness'), 60, 'Older override must expire on newer oauth_last_synced');
      assert.strictEqual(app.localStorage.getItem('pulse_readiness_override_obj'), null);
      assert.strictEqual(app.eval('window.BAKED_LIVE_STATE.garmin.sleep_score'), 70, 'Stale date override must expire');
      assert.strictEqual(app.localStorage.getItem('pulse_sleep_score_override_obj'), null);

      assert.strictEqual(app.eval('athleteInjuries.lumbar'), true, 'Queued /api/athlete/injuries must protect athleteInjuries');
      assert.strictEqual(app.eval('athleteInjuries.shoulders'), false);
      assert.strictEqual(app.eval('myNetDiaryData.totals.calories'), 999, 'Queued /api/mnd/manual must protect myNetDiaryData');

      // Null body_fat_pct clears DOM fields cleanly
      assert.strictEqual(app.document.getElementById('vitalScaleSub').innerText, '--');
      assert.strictEqual(app.document.getElementById('bodyScaleBf').innerText, 'Pending scan');
      assert.strictEqual(app.document.getElementById('bodyFatToBurnNum').innerText, '--');
      assert.strictEqual(app.document.getElementById('renphoGoalRunwayLabel').innerText, 'Pending scan');

      // Now remove /api/mnd/manual from queue; verify queued hydration delta adds ONLY today's 0.5L and stale ml.date is ignored
      app.localStorage.setItem('pulse_offline_write_queue', JSON.stringify([
        { id: 'hyd_today', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 500, client_date: todayIso }, queued_at: nowMs, attempts: 0 },
        { id: 'hyd_old', endpoint: '/api/hydration/add', method: 'POST', body: { amount_ml: 750, client_date: '2020-01-01' }, queued_at: nowMs, attempts: 0 }
      ]));
      app.ctx.applyLiveStateToDom({
        date: todayIso,
        mnd_logged: { date: '2020-01-01', calories: 2222, protein_g: 180, water_l: 3.0 }
      });
      assert.strictEqual(app.eval('myNetDiaryData.totals.calories'), 999, 'Stale ml.date must NOT overwrite myNetDiaryData');

      app.ctx.applyLiveStateToDom({
        date: todayIso,
        mnd_logged: { date: todayIso, calories: 1400, protein_g: 140, carbs_g: 100, fat_g: 45, fiber_g: 20, sodium_mg: 1200, water_l: 1.25 }
      });
      assert.strictEqual(app.eval('myNetDiaryData.totals.calories'), 1400);
      assert.strictEqual(app.eval('myNetDiaryData.totals.water'), 1.75, 'Must add today queued hydration delta (+0.5L) to 1.25L');

      console.log('PASS [5] applyLiveStateToDom() Overrides, Queue Protection, ml.date & Null BF%');
    }

    // [6] Array pulse_inapp_burn_today Deduplication & Garmin Strength Suppression
    {
      app.localStorage.clear();
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      app.eval(`
        window.BAKED_LIVE_STATE.date = '${todayIso}';
        window.BAKED_LIVE_STATE.garmin = { source: 'mnd_bridge', active_calories: 100, today_activities: [] };
        activeWorkoutPlan = [{ id: 'barbell_squat', name: 'Barbell Squat', targetWeight: 100, targetReps: 8, setsCount: 3, rest: '90s' }];
        sessionLoggedSets = { barbell_squat_1: { logged: true }, barbell_squat_2: { logged: true } };
        recentActivitiesData = [];
      `);

      // 1) finishSession() appends 'strength' entry
      app.ctx.finishSession();
      let burnArr = JSON.parse(app.localStorage.getItem('pulse_inapp_burn_today') || '[]');
      assert(Array.isArray(burnArr) && burnArr.length === 1, 'finishSession() must append to array pulse_inapp_burn_today');
      assert.strictEqual(burnArr[0].kind, 'strength');
      const strengthId = burnArr[0].id;
      const strengthCal = burnArr[0].calories;

      // 2) submitManualActivityModal() appends 'manual' entry
      app.document.getElementById('actTypeInput').value = 'Walking';
      app.document.getElementById('actDurationInput').value = '30';
      app.document.getElementById('actCaloriesInput').value = '160';
      app.document.getElementById('actStepsInput').value = '3000';
      app.document.getElementById('actAvgHrInput').value = '105';
      app.document.getElementById('actMaxHrInput').value = '122';
      app.document.getElementById('actNotesInput').value = 'Evening walk';
      await app.ctx.submitManualActivityModal();

      burnArr = JSON.parse(app.localStorage.getItem('pulse_inapp_burn_today') || '[]');
      assert.strictEqual(burnArr.length, 2);
      const manualEntry = burnArr.find((e) => e.kind === 'manual');
      assert(manualEntry && manualEntry.calories === 160);

      // 3) logTimerSession() appends 'conditioning' entry with _act / _sess IDs
      app.eval(`tMode = 'amrap'; tSeconds = 120; tRounds = 4;`);
      app.clearFetchCalls();
      app.ctx.logTimerSession();
      await flushMicrotasks();

      const timerActCall = app.getFetchCalls().find((c) => c.url.includes('/api/sync_activity'));
      const timerSessCall = app.getFetchCalls().find((c) => c.url.includes('/api/sync_session'));
      assert(timerActCall && timerSessCall, 'logTimerSession() must post to /api/sync_activity and /api/sync_session');
      const timerActBody = JSON.parse(timerActCall.options.body);
      const timerSessBody = JSON.parse(timerSessCall.options.body);
      assert(String(timerActBody.client_event_id).endsWith('_act'));
      assert(String(timerSessBody.client_event_id).endsWith('_sess'));

      burnArr = JSON.parse(app.localStorage.getItem('pulse_inapp_burn_today') || '[]');
      assert.strictEqual(burnArr.length, 3);
      const condEntry = burnArr.find((e) => e.kind === 'conditioning');
      assert(condEntry && condEntry.id === timerActBody.client_event_id);

      // All 3 count before Garmin sync matches
      assert.strictEqual(
        app.ctx.getTodayInAppBurn({ source: 'mnd_bridge', today_activities: [] }),
        strengthCal + 160 + condEntry.calories
      );

      // Deduplicate matching client_event_id / id
      assert.strictEqual(
        app.ctx.getTodayInAppBurn({
          source: 'mnd_bridge',
          today_activities: [{ id: 'g1', client_event_id: manualEntry.id, name: 'Walking' }, { id: condEntry.id, name: 'Conditioning' }]
        }),
        strengthCal,
        'Matching id / client_event_id must be deduplicated without double-counting'
      );

      // hasGarminStrength suppresses only 'strength' and 'legacy', preserving 'manual' and 'conditioning'
      app.ctx._appendInAppBurnEntry('legacy_1', 77, 'legacy', todayIso);
      assert.strictEqual(
        app.ctx.getTodayInAppBurn({
          source: 'garmin_oauth',
          today_activities: [{ id: 'g_str', name: 'Strength Training', activity_type_key: 'strength_training' }]
        }),
        160 + condEntry.calories,
        'hasGarminStrength must suppress strength + legacy while keeping manual + conditioning'
      );

      console.log('PASS [6] Array pulse_inapp_burn_today Deduplication & Garmin Suppression');
    }

    // [7] restoreActiveSessionFromLocalStorage() & readTodayExerciseSwaps()
    {
      app.localStorage.clear();
      app.eval(`
        window._userManualArchetype = false;
        athleteInjuries = { lumbar: true, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
      `);
      app.localStorage.setItem('pulse_active_session', JSON.stringify({
        date: todayIso,
        preset: 'gym',
        goal: 'recomp',
        currentExIdx: 0,
        plan: [
          { id: 'barbell_squat', name: 'Barbell Squat', targetWeight: 100, targetReps: 8, setsCount: 3, rest: '90s' },
          { id: 'barbell_bench_press', name: 'Barbell Bench Press', targetWeight: 65, targetReps: 8, setsCount: 3, rest: '90s' }
        ],
        sets: {} // 0 logged sets
      }));

      const restored = app.ctx.restoreActiveSessionFromLocalStorage();
      assert.strictEqual(restored, true, 'Must restore activeWorkoutPlan even with 0 logged sets');
      assert.strictEqual(app.eval('window._userManualArchetype'), true, 'Must set window._userManualArchetype = true');
      const restoredPlan = app.eval('activeWorkoutPlan');
      assert.strictEqual(restoredPlan.length, 2);
      assert.notStrictEqual(restoredPlan[0].id, 'barbell_squat', 'Restored session must re-apply athleteInjuries via applyJointSafeSwaps()');

      // readTodayExerciseSwaps drops stale-date and undated swaps
      app.localStorage.setItem('pulse_today_exercise_swaps', JSON.stringify({ swaps: { option_a_0: 'db_press' } }));
      assert.deepStrictEqual(plain(app.ctx.readTodayExerciseSwaps()), {});
      assert.strictEqual(app.localStorage.getItem('pulse_today_exercise_swaps'), null, 'Undated swaps must be removed');

      app.localStorage.setItem('pulse_today_exercise_swaps', JSON.stringify({ date: '2020-01-01', swaps: { option_a_0: 'db_press' } }));
      assert.deepStrictEqual(plain(app.ctx.readTodayExerciseSwaps()), {});
      assert.strictEqual(app.localStorage.getItem('pulse_today_exercise_swaps'), null, 'Stale-date swaps must be removed');

      app.ctx.writeTodayExerciseSwaps({ option_a_0: 'db_press' });
      assert.deepStrictEqual(plain(app.ctx.readTodayExerciseSwaps()), { option_a_0: 'db_press' });

      console.log('PASS [7] restoreActiveSessionFromLocalStorage() & readTodayExerciseSwaps()');
    }

    // [8] [object Object] Resolution & escapeHtml() in getEgmWorkoutBreakdown & Assessment Card
    {
      app.localStorage.clear();
      app.eval(`
        window.BAKED_LIVE_STATE.strength_prescriptions = {};
        athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
      `);
      const egm = app.ctx.getEgmWorkoutBreakdown({
        id: 'act_xss',
        name: 'Body Combat',
        subTitle: '<img src=x onerror=alert(1)>',
        calories: 320,
        avgHr: 140,
        maxHr: 170
      }, true);
      const joined = [egm.recoveryPill, egm.primaryTakeaway, ...egm.achievements, ...egm.stressors, ...egm.recoveryProtocol].join(' ');
      assert.strictEqual(joined.includes('[object Object]'), false, 'getEgmWorkoutBreakdown must never emit [object Object]');
      assert.strictEqual(joined.includes('<img src=x'), false, 'act.subTitle must be HTML-escaped');
      assert(joined.includes('&lt;img src=x onerror=alert(1)&gt;'));
      assert(joined.includes('Bench') && joined.includes('Row') && joined.includes('kg'));

      app.ctx.renderAssessmentResultCard({
        statusTitle: 'Check <script>x</script>',
        swapPrescription: '<svg onload=alert(1)>Swap</svg>',
        rootCauseText: '<b onclick=x>Cause</b>',
        banned: ['<img src=x>'],
        safe: ['Safe'],
        decompression: 'Hang'
      });
      const cardHtml = app.document.getElementById('injuryAssessmentResult').innerHTML;
      assert.strictEqual(cardHtml.includes('<svg onload'), false);
      assert.strictEqual(cardHtml.includes('<b onclick'), false);
      assert(cardHtml.includes('&lt;svg onload=alert(1)&gt;Swap&lt;/svg&gt;'));
      assert(cardHtml.includes('&lt;b onclick=x&gt;Cause&lt;/b&gt;'));

      console.log('PASS [8] [object Object] Resolution & escapeHtml() in Telemetry Cards');
    }

    // [9] renderWeeklyPatternBalance() Classifies barbell_rdl_1 -> Hinge
    {
      app.localStorage.clear();
      app.eval('recentActivitiesData = [];');
      app.localStorage.setItem('pulse_session_history', JSON.stringify([
        {
          date: new Date().toISOString(),
          details: {
            barbell_rdl_1: { logged: true, weight: 70, reps: 8 },
            barbell_rdl_2: { logged: true, weight: 70, reps: 8 }
          }
        }
      ]));
      app.ctx.renderWeeklyPatternBalance();
      const html = app.document.getElementById('weeklyPatternBalance').innerHTML;
      assert(html.includes('Hinge') && html.includes('2/8'), `Expected Hinge 2/8 in pattern balance, got: ${html}`);
      assert(html.includes('Conditioning') && html.includes('0/6'), 'barbell_rdl_1 must NOT fall into Conditioning');

      console.log('PASS [9] renderWeeklyPatternBalance() Classifies barbell_rdl_1 -> Hinge');
    }

    // [10] null Readiness Never Triggers Deloads
    {
      app.localStorage.clear();
      app.eval(`
        window.BAKED_LIVE_STATE.garmin = { training_readiness: null, sleep_score: null };
        window.athleteProfile = { readiness: null, sleepScore: null, weightKg: 80, bodyFatPct: 18, leanMassKg: 65.6 };
        athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
        gearConfig.barbell.active = true;
        currentSessionFocus = 'strength';
      `);
      app.ctx.applyCustomEquipmentAndGenerate();
      const plan = app.eval('activeWorkoutPlan');
      assert(plan.length > 0);
      assert(
        plan.every((ex) => !String(ex.rationale || '').includes('Autoregulated:')),
        'null readiness/sleep must NEVER trigger -1 set deload in applyCustomEquipmentAndGenerate()'
      );

      app.eval("window.tomorrowSleepScenario = 'good';");
      const rec = app.ctx.generateTomorrowRecommendation(null);
      assert.strictEqual(rec.presetKey, 'option_a', 'null readiness with good scenario must NOT deload to option_c');

      console.log('PASS [10] null Readiness Never Triggers Deloads');
    }

    // [11] applyJointSafeSwaps() & isExerciseContraindicated() All 6 Domains, kb_flow_*, dumbbells, Slicing & Fallback
    {
      // All 6 domains
      const domainProbes = {
        lumbar: 'barbell_squat',
        shoulders: 'barbell_bench_press',
        knees: 'goblet_squat',
        elbows: 'barbell_floor_press',
        wrists: 'narrow_pushups',
        ankles: 'speed_rope_intervals'
      };
      for (const [domain, exId] of Object.entries(domainProbes)) {
        const inj = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false, [domain]: true };
        assert.strictEqual(app.ctx.isExerciseContraindicated(exId, inj), true, `${exId} must be contraindicated for ${domain}`);
        assert.strictEqual(app.ctx.isExerciseContraindicated('kb_flow_2h_out_about', inj), true, `kb_flow_2h_* must be contraindicated for ${domain}`);
        assert.strictEqual(app.ctx.isExerciseContraindicated('kb_flow_1h_armor_chain', inj), true, `kb_flow_1h_* must be contraindicated for ${domain}`);
        const swapped = app.ctx.applyJointSafeSwaps([exId, 'deadbug_hold'], 5, inj, app.eval('gearConfig'));
        assert(!swapped.includes(exId), `Swapped list must exclude ${exId} for ${domain}`);
      }

      // Normalize requiredGear: ['dumbbells'] -> gearConfig.db
      const dbOnlyGear = {
        barbell: { active: false }, bench: { active: false }, dipbar: { active: false },
        db: { active: false, weight: '2×20kg' }, kb: { active: false },
        slamball: { active: false }, sandbag: { active: false }, ropes: { active: false }, speedrope: { active: false }
      };
      assert.strictEqual(app.ctx._hasRequiredGearForExercise({ id: 'test_db', requiredGear: ['dumbbells'] }, dbOnlyGear), false);
      dbOnlyGear.db.active = true;
      assert.strictEqual(app.ctx._hasRequiredGearForExercise({ id: 'test_db', requiredGear: ['dumbbells'] }, dbOnlyGear), true);

      // Swap BEFORE slicing 20m (3) and 45m (5) plans
      app.localStorage.setItem('pulse_today_time', '20m');
      app.eval('athleteInjuries = { lumbar: true, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };');
      app.ctx.loadDailyArchetype('option_a');
      const plan20 = app.eval('activeWorkoutPlan');
      assert.strictEqual(plan20.length, 3, '20m plan must slice to 3 exercises after swapping');
      assert(plan20.every((ex) => !app.ctx.isExerciseContraindicated(ex, app.eval('athleteInjuries'))), '20m plan must contain zero contraindicated exercises');

      app.localStorage.setItem('pulse_today_time', '45m');
      app.ctx.loadDailyArchetype('option_a');
      const plan45 = app.eval('activeWorkoutPlan');
      assert.strictEqual(plan45.length, 5, '45m plan must slice to 5 exercises after swapping');
      assert(plan45.every((ex) => !app.ctx.isExerciseContraindicated(ex, app.eval('athleteInjuries'))), '45m plan must contain zero contraindicated exercises');

      // Fallback to mobility exercises when all 6 domains are injured
      const allInj = { lumbar: true, shoulders: true, knees: true, elbows: true, wrists: true, ankles: true };
      const fallbackRes = app.ctx.applyJointSafeSwaps(['barbell_squat', 'weighted_dips', 'speed_rope_intervals'], 5, allInj, dbOnlyGear);
      assert(fallbackRes.length > 0, 'Must fall back to mobility exercises when heavily constrained');
      assert(
        fallbackRes.some((id) => ['deadbug_hold', 'glute_bridge_hold', 'zone2_flush', 'thoracic_openers'].includes(id)),
        `Expected mobility fallback, got ${JSON.stringify(fallbackRes)}`
      );

      // Reset injuries & time mode
      app.eval('athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };');
      console.log('PASS [11] applyJointSafeSwaps() & isExerciseContraindicated()');
    }

    // [12] inlineTimerState Lifecycle, Persistence & Arithmetic Catchup
    {
      app.localStorage.clear();
      app.eval(`
        activeWorkoutPlan = [
          { id: 'emom_hybrid_10', name: '10m EMOM', format: 'emom', rounds: 10, setsCount: 10, rest: '0s' },
          { id: 'barbell_squat', name: 'Barbell Squat', targetWeight: 100, targetReps: 8, setsCount: 3, rest: '90s' }
        ];
        currentExIdx = 0;
      `);
      app.ctx.renderCurrentExercise();
      app.ctx.toggleInlineTimer();
      assert.strictEqual(app.eval('inlineTimerState.running'), true);

      // Persist on same-ex.id re-render
      app.eval('inlineTimerState.elapsedSec = 25; inlineTimerState.secsLeft = 35;');
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.eval('inlineTimerState.running'), true, 'Same-ex.id re-render must preserve running inlineTimerState');
      assert.strictEqual(app.eval('inlineTimerState.elapsedSec'), 25);

      // Arithmetic catchup for EMOM (step 120s => +2 minutes => currentRound=3, secsLeft=35)
      app.eval('_stepInlineTimerSeconds(120, true)');
      assert.strictEqual(app.eval('inlineTimerState.currentRound'), 3);
      assert.strictEqual(app.eval('inlineTimerState.secsLeft'), 35);

      // Arithmetic catchup for AMRAP (O(1) math)
      app.eval(`
        stopInlineTimer();
        inlineTimerState = { exId: 'amrap_hybrid_10', format: 'amrap', phase: 'amrap', durationSec: 600, secsLeft: 600, elapsedSec: 0, amrapRounds: 0, running: true, intervalId: null };
        _stepInlineTimerSeconds(450, true);
      `);
      assert.strictEqual(app.eval('inlineTimerState.elapsedSec'), 450);
      assert.strictEqual(app.eval('inlineTimerState.secsLeft'), 150);

      // Stops when switching exercises
      app.eval('currentExIdx = 1;');
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.eval('inlineTimerState.running'), false, 'Switching exercise must stop inlineTimerState');

      // Stops on finishSession(), loadDailyArchetype(), resetActiveSession()
      app.eval('currentExIdx = 0;');
      app.ctx.renderCurrentExercise();
      app.ctx.toggleInlineTimer();
      assert.strictEqual(app.eval('inlineTimerState.running'), true);
      app.ctx.resetActiveSession();
      assert.strictEqual(app.eval('inlineTimerState.running'), false, 'resetActiveSession() must stop inlineTimerState');

      app.ctx.toggleInlineTimer();
      assert.strictEqual(app.eval('inlineTimerState.running'), true);
      app.ctx.loadDailyArchetype('option_a');
      assert.strictEqual(app.eval('inlineTimerState.running'), false, 'loadDailyArchetype() must stop inlineTimerState');

      app.eval(`
        activeWorkoutPlan = [{ id: 'emom_hybrid_10', name: '10m EMOM', format: 'emom', rounds: 10, setsCount: 10, rest: '0s' }];
        currentExIdx = 0;
      `);
      app.ctx.renderCurrentExercise();
      app.ctx.toggleInlineTimer();
      assert.strictEqual(app.eval('inlineTimerState.running'), true);
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      app.ctx.finishSession();
      assert.strictEqual(app.eval('inlineTimerState.running'), false, 'finishSession() must stop inlineTimerState');

      console.log('PASS [12] inlineTimerState Lifecycle, Persistence & Arithmetic Catchup');
    }

    // [13] logSet() Coercion, Bodyweight Copy, Warmups, PR Guards, Deload, saveEditLoadModal & db_press
    {
      app.localStorage.clear();
      // db_press getBaseReps strips "2×" in workout-catalog.js (so 2×22.5kg -> w=22 -> 8 reps, 2×16kg -> 12, 2×10kg -> 18)
      const dbPressEx = app.eval("masterExercises.find(e => e.id === 'db_press')");
      app.eval("gearConfig.db.weight = '2×22.5kg';");
      assert.strictEqual(dbPressEx.getBaseReps(), 8, 'db_press must strip 2× prefix before parseInt');
      app.eval("gearConfig.db.weight = '2×16kg';");
      assert.strictEqual(dbPressEx.getBaseReps(), 12);
      app.eval("gearConfig.db.weight = '2×10kg';");
      assert.strictEqual(dbPressEx.getBaseReps(), 18);
      app.eval("gearConfig.db.weight = '2×22.5kg';");

      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = { strength_prs: { db_press: { e1rm: 30 } } };
        window.BAKED_LIVE_STATE.strength_prescriptions = { db_press: { weight: 22.5, reps: 8, e1rm: 30 } };
        activeWorkoutPlan = [{ id: 'db_press', name: 'DB Press', targetWeight: '2x22.5kg', targetReps: 8, setsCount: 3, rest: '75s', requiredGear: ['db'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      const wEl = app.document.getElementById('wIn_0_1');
      const rEl = app.document.getElementById('rIn_0_1');
      const rowMock = app.document.createElement('div');
      rowMock.className = 'set-log-row';
      const btnMock = app.document.createElement('button');
      rowMock.appendChild(btnMock);

      // Coerces "2x22.5kg" on BOTH targetW and loggedW
      wEl.value = '2x22.5kg';
      rEl.value = '8';
      app.clearFetchCalls();
      app.setFetchHandler(async () => makeMockResponse({ success: true, result: { is_pr: false, e1rm: 28.5 } }, { status: 200 }));
      app.ctx.logSet(btnMock, 1, 'db_press', '2x22.5kg', 8);
      await flushMicrotasks();
      assert.strictEqual(app.eval("sessionLoggedSets['db_press_1'].weight"), 22.5);
      assert.strictEqual(app.eval("sessionLoggedSets['db_press_1'].target_w"), 22.5);

      // Warmup gating (< 0.75 * targetW) BEFORE _renderPrBadgeSlot & ignores 'warmup' async result
      app.eval(`
        activeWorkoutPlan = [{ id: 'barbell_squat', name: 'Barbell Squat', targetWeight: 100, targetReps: 8, setsCount: 3, rest: '120s', requiredGear: ['barbell'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
        localStorage.removeItem('pulse_strength_prescriptions');
      `);
      app.document.getElementById('prBadgeSlot').innerHTML = '';
      wEl.value = '60'; // 60 < 75
      rEl.value = '10';
      app.setFetchHandler(async () => makeMockResponse({ success: true, result: { status: 'warmup', is_pr: true, e1rm: 999 } }, { status: 200 }));
      app.ctx.logSet(btnMock, 1, 'barbell_squat', 100, 8);
      assert.strictEqual(app.document.getElementById('prBadgeSlot').innerHTML, '', 'Warmup must NOT render PR badge');
      assert.strictEqual(app.eval("sessionLoggedSets['barbell_squat_1'].is_warmup"), true);
      await flushMicrotasks();
      assert.strictEqual(app.document.getElementById('prBadgeSlot').innerHTML, '', 'Warmup async result must be ignored');
      assert.strictEqual(app.localStorage.getItem('pulse_strength_prescriptions'), null, 'Warmup must NOT mutate prescriptions');

      // Bodyweight +1 rep copy
      app.eval(`
        activeWorkoutPlan = [{ id: 'pushups_renegade', name: 'Push-Ups', targetWeight: 'Body', targetReps: 15, setsCount: 3, rest: '60s', requiredGear: ['bodyweight'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      wEl.value = 'Body';
      rEl.value = '15';
      app.ctx.logSet(btnMock, 1, 'pushups_renegade', 0, 15);
      assert(app.document.getElementById('autoregMessage').innerText.includes('+1 rep (16 reps)'));

      // Optimistic PR guard: priorBest === 0 must NOT render optimistic PR; stale _pulsePrReqSeq ignored
      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = { strength_prs: {} };
        window.BAKED_LIVE_STATE.strength_prescriptions = {};
        activeWorkoutPlan = [{ id: 'barbell_rdl', name: 'Barbell RDL', targetWeight: 100, targetReps: 8, setsCount: 3, rest: '90s', requiredGear: ['barbell'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
        localStorage.removeItem('pulse_strength_prescriptions');
      `);
      app.document.getElementById('prBadgeSlot').innerHTML = '';
      let resolveFirstPr;
      let syncSetCount = 0;
      app.setFetchHandler(async (url) => {
        if (url.includes('/api/sync_set')) {
          syncSetCount++;
          if (syncSetCount === 1) {
            return new Promise((res) => { resolveFirstPr = res; });
          }
          return makeMockResponse({ success: true, result: { is_pr: false, e1rm: 110 } }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      wEl.value = '100';
      rEl.value = '10';
      app.ctx.logSet(btnMock, 1, 'barbell_rdl', 100, 8);
      assert.strictEqual(app.document.getElementById('prBadgeSlot').innerHTML, '', 'priorBest === 0 must NOT show optimistic PR');
      // Fire second request incrementing _pulsePrReqSeq before first resolves
      app.ctx.logSet(btnMock, 1, 'barbell_rdl', 100, 8);
      await flushMicrotasks();
      resolveFirstPr(makeMockResponse({ success: true, result: { is_pr: true, e1rm: 999 } }, { status: 200 }));
      await flushMicrotasks();
      assert.strictEqual(app.document.getElementById('prBadgeSlot').innerHTML, '', 'Stale _pulsePrReqSeq response must be ignored');

      // deloadW math (10kg -> 7.5kg via 2.5kg rounding, 100kg -> 85kg)
      app.eval(`
        activeWorkoutPlan = [{ id: 'barbell_z_press', name: 'Barbell Z-Press', targetWeight: 10, targetReps: 10, setsCount: 3, rest: '60s', requiredGear: ['barbell'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      wEl.value = '10';
      rEl.value = '3'; // severe underperformance
      app.ctx.logSet(btnMock, 1, 'barbell_z_press', 10, 10);
      assert(app.document.getElementById('autoregTag').innerText.includes('7.5kg'), '10kg deload rounds cleanly to 7.5kg');

      // saveEditLoadModal() stamps last_updated & getPrescribedLoad() honors last_updated
      app.eval(`
        editLoadContext = { exId: 'barbell_squat', optId: null, exIdx: 0 };
        window.BAKED_LIVE_STATE.strength_prescriptions = {
          barbell_squat: { weight: 105, reps: 6, last_updated: '2020-01-01T00:00:00.000Z' }
        };
      `);
      app.document.getElementById('editLoadWeight').value = '112.5';
      app.document.getElementById('editLoadReps').value = '5';
      app.ctx.saveEditLoadModal();
      const savedRxMap = JSON.parse(app.localStorage.getItem('pulse_strength_prescriptions'));
      assert(savedRxMap.barbell_squat.last_updated, 'saveEditLoadModal() must stamp last_updated');
      // Make baked newer than local and verify getPrescribedLoad picks newer
      app.eval(`
        window.BAKED_LIVE_STATE.strength_prescriptions.barbell_squat = {
          weight: 120, reps: 4, last_updated: '2099-01-01T00:00:00.000Z'
        };
      `);
      const newerRx = app.ctx.getPrescribedLoad('barbell_squat');
      assert.strictEqual(newerRx.weight, 120, 'getPrescribedLoad() must prefer strictly newer last_updated');
      // Make local newer than baked
      app.eval(`
        window.BAKED_LIVE_STATE.strength_prescriptions.barbell_squat.last_updated = '2020-01-01T00:00:00.000Z';
      `);
      const localNewerRx = app.ctx.getPrescribedLoad('barbell_squat');
      assert.strictEqual(localNewerRx.weight, 112.5);

      console.log('PASS [13] logSet(), saveEditLoadModal(), getPrescribedLoad() & db_press');
    }

    // [14] Plate Calculator (<20kg, Remainders, Sets 1-4, Trailing kg)
    {
      const below = app.ctx.computeBarbellPlatesPerSide(15, 20);
      assert.strictEqual(below.valid, false);
      assert.strictEqual(below.belowBar, true);
      assert.strictEqual(below.label, 'Below 20kg bar');

      const rem = app.ctx.computeBarbellPlatesPerSide(23, 20);
      assert.strictEqual(rem.valid, true);
      assert.strictEqual(rem.remainder, 0.25);
      assert(rem.label.includes('(+0.25kg/side rem)'), `Expected remainder suffix, got: ${rem.label}`);

      const plateRow = app.document.getElementById('exPlateCalcRow');
      app.ctx._updatePlateCalcForExercise({ name: 'Barbell Squat', requiredGear: ['barbell'], targetWeight: 15 });
      assert.strictEqual(plateRow.style.display, 'block');
      assert.strictEqual(plateRow.innerText, 'Plates: Below 20kg bar');

      // Render 4 sets and verify sets 1-4 have oninput plate calc + stepSetInput preserves trailing kg
      app.eval(`
        activeWorkoutPlan = [{ id: 'barbell_squat', name: 'Barbell Squat', targetWeight: 60, targetReps: 8, setsCount: 4, rest: '90s', requiredGear: ['barbell'] }];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      app.ctx.renderCurrentExercise();
      const setRowsEl = app.document.getElementById('setRows');
      assert.strictEqual(setRowsEl.children.length, 4, 'Expected 4 set rows rendered');
      const setRowsHtml = setRowsEl.children.map((c) => c.innerHTML).join('\n');
      for (let s = 1; s <= 4; s++) {
        assert(setRowsHtml.includes(`id="wIn_0_${s}"`), `Missing wIn_0_${s}`);
        assert(setRowsHtml.includes(`oninput="_updatePlateCalcForExercise(activeWorkoutPlan[0], this.value)"`), 'Missing oninput plate calc hook');
      }

      const w4 = app.document.getElementById('wIn_0_4');
      w4.value = '60kg';
      app.ctx.stepSetInput(0, 4, 'weight', 2.5);
      assert.strictEqual(w4.value, '62.5kg', 'stepSetInput must preserve trailing kg');
      assert(plateRow.innerText.includes('20 + 1.25'), 'stepSetInput on set 4 must update plate calculator');

      console.log('PASS [14] Plate Calculator (<20kg, Remainders, Sets 1-4, Trailing kg)');
    }

    // [15] finishSession() Rest Guard, Main Timer Classes, Stopwatch O(1) & logTimerSession()
    {
      // finishSession skips rest ONLY if restTimerInterval active
      app.eval('restTimerInterval = null;');
      const toastEl = app.document.getElementById('appToast');
      toastEl.innerHTML = '';
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      app.ctx.finishSession();
      const toastTxt15 = toastEl.children.map((c) => c.textContent).join(' ');
      assert.strictEqual(toastTxt15.includes('Rest skipped'), false);

      // Main timer toggle classes + AMRAP completion reset + O(1) stopwatch
      const btnToggle = app.document.getElementById('btnTimerToggle');
      app.ctx.setTimerMode('amrap');
      assert.strictEqual(btnToggle.classList.contains('timer-paused'), true);
      assert.strictEqual(btnToggle.classList.contains('timer-running'), false);

      app.ctx.toggleTimer();
      assert.strictEqual(btnToggle.classList.contains('timer-running'), true);
      assert.strictEqual(btnToggle.classList.contains('timer-paused'), false);
      assert.strictEqual(app.document.getElementById('timerPlayIcon').innerText, '⏸');
      assert.strictEqual(app.document.getElementById('timerPlayText').innerText, 'PAUSE');

      // AMRAP completion resets play icon/text & classes
      app.eval('tSeconds = 1; stepMainTimerSeconds(1, false);');
      assert.strictEqual(app.eval('tRunning'), false);
      assert.strictEqual(btnToggle.classList.contains('timer-paused'), true);
      assert.strictEqual(btnToggle.classList.contains('timer-running'), false);
      assert.strictEqual(app.document.getElementById('timerPlayIcon').innerText, '▶');
      assert.strictEqual(app.document.getElementById('timerPlayText').innerText, 'START');

      // Stopwatch O(1)
      app.ctx.setTimerMode('stopwatch');
      app.ctx.toggleTimer();
      app.eval('stepMainTimerSeconds(3600, true);');
      assert.strictEqual(app.eval('tSeconds'), 3600);
      assert.strictEqual(app.document.getElementById('bigTimerDigits').innerText, '60:00');
      app.ctx.resetTimer();

      // logTimerSession calls renderMyNetDiaryEngine, NOT obsolete calculateDailyTargets
      assert.strictEqual(typeof app.ctx.calculateDailyTargets, 'undefined');
      const timersCode = fs.readFileSync(path.join(ROOT_DIR, 'js/workout-timers.js'), 'utf8');
      assert.strictEqual(timersCode.includes('calculateDailyTargets'), false);
      let mndRenderCalls = 0;
      app.eval('const __origRenderMnd = renderMyNetDiaryEngine; renderMyNetDiaryEngine = () => { __mndCalls++; };');
      app.ctx.__mndCalls = 0;
      app.eval('renderMyNetDiaryEngine = () => { window.__mndCalls++; };');
      app.ctx.logTimerSession();
      assert(app.ctx.__mndCalls >= 1, 'logTimerSession() must call renderMyNetDiaryEngine()');
      app.eval('renderMyNetDiaryEngine = __origRenderMnd;');

      console.log('PASS [15] finishSession() Rest Guard, Main Timer Classes, Stopwatch O(1) & logTimerSession()');
    }

    // [16] css/styles.css Tokens, Contrast & Responsive Rules
    {
      const rootMatch = stylesCss.match(/:root\s*\{([\s\S]*?)\}/);
      assert(rootMatch, ':root block missing');
      const rootBlock = rootMatch[1];
      const parseVar = (name) => {
        const m = rootBlock.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
        assert(m, `Missing CSS variable ${name}`);
        return m[1].trim();
      };
      const crimsonText = parseVar('--crimson-text');
      const violetText = parseVar('--violet-text');
      const hexToRgb = (hex) => {
        const c = hex.replace('#', '').trim();
        return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
      };
      const lum = (hex) => {
        const [r, g, b] = hexToRgb(hex).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const cr = (h1, h2) => (Math.max(lum(h1), lum(h2)) + 0.05) / (Math.min(lum(h1), lum(h2)) + 0.05);
      assert(cr(crimsonText, '#131822') >= 4.5, '--crimson-text must pass WCAG AA on #131822');
      assert(cr(violetText, '#131822') >= 4.5, '--violet-text must pass WCAG AA on #131822');

      const requiredCssPatterns = [
        /#btnTimerToggle\.timer-running\s*\{/,
        /#btnTimerToggle\.timer-paused\s*\{/,
        /\.toast\s*\{[\s\S]*?z-index:\s*100000;/,
        /\.toast\.show\s+button\.toast-action-btn\s*\{[\s\S]*?pointer-events:\s*auto;/,
        /\.floating-rest-pill\s+\.rest-pill-btn\s*\{[\s\S]*?min-height:\s*36px;/,
        /@media\s*\(max-width:\s*400px\)[\s\S]*?\.floating-rest-pill\s*\{[\s\S]*?flex-wrap:\s*wrap;/,
        /body\.workout-focus-mode\s+\.app-main\s*\{/,
        /@media\s*\(min-width:\s*900px\)[\s\S]*?\.bottom-nav\s*\{/,
        /\.modal-card\s*\{[\s\S]*?max-width:\s*440px;/,
        /\.injury-rule-card\s*\{/,
        /\.macro-remaining-pill\s+\.macro-rem-item\.fats\s*\{[\s\S]*?var\(--crimson-text\)/,
        /\.renpho-pillar-grid\s*\{/,
        /\.archetype-switcher-grid\s*\{/,
        /\.gear-preset-btns\s*\{/,
        /\.fuel-action-bar\s*\{/,
        /\.train-header-row\s*\{/,
        /\.history-scroll-box\s*\{/
      ];
      for (const rx of requiredCssPatterns) {
        assert(rx.test(stylesCss), `css/styles.css missing expected rule matching ${rx}`);
      }

      console.log('PASS [16] css/styles.css Tokens, Contrast & Responsive Rules');
    }

    // [17] index.html Attributes, Classes, Versions & 0 PII Placeholders
    {
      const expectedDetailsKeys = [
        'train_strength_progression',
        'fuel_budget_math',
        'fuel_hydration',
        'fuel_diet_strategy',
        'body_coach_briefing',
        'body_renpho_trend',
        'body_population_norms'
      ];
      for (const k of expectedDetailsKeys) {
        assert(indexHtml.includes(`data-details-key="${k}"`), `index.html missing data-details-key="${k}"`);
      }
      assert(indexHtml.includes('class="floating-rest-pill" id="floatingRestPill"'));
      assert(indexHtml.includes('class="rest-pill-label"'));
      assert(indexHtml.includes('class="rest-pill-indicator"'));
      assert(indexHtml.includes('class="rest-pill-time"'));
      assert(indexHtml.includes('class="rest-pill-actions"'));
      assert(indexHtml.includes('class="rest-pill-btn"'));
      assert(indexHtml.includes('id="fuelBaseActiveSub"'));
      assert(/id="btnTimerToggle"[^>]*class="[^"]*timer-paused/.test(indexHtml) || /class="[^"]*timer-paused[^"]*"[^>]*id="btnTimerToggle"/.test(indexHtml));
      assert(/id="telemetryOverrideErr"[^>]*var\(--crimson-text\)/.test(indexHtml));
      assert(/id="pulseAuthError"[^>]*var\(--crimson-text\)/.test(indexHtml));

      for (const s of SCRIPT_ORDER) {
        assert(indexHtml.includes(`./${s}?v=6.53`), `index.html missing ./${s}?v=6.53`);
      }
      assert(indexHtml.includes('./css/styles.css?v=6.53'));
      assert(indexHtml.includes('HYBRID ATHLETE OS • v6.53'), 'index.html boot splash must display v6.53');
      assert(indexHtml.includes('Hybrid Athlete OS • v6.53'), 'index.html Settings modal must display v6.53');
      assert.strictEqual(/Hybrid Athlete OS • v6\.1\b/.test(indexHtml), false, 'index.html must not contain stale v6.1 label');

      const piiRegex = /190\.5|6'3"|45yo|97\.70|97\.75|80\.99|81\.03|81\.0|98\.4|99\.85|@[^\s"']+\.com|GARMIN_TOKENS(?!_JSON)|renpho_creds(?!\.json)/;
      assert.strictEqual(piiRegex.test(indexHtml), false, 'index.html must contain 0 PII placeholders');

      console.log('PASS [17] index.html Attributes, Classes, Versions & 0 PII');
    }

    // [18] switchTrainView('history') Focus Mode Exit & Scoped .active
    {
      app.document.body.classList.add('workout-focus-mode');
      app.unrelatedSubviewBtn.classList.add('active');
      app.ctx.switchTrainView('history');
      assert.strictEqual(app.document.body.classList.contains('workout-focus-mode'), false, 'switchTrainView("history") must exit Focus Mode');
      assert.strictEqual(app.document.getElementById('btnTrainHistory').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('btnTrainPrescribed').classList.contains('active'), false);
      assert.strictEqual(app.unrelatedSubviewBtn.classList.contains('active'), true, 'Unrelated .btn-subview outside .train-subview-nav must keep .active');

      console.log('PASS [18] switchTrainView("history") Focus Mode Exit & Scoped .active');
    }

    // [19] <details data-details-key> Survival & renderSyncFreshnessStrip
    {
      app.detailsMap.get('fuel_budget_math').open = true;
      app.detailsMap.get('body_coach_briefing').open = false;

      app.ctx.applyLiveStateToDom({
        date: todayIso,
        last_synced: new Date().toISOString(),
        garmin: { steps: 2000, active_calories: 120 },
        mnd_logged: { date: todayIso, calories: 1200, protein_g: 120, carbs_g: 100, fat_g: 40, water_l: 1.5 }
      });
      assert.strictEqual(app.detailsMap.get('fuel_budget_math').open, true, 'applyLiveStateToDom must preserve open <details>');
      assert.strictEqual(app.detailsMap.get('body_coach_briefing').open, false);

      // renderInlineConditioningPlayer preserves open <details>
      app.eval(`
        activeWorkoutPlan = [{ id: 'kb_flow_2h_out_about', name: 'Out & About', format: 'kb_flow', durationSec: 1800, flowSteps: ['5 Swing', '5 Clean'] }];
        currentExIdx = 0;
      `);
      app.ctx.renderInlineConditioningPlayer(app.eval('activeWorkoutPlan[0]'), app.ctx.getExerciseFormatConfig(app.eval('activeWorkoutPlan[0]')));
      assert.strictEqual(app.detailsMap.get('fuel_budget_math').open, true);

      // renderSyncFreshnessStrip summary precedence
      const strip = app.document.getElementById('syncFreshnessStrip');
      app.ctx.renderSyncFreshnessStrip({
        sync_freshness: {
          garmin: { age_minutes: 12, stale: false },
          renpho: { last_checked: '2026-11-20T10:00:00Z', age_minutes: 4, stale: false, weigh_in_age_hours: 24 },
          mnd: { age_minutes: 600, stale: true }
        }
      }, { garmin: {}, renpho: {}, mnd_logged: {} });
      assert(strip.innerHTML.includes('12m ago'));
      assert(strip.innerHTML.includes('4m ago'));
      assert(strip.innerHTML.includes('1d ago'));
      assert(strip.innerHTML.includes('sync-chip stale'));

      console.log('PASS [19] <details data-details-key> Survival & renderSyncFreshnessStrip');
    }

    // [20] charts.js: Z1 Color, Snake/Camel HR, escapeHtml, Renpho Normalization, Strength Baseline & SVG Margins
    {
      // Z1 color #8b9db5 (both real hr_zones and synthetic)
      const zReal = app.ctx.getGarminHrZoneBreakdown({ hr_zones: { z1: 60, z2: 120, z3: 60, z4: 0, z5: 0 } });
      assert.strictEqual(zReal.zones.find((z) => z.num === 1).color, '#8b9db5');
      const zSynth = app.ctx.getGarminHrZoneBreakdown({ duration_min: 30, avg_hr: 110, max_hr: 135, name: 'Walk' });
      assert.strictEqual(zSynth.zones.find((z) => z.num === 1).color, '#8b9db5');

      // Snake_case & camelCase HR fields in renderHistoryList + escapeHtml + #btnTrainHistory count
      app.eval(`
        recentActivitiesData = [
          { id: 'snake1', name: '<b>Run</b>', sub_title: '<script>xss</script>', duration_min: 35, calories: 310, avg_hr: 142, max_hr: 168, aerobic_te: 3.1, anaerobic_te: 1.2 },
          { id: 'camel1', name: 'Strength', subTitle: 'Upper', durationMin: 45, calories: 280, avgHr: 118, maxHr: 148, aerobicTe: 2.2, anaerobicTe: 0.9 }
        ];
      `);
      app.ctx.renderHistoryList();
      const histBox = app.document.getElementById('trainViewHistory');
      const histHtml = histBox.children.map((c) => c.innerHTML).join('\n');
      assert.strictEqual(app.document.getElementById('btnTrainHistory').innerText, 'History (2)');
      assert.strictEqual(histHtml.includes('<script>xss</script>'), false);
      assert(histHtml.includes('&lt;script&gt;xss&lt;/script&gt;'));
      assert(histHtml.includes('142') && histHtml.includes('168') && histHtml.includes('35 min'));
      assert(histHtml.includes('118') && histHtml.includes('148') && histHtml.includes('45 min'));

      // SVG font-size >= 12.5 and padL/padR margins in HR SVG
      const hrSvg = app.ctx.generateHrSvgChart({ id: 'hr1', duration_min: 30, avg_hr: 130, max_hr: 165 });
      const hrFontSizes = [...hrSvg.matchAll(/font-size="([0-9.]+)"/g)].map((x) => Number(x[1]));
      assert(hrFontSizes.length > 0 && hrFontSizes.every((s) => s >= 12.5), `HR SVG font sizes must be >= 12.5, got ${hrFontSizes}`);

      // renderRenphoTrendChart: <2 points fallback + timestamp normalization (seconds < 1e11 vs ms) + widened padL/padR
      app.setFetchHandler(async (url) => {
        if (url.includes('/api/renpho/history')) {
          return makeMockResponse([{ timestamp: 1700000000, body_fat_pct: 18.0, lean_mass_kg: 65.0, weight_kg: 80.0 }], { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      await app.ctx.renderRenphoTrendChart({ force: true });
      assert(app.document.getElementById('renphoTrendChartContainer').innerHTML.includes('Need ≥ 2 weigh-ins'));

      app.setFetchHandler(async (url) => {
        if (url.includes('/api/renpho/history')) {
          return makeMockResponse([
            { timestamp: 1700000000, body_fat_pct: 18.5, lean_mass_kg: 65.0, weight_kg: 80.5 }, // seconds (<1e11)
            { timestamp: 1700604800000, body_fat_pct: 18.1, lean_mass_kg: 65.1, weight_kg: 80.1 } // ms (>1e11)
          ], { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      await app.ctx.renderRenphoTrendChart({ force: true });
      const renphoHtml = app.document.getElementById('renphoTrendChartContainer').innerHTML;
      assert(renphoHtml.includes('30-DAY RENPHO TREND'));
      assert(renphoHtml.includes('Fat Velocity:'));
      const renphoFontSizes = [...renphoHtml.matchAll(/font-size="([0-9.]+)"/g)].map((x) => Number(x[1]));
      assert(renphoFontSizes.every((s) => s >= 12.5), `Renpho SVG font sizes must be >= 12.5, got ${renphoFontSizes}`);
      const chartsCode = fs.readFileSync(path.join(ROOT_DIR, 'js/charts.js'), 'utf8');
      assert(/const padL = 50;[\s\S]*?const padR = 54;/.test(chartsCode), 'Renpho chart must have widened padL=50, padR=54');

      // renderStrengthProgressionChart: getAllExercises() baseline alignment & single-point coercion
      app.eval('window.BAKED_LIVE_STATE.strength_prescriptions = {};');
      app.setFetchHandler(async (url) => {
        if (url.includes('/api/strength/history')) {
          return makeMockResponse({
            exercises: {
              barbell_squat: [{ weight: 100, reps: 8, e1rm: 126.7 }]
            }
          }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      await app.ctx.renderStrengthProgressionChart({ force: true });
      const strHtml = app.document.getElementById('strengthProgressionContainer').innerHTML;
      assert(strHtml.includes('Barbell Back Squat') && strHtml.includes('126.7'));
      assert(strHtml.includes('Barbell Floor Press') && strHtml.includes('95kg × 6'));

      // No duplicate renderHistoryList() inside initPulseCharts()
      const initMatch = chartsCode.match(/function initPulseCharts\s*\(\)\s*\{([\s\S]*?)\n\}/);
      assert(initMatch && !initMatch[1].includes('renderHistoryList'), 'initPulseCharts() must NOT duplicate renderHistoryList()');

      console.log('PASS [20] charts.js Normalization, Escaping, SVG Margins & Single-Point Coercion');
    }

    // [21] sw.js Lifecycle & Top-level dismissBootSplash / forcePulseAppReload / controllerchange Toast
    {
      const swCaches = createMockCaches();
      const swListeners = new Map();
      let swFetchImpl = async () => makeMockResponse({ ok: true }, { status: 200 });

      const swContext = {
        console, URL, Promise, JSON, caches: swCaches,
        Response: (body, init) => makeMockResponse(body, init),
        fetch: (req, opts) => swFetchImpl(req, opts),
        self: null
      };
      swContext.self = {
        location: { origin: 'https://pulse.local' },
        addEventListener(type, fn) {
          if (!swListeners.has(type)) swListeners.set(type, []);
          swListeners.get(type).push(fn);
        },
        skipWaiting() {},
        clients: { claim() {} }
      };
      vm.createContext(swContext);
      vm.runInContext(swJsCode, swContext, { filename: 'sw.js' });

      assert.strictEqual(vm.runInContext('CACHE_NAME', swContext), 'pulse-hybrid-v6.53-20270101');
      assert(swJsCode.includes('Promise.resolve(self.clients.claim()).catch(() => {})'));
      assert(swJsCode.includes('.catch(() => {})'), 'cache.put() must have .catch()');

      const installPromises = [];
      for (const fn of swListeners.get('install') || []) fn({ waitUntil: (p) => installPromises.push(p) });
      await Promise.all(installPromises);

      // /sw.js bypasses respondWith
      let swHandled = false;
      for (const fn of swListeners.get('fetch') || []) {
        fn({
          request: { method: 'GET', url: 'https://pulse.local/sw.js', mode: 'same-origin' },
          respondWith: () => { swHandled = true; }
        });
      }
      assert.strictEqual(swHandled, false, '/sw.js fetch must be bypassed');

      // /?tab=fuel caches under /index.html
      let navRespPromise = null;
      swFetchImpl = async () => makeMockResponse('<html>ok</html>', { status: 200 });
      for (const fn of swListeners.get('fetch') || []) {
        fn({
          request: { method: 'GET', url: 'https://pulse.local/?tab=fuel', mode: 'navigate' },
          respondWith: (p) => { navRespPromise = p; }
        });
      }
      await navRespPromise;
      await flushMicrotasks();
      const cacheBucket = swCaches._stores.get('pulse-hybrid-v6.53-20270101');
      assert.strictEqual(cacheBucket.has('https://pulse.local/index.html'), true, '/?tab=fuel must cache under /index.html');

      // Top-level dismissBootSplash & forcePulseAppReload
      assert.strictEqual(typeof app.ctx.dismissBootSplash, 'function');
      assert.strictEqual(typeof app.ctx.forcePulseAppReload, 'function');
      const splashEl = app.document.getElementById('pulseBootSplash');
      splashEl.classList.remove('boot-splash-hidden');
      app.ctx.dismissBootSplash();
      assert.strictEqual(splashEl.classList.contains('boot-splash-hidden'), true);

      // Offline guard on forcePulseAppReload
      app.resetReloadCount();
      app.navigator.onLine = false;
      await app.ctx.forcePulseAppReload();
      assert.strictEqual(app.getReloadCount(), 0, 'forcePulseAppReload offline must NOT reload');
      const offlineToastTxt = app.document.getElementById('appToast').children.map((c) => c.textContent).join(' ');
      assert(offlineToastTxt.includes('Offline'));
      app.navigator.onLine = true;

      // Trigger window load to attach controllerchange listener, then test deferred toast when timer/sets active
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      app.triggerWindowEvent('load');
      await flushMicrotasks();

      app.resetReloadCount();
      app.eval('sessionLoggedSets = { barbell_squat_1: { logged: true } };');
      app.document.getElementById('appToast').innerHTML = '';
      app.triggerSwEvent('controllerchange');
      assert.strictEqual(app.getReloadCount(), 0, 'controllerchange with active sets must defer reload');
      const toastTxt = app.document.getElementById('appToast').children.map((c) => c.textContent).join(' ');
      assert(toastTxt.includes('App update ready'), 'Expected deferred update toast');
      assert(toastTxt.includes('Reload now'), 'Expected Reload now action button');

      console.log('PASS [21] sw.js Lifecycle, dismissBootSplash, forcePulseAppReload & controllerchange Toast');
    }

    // [22] Template-Literal HTML-Tag Integrity Regression Check
    {
      const jsDir = path.join(ROOT_DIR, 'js');
      const corruptedOpenRx = /^(iv|pan|trong|utton|etails|ummary|vg|efs|inearGradient|top|ine|ext|ath|ircle|olygon|olyline|ption|nput|abel|elect)(?=[ >\/])/;
      const corruptedCloseRx = /^(div|span|strong|button|details|summary|svg|defs|linearGradient|select|label)>/;
      for (const fname of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
        const fileLines = fs.readFileSync(path.join(jsDir, fname), 'utf8').split(/\r?\n/);
        fileLines.forEach((line, idx) => {
          assert.strictEqual(
            corruptedOpenRx.test(line) || corruptedCloseRx.test(line),
            false,
            `Corrupted truncated HTML tag in js/${fname}:${idx + 1}: ${line.slice(0, 60)}`
          );
        });
      }
      console.log('PASS [22] Template-Literal HTML-Tag Integrity Regression Check');
    }

    // [23] 1-to-1 Garmin-to-Pulse Workout Pairing & Multi-Workout Disambiguation
    {
      app.localStorage.clear();
      const kbFinishIso = new Date(2026, 10, 21, 7, 55, 10, 0).toISOString();
      const sessFinishIso = new Date(2026, 10, 21, 7, 55, 40, 0).toISOString();
      const eveningKbFinishIso = new Date(2026, 10, 21, 18, 0, 0, 0).toISOString();

      // 1. Exact bug scenario: 2 Garmin recordings (Cardio warm-up + HIIT KB Flow) + 1 Pulse KB Flow
      app.localStorage.setItem('pulse_conditioning_history', JSON.stringify([
        {
          exId: 'kb_flow_1h_combat_core',
          name: '1H Rotational Combat & Core (5L → 5R)',
          date: kbFinishIso,
          mode: 'kb_flow',
          format: 'kb_flow',
          rounds: 8,
          amrapRounds: 8,
          duration_min: 30,
          calories: 345,
          sub_title: '1H Rotational Combat & Core (5L → 5R)'
        }
      ]));

      app.eval(`
        recentActivitiesData = [
          {
            id: 'garmin_cardio_1',
            name: 'Indoor_cardio',
            activity_type_key: 'indoor_cardio',
            sub_title: 'Cardio',
            subTitle: 'Cardio',
            rawDate: '2026-11-21 07:10:00',
            date: '2026-11-21 07:10:00',
            duration_min: 12,
            durationMin: 12,
            calories: 115,
            avg_hr: 118,
            max_hr: 142,
            aerobic_te: 1.5,
            anaerobic_te: 0.4,
            source: 'garmin_oauth'
          },
          {
            id: 'garmin_hiit_2',
            name: 'Hiit',
            activity_type_key: 'hiit',
            sub_title: 'HIIT',
            subTitle: 'HIIT',
            rawDate: '2026-11-21 07:25:00',
            date: '2026-11-21 07:25:00',
            duration_min: 30,
            durationMin: 30,
            calories: 370,
            avg_hr: 146,
            max_hr: 171,
            aerobic_te: 3.1,
            anaerobic_te: 2.2,
            source: 'garmin_oauth'
          }
        ];
      `);

      const preMatchMap1 = app.ctx.buildGarminPulseMatchMap(app.eval('recentActivitiesData'));
      assert.strictEqual(preMatchMap1.has('garmin_warmup_1'), false, 'Warm-up Cardio card must NOT be matched with KB Flow');
      assert.strictEqual(preMatchMap1.has('garmin_hiit_2'), true, 'Garmin HIIT card must receive MATCHED WITH PULSE');

      app.ctx.renderHistoryList();
      const histBox1 = app.document.getElementById('trainViewHistory');
      assert.strictEqual(histBox1.children.length, 1, 'Back-to-back 12m warm-up + 30m HIIT should group into 1 combined card');
      const cardCombinedHtml1 = histBox1.children[0].innerHTML;
      const matchBadgeCount1 = (cardCombinedHtml1.match(/MATCHED WITH PULSE/g) || []).length;
      assert.strictEqual(matchBadgeCount1, 1, `MATCHED WITH PULSE must appear exactly once, got ${matchBadgeCount1}`);
      assert(cardCombinedHtml1.includes('Warm-Up Paired'), 'Combined card must display paired warm-up badge');
      assert(cardCombinedHtml1.includes('1H Rotational Combat &amp; Core') || cardCombinedHtml1.includes('1H Rotational Combat & Core'), 'HIIT title should reflect 1H Rotational Combat & Core');
      assert(cardCombinedHtml1.includes('(Garmin HIIT)'), 'HIIT generic title should promote matched Pulse title with (Garmin HIIT)');

      // 2. Annotated warm-up isolation (even when HIIT card is absent)
      const isolatedWarmup = {
        id: 'garmin_warmup_only',
        name: 'Indoor_cardio',
        activity_type_key: 'indoor_cardio',
        sub_title: 'Warm-up: skipping and 2 warm-up tracks from Body Combat',
        subTitle: 'Warm-up: skipping and 2 warm-up tracks from Body Combat',
        user_notes: 'Warm-up: skipping and 2 warm-up tracks from Body Combat',
        rawDate: '2026-11-21 07:10:00',
        date: '2026-11-21 07:10:00',
        duration_min: 12,
        calories: 115,
        source: 'garmin_oauth'
      };
      assert.strictEqual(app.ctx.getMatchedPulseSessionForGarmin(isolatedWarmup, [isolatedWarmup]), null, 'Annotated skipping/Body Combat warm-up must NEVER match KB Flow even alone');

      // 3. Collapsed duplicate pulse_conditioning_history + pulse_session_history
      app.localStorage.setItem('pulse_session_history', JSON.stringify([
        {
          id: 'sess_kb_1',
          client_event_id: 'sess_kb_1',
          date: sessFinishIso,
          title: 'OPTION KB: 1H FLOW (30M)',
          preset: 'custom',
          calories: 345,
          details: {
            kb_flow_1h_combat_core_1: {
              exercise_id: 'kb_flow_1h_combat_core',
              weight: '20kg',
              reps: '8 rds (7200kg)',
              logged: true,
              format: 'kb_flow',
              durationSec: 1800,
              estBurn: 345
            }
          }
        }
      ]));
      const preMatchMap3 = app.ctx.buildGarminPulseMatchMap(app.eval('recentActivitiesData'));
      assert.strictEqual(preMatchMap3.has('garmin_warmup_1'), false, 'Warm-up must remain unmatched when both conditioning and session history exist for same workout');
      assert.strictEqual(preMatchMap3.has('garmin_hiit_2'), true, 'HIIT card must still be the sole matched card');
      app.ctx.renderHistoryList();
      const histBox3 = app.document.getElementById('trainViewHistory');
      assert.strictEqual(histBox3.children.length, 1, 'Paired warm-up and HIIT must render as 1 grouped card');
      assert.strictEqual(histBox3.children[0].innerHTML.includes('MATCHED WITH PULSE'), true, 'Combined card must retain HIIT pulse match');

      // 4. Time-window enforcement (> 2h separation must never match)
      app.localStorage.setItem('pulse_session_history', '[]');
      app.localStorage.setItem('pulse_conditioning_history', JSON.stringify([
        {
          exId: 'kb_flow_1h_combat_core',
          name: '1H Rotational Combat & Core (5L → 5R)',
          date: eveningKbFinishIso,
          mode: 'kb_flow',
          format: 'kb_flow',
          rounds: 7,
          duration_min: 30,
          calories: 320
        }
      ]));
      const morningOnly = {
        id: 'garmin_morning_gap',
        name: 'Hiit',
        activity_type_key: 'hiit',
        sub_title: 'HIIT',
        rawDate: '2026-11-21 07:00:00',
        date: '2026-11-21 07:00:00',
        duration_min: 15,
        calories: 160,
        source: 'garmin_oauth'
      };
      assert.strictEqual(app.ctx.getMatchedPulseSessionForGarmin(morningOnly, [morningOnly]), null, 'Activity > 2h away from Pulse session must NOT match');

      // 5. Manual app entry exclusion & footer label
      app.localStorage.setItem('pulse_conditioning_history', JSON.stringify([
        {
          exId: 'kb_flow_1h_combat_core',
          name: '1H Rotational Combat & Core (5L → 5R)',
          date: kbFinishIso,
          mode: 'kb_flow',
          format: 'kb_flow',
          rounds: 8,
          duration_min: 30,
          calories: 345
        }
      ]));
      const manualAct = {
        id: 'manual_123',
        name: 'Conditioning',
        sub_title: 'HIIT • 8 Rounds (30m)',
        rawDate: '2026-11-21 07:25:00',
        date: '2026-11-21 07:25:00',
        duration_min: 30,
        calories: 345,
        source: 'manual_app_entry'
      };
      app.eval(`recentActivitiesData = [${JSON.stringify(manualAct)}];`);
      assert.strictEqual(app.ctx.buildGarminPulseMatchMap([manualAct]).size, 0, 'manual_app_entry must never be matched as a Garmin recording');
      app.ctx.renderHistoryList();
      const manualCardHtml = app.document.getElementById('trainViewHistory').children[0].innerHTML;
      assert(manualCardHtml.includes('Pulse Logged Entry • ID: manual_123'), 'manual_app_entry footer must show Pulse Logged Entry instead of Garmin Telemetry');

      // 6. Manual 1-tap unlinkGarminPulseMatch & linkGarminPulseMatch
      app.eval(`
        recentActivitiesData = [
          {
            id: 'garmin_cardio_1',
            name: 'Indoor_cardio',
            activity_type_key: 'indoor_cardio',
            sub_title: 'Cardio',
            rawDate: '2026-11-21 07:10:00',
            date: '2026-11-21 07:10:00',
            duration_min: 12,
            calories: 115,
            source: 'garmin_oauth'
          },
          {
            id: 'garmin_hiit_2',
            name: 'Hiit',
            activity_type_key: 'hiit',
            sub_title: 'HIIT',
            rawDate: '2026-11-21 07:25:00',
            date: '2026-11-21 07:25:00',
            duration_min: 30,
            calories: 370,
            source: 'garmin_oauth'
          }
        ];
      `);
      app.ctx.unlinkGarminPulseMatch('garmin_hiit_2');
      const unlinkedMap = app.ctx.buildGarminPulseMatchMap(app.eval('recentActivitiesData'));
      assert.strictEqual(unlinkedMap.size, 0, 'Unlinking HIIT card must yield 0 matches (must not cascade to Cardio card)');
      const unlinkedBox = app.document.getElementById('trainViewHistory');
      const unlinkedHtmlAll = unlinkedBox.children.map((c) => c.innerHTML).join('\n');
      assert.strictEqual((unlinkedHtmlAll.match(/MATCHED WITH PULSE/g) || []).length, 0, 'Unlinking HIIT card must yield 0 matches (must not cascade to Cardio card)');
      assert(unlinkedBox.children[0].innerHTML.includes('Link Pulse'), 'Unlinked grouped HIIT card must render Link Pulse button when unclaimed same-day Pulse workout exists');

      const linkKey = `cond:kb_flow_1h_combat_core:${kbFinishIso}`;
      app.ctx.linkGarminPulseMatch('garmin_hiit_2', linkKey);
      const relinkedMap = app.ctx.buildGarminPulseMatchMap(app.eval('recentActivitiesData'));
      assert.strictEqual(relinkedMap.has('garmin_cardio_1'), false, 'Cardio card must stay unmatched after re-linking HIIT');
      assert.strictEqual(relinkedMap.has('garmin_hiit_2'), true, 'HIIT card must be matched again after linkGarminPulseMatch');
      const relinkedBox = app.document.getElementById('trainViewHistory');
      assert.strictEqual(relinkedBox.children[0].innerHTML.includes('MATCHED WITH PULSE'), true, 'Grouped HIIT card must be matched again after linkGarminPulseMatch');

      app.localStorage.clear();
      app.eval('recentActivitiesData = [];');
      console.log('PASS [23] 1-to-1 Garmin-to-Pulse Workout Pairing & Multi-Workout Disambiguation');
    }

    // [24] Out-of-Bounds currentExIdx, Corrupt v5.38 Session Recovery & Boot Splash Safety
    {
      app.localStorage.clear();

      // 1. Out-of-bounds currentExIdx (e.g. saved idx 3 / 99 on 2-item plan) clamps to 0 instead of throwing undefined.rest
      app.eval(`
        activeWorkoutPlan = [
          { id: 'barbell_squat', name: 'Barbell Back Squat', setsCount: 3, targetReps: 8, targetWeight: 80, family: 'squat', rest: '90s' },
          { id: 'barbell_bench_press', name: 'Barbell Bench Press', setsCount: 3, targetReps: 8, targetWeight: 70, family: 'horizontal_push', rest: '90s' }
        ];
        currentExIdx = 3;
      `);
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.eval('currentExIdx'), 0, 'Out-of-bounds currentExIdx=3 must clamp to 0');
      app.eval('currentExIdx = 99;');
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.eval('currentExIdx'), 0, 'Out-of-bounds currentExIdx=99 must clamp to 0');

      // 2. Null slot at index 0 + missing rest field jumps to index 1 and renders cleanly
      app.eval(`
        activeWorkoutPlan = [
          null,
          { id: 'barbell_squat', name: 'Barbell Back Squat', setsCount: 3, targetReps: 8, targetWeight: 80, family: 'squat' }
        ];
        currentExIdx = 0;
      `);
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.eval('currentExIdx'), 1, 'Null entry at index 0 must advance currentExIdx to valid index 1');
      assert.strictEqual(app.document.getElementById('exRestTarget').innerText, 'Rest: 60s', 'Missing ex.rest must safely default to 60s');

      // 3. Corrupt legacy pulse_active_session ([null, {}]) removes bad session, preserves activeWorkoutPlan, returns false
      const todayIso24 = app.ctx.getLocalDateStr();
      app.localStorage.setItem('pulse_active_session', JSON.stringify({
        date: todayIso24,
        currentExIdx: 3,
        plan: [null, {}]
      }));
      const restoredBad = app.ctx.restoreActiveSessionFromLocalStorage();
      assert.strictEqual(restoredBad, false, 'Corrupt plan [null, {}] must return false');
      assert.strictEqual(app.localStorage.getItem('pulse_active_session'), null, 'Corrupt pulse_active_session must be removed from localStorage');
      assert.strictEqual(app.eval('activeWorkoutPlan.length'), 2, 'Existing activeWorkoutPlan must remain intact when corrupt session is rejected');

      // 4. js/telemetry.js schedules dismissBootSplash BEFORE renderCurrentExercise inside load handler
      const telemetrySrc = fs.readFileSync(path.join(ROOT_DIR, 'js', 'telemetry.js'), 'utf8');
      const loadStart = telemetrySrc.indexOf("window.addEventListener('load'");
      const splashPos = telemetrySrc.indexOf('setTimeout(window.dismissBootSplash, 1650)', loadStart);
      const renderExPos = telemetrySrc.indexOf('renderCurrentExercise();', loadStart);
      assert(loadStart >= 0 && splashPos > loadStart && renderExPos > splashPos, 'setTimeout(window.dismissBootSplash, 1650) must be scheduled before renderCurrentExercise() on load');

      app.localStorage.clear();
      console.log('PASS [24] Out-of-Bounds currentExIdx, Corrupt v5.38 Session Recovery & Boot Splash Safety');
    }

    // [25] Nutrition Quality Audit startMonth ReferenceError & loadLiveState Pre-Fetch Resilience
    {
      app.localStorage.clear();
      const totals25 = { calories: 2150, protein: 195, carbs: 210, fat: 64, fiber: 34, sodium: 1800, water: 2.5 };
      const meals25 = {
        breakfast: { items: [{ name: 'Jumbo Oats', cals: 300, p: 10, c: 54, f: 5 }] },
        lunch: { items: [{ name: 'Chicken Salad', cals: 500, p: 55, c: 20, f: 15 }] },
        dinner: { items: [] },
        snacks: { items: [] }
      };

      // 1a. Single-month multi-day flax history must render without ReferenceError and format "(Nov 12, 15)"
      app.eval(`
        window.nutritionAuditWindowMode = '10d';
        window.BAKED_LIVE_STATE.date = '2026-11-16';
        myNetDiaryData.history = {
          days: [
            { date: '2026-11-12', calories: 2100, protein: 190, carbs: 200, fat: 72, fiber: 35, items: [{ name: 'Cold Milled Flaxseed/Almonds', cals: 150, p: 5, c: 3, f: 13 }] },
            { date: '2026-11-14', calories: 2050, protein: 185, carbs: 195, fat: 52, fiber: 30, items: [{ name: 'Chicken Breast', cals: 400, p: 60, c: 0, f: 8 }] },
            { date: '2026-11-15', calories: 2200, protein: 195, carbs: 215, fat: 74, fiber: 36, items: [{ name: 'Walnuts & Flaxseed Mix', cals: 160, p: 4, c: 3, f: 14 }] },
            { date: '2026-11-16', calories: 2150, protein: 195, carbs: 210, fat: 64, fiber: 34, items: [{ name: 'Jumbo Oats', cals: 300, p: 10, c: 54, f: 5 }] }
          ]
        };
      `);
      app.ctx.renderNutritionQualityAudit(totals25, meals25, 2150, 195, 210, 64, 34, 1800, 2.5, 2200, 195, 220, 75);
      const auditHtmlSingle = app.document.getElementById('nutritionQualityAuditCard').innerHTML;
      assert(auditHtmlSingle.includes('(Nov 12, 15)'), `Single-month flax dates must include "(Nov 12, 15)", got: ${auditHtmlSingle.slice(0, 500)}`);

      // 1b. Cross-month flax history must include full month labels "(Oct 30, Nov 2)"
      app.eval(`
        window.nutritionAuditWindowMode = '10d';
        window.BAKED_LIVE_STATE.date = '2026-11-03';
        myNetDiaryData.history = {
          days: [
            { date: '2026-10-30', calories: 2100, protein: 190, carbs: 200, fat: 72, fiber: 35, items: [{ name: 'Cold Milled Flaxseed/Almonds', cals: 150, p: 5, c: 3, f: 13 }] },
            { date: '2026-11-02', calories: 2200, protein: 195, carbs: 215, fat: 74, fiber: 36, items: [{ name: 'Walnuts & Flaxseed Mix', cals: 160, p: 4, c: 3, f: 14 }] },
            { date: '2026-11-03', calories: 2150, protein: 195, carbs: 210, fat: 64, fiber: 34, items: [{ name: 'Jumbo Oats', cals: 300, p: 10, c: 54, f: 5 }] }
          ]
        };
      `);
      app.ctx.renderNutritionQualityAudit(totals25, meals25, 2150, 195, 210, 64, 34, 1800, 2.5, 2200, 195, 220, 75);
      const auditHtmlCross = app.document.getElementById('nutritionQualityAuditCard').innerHTML;
      assert(auditHtmlCross.includes('(Oct 30, Nov 2)'), `Cross-month flax dates must include "(Oct 30, Nov 2)"`);

      // 2. loadLiveState() must STILL call /api/live_state even if pre-fetch render step fails
      app.clearFetchCalls();
      let liveStateFetched = false;
      app.setFetchHandler(async (url) => {
        if (String(url).includes('/api/live_state')) {
          liveStateFetched = true;
          return makeMockResponse({ date: todayIso, last_synced: `${todayIso}T11:00:00Z`, garmin: { training_readiness: 80 } }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      app.eval(`
        window.__origRecordDailyBiometricSnapshot25 = recordDailyBiometricSnapshot;
        window.__origRenderMyNetDiaryEngine25 = renderMyNetDiaryEngine;
        let _snapCalls25 = 0;
        recordDailyBiometricSnapshot = function() {
          _snapCalls25++;
          if (_snapCalls25 === 1) throw new Error('Simulated pre-fetch DOM/storage error');
        };
        renderMyNetDiaryEngine = function() {
          throw new Error('Simulated MND render error');
        };
      `);
      try {
        await app.ctx.loadLiveState({ silent: false });
      } finally {
        app.eval(`
          if (window.__origRecordDailyBiometricSnapshot25) recordDailyBiometricSnapshot = window.__origRecordDailyBiometricSnapshot25;
          if (window.__origRenderMyNetDiaryEngine25) renderMyNetDiaryEngine = window.__origRenderMyNetDiaryEngine25;
          delete window.__origRecordDailyBiometricSnapshot25;
          delete window.__origRenderMyNetDiaryEngine25;
        `);
      }
      assert.strictEqual(liveStateFetched, true, 'loadLiveState() must still fetch /api/live_state even when pre-fetch applyLiveStateToDom throws');
      assert(app.getFetchCalls().some((c) => String(c.url).includes('/api/live_state')), 'Fetch log must include /api/live_state');

      app.localStorage.clear();
      console.log('PASS [25] Nutrition Quality Audit startMonth Fix & loadLiveState Pre-Fetch Resilience');
    }

    // [26] Earned Flex & Planned Banking UI, XSS Escaping, Scale Shield, Targets Parity & Rollover
    {
      app.localStorage.clear();

      // 1. Unlocked Flex Meal state
      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'unlocked',
          recommended_mode: 'flex_meal',
          eligible_modes: ['flex_snack', 'flex_meal'],
          tier_bonuses: { flex_snack: 250, flex_meal: 550 },
          suggested_bonus_kcal: 550,
          tdee_ref: 2740,
          streak: {
            clean_days_7d: 5,
            banked_7d_kcal: 1950,
            day_chips: [{ date: todayIso, state: 'clean', calories: 2100, protein_g: 205 }]
          },
          active_today: { active: false, bonus_kcal: 0, deduction_kcal: 0 },
          planned_bank: { active: false },
          scale_shield: { active: false },
          reason: '5/7 clean logged days — Flex Meal unlocked.'
        }
      });
      const flexHtmlUnlocked = app.document.getElementById('flexRefeedCard').innerHTML;
      assert(flexHtmlUnlocked.includes('Flex Meal Earned'));
      assert(flexHtmlUnlocked.includes('Use Flex Meal (+550 kcal)'));

      // 2. Banking In Progress with hostile XSS label escaped
      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'banking_in_progress',
          recommended_mode: null,
          eligible_modes: [],
          tier_bonuses: {},
          tdee_ref: 2740,
          streak: { clean_days_7d: 3, banked_7d_kcal: 900, day_chips: [] },
          active_today: { active: false, bonus_kcal: 0, deduction_kcal: 120 },
          planned_bank: {
            active: true,
            target_date: todayIso,
            target_kcal: 600,
            actual_banked_kcal: 240,
            daily_deduction_today: 120,
            days_remaining: 3,
            label: '<img src=x onerror=alert(1)>Sat Pizza'
          },
          scale_shield: { active: false },
          reason: 'Banking active.'
        }
      });
      const flexHtmlBank = app.document.getElementById('flexRefeedCard').innerHTML;
      assert.strictEqual(flexHtmlBank.includes('<img src=x'), false, 'Planned bank label must be HTML-escaped');
      assert(flexHtmlBank.includes('&lt;img src=x onerror=alert(1)&gt;Sat Pizza'));
      assert(flexHtmlBank.includes('Banking 3d left'));
      assert(flexHtmlBank.includes('Cancel Plan'));

      // 3. Claimed Today & Cooldown & Building states
      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'claimed_today',
          recommended_mode: 'flex_meal',
          tier_bonuses: {},
          tdee_ref: 2740,
          streak: { clean_days_7d: 5, banked_7d_kcal: 1950, day_chips: [] },
          active_today: { active: true, claim_id: 'flx_1', mode: 'flex_meal', bonus_kcal: 550 },
          planned_bank: { active: false },
          scale_shield: { active: true, claim_mode: 'flex_meal', hours_remaining: 48, note: 'Glycogen retention notice' },
          reason: 'Active today.'
        }
      });
      assert(app.document.getElementById('flexRefeedCard').innerHTML.includes('Undo Today'));

      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'cooldown',
          tier_bonuses: {},
          tdee_ref: 2740,
          streak: { clean_days_7d: 5, banked_7d_kcal: 1950, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: false },
          scale_shield: { active: false },
          reason: 'Cooldown active.'
        }
      });
      assert(app.document.getElementById('flexRefeedCard').innerHTML.includes('Cooldown'));

      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'building',
          tier_bonuses: {},
          tdee_ref: 2740,
          streak: { clean_days_7d: 1, banked_7d_kcal: 350, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: false },
          scale_shield: { active: false },
          reason: 'Building streak.'
        }
      });
      assert(app.document.getElementById('flexRefeedCard').innerHTML.includes('Building'));

      // 4. 48-hour Scale Shield visibility
      app.ctx.renderPostRefeedScaleShield({
        flex_refeed: {
          scale_shield: {
            active: true,
            claim_mode: 'flex_meal',
            hours_remaining: 36,
            note: 'Expected +0.5–1.2 kg water retention.'
          }
        }
      });
      assert(app.document.getElementById('postRefeedScaleShield').innerHTML.includes('Scale Shield Active'));
      assert.strictEqual(app.document.getElementById('todayScaleShieldPill').style.display, 'inline-block');
      assert(app.document.getElementById('todayScaleShieldPill').innerText.includes('36h'));

      app.ctx.renderPostRefeedScaleShield({ flex_refeed: { scale_shield: { active: false } } });
      assert.strictEqual(app.document.getElementById('postRefeedScaleShield').innerHTML, '');
      assert.strictEqual(app.document.getElementById('todayScaleShieldPill').style.display, 'none');

      // 5. Target parity: active +550 boost and -120 banking trim keep protein_target_g locked
      app.eval(`
        window.BAKED_LIVE_STATE.date = '${todayIso}';
        window.BAKED_LIVE_STATE.garmin = { active_calories: 0, today_activities: [] };
        window.BAKED_LIVE_STATE.nutrition = {
          base_calorie_target: 2092,
          calorie_target: 2642,
          base_protein_target_g: 200,
          protein_target_g: 200,
          flex_active: { date: '${todayIso}', type: 'claim', mode: 'flex_meal', adjustment_kcal: 550, carb_delta_g: 89, fat_delta_g: 21, label: 'Flex Meal (+550 kcal)' }
        };
      `);
      assert.strictEqual(app.ctx.getCanonicalDailyCalorieTarget(), 2642);
      const targetsBoost = app.ctx._resolveComputedFuelTargets({ goalKey: 'recomp', dietStrategy: 'balanced' });
      assert.strictEqual(targetsBoost.calorie_target, 2642);
      assert.strictEqual(targetsBoost.protein_target_g, 200, 'Protein anchor must remain locked on Flex Meal boost');

      app.eval(`
        window.BAKED_LIVE_STATE.nutrition = {
          base_calorie_target: 2092,
          calorie_target: 1972,
          base_protein_target_g: 200,
          protein_target_g: 200,
          flex_active: { date: '${todayIso}', type: 'bank_deduction', mode: 'planned_bank', adjustment_kcal: -120, carb_delta_g: -18, fat_delta_g: -5, label: 'Banking -120 kcal' }
        };
      `);
      assert.strictEqual(app.ctx.getCanonicalDailyCalorieTarget(), 1972);
      const targetsBank = app.ctx._resolveComputedFuelTargets({ goalKey: 'recomp', dietStrategy: 'balanced' });
      assert.strictEqual(targetsBank.calorie_target, 1972);
      assert.strictEqual(targetsBank.protein_target_g, 200, 'Protein anchor must remain locked on Banking deduction');

      // 6. UK midnight rollover must clear stale flex_active
      const staleFlexApp = createAppHarness({
        preInitLocalStorage: {
          pulse_cached_live_state: JSON.stringify({
            date: '2020-01-01',
            nutrition: {
              base_calorie_target: 2092,
              calorie_target: 2642,
              base_protein_target_g: 200,
              protein_target_g: 200,
              flex_active: { date: '2020-01-01', adjustment_kcal: 550 }
            }
          })
        }
      });
      try {
        const rolledNut = staleFlexApp.eval('window.BAKED_LIVE_STATE.nutrition');
        assert.strictEqual(rolledNut.flex_active, null, 'UK midnight rollover must clear stale nutrition.flex_active');
        assert.strictEqual(rolledNut.calorie_target, 2092);
      } finally {
        staleFlexApp.cleanupTimers();
      }

      // 7. Zero hardcoded hex in new Flex & Scale Shield CSS section
      const flexCssStart = stylesCss.indexOf('/* ==================== FLEX, REFEED & SCALE SHIELD TOKENS');
      assert(flexCssStart > 0, 'Expected Flex CSS tokens section in css/styles.css');
      const flexCss = stylesCss.slice(flexCssStart);
      assert.strictEqual(/#[0-9a-fA-F]{3,8}\b/.test(flexCss), false, 'New Flex/Shield CSS must contain zero hardcoded hex colors');

      app.localStorage.clear();
      console.log('PASS [26] Earned Flex & Planned Banking UI, XSS, Scale Shield, Parity & Rollover');
    }

    // [27] Fuel Tab 3-Subview Consolidation, Action-First Macros, Multi-Metric Chart & Dynamic Strategy Copy
    {
      app.localStorage.clear();

      // 1. Subview switcher isolation from Train subviews
      const btnTrainHist = app.document.getElementById('btnTrainHistory');
      const btnTrainPres = app.document.getElementById('btnTrainPrescribed');
      btnTrainHist.classList.add('active');
      btnTrainPres.classList.remove('active');

      app.ctx.switchFuelView('trends');
      assert.strictEqual(app.document.getElementById('btnFuelTrends').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('fuelViewTrends').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('fuelViewToday').classList.contains('active'), false);
      assert.strictEqual(btnTrainHist.classList.contains('active'), true, 'switchFuelView must not alter .train-subview-nav buttons');

      app.ctx.switchFuelView('plan');
      assert.strictEqual(app.document.getElementById('btnFuelPlan').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('fuelViewPlan').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('fuelViewTrends').classList.contains('active'), false);

      app.ctx.switchFuelView('today');
      assert.strictEqual(app.document.getElementById('btnFuelToday').classList.contains('active'), true);
      assert.strictEqual(app.document.getElementById('fuelViewToday').classList.contains('active'), true);

      // 2. Action-first macro mode (remaining default <-> consumed toggle + persistence)
      app.eval(`
        fuelMacroDisplayMode = 'remaining';
        window.BAKED_LIVE_STATE.date = '${todayIso}';
        window.BAKED_LIVE_STATE.garmin = { active_calories: 0, today_activities: [] };
        window.BAKED_LIVE_STATE.nutrition = { base_calorie_target: 2092, calorie_target: 2092, base_protein_target_g: 200, protein_target_g: 200 };
        myNetDiaryData = {
          date: '${todayIso}',
          targets: { calories: 2092, protein: 200, carbs: 200, fat: 65 },
          totals: { calories: 1450, protein: 145, carbs: 140, fat: 40, fiber: 28, sodium: 1650, water: 1.5 },
          history: DEFAULT_MND_10D_HISTORY,
          meals: {
            breakfast: { name: 'Breakfast', time: '08:00', calories: 550, protein: 45, carbs: 60, fat: 15, items: [{ name: 'Jumbo Oats', cals: 300, p: 10, c: 54, f: 5 }] },
            lunch: { name: 'Lunch', time: '13:00', calories: 900, protein: 100, carbs: 80, fat: 25, items: [{ name: 'Chicken Breast', cals: 400, p: 70, c: 0, f: 8 }] },
            dinner: { name: 'Dinner', time: 'Pending', calories: 0, protein: 0, carbs: 0, fat: 0, items: [] },
            snacks: { name: 'Snacks & Hydration', time: 'Pending', calories: 0, protein: 0, carbs: 0, fat: 0, items: [] }
          }
        };
      `);
      app.ctx.renderMyNetDiaryEngine();
      assert.strictEqual(app.document.getElementById('macroProtein').innerText, '55g left');
      assert.strictEqual(app.document.getElementById('fuelMicroWaterVal').innerText, '1.5L');
      assert.strictEqual(app.document.getElementById('fuelMicroFiberVal').innerText, '28g');
      assert.strictEqual(app.document.getElementById('fuelMicroSodiumVal').innerText, '1,650mg');

      app.ctx.toggleFuelMacroDisplayMode();
      assert.strictEqual(app.localStorage.getItem('pulse_fuel_macro_mode'), 'consumed');
      assert.strictEqual(app.document.getElementById('macroProtein').innerText, '145g');
      app.ctx.toggleFuelMacroDisplayMode();
      assert.strictEqual(app.localStorage.getItem('pulse_fuel_macro_mode'), 'remaining');

      app.eval('myNetDiaryData.totals.protein = 205;');
      app.ctx.updateRunwayUI();
      assert.strictEqual(app.document.getElementById('macroProtein').innerText, '✓ Met');

      // Inline hydration update
      app.setFetchHandler(async () => makeMockResponse({ success: true }, { status: 200 }));
      await app.ctx.quickAddHydration(500);
      assert.strictEqual(app.document.getElementById('fuelMicroWaterVal').innerText, '2.0L');

      // 3. Conditional Today Flex Banner
      const flexBanner = app.document.getElementById('fuelTodayFlexBanner');
      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'unlocked',
          recommended_mode: 'flex_meal',
          tier_bonuses: { flex_meal: 550 },
          streak: { clean_days_7d: 5, banked_7d_kcal: 1900, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: false }
        }
      });
      assert.strictEqual(flexBanner.style.display, 'block');
      assert(flexBanner.innerHTML.includes('Flex Meal Earned (+550 kcal)'));

      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'banking_in_progress',
          streak: { clean_days_7d: 3, banked_7d_kcal: 800, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: true, target_date: todayIso, target_kcal: 600, actual_banked_kcal: 240, daily_deduction_today: 120, days_remaining: 3, label: '<b>Night</b>' }
        }
      });
      assert.strictEqual(flexBanner.style.display, 'block');
      assert.strictEqual(flexBanner.innerHTML.includes('<b>Night</b>'), false);
      assert(flexBanner.innerHTML.includes('&lt;b&gt;Night&lt;/b&gt;'));

      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso,
          status: 'building',
          streak: { clean_days_7d: 1, banked_7d_kcal: 200, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: false }
        }
      });
      assert.strictEqual(flexBanner.style.display, 'none');
      assert.strictEqual(flexBanner.innerHTML, '');

      // 4. Collapsed-by-default meals + open-slot persistence + Expand/Collapse All
      const streamEl = app.document.getElementById('mndMealsStreamContainer');
      app.eval('_openMealSlots.clear();');
      app.ctx.renderMndMealStream();
      assert.strictEqual(streamEl.children.length, 4);
      assert.strictEqual(streamEl.children[0].classList.contains('is-open'), false, 'Logged breakfast must default collapsed');
      assert(streamEl.children[0].innerHTML.includes('style="display:none;"'));

      const firstHeader = streamEl.children[0].querySelector('.meal-card-header');
      app.ctx.toggleMealAccordion(firstHeader);
      assert.strictEqual(streamEl.children[0].classList.contains('is-open'), true);
      app.ctx.renderMndMealStream();
      assert.strictEqual(streamEl.children[0].classList.contains('is-open'), true, 'Open meal slot must persist across re-renders');

      app.ctx.toggleAllMealAccordions();
      assert.strictEqual(streamEl.children[1].classList.contains('is-open'), true, 'Expand All must open all logged meals');
      assert.strictEqual(app.document.getElementById('btnToggleAllMeals').innerText, 'Collapse All');
      app.ctx.toggleAllMealAccordions();
      assert.strictEqual(streamEl.children[0].classList.contains('is-open'), false, 'Collapse All must collapse logged meals');
      assert.strictEqual(app.document.getElementById('btnToggleAllMeals').innerText, 'Expand All');

      // 5. Interactive multi-metric chart, comparison table, 2x2 scorecard & clean copy
      app.eval(`
        window.nutritionAuditWindowMode = '10d';
        window.BAKED_LIVE_STATE.date = '2026-11-16';
        myNetDiaryData.history = {
          days: [
            { date: '2026-11-12', calories: 2100, protein: 190, carbs: 200, fat: 72, fiber: 35, items: [{ name: 'Cold Milled Flaxseed/Almonds', cals: 150, p: 5, c: 3, f: 13 }] },
            { date: '2026-11-15', calories: 2200, protein: 195, carbs: 215, fat: 74, fiber: 36, items: [{ name: 'Walnuts & Flaxseed Mix', cals: 160, p: 4, c: 3, f: 14 }] },
            { date: '2026-11-16', calories: 2150, protein: 195, carbs: 210, fat: 64, fiber: 34, items: [{ name: 'Jumbo Oats', cals: 300, p: 10, c: 54, f: 5 }] }
          ]
        };
      `);
      app.ctx.setNutritionChartMetric('protein');
      app.ctx.selectNutritionChartDay('2026-11-12');
      const auditHtml = app.document.getElementById('nutritionQualityAuditCard').innerHTML;
      assert(auditHtml.includes('fuel-compare-table'), 'Trends view must render comparison table');
      assert(auditHtml.includes('fuel-scorecard-grid'), 'Trends view must render 2x2 KPI scorecard');
      assert(auditHtml.includes('Anchor 200g'), 'Protein metric chart must render Anchor target line');
      assert(auditHtml.includes('Nov 12:'), 'Selected day inspector must reflect Nov 12');
      assert(auditHtml.includes('(Nov 12, 15)'), 'Detailed notes drawer must preserve flax dates');
      assert.strictEqual(auditHtml.includes('Nov 8'), false, 'Audit copy must not contain hardcoded Nov 8');

      // 6. Dynamic strategy copy & badge sync
      app.ctx.selectDietStrategy('lowcarb');
      assert.strictEqual(app.document.getElementById('dietStrategyBadge').innerText, 'LOW CARB');
      assert.strictEqual(app.document.getElementById('dietLowCarbCarbs').innerText, '75g');

      app.localStorage.clear();
      console.log('PASS [27] Fuel Tab 3-Subview Consolidation, Action-First Macros, Multi-Metric Chart & Dynamic Strategy Copy');
    }

    // [28] Today <-> Workout Consistency, KB Sub-Mode Alignment & Joint-Safe Banners
    {
      app.localStorage.clear();
      app.eval(`
        window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
        window.BAKED_LIVE_STATE.garmin = { training_readiness: 88, body_battery: 92, sleep_score: 83, sleep_duration: '8h 19m', steps: 176 };
        window.PULSE_ANALYTICS_SUMMARY = {};
        window._userManualArchetype = false;
        window._userManualKbSubMode = false;
        recentActivitiesData = [];
        athleteInjuries = normalizeAthleteInjuries({ lumbar: false, shoulders: false, knees: false, elbows: true, wrists: false, ankles: false });
      `);
      app.ctx.setTodayContext('gear', 'kb');
      app.ctx.setTodayContext('time', '45m');

      const verdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(verdict.archetypeKey, 'option_kb');
      assert.strictEqual(verdict.recommendedKbSubMode, 'grinds');
      assert.deepStrictEqual(Array.from(verdict.activeRestrictionJoints), ['elbows']);
      assert.strictEqual(verdict.goldfishReason.includes('Fully cleared'), false, 'Today copy must reflect active restriction guardrail');

      app.ctx.openWorkoutTabFromVerdict();
      assert.strictEqual(app.localStorage.getItem('pulse_kb_submode'), 'grinds', 'openWorkoutTabFromVerdict must align Option KB to grinds');
      const grindPlan = app.eval('activeWorkoutPlan');
      assert.strictEqual(grindPlan.length, 5, 'Option KB grinds 45m plan should load 5 exercises');
      assert(
        grindPlan.every((ex) => !['glute_bridge_hold', 'zone2_flush', 'deadbug_hold', 'thoracic_openers'].includes(ex.id)),
        `Option KB grinds must use KB-safe exercises rather than rehab drills, got ${JSON.stringify(grindPlan.map((e) => e.id))}`
      );
      const swappedIdx = grindPlan.findIndex((ex) => ex && ex.jointSwapInfo);
      assert(swappedIdx >= 0, 'Swapped press exercise must retain jointSwapInfo');
      app.ctx.jumpToExercise(swappedIdx);
      const swapBanner = app.document.getElementById('exJointSwapBanner');
      assert.strictEqual(swapBanner.style.display, 'block');
      assert(swapBanner.innerHTML.includes('Elbow'), `Swap banner must mention Elbow restriction, got ${swapBanner.innerHTML}`);

      // Switching to 2H Flow keeps elbow-safe Gladiator Posterior flow without rehab padding
      app.ctx.setKbSubMode('flow_2h');
      const flow2hPlan = app.eval('activeWorkoutPlan');
      assert(flow2hPlan.some((ex) => ex.id === 'kb_flow_2h_gladiator_post'), '2H Flow should retain elbow-safe Gladiator Posterior flow');
      assert(flow2hPlan.every((ex) => ex.format === 'kb_flow'), '2H Flow menu must not mix in non-flow rehab cards');
      assert.strictEqual(app.document.getElementById('exJointSwapBanner').style.display, 'block');

      // Switching to 1H Flow (all 4 elbow-contraindicated) falls back cleanly to non-Pick-1 KB Grinds
      app.ctx.setKbSubMode('flow_1h');
      const flow1hFallback = app.eval('activeWorkoutPlan');
      assert.strictEqual(flow1hFallback.length, 5);
      assert(flow1hFallback.every((ex) => ex.format !== 'kb_flow'));
      assert(app.document.getElementById('stepCounter').innerText.startsWith('Exercise 1 of '), 'Fallback sequence must not display Pick 1 header');
      assert(app.document.getElementById('trainGearStatus').innerText.includes('Restricted'));
      assert.strictEqual(app.document.getElementById('exJointSwapBanner').style.display, 'block');

      app.eval('athleteInjuries = normalizeAthleteInjuries({});');
      app.localStorage.clear();
      console.log('PASS [28] Today <-> Workout Consistency, KB Sub-Mode Alignment & Joint-Safe Banners');
    }

    // [29] Recovery Walk Streak Reset, Strenuous Streak Gating & 7D Strength KB Counting
    {
      app.localStorage.clear();
      const fn = app.ctx._isLowIntensityRecoveryActivity;
      assert.strictEqual(fn({ name: 'Walking', sub_title: 'Rushmoor Walking', activity_type_key: 'walking', avg_hr: 81 }), true);
      assert.strictEqual(fn({ name: 'Yoga', activity_type_key: 'yoga', avg_hr: 76 }), true);
      assert.strictEqual(fn({ name: 'Strength_training', activity_type_key: 'strength_training', avg_hr: 106 }), false);
      assert.strictEqual(fn({ name: 'Indoor_cardio', sub_title: 'Did this with skipping at the start and finish', avg_hr: 131 }), false);
      assert.strictEqual(fn({ name: 'HIIT', activity_type_key: 'hiit', avg_hr: 144 }), false);
      assert.strictEqual(fn({ name: 'Walking', sub_title: 'Hill Ruck', activity_type_key: 'walking', avg_hr: 122 }), false);
      assert.strictEqual(fn({ name: 'Indoor_cardio', sub_title: 'Cardio', activity_type_key: 'indoor_cardio', duration_min: 8.8, calories: 85, avg_hr: 106, aerobic_te: 0.5, anaerobic_te: 0.0 }), true);
      assert.strictEqual(fn({ name: 'Indoor_cardio', sub_title: 'Cardio', activity_type_key: 'indoor_cardio', duration_min: 14.2, calories: 203, avg_hr: 133, aerobic_te: 2.3, anaerobic_te: 0.9 }), false);

      const mkDaysAgoIso = (daysAgo, hhmmss = '09:00:00') => {
        const d = new Date(Date.now() - daysAgo * 86400000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day} ${hhmmss}`;
      };

      // Case A: 4 days ago walk, 3 days ago strength, 2 days ago skipping+KB cardio, 1 day ago 81m recovery walk -> streak must reset to 0
      app.eval(`
        window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
        window.BAKED_LIVE_STATE.garmin = { training_readiness: 95, body_battery: 97, sleep_score: 84, sleep_duration: '7h 33m', steps: 87 };
        window.PULSE_ANALYTICS_SUMMARY = {};
        athleteInjuries = normalizeAthleteInjuries({});
        recentActivitiesData = ${JSON.stringify([
          { date: mkDaysAgoIso(1, '11:23:22'), name: 'Walking', sub_title: 'Rushmoor Walking', activity_type_key: 'walking', calories: 454, duration_min: 81.5, avg_hr: 81 },
          { date: mkDaysAgoIso(2, '07:11:33'), name: 'Indoor_cardio', sub_title: 'Did this with skipping at the start and finish', activity_type_key: 'indoor_cardio', calories: 503, duration_min: 37.7, avg_hr: 131 },
          { date: mkDaysAgoIso(3, '06:17:28'), name: 'Strength_training', sub_title: 'Strength', activity_type_key: 'strength_training', calories: 315, duration_min: 38.3, avg_hr: 106 },
          { date: mkDaysAgoIso(4, '17:03:00'), name: 'Walking', sub_title: 'Rushmoor Walking', activity_type_key: 'walking', calories: 195, duration_min: 28.9, avg_hr: 88 }
        ])};
      `);
      app.ctx.setTodayContext('feeling', 'normal');
      const recWalkVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(recWalkVerdict.consecutiveDays, 0, 'Yesterday recovery walk must not extend training streak');
      assert.notStrictEqual(recWalkVerdict.mode, 'liss_cardio', 'Peak recovery after a walk must not trap Today in Zone 2 LISS');
      assert(['full_body_strength', 'upper_push_pull'].includes(recWalkVerdict.mode), `Unexpected mode ${recWalkVerdict.mode}`);
      assert.strictEqual(recWalkVerdict.muscleStatus.cns, 'Fully Recovered');

      // Case B: True 3-day strenuous streak + fatigued biometrics -> LISS deload; Feeling Fresh or peak readiness breaks out
      app.eval(`
        window.BAKED_LIVE_STATE.garmin = { training_readiness: 70, body_battery: 62, sleep_score: 82, sleep_duration: '7h 45m', steps: 200 };
        recentActivitiesData = ${JSON.stringify([
          { date: mkDaysAgoIso(1), name: 'Strength_training', activity_type_key: 'strength_training', calories: 320, duration_min: 40, avg_hr: 112 },
          { date: mkDaysAgoIso(2), name: 'HIIT', activity_type_key: 'hiit', calories: 410, duration_min: 30, avg_hr: 140 },
          { date: mkDaysAgoIso(3), name: 'Strength_training', activity_type_key: 'strength_training', calories: 340, duration_min: 42, avg_hr: 110 }
        ])};
      `);
      app.ctx.setTodayContext('feeling', 'normal');
      const fatiguedStreakVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(fatiguedStreakVerdict.consecutiveDays, 3);
      assert.strictEqual(fatiguedStreakVerdict.mode, 'liss_cardio', 'Strenuous 3-day streak with fatigued metrics must recommend LISS');

      app.ctx.setTodayContext('feeling', 'fresh');
      const freshOverrideVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.notStrictEqual(freshOverrideVerdict.mode, 'liss_cardio', 'Feeling Fresh must break out of streak-forced LISS');

      app.ctx.setTodayContext('feeling', 'normal');
      app.eval('window.BAKED_LIVE_STATE.garmin.training_readiness = 90; window.BAKED_LIVE_STATE.garmin.body_battery = 92;');
      const peakMetricsVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.notStrictEqual(peakMetricsVerdict.mode, 'liss_cardio', 'Peak readiness/battery must not force LISS after 3 days');

      // Case C: 7D Strength ledger counts in-app KB session (setsLogged >= 1) and ignores setsLogged: 0 duplicates
      const day2Iso = mkDaysAgoIso(2, '07:40:55').replace(' ', 'T') + '.000Z';
      const day2EmptyIso = mkDaysAgoIso(2, '07:23:17').replace(' ', 'T') + '.000Z';
      const day3Iso = mkDaysAgoIso(3, '06:56:00').replace(' ', 'T') + '.000Z';
      app.eval(`
        recentActivitiesData = ${JSON.stringify([
          { date: mkDaysAgoIso(1, '11:23:22'), name: 'Walking', sub_title: 'Rushmoor Walking', activity_type_key: 'walking', calories: 454, duration_min: 81.5, avg_hr: 81 },
          { date: mkDaysAgoIso(2, '07:11:33'), name: 'Indoor_cardio', sub_title: 'Did this with skipping at the start and finish', activity_type_key: 'indoor_cardio', calories: 503, duration_min: 37.7, avg_hr: 131 },
          { date: mkDaysAgoIso(3, '06:17:28'), name: 'Strength_training', sub_title: 'Strength', activity_type_key: 'strength_training', calories: 315, duration_min: 38.3, avg_hr: 106 }
        ])};
      `);
      app.localStorage.setItem('pulse_session_history', JSON.stringify([
        { date: day2Iso, preset: 'kb_heavy', title: 'OPTION KB', exercisesCompleted: 1, setsLogged: 1, details: { kb_flow_2h_gladiator_post_1: { logged: true } } },
        { date: day2EmptyIso, preset: 'kb_heavy', title: 'OPTION KB', exercisesCompleted: 1, setsLogged: 0, details: {} },
        { date: day3Iso, preset: 'custom', title: 'BARBELL OPTION A', exercisesCompleted: 5, setsLogged: 16, details: { barbell_squat_1: { logged: true } } }
      ]));
      app.ctx.renderTodayTrainingRecommendations();
      const scorecardSlotHtml = app.document.getElementById('todayCoachScorecardSlot').innerHTML;
      assert(scorecardSlotHtml.includes('2 / 3 Sessions'), `Expected 2 / 3 Sessions in 7D ledger inside #todayCoachScorecardSlot, got ${scorecardSlotHtml.match(/7d Strength[\s\S]{0,160}/i)?.[0]}`);

      app.localStorage.clear();
      console.log('PASS [29] Recovery Walk Streak Reset, Strenuous Streak Gating & 7D Strength KB Counting');
    }

    // [30] Home Gym Equipment Profile, Family-Aware Safe Swaps & Bidirectional Gear Sync
    {
      app.localStorage.clear();
      const mkDaysAgoIso = (daysAgo) => {
        const d = new Date(Date.now() - daysAgo * 86400000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} 08:00:00`;
      };
      // Seed stale 20kg KB profile + active elbows restriction + recent skipping -> upper_push_pull mode
      app.eval(`
        window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
        window.BAKED_LIVE_STATE.garmin = { training_readiness: 92, body_battery: 94, sleep_score: 85, sleep_duration: '7h 45m', steps: 400 };
        window.PULSE_ANALYTICS_SUMMARY = {};
        athleteInjuries = normalizeAthleteInjuries({ lumbar: false, shoulders: false, knees: false, elbows: true, wrists: false, ankles: false });
        recentActivitiesData = ${JSON.stringify([
          { date: mkDaysAgoIso(1), name: 'Indoor_cardio', sub_title: 'Skipping intervals', activity_type_key: 'indoor_cardio', calories: 380, duration_min: 30, avg_hr: 132 }
        ])};
        applyPreset('kb_heavy', { fromBoot: false });
        gearConfig.kb.weight = '20kg';
      `);
      assert.strictEqual(app.eval('gearConfig.kb.active'), true);
      assert.strictEqual(app.eval('gearConfig.barbell.active'), false);

      // Switching Today gear to Home Gym must sync gearConfig, preserve 20kg KB weight, and pick upper-body swaps
      app.ctx.setTodayContext('gear', 'gym');
      app.ctx.openWorkoutTabFromVerdict();
      assert.strictEqual(app.eval('gearConfig.barbell.active'), true, 'Gym pill must activate barbell');
      assert.strictEqual(app.eval('gearConfig.pullupbar.active'), true, 'Home Gym must activate pullupbar');
      assert.strictEqual(app.eval('gearConfig.landmine.active'), true, 'Home Gym must activate landmine');
      assert.strictEqual(app.eval('gearConfig.dipbar.active'), false, 'Home Gym must not activate dipbar');
      assert.strictEqual(app.eval('gearConfig.kb.active'), false, 'Home Gym must deactivate kb in Change Gear');
      assert.strictEqual(app.eval('gearConfig.kb.weight'), '20kg', 'Switching to Home Gym must preserve saved 20kg KB weight');

      const gearText = app.document.getElementById('trainGearStatus').innerText;
      assert(!gearText.includes('Dip Station'), `Gear status must not claim Dip Station, got ${gearText}`);
      assert(gearText.includes('Landmine') || gearText.includes('Pull-Up'), `Gear status must reflect Home Gym setup, got ${gearText}`);

      const homePlan = app.eval('activeWorkoutPlan');
      assert.strictEqual(homePlan.some((ex) => ex.id === 'kb_swings'), false, 'Home Gym Upper Push/Pull must never inject kb_swings');
      assert(homePlan.some((ex) => ex.id === 'landmine_press'), 'Home Gym Upper Push/Pull must include landmine_press');
      assert(homePlan.some((ex) => ex.id === 'landmine_row'), 'pull_ups blocked by elbows must swap to upper-body landmine_row');

      // Direct family-aware check: weighted_dips (horizontal_push) blocked by elbows swaps to landmine_press, NOT kb_swings
      app.eval("applyPreset('gym', { fromBoot: true });");
      const dipSwapped = app.ctx.applyJointSafeSwaps(
        [{ id: 'weighted_dips', name: 'Dip Bar Chest & Tricep Dips', family: 'horizontal_push', requiredGear: ['dipbar'] }],
        5,
        app.eval('athleteInjuries'),
        app.eval('gearConfig'),
        { preferredGear: 'barbell' }
      );
      assert.strictEqual(dipSwapped[0].id, 'landmine_press', `Expected upper push swap landmine_press, got ${dipSwapped[0].id}`);

      // Switching back to KB syncs gearConfig.kb.active=true, preserves 20kg, and keeps swaps KB-only
      app.ctx.setTodayContext('gear', 'kb');
      assert.strictEqual(app.eval('gearConfig.kb.active'), true);
      assert.strictEqual(app.eval('gearConfig.barbell.active'), false);
      assert.strictEqual(app.eval('gearConfig.kb.weight'), '20kg');
      app.ctx.openWorkoutTabFromVerdict();
      const kbPlan = app.eval('activeWorkoutPlan');
      assert(kbPlan.every((ex) => Array.isArray(ex.requiredGear) && ex.requiredGear.includes('kb')), `KB plan swaps must remain KB exercises, got ${JSON.stringify(kbPlan.map((e) => e.id))}`);

      app.eval('athleteInjuries = normalizeAthleteInjuries({}); applyPreset("gym", { fromBoot: true });');
      app.localStorage.clear();
      console.log('PASS [30] Home Gym Equipment Profile, Family-Aware Safe Swaps & Bidirectional Gear Sync');
    }

    // [31] Full-Body 48h DOMS Autoregulation, Smart Plan B & 0-Set Session Guard
    {
      app.localStorage.clear();
      const yesterdayIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      app.eval(`
        window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
        window.BAKED_LIVE_STATE.garmin = { training_readiness: 70, body_battery: 82, sleep_score: 84, sleep_duration: '8h 1m', steps: 150 };
        window.BAKED_LIVE_STATE.session_history = [
          {
            date: ${JSON.stringify(yesterdayIso)},
            preset: 'gym',
            title: 'BARBELL OPTION A',
            setsLogged: 17,
            exercisesCompleted: 5,
            details: {
              barbell_squat_1: { logged: true },
              barbell_bench_press_1: { logged: true },
              barbell_rdl_1: { logged: true },
              landmine_row_1: { logged: true }
            }
          }
        ];
        window.PULSE_ANALYTICS_SUMMARY = {};
        recentActivitiesData = [];
        athleteInjuries = normalizeAthleteInjuries({});
      `);
      app.ctx.setTodayContext('feeling', 'normal');
      const domsVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(domsVerdict.mode, 'active_conditioning', 'Full-body 48h fatigue must recommend active_conditioning instead of full_body_strength');
      assert.strictEqual(domsVerdict.archetypeKey, 'option_b');
      app.ctx.loadDailyArchetype('option_b');
      assert.strictEqual(app.eval('activeWorkoutPlan[0].id'), 'speed_rope_intervals', 'active_conditioning must put skipping first in Option B');

      // Beat Up / Sore Plan B caps training even with elite metrics
      app.eval('window.BAKED_LIVE_STATE.garmin.training_readiness = 95; window.BAKED_LIVE_STATE.garmin.body_battery = 96;');
      app.ctx.setTodayContext('feeling', 'beat_up');
      const planBVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert(['liss_cardio', 'mobility_stretch'].includes(planBVerdict.mode), `beat_up must cap away from strength, got ${planBVerdict.mode}`);
      assert(planBVerdict.badge.includes('SMART PLAN B'), `Expected SMART PLAN B badge, got ${planBVerdict.badge}`);

      // finishSession with 0 logged sets must not save ghost 0-set session or inapp burn
      app.localStorage.removeItem('pulse_session_history');
      app.localStorage.removeItem('pulse_inapp_burn_today');
      app.localStorage.setItem('pulse_active_session', JSON.stringify({ ex: 1 }));
      app.eval('sessionLoggedSets = {}; restTimerInterval = null;');
      app.ctx.finishSession();
      assert.strictEqual(app.localStorage.getItem('pulse_session_history'), null, 'finishSession with 0 sets must not save a ghost session');
      assert.strictEqual(app.localStorage.getItem('pulse_inapp_burn_today'), null, 'finishSession with 0 sets must not record strength burn');
      assert.strictEqual(app.localStorage.getItem('pulse_active_session'), null, 'finishSession with 0 sets must clear stale active session');

      // pivotToPlanB('skipping') clears active session, sets beat_up, loads option_b skipping, and hides #planBPivotBar
      app.ctx.setTodayContext('feeling', 'normal');
      app.ctx.loadDailyArchetype('option_a');
      assert.strictEqual(app.document.getElementById('planBPivotBar').style.display, 'flex');
      app.localStorage.setItem('pulse_active_session', JSON.stringify({ ex: 1 }));
      app.ctx.pivotToPlanB('skipping');
      assert.strictEqual(app.localStorage.getItem('pulse_active_session'), null);
      assert.strictEqual(app.localStorage.getItem('pulse_today_feeling'), 'beat_up');
      assert.strictEqual(app.eval('currentArchetypeKey'), 'option_b');
      assert.strictEqual(app.eval('activeWorkoutPlan[0].id'), 'speed_rope_intervals');
      assert.strictEqual(app.document.getElementById('planBPivotBar').style.display, 'none');

      app.eval('window.BAKED_LIVE_STATE.session_history = []; window._userManualArchetype = false;');
      app.localStorage.clear();
      console.log('PASS [31] Full-Body 48h DOMS Autoregulation, Smart Plan B & 0-Set Session Guard');
    }

    // [32] v6.16 Small Gym Station Flow, 35m Mode, 7-Day Injury Re-Test, Recomp Sprint, Ghost Cleanup & Progression Cue
    {
      app.localStorage.clear();
      app.eval(`
        athleteInjuries = normalizeAthleteInjuries({});
        window._userManualArchetype = false;
        recentActivitiesData = [];
        window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
        window.BAKED_LIVE_STATE.session_history = [];
      `);
      app.ctx.setTodayContext('feeling', 'fresh');
      app.ctx.setTodayContext('gear', 'gym');
      app.ctx.setTodayContext('time', '35m');
      app.ctx.loadDailyArchetype('option_a');
      const plan35 = app.eval('activeWorkoutPlan');
      assert.strictEqual(plan35.length, 4, '35m Home Gym mode must select 4 exercises');
      const stationOrders = plan35.map(ex => app.ctx.getHomeGymStation(ex).order);
      for (let i = 1; i < stationOrders.length; i++) {
        assert(stationOrders[i] >= stationOrders[i - 1], `Option A station orders must be monotonic, got ${stationOrders.join(',')}`);
      }
      assert(app.document.getElementById('exStationTag').innerText.length > 0, '#exStationTag must render for Option A');

      // 7-day injury check-in banner & 70% Light Re-Test
      const nineDaysAgo = Date.now() - 9 * 86400 * 1000;
      app.eval(`
        athleteInjuries = normalizeAthleteInjuries({
          elbows: true,
          updated_at_ms: ${nineDaysAgo},
          joint_meta: { elbows: { since_ms: ${nineDaysAgo}, stage: 'restricted' } }
        });
      `);
      app.ctx.updateInjuryBadge();
      const bannerHtml = app.document.getElementById('activeInjuryBannerToday').innerHTML;
      assert(bannerHtml.includes('Test 70% Load') && bannerHtml.includes('Cleared'), 'Banner must show 7-day check-in options');

      app.clearFetchCalls();
      await app.ctx.handleInjuryCheckIn('elbows', 'retest');
      assert.strictEqual(app.eval("athleteInjuries.joint_meta.elbows.stage"), 'light_retest');
      const retestPlan = app.eval('activeWorkoutPlan');
      assert(app.ctx.getContraindicatingDomains('pull_ups', app.eval('athleteInjuries')).length === 0, 'light_retest unlocks pull_ups');
      assert(app.ctx.getLightRetestDomains('pull_ups', app.eval('athleteInjuries')).length === 1, 'pull_ups flagged as light_retest');

      // Progression cue badge after all sets hit clean
      app.eval(`
        athleteInjuries = normalizeAthleteInjuries({});
        activeWorkoutPlan = [{ id: 'barbell_bench_press', name: 'Barbell Flat Bench Press', targetWeight: 52.5, targetReps: 8, setsCount: 4, rest: '90s', family: 'horizontal_push', requiredGear: ['barbell'] }];
        currentExIdx = 0;
        sessionLoggedSets = {
          barbell_bench_press_1: { logged: true, weight: 52.5, reps: 8 },
          barbell_bench_press_2: { logged: true, weight: 52.5, reps: 8 },
          barbell_bench_press_3: { logged: true, weight: 52.5, reps: 8 },
          barbell_bench_press_4: { logged: true, weight: 52.5, reps: 8 }
        };
      `);
      app.ctx.renderCurrentExercise();
      const progBadge = app.document.getElementById('exProgressionBadge').innerText;
      assert(progBadge.includes('Ready for +2.5kg (55kg)'), `Expected +2.5kg progression cue, got "${progBadge}"`);

      // Final 2 kg Recomp Sprint card
      app.eval(`
        window.BAKED_LIVE_STATE.renpho = { weight_kg: 95.9, body_fat_pct: 16.8, lean_mass_kg: 79.79, fat_to_lose_kg: 2.03 };
        window.BAKED_LIVE_STATE.mnd_history = { days: [
          { calories: 2700, protein_g: 238, fiber_g: 50, sugar_g: 86 },
          { calories: 2800, protein_g: 240, fiber_g: 51, sugar_g: 82 }
        ] };
      `);
      app.ctx.renderRecompSprintCard({ adaptive_tdee: { estimated_tdee: 3250, weight_trend_kg_per_week: -0.5 } });
      const sprintHtml = app.document.getElementById('recompSprintCard').innerHTML;
      assert(sprintHtml.includes('2.03 kg to 15.0%') && sprintHtml.includes('239g/d Protein') && sprintHtml.includes('sugar avg'), `Unexpected sprint card HTML: ${sprintHtml}`);

      // Ghost cleanup banner & generic HIIT tag button (never assuming HIIT=Skipping)
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [{ id: 'ghost_1', date: '2026-12-03T06:47:00', setsLogged: 0, details: {} }];
        recentActivitiesData = [
          { id: 'raw_hiit_1', name: 'HIIT', sub_title: 'HIIT', subTitle: 'HIIT', durationMin: 22, duration_min: 22, calories: 260, avg_hr: 148, max_hr: 175, rawDate: '2026-12-03 07:00:00', source: 'garmin_oauth' },
          { id: 'man_del_1', name: 'Walk', sub_title: 'Recovery Walk', subTitle: 'Recovery Walk', durationMin: 20, duration_min: 20, calories: 110, avg_hr: 98, max_hr: 112, rawDate: '2026-12-02 12:00:00', source: 'manual_app_entry' }
        ];
      `);
      app.ctx.renderHistoryList();
      const histAllHtml = app.document.getElementById('trainViewHistory').children.map(c => c.innerHTML).join('\n');
      assert(histAllHtml.includes('empty 0-set session draft') && histAllHtml.includes('pruneEmptyGhostSessions()'), 'Ghost cleanup banner must render');
      assert(histAllHtml.includes('Tag Activity'), 'Generic HIIT card must offer Tag Activity');
      assert(histAllHtml.includes('Delete'), 'Manual entry card must offer Delete');
      assert(!histAllHtml.includes('Skipping (Garmin HIIT)'), 'HIIT card must NOT auto-assume Skipping');

      // Garmin +20kg Barbell Toggle
      app.ctx.toggleGarminBarbellPlateOnly();
      assert.strictEqual(app.ctx.isGarminBarbellPlateOnlyEnabled(), true);
      assert(app.document.getElementById('hdrGarminPlateOnlyTxt').innerText.includes('+20kg'));

      app.localStorage.clear();
      console.log('PASS [32] v6.16 Station Flow, 35m Mode, 7D Check-In, Recomp Sprint, Cleanup & Progression Cue');
    }

    // [33] v6.17 Plate Inventory, Landmine Math, Transition Diff, Last-Session Memory, DOMS/RPE, Scorecard, Closeout & Coach Review
    {
      const app = createAppHarness();
      app.localStorage.clear();

      // 1. Custom Plate Inventory toggle + Landmine sleeve + Barbell transition diff
      assert.deepStrictEqual(Array.from(app.ctx.computeBarbellPlatesPerSide(95, 20).plates), [20, 15, 2.5]);
      app.ctx.togglePlateInventoryEnabled(true);
      app.ctx.savePlateInventoryConfig({
        enabled: true,
        pairs: { '25': 0, '20': 1, '15': 0, '10': 2, '5': 1, '2.5': 1, '1.25': 1 }
      });
      const adaptedRes = app.ctx.computeBarbellPlatesPerSide(95, 20);
      const adaptedPlates = Array.from(adaptedRes.plates);
      assert(!adaptedPlates.includes(15), `Custom inventory without 15kg pairs must adapt: ${JSON.stringify(adaptedRes)}`);
      assert.deepStrictEqual(adaptedPlates, [20, 10, 5, 2.5]);
      app.ctx.togglePlateInventoryEnabled(false);
      assert.deepStrictEqual(Array.from(app.ctx.computeBarbellPlatesPerSide(95, 20).plates), [20, 15, 2.5]);

      const lmPlates = app.ctx.computeLandminePlates(27.5);
      const lmList = Array.from(Array.isArray(lmPlates) ? lmPlates : (lmPlates && lmPlates.plates) || []);
      assert.deepStrictEqual(lmList, [20, 5, 2.5]);

      const diff = app.ctx.computePlateTransitionDiff([20, 10], [20, 15, 2.5]);
      assert(diff && (Array.isArray(diff.remove) || Array.isArray(diff.removed)), 'computePlateTransitionDiff must return remove array');
      const remArr = Array.from(diff.remove || diff.removed || []);
      const addArr = Array.from(diff.add || diff.added || []);
      assert(remArr.includes(10) && addArr.includes(15) && addArr.includes(2.5), `Unexpected diff: ${JSON.stringify(diff)}`);

      // Exercise player last-session memory + swap transition + 1-tap effort (grinder holds weight without touching sessionLoggedSets)
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [
          {
            id: 'hist_bench_1',
            date: '2026-12-01T08:15:00',
            details: {
              barbell_bench_press_1: { logged: true, weight: 60, reps: 8, is_warmup: false },
              barbell_bench_press_2: { logged: true, weight: 62.5, reps: 8, effort: 'solid' }
            }
          }
        ];
        sessionLoggedSets = {};
        sessionExerciseEfforts = {};
      `);
      const lastBench = app.ctx.getLastPerformanceForExercise('barbell_bench_press');
      assert(lastBench && lastBench.topWeight === 62.5 && lastBench.setsText.includes('62.5'), `Unexpected last perf: ${JSON.stringify(lastBench)}`);

      const baseCueSets = Object.keys(app.eval('sessionLoggedSets')).length;
      app.ctx.setExerciseEffort('barbell_bench_press', 'grinder');
      assert.strictEqual(Object.keys(app.eval('sessionLoggedSets')).length, baseCueSets, 'setExerciseEffort must not pollute sessionLoggedSets');
      app.eval(`
        sessionLoggedSets.barbell_bench_press_1 = { logged: true, weight: 62.5, reps: 8, is_warmup: false };
        sessionLoggedSets.barbell_bench_press_2 = { logged: true, weight: 62.5, reps: 8, is_warmup: false };
      `);
      const grinderCue = app.ctx.getExerciseProgressionCue({ id: 'barbell_bench_press', setsCount: 2, targetReps: 8, targetWeight: 62.5 });
      assert(grinderCue && grinderCue.tone === 'deload' && grinderCue.text.includes('Hold 62.5kg'), `Grinder effort must hold weight instead of bumping: ${JSON.stringify(grinderCue)}`);
      app.ctx.setExerciseEffort('barbell_bench_press', 'smooth');
      const smoothCue = app.ctx.getExerciseProgressionCue({ id: 'barbell_bench_press', setsCount: 2, targetReps: 8, targetWeight: 62.5 });
      assert(smoothCue && smoothCue.tone !== 'deload' && smoothCue.text.includes('+2.5kg'), `Smooth effort should progress weight: ${JSON.stringify(smoothCue)}`);

      app.eval(`
        athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
      `);
      app.ctx.applyEquipmentProfile('barbell');
      app.ctx.loadDailyArchetype('option_a');
      app.eval('currentExIdx = Math.max(0, activeWorkoutPlan.findIndex(x => x.id === "barbell_bench_press"));');
      app.ctx.renderCurrentExercise();
      const exCurId = app.eval('activeWorkoutPlan[currentExIdx] && activeWorkoutPlan[currentExIdx].id');
      const lastPerfText = app.document.getElementById('exLastPerfRow').innerText;
      assert(exCurId === 'barbell_bench_press' && lastPerfText.includes('62.5kg') && lastPerfText.includes('8'), `Last perf row missing stats (exCur=${exCurId}): ${lastPerfText}`);
      const plateCalcHtml = app.document.getElementById('exPlateCalcRow').innerText || app.document.getElementById('exPlateCalcRow').innerHTML;
      assert(plateCalcHtml.length > 0, 'Plate calculator row must render for barbell bench');

      // 2. Muscle-specific DOMS routing under Plan B (beat_up)
      app.ctx.setTodayContext('feeling', 'beat_up');
      app.ctx.toggleTodayDomsGroup('quads');
      assert.deepStrictEqual(Array.from(app.ctx.getTodayDomsGroups()), ['quads']);
      const domsVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(domsVerdict.mode, 'upper_push_pull', `Lower-only DOMS under beat_up should route to upper_push_pull, got ${JSON.stringify(domsVerdict)}`);
      app.ctx.toggleTodayDomsGroup('quads'); // clear
      assert.deepStrictEqual(Array.from(app.ctx.getTodayDomsGroups()), []);
      const clearedVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert(clearedVerdict.mode === 'active_conditioning' || clearedVerdict.mode === 'liss_cardio' || clearedVerdict.mode === 'mobility_stretch', `Clearing DOMS restores standard Plan B recovery routing, got ${clearedVerdict.mode}`);

      // 3. Zero-guilt Weekly Hybrid Scorecard & 3-day lookahead
      const scorecard = app.ctx.computeWeeklyHybridScorecard(domsVerdict);
      assert(scorecard && typeof scorecard.scorePct === 'number' && Array.isArray(scorecard.lookahead) && scorecard.lookahead.length === 3, `Unexpected scorecard: ${JSON.stringify(scorecard)}`);
      app.ctx.renderTodayTrainingRecommendations();
      const coachScorecardHtml = app.document.getElementById('todayCoachScorecardSlot').innerHTML;
      assert(coachScorecardHtml.includes('WEEKLY HYBRID SCORECARD') && coachScorecardHtml.includes('Week Score'), 'Coach scorecard slot must render Weekly Hybrid Scorecard & Week Score');

      // 4. Personalized Evening MND Close-Out Helper (without breaking #macroGapCloserCard)
      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = Object.assign(window.PULSE_ANALYTICS_SUMMARY || {}, {
          frequent_mnd_foods: [
            { name: 'Skyr High Protein Yogurt 200g', cals: 130, p: 22, c: 8, f: 0.4, fiber: 0, sugar: 7.5, count: 6 },
            { name: 'Whey Isolate Scoop 30g', cals: 115, p: 26, c: 1.5, f: 0.3, fiber: 0, sugar: 1.0, count: 4 }
          ]
        });
      `);
      app.ctx.renderMacroGapCloser(2500, 1900, 230, 175, 45, 5, false);
      const beforeMacroGap = app.document.getElementById('macroGapCloserCard').innerHTML;
      app.ctx.renderEveningMndCloseoutCard(2500, 1900, 230, 175, 42.5, { forceShow: true });
      const afterMacroGap = app.document.getElementById('macroGapCloserCard').innerHTML;
      assert.strictEqual(afterMacroGap, beforeMacroGap, 'Evening MND Close-Out must not alter #macroGapCloserCard');
      const closeoutHtml = app.document.getElementById('eveningMndCloseoutCard').innerHTML;
      assert(closeoutHtml.includes('Skyr High Protein Yogurt 200g') || closeoutHtml.includes('Whey Isolate Scoop 30g'), `Closeout card missing personal MND foods: ${closeoutHtml}`);

      // 5. Weekly AI Coach Review card + refresh flow
      const sampleReview = {
        engine: 'gemini',
        generated_at: '2026-12-04T08:00:00+00:00',
        headline: 'Lean mass steady at 15.0% recomp pace',
        highlights: ['Protein avg 239g/d across 7d', 'Strength 3/3 days hit'],
        next_week_focus: ['Hold 2,750 kcal budget']
      };
      app.ctx.renderWeeklyCoachReviewCard(sampleReview);
      const coachHtml = app.document.getElementById('weeklyCoachReviewCard').innerHTML;
      assert(coachHtml.includes('Lean mass steady at 15.0% recomp pace') && coachHtml.includes('Next Week Focus') && coachHtml.includes('AI COACH'), `Unexpected Weekly Coach Review HTML: ${coachHtml}`);

      const appFetch = createAppHarness();
      appFetch.setFetchHandler(async (url) => {
        if (String(url).includes('/api/coach/weekly-review')) {
          return makeMockResponse(JSON.stringify({
            success: true,
            review: {
              engine: 'deterministic',
              generated_at: '2026-12-04T08:30:00+00:00',
              headline: '80.9kg -> 15.0% target on track',
              highlights: ['7 logged MND days', '2 workouts completed'],
              next_week_focus: ['Target +1 upper session']
            }
          }), { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      try {
        const fetchedReview = await appFetch.ctx.generateWeeklyCoachReview(true);
        assert(fetchedReview && fetchedReview.headline.includes('80.9kg'), 'generateWeeklyCoachReview(true) must update from /api/coach/weekly-review');
        assert(appFetch.document.getElementById('weeklyCoachReviewCard').innerHTML.includes('DATA BRIEF'));
      } finally {
        appFetch.localStorage.clear();
        appFetch.cleanupTimers();
      }

      app.localStorage.clear();
      console.log('PASS [33] v6.17 Plate Inventory, Landmine Math, Last-Session Memory, DOMS/RPE, Scorecard, Closeout & Coach Review');
    }

    // [34] v6.18 Staging Brief, Auto Warm-Up Ramp, Deload Week, Supersets, Templates, 14d Adherence, Milestones, Diff Review, Habits & Backup
    {
      const app = createAppHarness();
      app.localStorage.clear();

      // 1. Pre-Workout Staging Brief & Auto Warm-Up Ramp
      app.eval(`athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };`);
      app.ctx.applyEquipmentProfile('barbell');
      app.ctx.loadDailyArchetype('option_a');
      const brief = app.ctx.computeWorkoutStagingBrief();
      assert(brief && brief.stages.length >= 1 && brief.summaryText.length > 0, `Invalid staging brief: ${JSON.stringify(brief)}`);
      app.ctx.renderWorkoutStagingBrief();
      const briefHtml = app.document.getElementById('workoutStagingBrief').innerHTML;
      assert(briefHtml.includes('Staging Order') && briefHtml.includes('btnSupersetToggle'), `Missing staging brief HTML: ${briefHtml}`);

      const benchIdx = app.eval('Math.max(0, activeWorkoutPlan.findIndex(x => x.id === "barbell_bench_press"))');
      app.eval(`currentExIdx = ${benchIdx};`);
      const ramp = Array.from(app.ctx.applyAutoWarmupRampForCurrentExercise());
      assert(ramp.length >= 2 && ramp[0].weight === 20 && ramp[0].reps === 8, `Unexpected auto warmup ramp: ${JSON.stringify(ramp)}`);
      const setRowsHtml = app.document.getElementById('setRows').children.map(c => c.innerHTML).join('\n');
      assert(setRowsHtml.includes('WU 1'), 'Auto warmup ramp must render WU 1 row');

      // 2. Mesocycle Deload Week (-1 set, -10% load)
      const beforeTargetW = app.eval(`activeWorkoutPlan[${benchIdx}].targetWeight`);
      const beforeSets = app.eval(`activeWorkoutPlan[${benchIdx}].setsCount`);
      app.ctx.toggleDeloadWeek(true);
      assert.strictEqual(app.ctx.isDeloadWeekActive(), true);
      const deloadIdx = app.eval('Math.max(0, activeWorkoutPlan.findIndex(x => x.id === "barbell_bench_press"))');
      const afterTargetW = app.eval(`activeWorkoutPlan[${deloadIdx}].targetWeight`);
      const afterSets = app.eval(`activeWorkoutPlan[${deloadIdx}].setsCount`);
      assert(afterSets === Math.max(2, beforeSets - 1), `Deload sets expected ${Math.max(2, beforeSets - 1)}, got ${afterSets}`);
      if (typeof beforeTargetW === 'number' && beforeTargetW > 20) {
        assert(afterTargetW <= beforeTargetW, `Deload weight should scale down: ${beforeTargetW} -> ${afterTargetW}`);
      }
      app.ctx.toggleDeloadWeek(false);
      assert.strictEqual(app.ctx.isDeloadWeekActive(), false);

      // 3. Station-Smart Supersets (pairs bar/kb + zero_setup ONLY, never two bar/landmine lifts)
      app.eval(`
        activeWorkoutPlan = [
          { id: 'barbell_bench_press', name: 'Barbell Flat Bench Press', targetWeight: 60, targetReps: 8, setsCount: 3, rest: '90s', requiredGear: ['barbell'] },
          { id: 'barbell_pendlay_row', name: 'Barbell Pendlay Row', targetWeight: 60, targetReps: 8, setsCount: 3, rest: '90s', requiredGear: ['barbell'] },
          { id: 'pull_ups', name: 'Pull-Ups', targetWeight: 'Body', targetReps: 8, setsCount: 3, rest: '60s', requiredGear: ['pullup_bar'] }
        ];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      assert.strictEqual(app.ctx.getSupersetPartnerIndex(0), 2, 'Bench (rack_bench) must skip Row (floor_bar) and pair with Pull-Ups (zero_setup)');
      app.ctx.toggleSupersetMode(true);
      assert.strictEqual(app.ctx.isSupersetModeEnabled(), true);
      app.ctx.renderCurrentExercise();
      const dummyBtn = { classList: { add() {} }, innerText: '', closest() { return { classList: { add() {}, remove() {} } }; } };
      app.ctx.logSet(dummyBtn, 1, 'barbell_bench_press', 60, 8);
      assert.strictEqual(app.eval('currentExIdx'), 2, 'Logging Set 1 in Superset Mode must auto-switch to zero_setup partner');
      app.ctx.toggleSupersetMode(false);

      // 4. Saved Custom Templates
      const savedT = app.ctx.saveCurrentWorkoutAsTemplate('My Test Split');
      assert(savedT && savedT.name === 'My Test Split' && app.ctx.getSavedWorkoutTemplates().length === 1);
      app.ctx.loadSavedWorkoutTemplate(0);
      assert(app.document.getElementById('wPlanBadge').innerText.includes('MY TEST SPLIT'));
      app.ctx.deleteSavedWorkoutTemplate(0);
      assert.strictEqual(app.ctx.getSavedWorkoutTemplates().length, 0);

      // 5. Daily Baseline Habits & Today Scorecard
      const h1 = app.ctx.toggleDailyHabit('creatine');
      assert.strictEqual(h1.creatine, true);
      assert.strictEqual(app.ctx.getDailyHabitStreak('creatine'), 1);

      // 6. 14-Day Recomp Adherence Strip & Strength Milestones
      app.ctx.renderRecompAdherenceStrip({
        adherence_14d: {
          protein_hits_14d: 11,
          cal_hits_14d: 10,
          sugar_ok_14d: 12,
          trained_days_14d: 8,
          logged_days_14d: 14,
          protein_floor_g: 185,
          cal_ceil: 2350,
          days: Array.from({ length: 14 }, (_, i) => ({
            date: `2026-11-${String(i + 10).padStart(2, '0')}`,
            label: `${i + 10} Nov`,
            protein_hit: true,
            cal_hit: true,
            sugar_ok: true,
            trained: i % 2 === 0,
            cals: 2100,
            protein: 205,
            sugar: 30
          }))
        }
      });
      const adhHtml = app.document.getElementById('recompAdherenceStripCard').innerHTML;
      assert(adhHtml.includes('14-Day Recomp Adherence Strip') && adhHtml.includes('11/14d P'), `Unexpected adherence HTML: ${adhHtml}`);

      const ms = Array.from(app.ctx.computeStrengthMilestones({ barbell_squat: { weight: 100, reps: 8, e1rm: 126.7 } }, {}, 81));
      assert(ms.length === 4 && ms[1].key === 'barbell_squat' && ms[1].pct >= 100, `Unexpected milestones: ${JSON.stringify(ms)}`);

      // 7. Batch Garmin Watch Diff Review + Backup Export
      app.eval(`
        window._garminDiffRegistry = {
          act_diff_1: {
            actId: 'act_diff_1',
            sessionId: 'sess_18',
            sessionDate: '2026-12-04',
            title: 'Barbell Strength',
            items: [
              { detailKey: 'barbell_squat_1', exerciseName: 'Barbell Squat', setNum: 1, pulseWeight: 80, watchWeight: 90, pulseReps: 8, watchReps: 8 }
            ]
          }
        };
      `);
      app.ctx.openGarminDiffReviewModal('act_diff_1');
      assert.strictEqual(app.document.getElementById('garminDiffReviewModal').classList.contains('open'), true);
      assert(app.document.getElementById('garminDiffReviewRows').innerHTML.includes('Watch 90kg'));

      const appSync = createAppHarness();
      appSync.setFetchHandler(async (url) => {
        if (String(url).includes('/api/session/reconcile_garmin')) {
          return makeMockResponse({ success: true, updated_count: 1, state: null }, { status: 200 });
        }
        if (String(url).includes('/api/backup/export')) {
          return makeMockResponse(JSON.stringify({ version: '6.18' }), { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      try {
        appSync.eval(`
          window._garminDiffRegistry = {
            act_diff_1: {
              actId: 'act_diff_1',
              sessionId: 'sess_18',
              sessionDate: '2026-12-04',
              title: 'Barbell Strength',
              items: [
                { detailKey: 'barbell_squat_1', exerciseName: 'Barbell Squat', setNum: 1, pulseWeight: 80, watchWeight: 90, pulseReps: 8, watchReps: 8 }
              ]
            }
          };
        `);
        appSync.ctx.openGarminDiffReviewModal('act_diff_1');
        const chk0 = appSync.document.getElementById('garminDiffChk_0');
        if (chk0) chk0.checked = true;
        const okRec = await appSync.ctx.applyGarminDiffReview();
        assert.strictEqual(okRec, true);
        const okBk = await appSync.ctx.downloadPulseBackup('json');
        assert.strictEqual(okBk, true);
      } finally {
        appSync.localStorage.clear();
        appSync.cleanupTimers();
      }

      app.localStorage.clear();
      console.log('PASS [34] v6.18 Staging Brief, Auto Ramp, Deload Week, Supersets, Templates, 14d Adherence, Milestones, Diff Review, Habits & Backup');
    }

    // [35] v6.19 Open-Ceiling Overhead Pressing & Holding KB Flows (2H & 1H) + Picker Header Visibility
    {
      const app = createAppHarness();
      app.localStorage.clear();
      app.eval(`athleteInjuries = normalizeAthleteInjuries({});`);
      app.ctx.applyEquipmentProfile('kb_only');

      // 2H KB Flow mode includes all 8 flows (including Swing & Skip Gauntlet) and shows Pick 1 header
      app.ctx.setKbSubMode('flow_2h');
      const plan2hIds = Array.from(app.eval('activeWorkoutPlan.map(x => x.id)'));
      assert.strictEqual(plan2hIds.length, 8, `Expected 8 2H KB flows, got ${JSON.stringify(plan2hIds)}`);
      assert(plan2hIds.includes('kb_flow_2h_overhead_atlas') && plan2hIds.includes('kb_flow_2h_thruster_engine') && plan2hIds.includes('kb_flow_2h_skyline_ladder') && plan2hIds.includes('kb_flow_2h_swing_skip_gauntlet'));
      const hdr2h = app.document.getElementById('exerciseStepperHeader');
      assert.strictEqual(hdr2h.style.display, 'flex');
      const hdr2hTxt = hdr2h.innerHTML || hdr2h.innerText;
      assert(hdr2hTxt.includes('8 Options') && hdr2hTxt.includes('2H KB Flow'), `Unexpected 2H stepper header: ${hdr2hTxt}`);

      // 1H KB Flow mode includes all 7 flows (including 3 new single-arm overhead flows)
      app.ctx.setKbSubMode('flow_1h');
      const plan1hIds = Array.from(app.eval('activeWorkoutPlan.map(x => x.id)'));
      assert.strictEqual(plan1hIds.length, 7, `Expected 7 1H KB flows, got ${JSON.stringify(plan1hIds)}`);
      assert(plan1hIds.includes('kb_flow_1h_waiter_iron') && plan1hIds.includes('kb_flow_1h_snatch_lockout') && plan1hIds.includes('kb_flow_1h_turkish_titan'));
      const hdr1h = app.document.getElementById('exerciseStepperHeader');
      assert.strictEqual(hdr1h.style.display, 'flex');
      const hdr1hTxt = hdr1h.innerHTML || hdr1h.innerText;
      assert(hdr1hTxt.includes('7 Options') && hdr1hTxt.includes('1H KB Flow'), `Unexpected 1H stepper header: ${hdr1hTxt}`);

      // Selecting Iron Waiter Press renders its overhead press & Waiter walk steps cleanly
      const waiterIdx = plan1hIds.indexOf('kb_flow_1h_waiter_iron');
      assert(waiterIdx >= 0);
      app.ctx.jumpToExercise(waiterIdx);
      const setRowsHtml = app.document.getElementById('setRows').innerHTML;
      assert(setRowsHtml.includes('Waiter Overhead Walk') && setRowsHtml.includes('Strict Overhead Press'), 'Iron Waiter OH flow steps must render in player');

      app.localStorage.clear();
      console.log('PASS [35] v6.19 Overhead KB Flows (2H & 1H) + Picker Header Visibility');
    }

    // [36] v6.20 Wrapped Tappable KB Flow Grid, Real Card Swipe & 1-Tap Show All Flows Override
    {
      const app = createAppHarness();
      app.localStorage.clear();
      app.eval(`athleteInjuries = normalizeAthleteInjuries({}); window._allowAllKbFlowsOverride = false;`);
      app.ctx.applyEquipmentProfile('kb_only');

      // Wrapped pill container & real horizontal card swipe left/right
      app.ctx.setKbSubMode('flow_2h');
      const pillsEl = app.document.getElementById('exerciseStepperPills');
      assert.strictEqual(pillsEl.style.flexWrap, 'wrap', 'KB Flow pills must wrap into a multi-row grid');
      assert.strictEqual(app.eval('currentExIdx'), 0);
      assert.strictEqual(app.ctx.handleExerciseBoxSwipeDelta(-85, 5), true);
      assert.strictEqual(app.eval('currentExIdx'), 1, 'Swipe left on exercise-box must advance to next flow');
      assert.strictEqual(app.ctx.handleExerciseBoxSwipeDelta(85, 5), true);
      assert.strictEqual(app.eval('currentExIdx'), 0, 'Swipe right on exercise-box must go back to previous flow');

      // With elbow restriction active, 1-tap Show All 7 Flows unlocks all 7 1H & 2H overhead flows
      app.eval(`athleteInjuries = normalizeAthleteInjuries({ elbows: true });`);
      app.ctx.setKbSubMode('flow_2h');
      assert.strictEqual(app.eval('activeWorkoutPlan.length'), 1, 'Default joint filter leaves 1 elbow-safe 2H flow');
      assert(app.document.getElementById('exJointSwapBanner').innerHTML.includes('Show All 7 Flows'));

      app.ctx.toggleAllowAllKbFlows(true);
      assert.strictEqual(app.eval('activeWorkoutPlan.length'), 8, 'Show All Flows must unlock all 8 2H KB flows');
      assert(app.document.getElementById('exJointSwapBanner').innerHTML.includes('Re-Enable Filter'));

      app.ctx.setKbSubMode('flow_1h');
      assert.strictEqual(app.eval('activeWorkoutPlan.length'), 7, 'Show All 7 Flows must unlock all 7 1H KB flows');

      app.ctx.toggleAllowAllKbFlows(false);
      assert.strictEqual(app.eval('activeWorkoutPlan.every(ex => ex.format !== "kb_flow")'), true, 'Re-enabling filter restores joint-safe 1H fallback');

      app.eval(`athleteInjuries = normalizeAthleteInjuries({}); window._allowAllKbFlowsOverride = false;`);
      app.localStorage.clear();
      console.log('PASS [36] v6.20 Wrapped KB Flow Grid, Card Swipe & 1-Tap Show All Flows Override');
    }

    // [37] v6.21 Authoritative PULSE Pattern Recovery & Matched KB Flow History Breakdown
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const nowIso = new Date().toISOString();

      // Seed a Garmin generic Cardio HR recording + matched PULSE KB Flow session (2H Atlas OH Press & Hold)
      const kbFlowSession = {
        id: 'pulse_kb_flow_21',
        date: nowIso,
        preset: 'kb_heavy',
        title: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
        setsLogged: 1,
        details: {
          kb_flow_2h_overhead_atlas_1: {
            exercise_id: 'kb_flow_2h_overhead_atlas',
            logged: true,
            weight: '20kg',
            reps: 160
          }
        },
        conditioningDrill: {
          exerciseId: 'kb_flow_2h_overhead_atlas',
          name: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
          format: 'kb_flow',
          roundsCompleted: 4,
          totalSeconds: 1800
        }
      };

      const pat = app.ctx.classifyPulseSessionPatterns(kbFlowSession);
      assert(pat && pat.isKbFlow && pat.v_push && pat.h_pull && pat.hinge && pat.knee_dom, `Unexpected KB flow pattern flags: ${JSON.stringify(pat)}`);

      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify(kbFlowSession)}];
        recentActivitiesData = [
          {
            id: 'garmin_cardio_21',
            name: 'Cardio',
            sub_title: 'Cardio',
            subTitle: 'Cardio',
            durationMin: 30,
            duration_min: 30,
            calories: 320,
            avgHr: 142,
            avg_hr: 142,
            maxHr: 168,
            max_hr: 168,
            rawDate: ${JSON.stringify(nowIso)},
            isToday: true,
            source: 'garmin_oauth'
          }
        ];
      `);

      const fat48 = app.ctx.getFatiguedPatterns48h();
      assert(fat48.v_push && fat48.h_pull && fat48.hinge && fat48.knee_dom, `KB Flow must propagate upper/lower 48h fatigue: ${JSON.stringify(fat48)}`);
      const verdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(verdict.muscleStatus.upperPush, 'Fatigued (48h volume)');
      assert.strictEqual(verdict.muscleStatus.upperPull, 'Fatigued (48h volume)');
      assert.strictEqual(verdict.muscleStatus.lowerHinge, 'Fatigued (48h volume)');

      // EGM Breakdown with matched PULSE KB Flow must NOT emit running stride/100% clear copy
      const egmFlow = app.ctx.getEgmWorkoutBreakdown(
        { id: 'garmin_cardio_21', name: 'Cardio', subTitle: 'Cardio', calories: 320, avgHr: 142, maxHr: 168 },
        true,
        kbFlowSession
      );
      const egmFlowStr = `${egmFlow.recoveryPill} ${egmFlow.primaryTakeaway} ${egmFlow.stressors.join(' ')} ${egmFlow.recoveryProtocol.join(' ')}`;
      assert(egmFlowStr.includes('24–48 hours') && egmFlowStr.includes('Upper body push/pull'), `Expected KB Flow upper recovery guidance, got: ${egmFlowStr}`);
      assert.strictEqual(egmFlowStr.includes('per stride'), false, 'KB Flow breakdown must NOT mention running per stride impacts');
      assert.strictEqual(egmFlowStr.includes('100% clear immediately'), false, 'KB Flow breakdown must NOT falsely clear upper push/pull');

      // Unmatched generic Garmin Cardio must not fabricate running stride copy; real Running still uses running copy
      const egmCardioUnmatched = app.ctx.getEgmWorkoutBreakdown({ id: 'g_c', name: 'Cardio', subTitle: 'Cardio', calories: 280 }, true, null);
      assert.strictEqual(egmCardioUnmatched.stressors.join(' ').includes('per stride'), false);
      assert.strictEqual(egmCardioUnmatched.recoveryProtocol.join(' ').includes('100% clear immediately'), false);
      const egmRealRun = app.ctx.getEgmWorkoutBreakdown({ id: 'g_r', name: 'Running', subTitle: 'Tempo Run', calories: 420 }, true, null);
      assert(egmRealRun.stressors.join(' ').includes('Rhythmic ground impacts'), 'Actual Running activity should preserve stride impact copy');

      // renderHistoryList passes matchedPulse into breakdown for matched Cardio + KB Flow
      app.ctx.renderHistoryList();
      const histText = app.document.getElementById('trainViewHistory').children.map(c => c.innerHTML).join('\n');
      assert(histText.includes('24–48h Full-Body KB Flow Recovery') && !histText.includes('per stride'), 'History card must render matched PULSE KB Flow recovery');

      app.localStorage.clear();
      console.log('PASS [37] v6.21 Authoritative PULSE Pattern Recovery & Matched KB Flow History Breakdown');
    }

    // [38] v6.22 Tomorrow Training Forecast Fatigue, Upper-Body Rotation & High-Load Protection
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const nowIso = new Date().toISOString();
      const todayIsoLocal = app.ctx.getLocalDateStr();

      const resetForecastState = () => {
        app.localStorage.clear();
        app.eval(`
          window.BAKED_LIVE_STATE.session_history = [];
          if (window.BAKED_LIVE_STATE.garmin) window.BAKED_LIVE_STATE.garmin.today_activities = [];
          recentActivitiesData = [];
          window.tomorrowSleepScenario = 'good';
        `);
      };

      // 1 & 2. User's exact scenario: kb_heavy + today PULSE kb_flow_2h_overhead_atlas + Garmin 938 kcal (3 sessions)
      resetForecastState();
      const kbFlowSession = {
        id: 'pulse_kb_flow_22',
        date: nowIso,
        preset: 'kb_heavy',
        title: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
        setsLogged: 1,
        calories: 340,
        durationMin: 30,
        details: {
          kb_flow_2h_overhead_atlas_1: {
            exercise_id: 'kb_flow_2h_overhead_atlas',
            logged: true,
            weight: '20kg',
            reps: 160
          }
        },
        conditioningDrill: {
          exerciseId: 'kb_flow_2h_overhead_atlas',
          name: '2H Atlas Overhead Press & Hold Flow',
          format: 'kb_flow',
          roundsCompleted: 4,
          totalSeconds: 1800
        }
      };
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify(kbFlowSession)}];
        recentActivitiesData = [
          { id: 'g_walk_1', name: 'Rushmoor Walking', subTitle: 'Rushmoor Walking', calories: 290, durationMin: 42, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g_hiit_2', name: 'HIIT', subTitle: 'HIIT', calories: 388, durationMin: 30, avgHr: 144, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g_walk_3', name: 'Recovery Walk', subTitle: 'Recovery Walk', calories: 260, durationMin: 35, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
        window.tomorrowSleepScenario = 'good';
      `);
      const completedSummary = app.ctx.getTodayCompletedWorkout();
      assert(completedSummary && completedSummary.calories === 938 && completedSummary.sessionCount === 3, `Expected 938 kcal & 3 sessions, got ${JSON.stringify(completedSummary)}`);
      assert(completedSummary.isStrength === true, 'Completed summary must upgrade to isStrength=true when PULSE KB flow is logged');
      assert(completedSummary.pulseTitle.includes('2H Atlas Overhead Press & Hold Flow'), `Expected PULSE KB flow title, got ${completedSummary.pulseTitle}`);

      const recGood = app.ctx.generateTomorrowRecommendation(completedSummary);
      assert.strictEqual(recGood.presetKey, 'option_c', `High-load KB flow must rotate Good Sleep forecast to option_c, got ${recGood.presetKey}`);
      assert.strictEqual(recGood.title.includes('Upper Push/Pull'), false, 'Forecast title must NOT recommend Upper Push/Pull');
      const bpNamesGood = recGood.blueprint.map(b => b.name).join(' | ');
      assert.strictEqual(/Strict Press|Floor Press|\bRow\b/i.test(bpNamesGood), false, `Blueprint must contain NO pressing or rows, got ${bpNamesGood}`);
      assert(recGood.summary.includes('2H Atlas Overhead Press') && recGood.summary.includes('Hold Flow') && recGood.summary.includes('938 kcal'), `Summary must name PULSE KB flow & 938 kcal, got: ${recGood.summary}`);
      assert.strictEqual(recGood.estReadiness, '~73', `Extreme burn (938 kcal) must temper estReadiness to ~73, got ${recGood.estReadiness}`);

      // Moderate sleep on same high-load KB flow scenario
      app.eval("window.tomorrowSleepScenario = 'moderate';");
      const recMod = app.ctx.generateTomorrowRecommendation(completedSummary);
      assert.strictEqual(recMod.presetKey, 'option_c', 'Moderate sleep on high-load KB flow must return option_c');
      const bpNamesMod = recMod.blueprint.map(b => b.name).join(' | ');
      assert.strictEqual(/Strict Press|Floor Press|\bRow\b/i.test(bpNamesMod), false, `Moderate blueprint must contain NO pressing or rows, got ${bpNamesMod}`);

      // 3. Upper-only fatigue (barbell_bench_press + barbell_pendlay_row, 320 kcal, lower fresh)
      resetForecastState();
      const upperOnlySession = {
        id: 'pulse_upper_only_22',
        date: nowIso,
        preset: 'custom',
        title: 'Upper Barbell Bench & Row',
        setsLogged: 6,
        calories: 320,
        durationMin: 35,
        details: {
          barbell_bench_press_1: { exercise_id: 'barbell_bench_press', logged: true, weight: '65kg', reps: 8 },
          barbell_pendlay_row_1: { exercise_id: 'barbell_pendlay_row', logged: true, weight: '80kg', reps: 8 }
        }
      };
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify(upperOnlySession)}];
        recentActivitiesData = [
          { id: 'g_str_u', name: 'Strength', subTitle: 'Upper Strength', calories: 320, durationMin: 35, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
        window.tomorrowSleepScenario = 'good';
      `);
      const completedUpper = app.ctx.getTodayCompletedWorkout();

      const upperKbGood = app.ctx.generateTomorrowRecommendation(completedUpper);
      assert.strictEqual(upperKbGood.presetKey, 'option_kb');
      assert(upperKbGood.title.includes('Lower-Body & Core') && upperKbGood.title.includes('Upper Push/Pull Spared'), `Expected KB Lower-Body focus, got: ${upperKbGood.title}`);
      assert.strictEqual(/\bPress\b|\bRow\b/i.test(upperKbGood.blueprint.map(b => b.name).join(' ')), false, 'KB Lower-Body blueprint must omit Press & Row');

      app.eval("window.tomorrowSleepScenario = 'moderate';");
      const upperKbMod = app.ctx.generateTomorrowRecommendation(completedUpper);
      assert.strictEqual(upperKbMod.presetKey, 'option_kb');
      assert(upperKbMod.title.includes('Lower-Body & Core') && upperKbMod.title.includes('Upper Spared'), `Expected Moderate KB Lower-Body focus, got: ${upperKbMod.title}`);
      assert.strictEqual(/\bPress\b|\bRow\b/i.test(upperKbMod.blueprint.map(b => b.name).join(' ')), false, 'Moderate KB Lower-Body blueprint must omit Press & Row');

      // Under barbell (no pulse_tomorrow_gear) + good
      app.localStorage.removeItem('pulse_tomorrow_gear');
      app.eval("window.tomorrowSleepScenario = 'good';");
      const upperBarbellGood = app.ctx.generateTomorrowRecommendation(completedUpper);
      assert.strictEqual(upperBarbellGood.presetKey, 'option_a');
      assert(upperBarbellGood.title.includes('Lower-Body Barbell') && upperBarbellGood.title.includes('Upper Push/Pull Spared'), `Expected Barbell Lower focus, got: ${upperBarbellGood.title}`);
      assert.strictEqual(/Bench Press|Pendlay Row|Z-Press/i.test(upperBarbellGood.blueprint.map(b => b.name).join(' ')), false, 'Barbell Lower blueprint must omit Bench/Row/Z-Press');

      // 4. Full-body KB flow with normal burn (320 kcal) + kb_heavy + good -> option_c 48h KB Flow Recovery
      resetForecastState();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify({ ...kbFlowSession, calories: 320 })}];
        recentActivitiesData = [
          { id: 'g_kb_norm', name: 'HIIT', subTitle: 'HIIT', calories: 320, durationMin: 30, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
        window.tomorrowSleepScenario = 'good';
      `);
      const kbNormRec = app.ctx.generateTomorrowRecommendation(app.ctx.getTodayCompletedWorkout());
      assert.strictEqual(kbNormRec.presetKey, 'option_c');
      assert(kbNormRec.title.includes('48h KB Flow Recovery'), `Expected 48h KB Flow Recovery, got: ${kbNormRec.title}`);

      // 5. Lower-only fatigue (skipping + kb swings, upper fresh) + kb_heavy + good -> Upper Push/Pull Priority + 2 x 10 RDL
      resetForecastState();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.eval(`
        recentActivitiesData = [
          { id: 'g_skip_swing', name: 'Cardio', subTitle: 'Skipping & KB Swings', calories: 340, durationMin: 32, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
        window.tomorrowSleepScenario = 'good';
      `);
      const skipSwingRec = app.ctx.generateTomorrowRecommendation({ title: 'Skipping & KB Swings', calories: 340, sessionCount: 1 });
      assert.strictEqual(skipSwingRec.presetKey, 'option_kb');
      assert.strictEqual(skipSwingRec.title, 'Option KB: Heavy Kettlebell Strength (Upper Push/Pull Priority)');
      const rdlDrill = skipSwingRec.blueprint.find(b => b.name.includes('Romanian Deadlift'));
      assert(rdlDrill && rdlDrill.prescription.startsWith('2 × 10'), `Expected reduced 2 × 10 RDL prescription, got: ${JSON.stringify(rdlDrill)}`);

      // 6. Clean slate (null, no recent sessions, barbell, good) -> Option A Heavy Barbell with ~85% / ~82
      resetForecastState();
      const cleanRec = app.ctx.generateTomorrowRecommendation(null);
      assert.strictEqual(cleanRec.presetKey, 'option_a');
      assert.strictEqual(cleanRec.title, 'Option A: Heavy Barbell Squat, Bench & Hinge');
      assert.strictEqual(cleanRec.estMorningBattery, '~85%');
      assert.strictEqual(cleanRec.estReadiness, '~82');
      assert.strictEqual(todayIsoLocal.length > 0, true);

      resetForecastState();
      console.log('PASS [38] v6.22 Tomorrow Training Forecast Fatigue, Upper-Body Rotation & High-Load Protection');
    }

    // [39] v6.23 Inline KB Flow Conditioning History, Garmin Notes & Extreme-Load HIIT Forecast
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const nowIso = new Date().toISOString();
      const todayIsoLocal = app.ctx.getLocalDateStr();

      const resetState39 = () => {
        app.localStorage.clear();
        app.eval(`
          window.BAKED_LIVE_STATE.session_history = [];
          window.BAKED_LIVE_STATE.last_workout_session = null;
          if (window.BAKED_LIVE_STATE.garmin) window.BAKED_LIVE_STATE.garmin.today_activities = [];
          recentActivitiesData = [];
          window.tomorrowSleepScenario = 'good';
        `);
      };

      // 1. Inline KB Flow saved in pulse_conditioning_history + progression + active_session ONLY (empty pulse_session_history & empty BAKED_LIVE_STATE.session_history)
      resetState39();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.localStorage.setItem('pulse_conditioning_history', JSON.stringify([
        {
          exId: 'kb_flow_2h_overhead_atlas',
          name: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
          date: nowIso,
          mode: 'kb_flow',
          format: 'kb_flow',
          rounds: 5,
          amrapRounds: 5,
          duration_min: 30,
          calories: 315,
          sub_title: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)'
        }
      ]));
      app.localStorage.setItem('pulse_conditioning_progression', JSON.stringify({
        kb_flow_2h_overhead_atlas: {
          name: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
          format: 'kb_flow',
          roundsCompleted: 5,
          totalSeconds: 1800,
          date: nowIso,
          lastDate: nowIso
        }
      }));
      app.localStorage.setItem('pulse_active_session', JSON.stringify({
        date: todayIsoLocal,
        preset: 'kb_heavy',
        sets: {
          kb_flow_2h_overhead_atlas_1: { exercise_id: 'kb_flow_2h_overhead_atlas', logged: true, weight: '20kg', reps: '5 rds' }
        },
        timestamp: Date.now()
      }));
      app.eval(`
        recentActivitiesData = [
          { id: 'g39_w1', name: 'Rushmoor Walking', subTitle: 'Rushmoor Walking', calories: 290, durationMin: 42, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g39_h2', name: 'HIIT', subTitle: 'HIIT', calories: 388, durationMin: 30, avgHr: 144, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g39_w3', name: 'Recovery Walk', subTitle: 'Recovery Walk', calories: 260, durationMin: 35, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);

      const fat39 = app.ctx.getFatiguedPatterns48h();
      assert(fat39.v_push && fat39.h_pull && fat39.hinge && fat39.knee_dom, `Inline KB Flow must trigger 48h fatigue without Finish Session: ${JSON.stringify(fat39)}`);

      const comp39 = app.ctx.getTodayCompletedWorkout();
      assert(comp39 && comp39.isStrength === true, `Expected isStrength=true, got ${JSON.stringify(comp39)}`);
      assert(comp39.pulseTitle && comp39.pulseTitle.includes('2H Atlas Overhead Press'), `Expected pulseTitle from conditioning history, got ${JSON.stringify(comp39)}`);

      const rec39 = app.ctx.generateTomorrowRecommendation(comp39);
      assert.strictEqual(rec39.presetKey, 'option_c', `Inline KB flow + 938 kcal must return option_c, got ${rec39.presetKey}`);
      assert.strictEqual(rec39.estReadiness, '~73', `Expected ~73 readiness on 938 kcal day, got ${rec39.estReadiness}`);
      assert(rec39.summary.includes('2H Atlas Overhead Press') && rec39.summary.includes('938 kcal'), `Summary must name inline KB Flow & 938 kcal: ${rec39.summary}`);
      assert.strictEqual(/Upper Push\/Pull|Strict Press|Floor Press|\bRow\b/i.test(`${rec39.title} ${rec39.blueprint.map(b => b.name).join(' ')}`), false, 'Must omit pressing/rows');

      // 2. Same pulse_conditioning_history-only KB Flow at normal burn (320 kcal) + kb_heavy + good -> option_c 48h KB Flow Recovery
      resetState39();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.localStorage.setItem('pulse_conditioning_history', JSON.stringify([
        {
          exId: 'kb_flow_2h_overhead_atlas',
          name: '2H Atlas Overhead Press & Hold Flow (30m AMRAP)',
          date: nowIso,
          mode: 'kb_flow',
          format: 'kb_flow',
          rounds: 5,
          duration_min: 30,
          calories: 320
        }
      ]));
      app.eval(`
        recentActivitiesData = [
          { id: 'g39_norm', name: 'HIIT', subTitle: 'HIIT', calories: 320, durationMin: 30, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);
      const rec39Norm = app.ctx.generateTomorrowRecommendation(app.ctx.getTodayCompletedWorkout());
      assert.strictEqual(rec39Norm.presetKey, 'option_c');
      assert(rec39Norm.title.includes('48h KB Flow Recovery'), `Expected 48h KB Flow Recovery, got ${rec39Norm.title}`);

      // 3. Garmin-only Rushmoor Walking + HIIT (+1 more) (938 kcal, 3 sessions, ZERO PULSE history) -> option_c RECOVERY PROTECTED
      resetState39();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.eval(`
        recentActivitiesData = [
          { id: 'g39_go_1', name: 'Rushmoor Walking', subTitle: 'Rushmoor Walking', calories: 290, durationMin: 42, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g39_go_2', name: 'HIIT', subTitle: 'HIIT', calories: 388, durationMin: 30, avgHr: 144, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' },
          { id: 'g39_go_3', name: 'Recovery Walk', subTitle: 'Recovery Walk', calories: 260, durationMin: 35, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);
      const compGarminOnly = app.ctx.getTodayCompletedWorkout();
      const recGarminOnly = app.ctx.generateTomorrowRecommendation(compGarminOnly);
      assert.strictEqual(recGarminOnly.presetKey, 'option_c', `938 kcal Garmin-only HIIT multi-session day must return option_c, got ${recGarminOnly.presetKey}`);
      assert(recGarminOnly.badge.includes('RECOVERY PROTECTED'), `Expected RECOVERY PROTECTED badge, got ${recGarminOnly.badge}`);
      assert.strictEqual(recGarminOnly.summary.includes('Upper Push & Pull fresh'), false, 'Must NEVER falsely claim Upper Push & Pull fresh on 938 kcal HIIT day');
      assert.strictEqual(recGarminOnly.title.includes('Upper Push/Pull Priority'), false);

      // 4. Garmin activity user_notes with kettlebell flow overhead press & row
      resetState39();
      app.eval(`
        recentActivitiesData = [
          { id: 'g39_note', name: 'HIIT', subTitle: 'HIIT', user_notes: 'Kettlebell flow with overhead presses and rows', calories: 340, durationMin: 30, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);
      const fatNotes = app.ctx.getFatiguedPatterns48h();
      assert(fatNotes.v_push && fatNotes.h_pull && fatNotes.hinge && fatNotes.knee_dom, `user_notes KB flow must flag 48h fatigue: ${JSON.stringify(fatNotes)}`);

      // 5. pulse_conditioning_progression-only KB flow entry -> detected by 48h fatigue & Tomorrow Forecast
      resetState39();
      app.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
      app.localStorage.setItem('pulse_conditioning_progression', JSON.stringify({
        kb_flow_1h_waiter_iron: {
          name: '1H Waiter Iron Overhead Complex',
          format: 'kb_flow',
          roundsCompleted: 6,
          totalSeconds: 1800,
          date: nowIso,
          lastDate: nowIso
        }
      }));
      const fatProgOnly = app.ctx.getFatiguedPatterns48h();
      assert(fatProgOnly.v_push && fatProgOnly.h_pull && fatProgOnly.hinge, `progression-only KB flow must flag fatigue: ${JSON.stringify(fatProgOnly)}`);
      const recProgOnly = app.ctx.generateTomorrowRecommendation(app.ctx.getTodayCompletedWorkout());
      assert.strictEqual(recProgOnly.presetKey, 'option_c', `progression-only KB flow must return option_c, got ${recProgOnly.presetKey}`);

      resetState39();
      console.log('PASS [39] v6.23 Inline KB Flow Conditioning History, Garmin Notes & Extreme-Load HIIT Forecast');
    }

    // [40] v6.24 Fuel Rolling 48h/7d Ledger, Quality-Aware Over-Budget Coach & 1-Tap Glycogen Carryover
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const todayIso40 = app.ctx.getLocalDateStr();
      const yestDateObj = new Date(Date.now() - 86400000);
      const yestIso40 = `${yestDateObj.getFullYear()}-${String(yestDateObj.getMonth() + 1).padStart(2, '0')}-${String(yestDateObj.getDate()).padStart(2, '0')}`;

      app.eval(`
        window._lastFlexRefeedStatus = null;
        window.PULSE_ANALYTICS_SUMMARY = null;
        window.BAKED_LIVE_STATE.mnd_history = {
          days: [
            { date: ${JSON.stringify(yestIso40)}, calories: 1850, protein_g: 205, carbs_g: 165, fat_g: 42 }
          ]
        };
        recentActivitiesData = [
          { id: 'sat_kb_40', name: 'HIIT', subTitle: 'HIIT', calories: 938, durationMin: 45, rawDate: ${JSON.stringify(yestIso40 + ' 17:30:00')}, source: 'garmin_oauth' }
        ];
        myNetDiaryData.totals = { calories: 2550, protein: 210, carbs: 245, fat: 65, fiber: 28, sugar_g: 24, water: 2.5, sodium: 2100 };
        myNetDiaryData.history = window.BAKED_LIVE_STATE.mnd_history;
      `);

      app.ctx.renderMyNetDiaryEngine();
      const ledger = app.ctx.computeClientRollingFuelLedger();
      assert.strictEqual(ledger.hasYesterday, true);
      assert.strictEqual(ledger.yesterdayBurn, 938);
      assert(ledger.yesterdayDelta < -1000, `Expected strong negative yesterday delta, got ${ledger.yesterdayDelta}`);
      assert(ledger.net48h < 0, `Expected negative 2-day net despite today overage, got ${ledger.net48h}`);

      const ledgerHtml = app.document.getElementById('fuelRollingLedger').innerHTML;
      assert(ledgerHtml.includes('YESTERDAY') && ledgerHtml.includes('2-DAY NET') && ledgerHtml.includes('7-DAY PACE'), 'Fuel rolling ledger must render all 3 cells');
      assert(ledgerHtml.includes('on track'), '2-day net pill must show on track');

      const pctHtml = app.document.getElementById('intakeProgressPercent').innerHTML;
      assert(pctHtml.includes('48h/7d Net On Track'), `Over-budget multi-day on-track progress label expected, got: ${pctHtml}`);

      const coachHtml = app.document.getElementById('mndCoachAdvice').innerHTML;
      assert(coachHtml.includes('2-day net') && coachHtml.includes('Eat normally tomorrow'), `Coach advice must reassure with 2-day net & normal eating tomorrow, got: ${coachHtml}`);

      // Case B: over today AND slightly over multi-day net, but quality whole foods -> reassuring whole-food message
      app.eval(`
        window._lastFlexRefeedStatus = null;
        window.BAKED_LIVE_STATE.mnd_history = { days: [] };
        myNetDiaryData.history = { days: [] };
        recentActivitiesData = [];
        myNetDiaryData.totals = { calories: 2600, protein: 205, carbs: 240, fat: 70, fiber: 26, sugar_g: 20, water: 2.0, sodium: 1800 };
      `);
      app.ctx.renderMyNetDiaryEngine();
      const coachWholeHtml = app.document.getElementById('mndCoachAdvice').innerHTML;
      assert(coachWholeHtml.includes('quality whole foods') && coachWholeHtml.includes("don't starve to compensate"), `Whole-food overage coach expected, got: ${coachWholeHtml}`);

      // Case C: 1-tap Glycogen Carryover banner on Fuel -> Today
      app.ctx.renderFlexRefeedCard({
        flex_refeed: {
          date: todayIso40,
          status: 'unlocked',
          recommended_mode: 'glycogen_carryover',
          eligible_modes: ['glycogen_carryover', 'flex_snack'],
          tier_bonuses: { glycogen_carryover: 400, flex_snack: 250 },
          suggested_bonus_kcal: 400,
          tdee_ref: 2740,
          streak: { clean_days_7d: 4, banked_7d_kcal: 1500, day_chips: [] },
          active_today: { active: false },
          planned_bank: { active: false },
          scale_shield: { active: false },
          glycogen_carryover: {
            eligible: true,
            bonus_kcal: 400,
            yesterday_date: yestIso40,
            yesterday_calories: 1850,
            yesterday_target_kcal: 3030,
            yesterday_burn_kcal: 938,
            yesterday_unused_kcal: 1180,
            cooldown_days_left: 0
          },
          reason: "Yesterday's high burn unlocked +400 kcal Glycogen Carryover."
        }
      });
      const todayBanner = app.document.getElementById('fuelTodayFlexBanner');
      assert.strictEqual(todayBanner.style.display, 'block');
      assert(todayBanner.innerHTML.includes("claimFlexRefeed('glycogen_carryover', 400)") && todayBanner.innerHTML.includes('Glycogen Carryover'), `1-tap Glycogen Carryover banner expected, got: ${todayBanner.innerHTML}`);

      app.eval('window._lastFlexRefeedStatus = null; window.PULSE_ANALYTICS_SUMMARY = null;');
      app.localStorage.clear();
      console.log('PASS [40] v6.24 Fuel Rolling 48h/7d Ledger, Quality-Aware Over-Budget Coach & 1-Tap Glycogen Carryover');
    }

    // [41] v6.25 Trends & Quality Audit Per-Day Exercise Targets & Honest Avg-vs-Target Deltas
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const dayMinus2 = '2026-12-04';
      const dayMinus1Sat = '2026-12-05';
      const dayTodaySun = '2026-12-06';

      app.eval(`
        window._lastFlexRefeedStatus = null;
        window.PULSE_ANALYTICS_SUMMARY = null;
        window.nutritionAuditWindowMode = '10d';
        window.nutritionChartMetric = 'calories';
        window.nutritionSelectedDayIso = ${JSON.stringify(dayMinus1Sat)};
        window.BAKED_LIVE_STATE.date = ${JSON.stringify(dayTodaySun)};
        window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, { active_calories: 328 });
        recentActivitiesData = [
          { id: 'd2_burn', name: 'Running', subTitle: 'Tempo Run', calories: 650, durationMin: 45, rawDate: ${JSON.stringify(dayMinus2 + ' 08:00:00')}, source: 'garmin_oauth' },
          { id: 'sat_burn', name: 'HIIT', subTitle: 'HIIT', calories: 938, durationMin: 50, rawDate: ${JSON.stringify(dayMinus1Sat + ' 17:30:00')}, source: 'garmin_oauth' },
          { id: 'sun_burn', name: 'Walking', subTitle: 'Recovery Walk', calories: 328, durationMin: 40, rawDate: ${JSON.stringify(dayTodaySun + ' 10:00:00')}, source: 'garmin_oauth' }
        ];
        myNetDiaryData.history = {
          days: [
            { date: ${JSON.stringify(dayMinus2)}, calories: 2750, protein: 220, carbs: 260, fat: 70, fiber: 42 },
            { date: ${JSON.stringify(dayMinus1Sat)}, calories: 2800, protein: 235, carbs: 270, fat: 72, fiber: 45 },
            { date: ${JSON.stringify(dayTodaySun)}, calories: 3106, protein: 282, carbs: 313, fat: 98, fiber: 87 }
          ]
        };
      `);

      const totals41 = { calories: 3106, protein: 282, carbs: 313, fat: 98, fiber: 87, sugar_g: 25 };
      app.ctx.renderNutritionQualityAudit(totals41, {}, 3106, 282, 313, 98, 87, 2200, 2.5, 2420, 200, 251, 68);
      const html41 = app.document.getElementById('nutritionQualityAuditCard').innerHTML;

      // Saturday's bar (2800 vs 3030 target) must be green is-ok, NOT orange is-warn; Today (3106 vs 2420) must be is-warn
      const satBtnMatch = html41.match(/<button[^>]*selectNutritionChartDay\('2026-12-05'\)[\s\S]*?<\/button>/);
      const sunBtnMatch = html41.match(/<button[^>]*selectNutritionChartDay\('2026-12-06'\)[\s\S]*?<\/button>/);
      assert(satBtnMatch && satBtnMatch[0].includes('fuel-chart-bar is-ok'), `Saturday 2800 vs 3030 target must be green is-ok: ${satBtnMatch && satBtnMatch[0]}`);
      assert(sunBtnMatch && sunBtnMatch[0].includes('fuel-chart-bar is-warn'), `Sunday 3106 vs 2420 target must be is-warn: ${sunBtnMatch && sunBtnMatch[0]}`);

      // Day inspector for Saturday shows 2,800 / 3,030 kcal (-230) & 938 burn tag
      assert(html41.includes('2,800 / 3,030 kcal (-230)'), `Expected Saturday target diff in inspector, got: ${html41}`);
      assert(html41.includes('938🔥 burn'), 'Expected 938 burn tag in inspector');

      // Table uses Avg Target & Δ Target (Avg - Target), NOT Δ Avg or Today's 2,420
      assert.strictEqual(html41.includes('Δ Avg'), false, 'Table header must NOT use ambiguous Δ Avg');
      assert(html41.includes('<th>Avg Target</th>') && html41.includes('<th>Δ Target</th>'), 'Table header must show Avg Target & Δ Target');
      assert(html41.includes('<td>2,885</td>') && html41.includes('<td>2,731</td>') && html41.includes('+154</td>'), 'Calories row must show 3d avg (2,885), Avg Target (2,731), and Avg - Target (+154)');

      // Adaptive TDEE scaling verification (recommended_recomp_target = 2850 scales by dayBurn - avgBurn)
      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = {
          adaptive_tdee: { status: 'ready', recommended_recomp_target: 2850 },
          flex_refeed: { date: ${JSON.stringify(dayTodaySun)}, rolling_balance: { avg_workout_burn_14d: 639, daily_targets: {} } }
        };
      `);
      app.ctx.renderNutritionQualityAudit(totals41, {}, 3106, 282, 313, 98, 87, 2200, 2.5, 2420, 200, 251, 68);
      const htmlAdaptive = app.document.getElementById('nutritionQualityAuditCard').innerHTML;
      // Sat target = 2850 + (938 - 639) = 3149 -> 2800 - 3149 = -349
      assert(htmlAdaptive.includes('2,800 / 3,149 kcal (-349)'), `Adaptive TDEE per-day scaling expected 3,149 target (-349), got: ${htmlAdaptive}`);

      app.eval('window._lastFlexRefeedStatus = null; window.PULSE_ANALYTICS_SUMMARY = null; window.nutritionChartMetric = "calories"; window.nutritionSelectedDayIso = null;');
      app.localStorage.clear();
      console.log('PASS [41] v6.25 Trends & Quality Audit Per-Day Exercise Targets & Honest Avg-vs-Target Deltas');
    }

    // [42] v6.26 Skip/Restore Exercise, Sore/Tight Recovery Feedback & Native Yates Row / Front Squat
    {
      const app = createAppHarness();
      app.localStorage.clear();

      // 1. Native Yates Row & Front Squat exist in catalog (73 total incl. v6.44 Commando KB & v6.47 Swing/Skip Gauntlet), swap search & plate math
      const allEx = app.ctx.getAllExercises();
      assert.strictEqual(allEx.length, 73, `Expected 73 catalog exercises, got ${allEx.length}`);
      const yatesEx = allEx.find(e => e.id === 'barbell_yates_row');
      const frontSqEx = allEx.find(e => e.id === 'barbell_front_squat');
      assert(yatesEx && yatesEx.family === 'pull', 'barbell_yates_row must exist in pull family');
      assert(frontSqEx && frontSqEx.family === 'squat', 'barbell_front_squat must exist in squat family');

      app.ctx.openSwapModal('swap');
      app.document.getElementById('swapSearchInput').value = 'reverse';
      app.ctx.renderSwapOptions();
      assert(app.document.getElementById('swapOptionsList').innerHTML.includes('Barbell Reverse-Grip Row (Yates Row)'), 'Swap search "reverse" must surface Yates Row');

      app.document.getElementById('swapSearchInput').value = 'front squat';
      app.ctx.renderSwapOptions();
      assert(app.document.getElementById('swapOptionsList').innerHTML.includes('Barbell Front Squat (Front-Loaded)'), 'Swap search "front squat" must surface Front Squat');
      app.ctx.closeSwapModal();

      app.ctx._updatePlateCalcForExercise(yatesEx, 75);
      const yatesPlateNote = app.document.getElementById('exPlateCalcRow').innerText;
      assert(String(yatesPlateNote).includes('20 + 5 + 2.5') && String(yatesPlateNote).includes('20kg bar'), `Plate math should handle Yates Row cleanly, got ${yatesPlateNote}`);

      // 2. Skip UI elements & toggleSkipCurrentExercise prompt
      assert(indexHtml.includes('id="btnSkipExercise"') && indexHtml.includes('id="exSkipReasonBar"'));
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [];
        window.BAKED_LIVE_STATE.last_workout_session = null;
        recentActivitiesData = [];
        activeWorkoutPlan = [
          Object.assign({}, getAllExercises().find(e => e.id === 'barbell_zercher_squat'), { targetWeight: 75, targetReps: 10 }),
          Object.assign({}, getAllExercises().find(e => e.id === 'barbell_bench_press'), { targetWeight: 65, targetReps: 8 })
        ];
        currentExIdx = 0;
        sessionLoggedSets = {};
      `);
      app.ctx.renderCurrentExercise();
      assert.strictEqual(app.document.getElementById('btnSkipExercise').innerText, '⏭ Skip');

      app.ctx.toggleSkipCurrentExercise();
      const skipBar = app.document.getElementById('exSkipReasonBar');
      assert.strictEqual(skipBar.style.display, 'flex');
      assert(skipBar.innerHTML.includes("confirmSkipCurrentExercise('sore_tight')") && skipBar.innerHTML.includes("confirmSkipCurrentExercise('no_time')"));

      // 3. confirmSkipCurrentExercise('sore_tight') advances idx, records fatigue & excludes from finishSession()
      app.ctx.confirmSkipCurrentExercise('sore_tight');
      assert.strictEqual(app.eval('activeWorkoutPlan[0].skipped'), true);
      assert.strictEqual(app.eval('activeWorkoutPlan[0].skipReason'), 'sore_tight');
      assert.strictEqual(app.eval('currentExIdx'), 1, 'Skipping exercise 0 must advance to exercise 1');
      assert.strictEqual(app.ctx.getFatiguedPatterns48h().knee_dom, true, 'Sore/Tight skip on squat must flag knee_dom fatigue');

      // Jump back to skipped lift -> shows Restore UI
      app.ctx.jumpToExercise(0);
      assert.strictEqual(app.document.getElementById('btnSkipExercise').innerText, '↩ Restore');
      assert(app.document.getElementById('exSkipReasonBar').innerHTML.includes('Sore / Tight'), 'Skipped status banner should reflect Sore / Tight');

      // 4. restoreCurrentExercise() clears skipped & sore fatigue
      app.ctx.restoreCurrentExercise();
      assert.strictEqual(app.eval('activeWorkoutPlan[0].skipped'), false);
      assert.strictEqual(app.ctx.getFatiguedPatterns48h().knee_dom, false, 'Restoring lift must clear its Sore / Tight fatigue flag');

      // 5. confirmSkipCurrentExercise('no_time') skips WITHOUT fatigue, and finishSession excludes skipped count
      app.ctx.confirmSkipCurrentExercise('no_time');
      assert.strictEqual(app.eval('activeWorkoutPlan[0].skipped'), true);
      assert.strictEqual(app.eval('activeWorkoutPlan[0].skipReason'), 'no_time');
      assert.strictEqual(app.ctx.getFatiguedPatterns48h().knee_dom, false, 'No Time skip must NOT add muscle fatigue');

      // Log 1 set on Bench Press then finishSession()
      app.eval(`
        sessionLoggedSets['barbell_bench_press_1'] = { exercise_id: 'barbell_bench_press', logged: true, weight: 65, reps: 8 };
      `);
      app.ctx.finishSession();
      const savedHist = JSON.parse(app.localStorage.getItem('pulse_session_history') || '[]');
      assert(savedHist.length > 0 && savedHist[0].exercisesCompleted === 1, `exercisesCompleted must exclude skipped exercise (expected 1, got ${savedHist[0] && savedHist[0].exercisesCompleted})`);
      assert(Array.isArray(savedHist[0].skippedExercises) && savedHist[0].skippedExercises.length === 1 && savedHist[0].skippedExercises[0].id === 'barbell_zercher_squat');

      app.localStorage.clear();
      app.eval('window.BAKED_LIVE_STATE.session_history = []; recentActivitiesData = [];');
      console.log('PASS [42] v6.26 Skip/Restore Exercise, Sore/Tight Recovery Feedback & Native Yates Row / Front Squat');
    }

    // [43] v6.27 Recovery-Protected Second Session & Tomorrow-Aware Guard
    {
      const app = createAppHarness();
      app.localStorage.clear();

      const nowMs = Date.now();
      const yest28hIso = new Date(nowMs - (28 * 60 * 60 * 1000)).toISOString();
      const todayWalkIso = new Date(nowMs - (2 * 60 * 60 * 1000)).toISOString();

      const yestBarbellSession = {
        id: 'pulse_yest_barbell_43',
        date: yest28hIso,
        preset: 'gym',
        title: 'Option A: Heavy Barbell Strength & Hinge',
        setsLogged: 12,
        calories: 360,
        durationMin: 45,
        details: {
          barbell_squat_1: { exercise_id: 'barbell_squat', logged: true, weight: '100kg', reps: 8 },
          barbell_bench_press_1: { exercise_id: 'barbell_bench_press', logged: true, weight: '65kg', reps: 8 },
          barbell_rdl_1: { exercise_id: 'barbell_rdl', logged: true, weight: '75kg', reps: 8 },
          barbell_pendlay_row_1: { exercise_id: 'barbell_pendlay_row', logged: true, weight: '80kg', reps: 8 }
        }
      };

      // 1. Recovery day (full-body fatigued from 28h ago) + completed light morning walk + high BB (80%) & Readiness (75)
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify(yestBarbellSession)}];
        window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, {
          sleep_score: 80,
          training_readiness: 75,
          body_battery: 80,
          steps: 5200,
          today_activities: [
            { id: 'g43_walk', name: 'Walking', subTitle: 'Recovery Walk', calories: 160, durationMin: 25, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
          ]
        });
        recentActivitiesData = [
          { id: 'g43_walk', name: 'Walking', subTitle: 'Recovery Walk', calories: 160, durationMin: 25, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
        ];
        window.tomorrowSleepScenario = 'moderate';
      `);

      const fat48 = app.ctx.getFatiguedPatterns48h();
      assert(fat48.h_push && fat48.hinge && fat48.knee_dom, `Expected 48h fatigue from 28h-ago barbell session, got ${JSON.stringify(fat48)}`);
      const fat24 = app.ctx.getFatiguedPatterns48h(24);
      assert(!fat24.h_push && !fat24.hinge && !fat24.knee_dom, `Expected 24h window to clear 28h-ago session for tomorrow morning, got ${JSON.stringify(fat24)}`);

      const completedWalk = app.ctx.getTodayCompletedWorkout();
      assert(completedWalk && completedWalk.isLightOrNonStrength === true, 'Morning walk must count as light non-strength');

      const tomorrowGood = app.ctx.generateTomorrowRecommendation(completedWalk, 'good');
      assert.strictEqual(tomorrowGood.presetKey, 'option_a', `Expected tomorrow (assuming good sleep) to project Heavy Barbell option_a, got ${tomorrowGood.presetKey}`);
      assert.strictEqual(app.eval('window.tomorrowSleepScenario'), 'moderate', 'scenarioOverride must NOT mutate window.tomorrowSleepScenario');

      const recVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(recVerdict.isRecoveryDayMode, true, `Expected recovery-day mode, got ${recVerdict.mode}`);
      assert.strictEqual(recVerdict.roomForMore, false, 'Recovery day must NEVER trigger Barbell/KB Room for More after morning walk');
      assert.strictEqual(recVerdict.secondSession, null, 'secondSession must be null on recovery day');
      assert.strictEqual(recVerdict.bankingForTomorrow, true, 'bankingForTomorrow must be true');
      assert.strictEqual(recVerdict.tomorrowIsHeavyStrength, true, 'tomorrowIsHeavyStrength must be true');
      assert(recVerdict.tomorrowProtectionNote.includes(tomorrowGood.title), `Expected protection note to mention ${tomorrowGood.title}, got ${recVerdict.tomorrowProtectionNote}`);

      app.ctx.renderTodayTrainingRecommendations();
      const slotHtml = app.document.getElementById('todayTrainingDynamicSlot').innerHTML;
      assert(slotHtml.includes('id="tomorrowProtectionCallout"'), 'Today card must render #tomorrowProtectionCallout');
      assert.strictEqual(slotHtml.includes('ROOM FOR MORE'), false, 'Today card must NOT show ROOM FOR MORE on recovery day');
      assert.strictEqual(slotHtml.includes('Second Session:'), false, 'Today card must NOT show Second Session prompt on recovery day');

      // 2. Fresh strength day (no 48h fatigue) + completed morning light walk (150 kcal) -> Room for More allowed
      app.localStorage.clear();
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [];
        window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, {
          sleep_score: 84,
          training_readiness: 80,
          body_battery: 82,
          steps: 4200,
          today_activities: [
            { id: 'g43_walk2', name: 'Walking', subTitle: 'Morning Walk', calories: 150, durationMin: 22, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
          ]
        });
        recentActivitiesData = [
          { id: 'g43_walk2', name: 'Walking', subTitle: 'Morning Walk', calories: 150, durationMin: 22, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);
      const freshVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(freshVerdict.isRecoveryDayMode, false, 'Fresh non-fatigued day must NOT be flagged as recovery mode');
      assert.strictEqual(freshVerdict.bankingForTomorrow, false);
      assert.strictEqual(freshVerdict.roomForMore, true, 'Fresh strength day after light walk should still allow Room for More');
      assert(freshVerdict.secondSession && freshVerdict.secondSession.archetypeKey === 'option_a', `Expected option_a second session, got ${JSON.stringify(freshVerdict.secondSession)}`);

      // 3. Explicit 'fresh' user feeling override on 28h-fatigued day + morning walk -> respects user override
      app.localStorage.setItem('pulse_today_feeling', 'fresh');
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [${JSON.stringify(yestBarbellSession)}];
        window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, {
          sleep_score: 80,
          training_readiness: 75,
          body_battery: 80,
          steps: 5200,
          today_activities: [
            { id: 'g43_walk', name: 'Walking', subTitle: 'Recovery Walk', calories: 160, durationMin: 25, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
          ]
        });
        recentActivitiesData = [
          { id: 'g43_walk', name: 'Walking', subTitle: 'Recovery Walk', calories: 160, durationMin: 25, rawDate: ${JSON.stringify(todayWalkIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);
      const overrideVerdict = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(overrideVerdict.isRecoveryDayMode, false, 'Explicit fresh override should exit recovery-day lock');
      assert.strictEqual(overrideVerdict.roomForMore, true, 'Explicit fresh override should allow Room for More');

      app.localStorage.clear();
      app.eval('window.BAKED_LIVE_STATE.session_history = []; recentActivitiesData = []; if (window.BAKED_LIVE_STATE.garmin) window.BAKED_LIVE_STATE.garmin.today_activities = [];');
      console.log('PASS [43] v6.27 Recovery-Protected Second Session & Tomorrow-Aware Guard');
    }

    // [44] v6.28 Unified Overall Coach Assessment on Today Tab (7D/14D Toggle & 4-Pillar Evidence)
    {
      const app = createAppHarness();
      app.localStorage.clear();

      const nowMs = Date.now();
      const todayIso = new Date(nowMs).toISOString();
      app.eval(`
        window.BAKED_LIVE_STATE.session_history = [];
        window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, {
          sleep_score: 82,
          training_readiness: 78,
          body_battery: 76,
          steps: 6400,
          today_activities: [
            { id: 'g44_str', name: 'Strength', subTitle: 'Barbell Strength', calories: 350, durationMin: 42, rawDate: ${JSON.stringify(todayIso)}, isToday: true, source: 'garmin_oauth' }
          ]
        });
        recentActivitiesData = [
          { id: 'g44_str', name: 'Strength', subTitle: 'Barbell Strength', calories: 350, durationMin: 42, rawDate: ${JSON.stringify(todayIso)}, isToday: true, source: 'garmin_oauth' }
        ];
      `);

      // 1. Verify Coach subview layout: static #todayCoachAssessmentSlot precedes #todayCoachTomorrowSlot in index.html, no duplicate injection in Action, and omits old static brief
      app.ctx.renderTodayTrainingRecommendations();
      const todayHtml = app.document.getElementById('todayTrainingDynamicSlot').innerHTML;
      const coachViewIdx = indexHtml.indexOf('id="todayViewCoach"');
      const staticCoachSlotIdx = indexHtml.indexOf('id="todayCoachAssessmentSlot"');
      const staticTomorrowSlotIdx = indexHtml.indexOf('id="todayCoachTomorrowSlot"');
      assert(coachViewIdx > 0 && staticCoachSlotIdx > coachViewIdx, 'index.html must mount static #todayCoachAssessmentSlot inside #todayViewCoach');
      assert(staticTomorrowSlotIdx > staticCoachSlotIdx, '#todayCoachAssessmentSlot must precede #todayCoachTomorrowSlot inside #todayViewCoach');
      assert.strictEqual(todayHtml.includes('id="todayCoachAssessmentSlot"'), false, 'Action slot must not dynamically inject duplicate #todayCoachAssessmentSlot');
      assert(app.document.getElementById('todayCoachTomorrowSlot').innerHTML.includes('id="tomorrowForecastCard"'), 'Coach tomorrow slot must render #tomorrowForecastCard');
      assert.strictEqual(todayHtml.includes('7-DAY EXECUTIVE HYBRID BRIEF'), false, 'Old duplicate static brief must be replaced');

      // 2. Render full 4-pillar holistic 7D assessment with XSS escaping check
      const review7d = {
        engine: 'gemini',
        window_days: 7,
        generated_at: '2026-12-08T12:00:00+00:00',
        headline: '97.0kg -> 93.9kg recomp steady',
        status: {
          level: 'amber',
          label: 'Solid Output • Trim Load',
          summary: 'Avg workout HR climbed while 3d Body Battery dipped.'
        },
        actions: {
          keep: '97% whole foods & 205g/d protein <script>alert(1)</script>',
          add: 'Oily fish 1/7d — add 1 salmon meal this week',
          dial_back: 'Swap one HIIT finisher for Zone 2 walking'
        },
        pillars: {
          food: '7d avg 2,410 kcal vs 2,490 adjusted target; 97% whole foods.',
          training: '3/3 strength days, avg HR 138 bpm, peak 171 bpm, ACWR 1.24.',
          recovery: 'Sleep avg 80/100, Body Battery 74%, RHR 50 bpm.',
          trajectory: '97.0kg (-0.4kg 7d), 17.1% BF, 80.4kg lean mass.'
        },
        highlights: ['3/3 strength days'],
        next_week_focus: ['Add 1 salmon meal'],
        metrics_snapshot: { generated_date: app.ctx.getLocalDateStr() }
      };
      app.ctx.renderWeeklyCoachReviewCard(review7d);

      const todayCoachHtml = app.document.getElementById('todayCoachAssessmentSlot').innerHTML;
      assert(todayCoachHtml.includes('Overall Coach Assessment'), 'Missing Overall Coach Assessment title');
      assert(todayCoachHtml.includes('Solid Output • Trim Load'), 'Missing status pill label');
      assert(todayCoachHtml.includes('✅ Keep:') && todayCoachHtml.includes('➕ Add / Tweak:') && todayCoachHtml.includes('➖ Dial Back:'), 'Missing Keep/Add/Dial Back actions');
      assert(todayCoachHtml.includes('4-Pillar Evidence (7D)') && todayCoachHtml.includes('Food &amp; Macros:') && todayCoachHtml.includes('Training &amp; HR:') && todayCoachHtml.includes('Sleep &amp; Recovery:') && todayCoachHtml.includes('Goal Trajectory:'), 'Missing 4-pillar evidence breakdown');
      assert(todayCoachHtml.includes('btnTodayCoach7d') && todayCoachHtml.includes('btnTodayCoach14d'), 'Missing 7D/14D toggle buttons');
      assert.strictEqual(todayCoachHtml.includes('<script>'), false, 'Hostile script tag must be HTML-escaped');

      // 3. Test 7D/14D toggle fetching and separate caching
      const app14 = createAppHarness();
      app14.localStorage.clear();
      const today14Iso = app14.ctx.getLocalDateStr();
      const seenUrls = [];
      app14.setFetchHandler(async (url, opts) => {
        seenUrls.push({ url: String(url), method: (opts && opts.method) || 'GET', body: opts && opts.body });
        if (String(url).includes('/api/coach/weekly-review') && String(url).includes('window_days=14')) {
          return makeMockResponse(JSON.stringify({
            success: true,
            window_days: 14,
            review: {
              engine: 'deterministic',
              window_days: 14,
              generated_at: '2026-12-08T12:15:00+00:00',
              headline: '14D trend: -0.9kg fat loss on track',
              status: { level: 'green', label: 'On Track', summary: 'Strong 14D adherence.' },
              actions: { keep: 'Daily whole-food breakfast', add: '1 extra fish serving', dial_back: 'No back-off needed' },
              pillars: {
                food: '14d avg 2,380 kcal',
                training: '6/6 strength days, avg HR 132 bpm',
                recovery: 'Sleep avg 82/100',
                trajectory: '-0.9kg over 14d'
              },
              scale_context: { is_spike: false, explanation: '' },
              highlights: ['6/6 strength days'],
              next_week_focus: ['Stay consistent'],
              metrics_snapshot: { generated_date: today14Iso }
            }
          }), { status: 200 });
        }
        return makeMockResponse(JSON.stringify({ success: true }), { status: 200 });
      });
      try {
        app14.ctx.renderTodayTrainingRecommendations();
        app14.ctx.setCoachReviewWindow(14);
        await flushMicrotasks();
        assert.strictEqual(app14.ctx.getCoachReviewWindow(), 14, 'Window toggle must switch to 14');
        assert(seenUrls.some(r => r.url.includes('/api/coach/weekly-review?window_days=14')), `Expected GET ?window_days=14, saw: ${JSON.stringify(seenUrls)}`);
        const slot14Html = app14.document.getElementById('todayCoachAssessmentSlot').innerHTML;
        assert(slot14Html.includes('14D trend: -0.9kg fat loss on track') && slot14Html.includes('4-Pillar Evidence (14D)'), `14D toggle must render 14D review: ${slot14Html}`);
        assert(app14.localStorage.getItem('pulse_weekly_coach_review_14d'), '14D review must persist separately from 7D cache');
      } finally {
        app14.localStorage.clear();
        app14.cleanupTimers();
      }

      app.localStorage.clear();
      app.eval('window.BAKED_LIVE_STATE.session_history = []; recentActivitiesData = []; if (window.BAKED_LIVE_STATE.garmin) window.BAKED_LIVE_STATE.garmin.today_activities = [];');
      console.log('PASS [44] v6.28 Unified Overall Coach Assessment on Today Tab (7D/14D Toggle & 4-Pillar Evidence)');
    }

    // [45] v6.29 Overnight Scale-Spike Context Callout in Overall Coach Assessment
    {
      const app = createAppHarness();
      app.localStorage.clear();
      app.ctx.renderTodayTrainingRecommendations();

      const spikeReview = {
        engine: 'deterministic',
        window_days: 7,
        generated_at: '2026-12-08T15:00:00+00:00',
        headline: '97.6kg (17.2% BF) — 2.9kg fat left to 15.0% target',
        status: { level: 'green', label: 'On Track', summary: 'Strong 7D execution.' },
        actions: { keep: 'Whole foods', add: 'Oily fish', dial_back: 'No back-off needed' },
        pillars: {
          food: '7d avg 2,420 kcal',
          training: '3/3 strength days',
          recovery: 'Sleep avg 81/100',
          trajectory: 'Scale 97.6kg'
        },
        scale_context: {
          is_spike: true,
          overnight_delta_kg: 0.7,
          culprit_foods: ['Spinach & Ricotta Tortellini 250g'],
          explanation: 'Scale is +0.7kg overnight (97.6kg vs 96.9kg) — likely temporary water & glycogen retention from yesterday\'s higher carbs (295g, incl. Spinach & Ricotta Tortellini 250g) <img src=x onerror=alert(1)>, not fat gain.'
        },
        highlights: ['3/3 strength days'],
        next_week_focus: ['Stay consistent'],
        metrics_snapshot: { generated_date: app.ctx.getLocalDateStr() }
      };
      app.ctx.renderWeeklyCoachReviewCard(spikeReview);
      const spikeHtml = app.document.getElementById('todayCoachAssessmentSlot').innerHTML;
      assert(spikeHtml.includes('id="todayCoachScaleNote"'), 'Spike review must render #todayCoachScaleNote');
      assert(spikeHtml.includes('💧 Scale Context:') && spikeHtml.includes('Spinach &amp; Ricotta Tortellini 250g'), `Missing Scale Context content: ${spikeHtml}`);
      assert.strictEqual(spikeHtml.includes('<img '), false, 'Scale Context note must HTML-escape hostile tags');

      // Non-spike review must NOT render #todayCoachScaleNote
      const calmReview = Object.assign({}, spikeReview, {
        scale_context: { is_spike: false, overnight_delta_kg: 0.1, explanation: '' }
      });
      app.ctx.renderWeeklyCoachReviewCard(calmReview);
      const calmHtml = app.document.getElementById('todayCoachAssessmentSlot').innerHTML;
      assert.strictEqual(calmHtml.includes('id="todayCoachScaleNote"'), false, 'Non-spike review must NOT render #todayCoachScaleNote');

      app.localStorage.clear();
      console.log('PASS [45] v6.29 Overnight Scale-Spike Context Callout in Overall Coach Assessment');
    }

    // [46] v6.30 Systemic ACWR/HRV/HIIT Deload Guard in Today Verdict, Tomorrow Forecast & Analytics Refresh
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const todayIso = app.ctx.getLocalDateStr();
      const mkDateOffset = (daysBack) => {
        const d = new Date();
        d.setDate(d.getDate() - daysBack);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      // 1. Elevated ACWR (1.34) + HRV Watch (alert_level 1) + today's skipping must force Option C Systemic Deload
      //    even under Good Sleep (80+) — NOT Option B circuit!
      app.eval(`
        window.BAKED_LIVE_STATE = {
          date: '${todayIso}',
          garmin: {
            training_readiness: 76,
            sleep_score: 82,
            sleep_duration: '7h 50m',
            body_battery: 78,
            resting_hr: 49,
            active_calories: 480,
            steps: 9000,
            today_activities: [
              { id: 'skip_today_30', name: 'Cardio', subTitle: 'Skipping & Jump Rope', rawDate: '${todayIso} 11:00:00', calories: 380, durationMin: 25, avgHr: 146, isToday: true }
            ]
          },
          renpho: { weight_kg: 96.65, body_fat_pct: 16.9, lean_mass_kg: 80.32, fat_to_lose_kg: 2.16, target_weight_at_15pct: 94.49 }
        };
        recentActivitiesData = [
          { id: 'skip_today_30', name: 'Cardio', subTitle: 'Skipping & Jump Rope', rawDate: '${todayIso} 11:00:00', calories: 380, durationMin: 25, avgHr: 146, isToday: true }
        ];
        window.PULSE_ANALYTICS_SUMMARY = {
          overreaching: { status: 'caution', acwr: 1.34, acute_7d_load: 1200, chronic_weekly_avg: 895, span_days: 28 },
          autonomic: { alert_level: 1, system_state: 'WATCH', illness: { active_today: false, post_illness_ramp_active: false } }
        };
      `);
      app.ctx.setTodayContext('feeling', 'normal');
      const completedSkip = { title: 'Skipping & Jump Rope', calories: 380, sessionCount: 1, isLightOrNonStrength: true, isStrength: false };
      const tomorrowGuard = app.ctx.generateTomorrowRecommendation(completedSkip, 'good');
      assert.strictEqual(tomorrowGuard.presetKey, 'option_c', `Expected option_c systemic deload under ACWR 1.34 + HRV Watch, got ${tomorrowGuard.presetKey} (${tomorrowGuard.title})`);
      assert(tomorrowGuard.badge.includes('SYSTEMIC DELOAD'), `Missing SYSTEMIC DELOAD badge: ${tomorrowGuard.badge}`);
      assert(tomorrowGuard.summary.includes('ACWR 1.34') && tomorrowGuard.summary.includes('HRV Watch'), `Missing systemic trigger details: ${tomorrowGuard.summary}`);

      const todayGuard = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(todayGuard.mode, 'liss_cardio', `Today verdict must route to liss_cardio on systemic deload, got ${todayGuard.mode}`);
      assert.strictEqual(todayGuard.isRecoveryDayMode, true);
      assert.strictEqual(todayGuard.roomForMore, false, 'roomForMore must stay false during systemic deload');
      assert(todayGuard.badge.includes('SYSTEMIC DELOAD'), `Today badge missing SYSTEMIC DELOAD: ${todayGuard.badge}`);
      assert.strictEqual(todayGuard.systemicOverreach && todayGuard.systemicOverreach.needsSystemicRecovery, true);

      // 2. Explicit 'fresh' override honors user intent while keeping caution note
      app.ctx.setTodayContext('feeling', 'fresh');
      const freshOverride = app.ctx.computeTodayWorkoutVerdict();
      assert.notStrictEqual(freshOverride.mode, 'liss_cardio', 'Explicit fresh feeling must override systemic liss_cardio');
      assert(freshOverride.goldfishReason.includes('Systemic load elevated'), `Fresh override must retain systemic caution note: ${freshOverride.goldfishReason}`);
      app.ctx.setTodayContext('feeling', 'normal');

      // 3. 5+ high-intensity sessions in 7 days alone triggers Tomorrow Option C even with optimal ACWR
      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = {
          overreaching: { status: 'optimal', acwr: 1.08, acute_7d_load: 900, chronic_weekly_avg: 833, span_days: 28 },
          autonomic: { alert_level: 0, system_state: 'IDLE', illness: { active_today: false, post_illness_ramp_active: false } }
        };
        window.BAKED_LIVE_STATE.garmin.today_activities = [];
        recentActivitiesData = [
          { id: 'h1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(0)} 08:00:00', calories: 320, durationMin: 22, avgHr: 145 },
          { id: 'h2', name: 'Cardio', subTitle: 'HIIT', rawDate: '${mkDateOffset(1)} 08:00:00', calories: 350, durationMin: 25, avgHr: 148 },
          { id: 'h3', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(2)} 08:00:00', calories: 310, durationMin: 20, avgHr: 142 },
          { id: 'h4', name: 'Running', subTitle: 'Intervals', rawDate: '${mkDateOffset(3)} 08:00:00', calories: 420, durationMin: 30, avgHr: 152 },
          { id: 'h5', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(4)} 08:00:00', calories: 300, durationMin: 20, avgHr: 140 }
        ];
      `);
      const tomorrowHiit = app.ctx.generateTomorrowRecommendation(completedSkip, 'good');
      assert.strictEqual(tomorrowHiit.presetKey, 'option_c', '5 high-intensity days in 7d must trigger Option C systemic deload');
      assert(tomorrowHiit.summary.includes('5 high-intensity days in 7d'), `Missing 5-day count in summary: ${tomorrowHiit.summary}`);

      // 4. Clean baseline (optimal ACWR, alert_level 0, only 1 session) still forecasts normal workout (not Option C)
      app.eval(`
        recentActivitiesData = [
          { id: 'h1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(0)} 08:00:00', calories: 250, durationMin: 18, avgHr: 138 }
        ];
        window.BAKED_LIVE_STATE.garmin.today_activities = [];
      `);
      const tomorrowNormal = app.ctx.generateTomorrowRecommendation(completedSkip, 'good');
      assert.notStrictEqual(tomorrowNormal.presetKey, 'option_c', `Healthy baseline should not force Option C, got ${tomorrowNormal.title}`);

      // 5. fetchAnalyticsSummary(true) immediately re-renders Tomorrow Forecast with Systemic Deload
      const appSync = createAppHarness();
      appSync.localStorage.clear();
      appSync.eval(`
        window.BAKED_LIVE_STATE = {
          date: '${todayIso}',
          garmin: {
            training_readiness: 76,
            sleep_score: 82,
            body_battery: 75,
            active_calories: 400,
            today_activities: [
              { id: 'sync_skip_1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${todayIso} 10:00:00', calories: 400, durationMin: 25, avgHr: 144, isToday: true }
            ]
          },
          renpho: { weight_kg: 96.65, body_fat_pct: 16.9, lean_mass_kg: 80.32 }
        };
        recentActivitiesData = [
          { id: 'sync_skip_1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${todayIso} 10:00:00', calories: 400, durationMin: 25, avgHr: 144, isToday: true }
        ];
        window.PULSE_ANALYTICS_SUMMARY = null;
      `);
      appSync.ctx.renderTodayTrainingRecommendations();
      appSync.setFetchHandler(async (url) => {
        if (String(url).includes('/api/analytics/summary')) {
          return makeMockResponse({
            overreaching: { status: 'deload_recommended', acwr: 1.38, acute_7d_load: 1300, chronic_weekly_avg: 940, span_days: 28 },
            autonomic: { alert_level: 1, system_state: 'WATCH', illness: { active_today: false, post_illness_ramp_active: false } }
          }, { status: 200 });
        }
        return makeMockResponse({ success: true }, { status: 200 });
      });
      try {
        await appSync.ctx.fetchAnalyticsSummary(true);
        const tomorrowSlotHtml = appSync.document.getElementById('todayCoachTomorrowSlot').innerHTML;
        assert(tomorrowSlotHtml.includes('SYSTEMIC DELOAD'), `fetchAnalyticsSummary(true) must re-render Tomorrow Forecast with SYSTEMIC DELOAD: ${tomorrowSlotHtml.slice(0, 400)}`);
      } finally {
        appSync.localStorage.clear();
        appSync.cleanupTimers();
      }

      app.localStorage.clear();
      app.eval('window.PULSE_ANALYTICS_SUMMARY = null; recentActivitiesData = [];');
      console.log('PASS [46] v6.30 Systemic ACWR/HRV/HIIT Deload Guard in Today Verdict, Tomorrow Forecast & Analytics Refresh');
    }

    // [47] v6.31 Clear Estimated BF% Labeling for Interim MND Weight-Only Readings vs Real Renpho BIA
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const todayIso = app.ctx.getLocalDateStr();

      // 1. Interim MND weight-only reading -> explicitly labeled as Estimated / Awaiting Renpho BIA
      app.ctx.applyLiveStateToDom({
        date: todayIso,
        renpho: {
          weight_kg: 95.95,
          body_fat_pct: 16.3,
          bf_estimated: true,
          lean_mass_kg: 80.32,
          fat_to_lose_kg: 1.46,
          target_weight_at_15pct: 94.49,
          weight_source: 'live_mynetdiary_weight',
          source: 'live_mynetdiary_weight',
          weight_synced_at: `${todayIso} 06:15:00`,
          last_synced: `${todayIso} 06:15:00`,
          bio_synced_at: '2026-12-08 06:00:00'
        },
        garmin: { training_readiness: 78, sleep_score: 82, body_battery: 85 }
      });
      assert.strictEqual(app.document.getElementById('vitalScaleSub').innerText, '16.3');
      assert.strictEqual(app.document.getElementById('vitalScaleBfCaption').innerText, 'EST. BF (AWAITING RENPHO)');
      assert.strictEqual(app.document.getElementById('renphoMeasuredBfLabel').innerText, '16.3% Est. (Awaiting Renpho BIA)');
      assert(app.document.getElementById('bodyScaleBf').innerText.includes('Est. Body Fat (MND Wt'));
      assert(app.document.getElementById('renphoSyncTime').innerText.includes('MND Wt (Syncing Scale)'));

      // 2. Real Renpho BIA cloud reading arrives -> switches immediately back to Scale Measured
      app.ctx.applyLiveStateToDom({
        date: todayIso,
        renpho: {
          weight_kg: 95.95,
          body_fat_pct: 16.8,
          bf_estimated: false,
          lean_mass_kg: 79.83,
          fat_to_lose_kg: 2.03,
          target_weight_at_15pct: 93.92,
          weight_source: 'renpho_direct_cloud',
          source: 'renpho_direct_cloud',
          weight_synced_at: `${todayIso} 06:12:00`,
          bio_synced_at: `${todayIso} 06:12:00`,
          last_synced: `${todayIso} 06:12:00`
        },
        garmin: { training_readiness: 78, sleep_score: 82, body_battery: 85 }
      });
      assert.strictEqual(app.document.getElementById('vitalScaleSub').innerText, '16.8');
      assert.strictEqual(app.document.getElementById('vitalScaleBfCaption').innerText, 'SCALE BODY FAT');
      assert.strictEqual(app.document.getElementById('renphoMeasuredBfLabel').innerText, '16.8% Scale Measured');
      assert.strictEqual(app.document.getElementById('bodyScaleBf').innerText, '16.8% Body Fat (Synced Today)');
      assert.strictEqual(app.document.getElementById('renphoSyncTime').innerText.includes('MND Wt'), false);

      app.localStorage.clear();
      console.log('PASS [47] v6.31 Interim MND Estimated BF% Labeling vs Direct Renpho BIA');
    }

    // [48] v6.32 Distinct High-Intensity Days Counting & Easy Recovery Day Release (No Back-to-Back Deload Trap)
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const todayIso = app.ctx.getLocalDateStr();
      const mkDateOffset = (daysBack) => {
        const d = new Date();
        d.setDate(d.getDate() - daysBack);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      // 1. Multiple skipping clips on ONE day (3 clips yesterday + 2 other hard days = 5 bouts, only 3 distinct days)
      //    plus cooled ACWR (1.12) must NOT trigger Option C systemic deload
      app.eval(`
        window.BAKED_LIVE_STATE = {
          date: '${todayIso}',
          garmin: { training_readiness: 80, sleep_score: 84, body_battery: 82, resting_hr: 49, active_calories: 180, steps: 9500, today_activities: [] },
          renpho: { weight_kg: 96.0, body_fat_pct: 16.8, lean_mass_kg: 79.87, fat_to_lose_kg: 2.04, target_weight_at_15pct: 93.96 }
        };
        recentActivitiesData = [
          { id: 'c1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(0)} 09:00:00', calories: 160, durationMin: 12, avgHr: 146 },
          { id: 'c2', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(0)} 13:00:00', calories: 170, durationMin: 12, avgHr: 148 },
          { id: 'c3', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(0)} 17:00:00', calories: 150, durationMin: 10, avgHr: 144 },
          { id: 'c4', name: 'Running', subTitle: 'Intervals', rawDate: '${mkDateOffset(2)} 09:00:00', calories: 380, durationMin: 28, avgHr: 150 },
          { id: 'c5', name: 'Cardio', subTitle: 'HIIT', rawDate: '${mkDateOffset(4)} 09:00:00', calories: 340, durationMin: 25, avgHr: 147 }
        ];
        window.PULSE_ANALYTICS_SUMMARY = {
          overreaching: { status: 'optimal', acwr: 1.12, acute_7d_load: 950, chronic_weekly_avg: 848, span_days: 28 },
          autonomic: { alert_level: 0, system_state: 'IDLE', safety_banner: { tier: 'watch', level: 0 }, illness: { active_today: false, post_illness_ramp_active: false } }
        };
      `);
      const tomMultiClips = app.ctx.generateTomorrowRecommendation({ title: 'Skipping', calories: 480, sessionCount: 3, isLightOrNonStrength: true, isStrength: false }, 'good');
      assert.notStrictEqual(tomMultiClips.presetKey, 'option_c', `3 skipping clips on 1 day + 2 other days = 3 distinct days, must NOT force Option C, got ${tomMultiClips.title}`);

      // 2. 5 distinct hard days (-1..-5) + easy walk day TODAY (day 0) + cooled ACWR (1.15) -> Tomorrow unlocks!
      app.eval(`
        recentActivitiesData = [
          { id: 'w0', name: 'Walking', subTitle: 'Zone 2 Walk', rawDate: '${mkDateOffset(0)} 12:00:00', calories: 180, durationMin: 30, avgHr: 108 },
          { id: 'd1', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(1)} 10:00:00', calories: 350, durationMin: 25, avgHr: 146 },
          { id: 'd2', name: 'Cardio', subTitle: 'HIIT', rawDate: '${mkDateOffset(2)} 10:00:00', calories: 360, durationMin: 25, avgHr: 148 },
          { id: 'd3', name: 'Running', subTitle: 'Intervals', rawDate: '${mkDateOffset(3)} 10:00:00', calories: 400, durationMin: 30, avgHr: 152 },
          { id: 'd4', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(4)} 10:00:00', calories: 320, durationMin: 22, avgHr: 144 },
          { id: 'd5', name: 'Cardio', subTitle: 'Combat', rawDate: '${mkDateOffset(5)} 10:00:00', calories: 380, durationMin: 30, avgHr: 149 }
        ];
        window.PULSE_ANALYTICS_SUMMARY = {
          overreaching: { status: 'optimal', acwr: 1.15, acute_7d_load: 1000, chronic_weekly_avg: 870, span_days: 28 },
          autonomic: { alert_level: 0, system_state: 'IDLE', safety_banner: { tier: 'watch', level: 0 }, illness: { active_today: false, post_illness_ramp_active: false } }
        };
      `);
      const tomAfterEasy = app.ctx.generateTomorrowRecommendation({ title: 'Zone 2 Walk', calories: 180, sessionCount: 1, isLightOrNonStrength: true, isStrength: false }, 'good');
      assert.notStrictEqual(tomAfterEasy.presetKey, 'option_c', `Taking an easy walk day today with cooled ACWR must release Tomorrow from Option C, got ${tomAfterEasy.title}`);

      // 3. Symmetry across midnight: easy day YESTERDAY (-1), 5 hard days (-2..-6), cooled ACWR -> Today unlocks too!
      app.eval(`
        recentActivitiesData = [
          { id: 'w1', name: 'Walking', subTitle: 'Zone 2 Walk', rawDate: '${mkDateOffset(1)} 12:00:00', calories: 180, durationMin: 30, avgHr: 108 },
          { id: 'e2', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(2)} 10:00:00', calories: 350, durationMin: 25, avgHr: 146 },
          { id: 'e3', name: 'Cardio', subTitle: 'HIIT', rawDate: '${mkDateOffset(3)} 10:00:00', calories: 360, durationMin: 25, avgHr: 148 },
          { id: 'e4', name: 'Running', subTitle: 'Intervals', rawDate: '${mkDateOffset(4)} 10:00:00', calories: 400, durationMin: 30, avgHr: 152 },
          { id: 'e5', name: 'Cardio', subTitle: 'Skipping', rawDate: '${mkDateOffset(5)} 10:00:00', calories: 320, durationMin: 22, avgHr: 144 },
          { id: 'e6', name: 'Cardio', subTitle: 'Combat', rawDate: '${mkDateOffset(6)} 10:00:00', calories: 380, durationMin: 30, avgHr: 149 }
        ];
      `);
      app.ctx.setTodayContext('feeling', 'normal');
      const todayAfterYestEasy = app.ctx.computeTodayWorkoutVerdict();
      assert.strictEqual(todayAfterYestEasy.systemicOverreach && todayAfterYestEasy.systemicOverreach.recoveryDayReleased, true, 'Easy day yesterday with cooled ACWR must credit recoveryDayReleased for Today');
      assert.notStrictEqual(todayAfterYestEasy.mode, 'liss_cardio', `Today verdict should unlock after easy day yesterday, got ${todayAfterYestEasy.mode}`);

      // 4. Even after an easy day today, STILL high ACWR (>= 1.32) keeps Tomorrow protected on Option C
      app.eval(`
        window.PULSE_ANALYTICS_SUMMARY = {
          overreaching: { status: 'deload_recommended', acwr: 1.34, acute_7d_load: 1280, chronic_weekly_avg: 955, span_days: 28 },
          autonomic: { alert_level: 0, system_state: 'IDLE', illness: { active_today: false, post_illness_ramp_active: false } }
        };
      `);
      const tomStillHighAcwr = app.ctx.generateTomorrowRecommendation({ title: 'Zone 2 Walk', calories: 180, sessionCount: 1, isLightOrNonStrength: true, isStrength: false }, 'good');
      assert.strictEqual(tomStillHighAcwr.presetKey, 'option_c', 'High ACWR (1.34) must still protect Tomorrow even after one easy day');

      app.localStorage.clear();
      app.eval('window.PULSE_ANALYTICS_SUMMARY = null; recentActivitiesData = [];');
      console.log('PASS [48] v6.32 Distinct High-Intensity Days & Easy Recovery Day Release');
    }

    // [49] v6.33 KB Flow Annotation TDZ Fix & Finish Workout Auto-Save for Round-Marker-Only Sessions
    {
      const app = createAppHarness();
      app.localStorage.clear();
      const todayIso = app.ctx.getLocalDateStr();

      // 1. Annotating today's Garmin HIIT workout as a 2H KB Flow must NOT throw ReferenceError on safeSubTitle,
      //    must close #annotateModal, render cleanly in history, and POST /api/annotate_activity
      app.eval(`
        recentActivitiesData = [{
          id: '25999000111',
          name: 'Hiit',
          subTitle: 'Hiit',
          rawDate: '${todayIso} 06:25:00',
          durationMin: 21.2,
          calories: 301,
          avgHr: 135,
          maxHr: 162
        }];
      `);
      const seenUrls = [];
      app.setFetchHandler(async (url) => {
        seenUrls.push(String(url));
        return makeMockResponse({ success: true }, { status: 200 });
      });
      app.ctx.openAnnotateModal('25999000111');
      assert.strictEqual(app.document.getElementById('annotateModal').classList.contains('open'), true);
      app.document.getElementById('annotateTextInput').value =
        '2H KB Flow Skyline (20kg, 20m, strict 1m rest) — R6+: 4 tricep ext, no OH holds, other moves 6 reps';
      await app.ctx.submitWorkoutAnnotation();
      assert.strictEqual(app.document.getElementById('annotateModal').classList.contains('open'), false, 'submitWorkoutAnnotation must close modal cleanly for KB Flow');
      assert(seenUrls.some((u) => u.includes('/api/annotate_activity')), 'submitWorkoutAnnotation must POST /api/annotate_activity');
      const histBox = app.document.getElementById('trainViewHistory');
      const histHtml = (histBox.innerHTML || '') + (histBox.children || []).map((c) => c.innerHTML || '').join('\n');
      assert(histHtml.includes('2H KB Flow Skyline'), `History card missing annotated KB Flow title: ${histHtml.slice(0, 300)}`);

      // 2. KB Flow round-marker taps WITHOUT starting timer persist & auto-commit on finishSession()
      app.eval(`
        sessionLoggedSets = {};
        athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
      `);
      app.ctx.setKbSubMode('flow_2h');
      app.ctx.loadDailyArchetype('option_kb');
      app.eval(`
        const skyIdx = activeWorkoutPlan.findIndex((x) => x && x.id === 'kb_flow_2h_skyline_ladder');
        if (skyIdx >= 0) currentExIdx = skyIdx;
      `);
      app.ctx.renderCurrentExercise();
      app.ctx.setInlinePreset('kb_flow', 20, 0, 20);
      // Tap round marker 7 times without ever calling toggleInlineTimer()
      for (let r = 0; r < 7; r++) {
        app.ctx.logInlineCondRound('kb_flow_2h_skyline_ladder');
      }
      assert.strictEqual(app.eval('inlineTimerState.amrapRounds'), 7);
      const savedDraft = JSON.parse(app.localStorage.getItem('pulse_active_session') || '{}');
      assert.strictEqual(savedDraft.inlineState && savedDraft.inlineState.amrapRounds, 7, 'Round marker taps must auto-save inlineState.amrapRounds');

      // Calling finishSession() directly (without tapping Complete & Log Session) must auto-commit & save
      seenUrls.length = 0;
      app.ctx.finishSession();
      const sessHist = JSON.parse(app.localStorage.getItem('pulse_session_history') || '[]');
      assert(sessHist.length >= 1 && sessHist[0].setsLogged >= 1, `finishSession() must auto-save KB Flow round-marker workout: ${JSON.stringify(sessHist)}`);
      const loggedEntry = sessHist[0].details && sessHist[0].details.kb_flow_2h_skyline_ladder_1;
      assert(loggedEntry && String(loggedEntry.reps).includes('7 rds'), `Expected 7 rds auto-committed into session details: ${JSON.stringify(loggedEntry)}`);
      assert(seenUrls.some((u) => u.includes('/api/sync_session')), 'finishSession() must sync auto-committed KB Flow session to backend');
      assert.strictEqual(app.eval('inlineTimerState.amrapRounds'), 0, 'finishSession() must reset amrapRounds after saving');

      app.localStorage.clear();
      app.eval('recentActivitiesData = [];');
      console.log('PASS [49] v6.33 KB Flow Annotation TDZ Fix & Finish Workout Auto-Save for Round-Marker-Only Sessions');
    }

    // [50] v6.34 Exercise-Accurate Workout Breakdowns Across All Workout Types (No Generic Hallucinated Moves/Muscles)
    {
      const app = createAppHarness();
      app.localStorage.clear();

      // 1. 2H KB Flow Skyline (even with stale generic HIIT benefits attached): lists actual Skyline moves only,
      //    never rows/cleans/halos or Slow-Twitch Oxidative Fibers
      const egmSkyline = app.ctx.getEgmWorkoutBreakdown({
        id: 'sky_34',
        name: 'Hiit',
        subTitle: '2H KB Flow Skyline (20kg, 20m, strict 1m rest) — R6+: 4 tricep ext, no OH holds',
        calories: 301,
        avgHr: 135,
        maxHr: 161,
        benefits: { muscles_worked: 'Cardiovascular Myocardium, Slow-Twitch Oxidative Fibers, Core Stabilizers' }
      }, true, null);
      const skyTxt = `${egmSkyline.primaryTakeaway} ${egmSkyline.achievements.join(' ')} ${egmSkyline.stressors.join(' ')} ${egmSkyline.recoveryProtocol.join(' ')}`;
      assert(skyTxt.includes('Two-Hand Swings') && skyTxt.includes('Crush-Grip Overhead Press') && skyTxt.includes('Goblet Squats') && skyTxt.includes('Overhead Tricep Extensions'), `Skyline missing actual catalog moves: ${skyTxt}`);
      assert.strictEqual(/\bcleans\b|\bhalos\b/i.test(skyTxt), false, `Skyline must NOT fabricate cleans or halos: ${skyTxt}`);
      assert.strictEqual(skyTxt.includes('Slow-Twitch Oxidative Fibers'), false, `Skyline must NOT keep stale generic cardio muscles: ${skyTxt}`);
      assert(skyTxt.includes('Anterior &amp; Lateral Deltoids') && skyTxt.includes('Triceps Brachii') && skyTxt.includes('Quadriceps'), `Skyline missing actual muscles: ${skyTxt}`);

      // 2. 2H Gladiator Posterior & Trunk Flow: no overhead press / bench / cleans
      const egmGlad = app.ctx.getEgmWorkoutBreakdown({
        id: 'glad_34',
        name: 'Cardio',
        subTitle: '2H Gladiator Posterior & Trunk Flow',
        calories: 340,
        avgHr: 138,
        maxHr: 160
      }, true, null);
      const gladTxt = `${egmGlad.achievements.join(' ')} ${egmGlad.stressors.join(' ')}`;
      assert(gladTxt.includes('Slow KB RDLs') && gladTxt.includes('Goblet Kang Squats'), `Gladiator missing actual moves: ${gladTxt}`);
      assert.strictEqual(/\bcleans\b|overhead press|pectoralis/i.test(gladTxt), false, `Gladiator must NOT invent pressing/cleans: ${gladTxt}`);

      // 3. Upper-Only Barbell Strength (Bench + Pendlay Row): names actual lifts, zero Hamstrings/Quads, lower body fresh
      const egmUpper = app.ctx.getEgmWorkoutBreakdown(
        { id: 'str_up_34', name: 'Strength', subTitle: 'Strength', calories: 290, avgHr: 112, maxHr: 142 },
        true,
        {
          id: 'p_up_34',
          title: 'Upper Body Push & Pull',
          details: {
            barbell_bench_press_1: { exercise_id: 'barbell_bench_press', logged: true, weight: 65, reps: 8 },
            barbell_pendlay_row_1: { exercise_id: 'barbell_pendlay_row', logged: true, weight: 80, reps: 8 }
          }
        }
      );
      const upTxt = `${egmUpper.achievements.join(' ')} ${egmUpper.stressors.join(' ')} ${egmUpper.recoveryProtocol.join(' ')}`;
      assert(upTxt.includes('Barbell Flat Bench Press') && upTxt.includes('Pendlay Row'), `Upper strength missing logged lifts: ${upTxt}`);
      assert(upTxt.includes('Pectoralis Major/Minor') && upTxt.includes('Latissimus Dorsi'), `Upper strength missing upper muscles: ${upTxt}`);
      assert.strictEqual(/hamstrings|quadriceps/i.test(egmUpper.achievements.join(' ')), false, `Upper-only strength must NOT claim hamstrings/quads: ${egmUpper.achievements.join(' ')}`);
      assert(egmUpper.recoveryProtocol.join(' ').includes('Lower-body hinge/squat work or Zone 2 walking is fresh'), `Upper-only recovery should note fresh lower body: ${egmUpper.recoveryProtocol.join(' ')}`);

      // 4. Lower-Only Barbell Strength (Squat + RDL): zero Pectoralis/Triceps, upper body fresh
      const egmLower = app.ctx.getEgmWorkoutBreakdown(
        { id: 'str_lo_34', name: 'Strength', subTitle: 'Strength', calories: 350, avgHr: 120, maxHr: 152 },
        true,
        {
          id: 'p_lo_34',
          title: 'Lower Body Strength',
          details: {
            barbell_squat_1: { exercise_id: 'barbell_squat', logged: true, weight: 100, reps: 8 },
            barbell_rdl_1: { exercise_id: 'barbell_rdl', logged: true, weight: 75, reps: 8 }
          }
        }
      );
      const loAch = egmLower.achievements.join(' ');
      assert(loAch.includes('Barbell Back Squat') && loAch.includes('Barbell Romanian Deadlift') && loAch.includes('Quadriceps') && loAch.includes('Hamstrings'), `Lower strength missing logged lifts/muscles: ${loAch}`);
      assert.strictEqual(/pectoralis|triceps/i.test(loAch), false, `Lower-only strength must NOT claim chest/triceps: ${loAch}`);
      assert(egmLower.recoveryProtocol.join(' ').includes('Upper-body push/pull'), `Lower-only recovery should note fresh upper body: ${egmLower.recoveryProtocol.join(' ')}`);

      // 5. 10-Min Engine AMRAP (includes Push-Ups): must NOT falsely claim Upper Body Spared
      const egmAmrap = app.ctx.getEgmWorkoutBreakdown({
        id: 'amrap_34',
        name: 'Cardio',
        subTitle: '10-Min Engine AMRAP',
        calories: 185,
        avgHr: 148,
        maxHr: 171
      }, true, null);
      const amrapTxt = `${egmAmrap.recoveryPill} ${egmAmrap.achievements.join(' ')} ${egmAmrap.stressors.join(' ')}`;
      assert(amrapTxt.includes('Push-Ups') && amrapTxt.includes('Goblet Squats'), `AMRAP missing catalog moves: ${amrapTxt}`);
      assert.strictEqual(amrapTxt.includes('Upper Body Spared'), false, `AMRAP with Push-Ups must NOT falsely say Upper Body Spared: ${amrapTxt}`);

      app.localStorage.clear();
      console.log('PASS [50] v6.34 Exercise-Accurate Workout Breakdowns Across All Workout Types');
    }

    // [51] v6.35 Sleep-Friendly Idle-Aware Polling & Automatic Post-Wake Refresh
    {
      const appSleep = createAppHarness();
      try {
        const fetchedUrls = [];
        let liveCalls = 0;
        let analyticsCalls = 0;
        appSleep.setFetchHandler(async (url) => {
          const u = String(url);
          fetchedUrls.push(u);
          if (u.includes('/api/live_state')) {
            liveCalls++;
            const wakeHdrVal = liveCalls === 1 ? '1' : '';
            return makeMockResponse(
              {
                date: '2026-12-11',
                garmin: { body_battery: liveCalls === 1 ? 45 : 78, sleep_score: 82 },
                renpho: { weight_kg: 96.4 },
                mynetdiary: { totals: { calories: 1200 } }
              },
              {
                status: 200,
                headers: {
                  get(k) {
                    const lk = String(k || '').toLowerCase();
                    if (lk === 'x-pulse-wake-sync') return wakeHdrVal || null;
                    if (lk === 'x-pulse-sleep-mode') return '1';
                    return null;
                  }
                }
              }
            );
          }
          if (u.includes('/api/analytics/summary')) {
            analyticsCalls++;
            return makeMockResponse({ overreaching: { status: 'optimal', acwr: 1.05 } }, { status: 200 });
          }
          return makeMockResponse({ success: true }, { status: 200 });
        });

        appSleep.triggerWindowEvent('load');
        await flushMicrotasks();
        if (appSleep.ctx.window._pulseWakeFollowupTimer) {
          appSleep.ctx.clearTimeout(appSleep.ctx.window._pulseWakeFollowupTimer);
          appSleep.ctx.window._pulseWakeFollowupTimer = null;
        }

        // 1. Idle >5m must suppress periodic polling so Railway App Sleeping can put container to sleep
        appSleep.ctx.window._pulseLastUserActivityMs = Date.now() - (6 * 60 * 1000);
        appSleep.document.visibilityState = 'visible';
        assert.strictEqual(appSleep.ctx.window._isPulseUserActiveForPolling(), false, 'Idle >5m must pause background polling');
        const beforeIdleTick = fetchedUrls.filter((u) => u.includes('/api/live_state')).length;
        const ranIdle = appSleep.ctx.window._pulseRunIdleAwarePollTick();
        assert.strictEqual(ranIdle, false, 'Idle tick must not trigger /api/live_state');
        assert.strictEqual(fetchedUrls.filter((u) => u.includes('/api/live_state')).length, beforeIdleTick);

        // 2. Hidden tab must suppress periodic polling even when recently active
        appSleep.ctx.window._pulseLastUserActivityMs = Date.now();
        appSleep.document.visibilityState = 'hidden';
        assert.strictEqual(appSleep.ctx.window._isPulseUserActiveForPolling(), false, 'Hidden tab must pause background polling');
        assert.strictEqual(appSleep.ctx.window._pulseRunIdleAwarePollTick(), false);

        // 3. Active + visible tab allows polling tick
        appSleep.document.visibilityState = 'visible';
        appSleep.ctx.window._pulseLastUserActivityMs = Date.now();
        assert.strictEqual(appSleep.ctx.window._isPulseUserActiveForPolling(), true);

        // 4. X-Pulse-Wake-Sync: 1 triggers exactly ONE automatic post-wake follow-up + analytics refresh
        liveCalls = 0;
        analyticsCalls = 0;
        appSleep.ctx.window._pulseWakeFollowupDelayMs = 20;
        await appSleep.ctx.loadLiveState({ silent: true });
        assert.strictEqual(liveCalls, 1, 'Initial wake call should hit /api/live_state once');
        await new Promise((r) => setTimeout(r, 90));
        assert.strictEqual(liveCalls, 2, 'X-Pulse-Wake-Sync: 1 must trigger exactly one follow-up /api/live_state refresh');
        assert(analyticsCalls >= 1, 'Post-wake follow-up must also refresh /api/analytics/summary');
      } finally {
        appSleep.localStorage.clear();
        appSleep.cleanupTimers();
      }
      console.log('PASS [51] v6.35 Sleep-Friendly Idle-Aware Polling & Automatic Post-Wake Refresh');
    }

    // [52] v6.36 Overall Coach Assessment Auto-Refreshes on Live Weight / BF% Drift
    {
      const appCoach = createAppHarness();
      try {
        const todayIso52 = appCoach.ctx.getLocalDateStr();
        const staleMorningBrief = {
          engine: 'deterministic',
          window_days: 7,
          generated_at: `${todayIso52}T08:06:17+00:00`,
          headline: '96.15kg (16.8% BF) — 2.03kg fat left to 15.0% target',
          status: { level: 'green', label: 'On Track', summary: 'Morning brief before scale sync.' },
          actions: { keep: 'Protein strong', add: 'Oily fish', dial_back: 'Trim sugar' },
          pillars: { food: 'Good', training: 'Good', recovery: 'Good', trajectory: '96.15kg' },
          scale_context: { is_spike: false, explanation: '' },
          highlights: ['Morning brief'],
          next_week_focus: ['Stay consistent'],
          metrics_snapshot: {
            generated_date: todayIso52,
            body: { weight_kg: 96.15, body_fat_pct: 16.8, bf_estimated: false }
          }
        };
        const freshWeighInBrief = {
          ...staleMorningBrief,
          generated_at: `${todayIso52}T08:06:30+00:00`,
          headline: '95.8kg (16.8% BF) — 2.02kg fat left to 15.0% target',
          metrics_snapshot: {
            generated_date: todayIso52,
            body: { weight_kg: 95.8, body_fat_pct: 16.8, bf_estimated: false }
          }
        };

        // 1. Helper detects same-day weight drift, BF% drift, and estimated->direct BIA upgrade
        assert.strictEqual(
          appCoach.ctx.window._isCoachReviewStaleForLiveState(staleMorningBrief, { renpho: { weight_kg: 96.15, body_fat_pct: 16.8, bf_estimated: false } }),
          false,
          'Matching same-day weight/BF must NOT be stale'
        );
        assert.strictEqual(
          appCoach.ctx.window._isCoachReviewStaleForLiveState(staleMorningBrief, { renpho: { weight_kg: 95.8, body_fat_pct: 16.8, bf_estimated: false } }),
          true,
          'New weight (95.8 vs 96.15) on same day MUST mark cached coach review stale'
        );
        assert.strictEqual(
          appCoach.ctx.window._isCoachReviewStaleForLiveState(staleMorningBrief, { renpho: { weight_kg: 96.15, body_fat_pct: 16.5, bf_estimated: false } }),
          true,
          'New body_fat_pct on same day MUST mark cached coach review stale'
        );
        assert.strictEqual(
          appCoach.ctx.window._isCoachReviewStaleForLiveState(
            { ...staleMorningBrief, metrics_snapshot: { generated_date: todayIso52, body: { weight_kg: 95.8, body_fat_pct: 16.5, bf_estimated: true } } },
            { renpho: { weight_kg: 95.8, body_fat_pct: 16.5, bf_estimated: false, weight_source: 'renpho_direct_cloud' } }
          ),
          true,
          'Upgrading estimated BF% to direct Renpho BIA MUST mark cached coach review stale'
        );

        // 2. Seed stale 96.15kg morning brief in localStorage, then applyLiveStateToDom with 95.8kg -> auto-fetches fresh brief once
        appCoach.localStorage.setItem('pulse_weekly_coach_review', JSON.stringify(staleMorningBrief));
        let coachGetCalls = 0;
        appCoach.setFetchHandler(async (url) => {
          const u = String(url);
          if (u.includes('/api/coach/weekly-review')) {
            coachGetCalls++;
            return makeMockResponse({ success: true, window_days: 7, review: freshWeighInBrief }, { status: 200 });
          }
          return makeMockResponse({ success: true }, { status: 200 });
        });

        appCoach.ctx.renderTodayTrainingRecommendations();
        appCoach.ctx.applyLiveStateToDom({
          date: todayIso52,
          garmin: { body_battery: 76, sleep_score: 85, training_readiness: 78, steps: 4000, active_calories: 200, today_activities: [], recent_activities: [] },
          renpho: { weight_kg: 95.8, body_fat_pct: 16.8, lean_mass_kg: 79.71, bf_estimated: false, weight_source: 'renpho_direct_cloud' }
        });
        await flushMicrotasks();

        assert.strictEqual(coachGetCalls, 1, `Expected 1 auto-refresh call on weight drift, got ${coachGetCalls}`);
        const slotHtml52 = appCoach.document.getElementById('todayCoachAssessmentSlot').innerHTML;
        assert(slotHtml52.includes('95.8kg (16.8% BF)'), `Overall Coach Assessment must auto-update to 95.8kg: ${slotHtml52}`);

        // 3. Re-applying identical 95.8kg live state must NOT trigger duplicate fetch
        appCoach.ctx.applyLiveStateToDom({
          date: todayIso52,
          garmin: { body_battery: 75, sleep_score: 85, training_readiness: 78, steps: 4200, active_calories: 210, today_activities: [], recent_activities: [] },
          renpho: { weight_kg: 95.8, body_fat_pct: 16.8, lean_mass_kg: 79.71, bf_estimated: false, weight_source: 'renpho_direct_cloud' }
        });
        await flushMicrotasks();
        assert.strictEqual(coachGetCalls, 1, 'Unchanged weight/BF must not re-fetch coach review');
      } finally {
        appCoach.localStorage.clear();
        appCoach.cleanupTimers();
      }
      console.log('PASS [52] v6.36 Overall Coach Assessment Auto-Refreshes on Live Weight / BF% Drift');
    }

    // [53] v6.37 Smoothed Plateau Spike Guard + Interactive Option 1 (Burn More) & Option 2 (Eat Less) Levers
    {
      const appLever = createAppHarness();
      try {
        const nowSec = Math.floor(Date.now() / 1000);
        const todayIso53 = appLever.ctx.getLocalDateStr();
        const mkHistRow = (daysAgo, w, bf) => {
          const ts = nowSec - (daysAgo * 86400);
          return { timestamp: ts, date_str: new Date(ts * 1000).toISOString().slice(0, 10), weight_kg: w, body_fat_pct: bf };
        };

        // 1. Overnight +1.65kg water spike on top of a clean downward trend must NOT trigger false plateau
        appLever.eval(`
          window.BAKED_LIVE_STATE = {
            date: '${todayIso53}',
            garmin: { body_battery: 68, sleep_score: 82, training_readiness: 76, steps: 9500, active_calories: 500, today_activities: [], recent_activities: [] },
            renpho: { weight_kg: 97.45, body_fat_pct: 17.1, lean_mass_kg: 80.79 },
            nutrition: { base_calorie_target: 2092, base_protein_target_g: 200, calorie_target: 2592, protein_target_g: 200, carbs_target_g: 260, fat_target_g: 75 }
          };
          window.PULSE_RENPHO_HISTORY = ${JSON.stringify([
            mkHistRow(13, 96.80, 17.0),
            mkHistRow(10, 96.55, 16.9),
            mkHistRow(7, 96.30, 16.9),
            mkHistRow(4, 96.15, 16.8),
            mkHistRow(2, 95.80, 16.8),
            mkHistRow(0, 97.45, 17.1)
          ])};
        `);
        const vSpike = appLever.ctx.computeTodayWorkoutVerdict();
        assert.strictEqual(vSpike.plateauSuppressedBySpike, true, 'Overnight +1.65kg jump must set plateauSuppressedBySpike=true');
        assert.strictEqual(vSpike.isPlateaued, false, 'Overnight water spike must NOT trigger false plateau alarm');

        // 2. Genuine 13-day flat plateau triggers isPlateaued=true and renders interactive Option 1 & Option 2 levers
        appLever.eval(`
          window.PULSE_RENPHO_HISTORY = ${JSON.stringify([
            mkHistRow(13, 96.60, 16.9),
            mkHistRow(10, 96.55, 16.9),
            mkHistRow(7, 96.65, 16.9),
            mkHistRow(4, 96.60, 16.9),
            mkHistRow(2, 96.65, 17.0),
            mkHistRow(0, 96.70, 17.0)
          ])};
          myNetDiaryData.totals = { calories: 1200, protein: 110, carbs: 100, fat: 35, fiber: 15, sugar: 20 };
        `);
        const vFlat = appLever.ctx.computeTodayWorkoutVerdict();
        assert.strictEqual(vFlat.isPlateaued, true, 'Genuine 13d flat trend must trigger isPlateaued=true');
        appLever.ctx.renderTodayTrainingRecommendations();
        const html53 = appLever.document.getElementById('todayTrainingDynamicSlot').innerHTML;
        assert(html53.includes('applyPlateauBurnMoreLever()'), 'Option 1 must wire applyPlateauBurnMoreLever()');
        assert(html53.includes('applyPlateauEatLessLever()'), 'Option 2 must wire applyPlateauEatLessLever()');

        // 3. Option 1 (Burn More) loads the advertised finisher/walk and switches to Workout tab
        const opt1Res = appLever.ctx.applyPlateauBurnMoreLever();
        assert(opt1Res && (opt1Res.archetypeKey === 'option_kb' || opt1Res.archetypeKey === 'option_b'), `Expected KB/conditioning finisher for <3500 steps left, got ${JSON.stringify(opt1Res)}`);
        assert.strictEqual(opt1Res.timeMode, '20m', 'Finisher must set quick 20m time mode');
        assert.strictEqual(appLever.document.getElementById('tab-train').classList.contains('active'), true, 'Option 1 must switch to Workout tab');

        // 4. Option 2 (Eat Less) early in day applies -250 kcal today & onwards, updates Fuel target & banner, and syncs preference
        const prefPosts = [];
        appLever.setFetchHandler(async (url, opts) => {
          if (String(url).includes('/api/preferences/state')) {
            prefPosts.push(JSON.parse(opts.body));
          }
          return makeMockResponse({ success: true, preferences: { fields: {} }, field_resolutions: {} }, { status: 200 });
        });
        const beforeTarget = appLever.ctx.getCanonicalDailyCalorieTarget();
        const appliedToday = appLever.ctx.applyPlateauEatLessLever(250);
        await flushMicrotasks();
        assert.strictEqual(appliedToday.active, true);
        assert.strictEqual(appliedToday.applied_today, true, 'Early in day (<tighterCap) must apply -250 kcal today');
        assert.strictEqual(appLever.ctx.getCanonicalDailyCalorieTarget(), beforeTarget - 250, 'Canonical daily calorie target must drop by 250 kcal immediately');
        assert(prefPosts.some((p) => p.fields && p.fields.plateau_kcal_trim && p.fields.plateau_kcal_trim.value.active === true), 'Must sync plateau_kcal_trim to /api/preferences/state');
        const fuelBannerHtml = appLever.document.getElementById('fuelPlateauTrimBanner').innerHTML;
        assert(fuelBannerHtml.includes('Eat Less Active') && fuelBannerHtml.includes('clearPlateauEatLessLever'), `Fuel tab must show clearable active cut banner: ${fuelBannerHtml}`);

        // 5. Tapping Option 2 again clears the cut and restores normal target
        appLever.ctx.applyPlateauEatLessLever(250);
        await flushMicrotasks();
        assert.strictEqual(appLever.ctx.getPlateauKcalTrimState().active, false);
        assert.strictEqual(appLever.ctx.getCanonicalDailyCalorieTarget(), beforeTarget, 'Clearing Option 2 must restore normal calorie target');

        // 6. Late in day (already past tighter cap) schedules -250 kcal from tomorrow onwards without crashing today's target
        appLever.eval('myNetDiaryData.totals = { calories: 2693, protein: 200, carbs: 260, fat: 75, fiber: 30, sugar: 40 };');
        const appliedTmr = appLever.ctx.applyPlateauEatLessLever(250);
        assert.strictEqual(appliedTmr.active, true);
        assert.strictEqual(appliedTmr.scheduled_future, true, 'Late in day (>=tighterCap) must schedule cut from tomorrow onwards');
        assert.strictEqual(appliedTmr.applied_today, false, 'Scheduled-for-tomorrow cut must not slash today when already over cap');
        assert.strictEqual(appLever.ctx.getCanonicalDailyCalorieTarget(), beforeTarget, 'Today target stays intact when scheduled for tomorrow');
      } finally {
        appLever.localStorage.clear();
        appLever.cleanupTimers();
      }
      console.log('PASS [53] v6.37 Smoothed Plateau Spike Guard + Interactive Option 1 (Burn More) & Option 2 (Eat Less) Levers');
    }

    // [54] v6.38 Smart Cut-Removal Nudges, Option 1 Recovery Guard & Fuel Plan Manual Cut Switch
    {
      const appRem = createAppHarness();
      try {
        const todayIso54 = appRem.ctx.getLocalDateStr();
        const dt16 = new Date(`${todayIso54}T12:00:00Z`);
        dt16.setUTCDate(dt16.getUTCDate() - 16);
        const iso16Ago = dt16.toISOString().slice(0, 10);

        appRem.eval(`
          window.BAKED_LIVE_STATE = {
            date: '${todayIso54}',
            garmin: { body_battery: 72, sleep_score: 82, training_readiness: 76, steps: 8000, active_calories: 400, today_activities: [], recent_activities: [] },
            renpho: { weight_kg: 96.50, body_fat_pct: 16.8, lean_mass_kg: 80.29, bf_estimated: false, weight_source: 'renpho_direct_cloud' },
            athlete: { target_body_fat_pct: 15.0 },
            nutrition: { base_calorie_target: 2092, base_protein_target_g: 200, calorie_target: 2492, protein_target_g: 200, carbs_target_g: 240, fat_target_g: 70 }
          };
          window.PULSE_ANALYTICS_SUMMARY = {
            adaptive_tdee: { status: 'ready', weight_trend_kg_per_week: -0.10 },
            overreaching: { status: 'optimal', acwr: 1.02 },
            autonomic: { alert_level: 0, system_state: 'CALM', illness: { active_today: false, post_illness_ramp_active: false } }
          };
          myNetDiaryData.totals = { calories: 1000, protein: 100, carbs: 80, fat: 30, fiber: 15, sugar: 15 };
        `);

        // 1. Activate -250 kcal cut -> snapshots baseline weight (96.5) & lean mass (80.29), no removal signal yet
        const stOn = appRem.ctx.applyPlateauEatLessLever(250);
        assert.strictEqual(stOn.active, true);
        assert.strictEqual(stOn.baseline_weight_kg, 96.5, 'Must snapshot baseline_weight_kg on activation');
        assert.strictEqual(stOn.baseline_lean_kg, 80.29, 'Must snapshot baseline_lean_kg on activation');
        assert.strictEqual(appRem.ctx.evaluatePlateauTrimRemovalSignal().shouldRemove, false, 'Fresh active cut with calm metrics should not immediately suggest removal');
        const planHtmlOn = appRem.document.getElementById('fuelPlanPlateauCutCard').innerHTML;
        assert(planHtmlOn.includes('Manual Deficit Cut (-250 kcal/d)') && planHtmlOn.includes('Clear -250 kcal/d Cut'), `Fuel Plan card must show active toggle: ${planHtmlOn}`);

        // 2. Plateau broken (>=0.5kg weight drop since cut started) -> removal nudge on Today & Fuel
        appRem.eval('window.BAKED_LIVE_STATE.renpho.weight_kg = 95.90;');
        const sigBroken = appRem.ctx.evaluatePlateauTrimRemovalSignal();
        assert.strictEqual(sigBroken.shouldRemove, true);
        assert.strictEqual(sigBroken.code, 'plateau_broken', `Expected plateau_broken, got ${JSON.stringify(sigBroken)}`);
        appRem.ctx.renderMyNetDiaryEngine();
        appRem.ctx.renderTodayTrainingRecommendations();
        assert(appRem.document.getElementById('fuelPlateauTrimBanner').innerHTML.includes('Restore Normal Target'), 'Fuel banner must show Restore Normal Target');
        assert(appRem.document.getElementById('todayTrainingDynamicSlot').innerHTML.includes('todayPlateauTrimRemovalCard'), 'Today tab must show removal nudge even when not plateaued');

        // 3. Recovery strain (HRV Watch / high ACWR) -> recovery_strain signal + Option 1 recovery guard forces Zone 2 Walk
        appRem.eval(`
          window.BAKED_LIVE_STATE.renpho.weight_kg = 96.40;
          window.PULSE_ANALYTICS_SUMMARY.autonomic.alert_level = 1;
          window.PULSE_ANALYTICS_SUMMARY.overreaching = { status: 'deload_recommended', acwr: 1.32 };
        `);
        const sigRec = appRem.ctx.evaluatePlateauTrimRemovalSignal();
        assert.strictEqual(sigRec.shouldRemove, true);
        assert.strictEqual(sigRec.code, 'recovery_strain', `Expected recovery_strain, got ${JSON.stringify(sigRec)}`);
        const vGuard = appRem.ctx.computeTodayWorkoutVerdict();
        assert.strictEqual(vGuard.burnMoreGuarded, true, 'HRV Watch / ACWR >= 1.25 must set burnMoreGuarded=true');
        const opt1Guard = appRem.ctx.applyPlateauBurnMoreLever();
        assert.strictEqual(opt1Guard.archetypeKey, 'option_c', 'Option 1 under Recovery Guard must ONLY load Zone 2 Walk (option_c)');

        // 4. Muscle protection (lean mass dipped >=0.4kg) takes priority over recovery_strain
        appRem.eval('window.BAKED_LIVE_STATE.renpho.lean_mass_kg = 79.80;');
        const sigMusc = appRem.ctx.evaluatePlateauTrimRemovalSignal();
        assert.strictEqual(sigMusc.code, 'muscle_protection', `Expected muscle_protection, got ${JSON.stringify(sigMusc)}`);

        // 5. Goal reached (<=15.0% BF) takes highest priority
        appRem.eval('window.BAKED_LIVE_STATE.renpho.body_fat_pct = 14.9;');
        const sigGoal = appRem.ctx.evaluatePlateauTrimRemovalSignal();
        assert.strictEqual(sigGoal.code, 'goal_reached', `Expected goal_reached, got ${JSON.stringify(sigGoal)}`);

        // 6. 14-day review nudge when cut has been running >=14 days with calm metrics
        appRem.eval(`
          window.BAKED_LIVE_STATE.renpho.body_fat_pct = 16.7;
          window.BAKED_LIVE_STATE.renpho.lean_mass_kg = 80.25;
          window.BAKED_LIVE_STATE.renpho.weight_kg = 96.35;
          window.PULSE_ANALYTICS_SUMMARY.autonomic.alert_level = 0;
          window.PULSE_ANALYTICS_SUMMARY.overreaching = { status: 'optimal', acwr: 1.00 };
        `);
        appRem.ctx.setPlateauKcalTrim({ active: true, trim_kcal: 250, effective_from: iso16Ago, baseline_weight_kg: 96.5, baseline_lean_kg: 80.29 }, { fromBoot: true });
        const sig14 = appRem.ctx.evaluatePlateauTrimRemovalSignal();
        assert.strictEqual(sig14.shouldRemove, true);
        assert.strictEqual(sig14.code, 'review_14d', `Expected review_14d after 16 days, got ${JSON.stringify(sig14)}`);
      } finally {
        appRem.localStorage.clear();
        appRem.cleanupTimers();
      }
      console.log('PASS [54] v6.38 Smart Cut-Removal Nudges, Option 1 Recovery Guard & Fuel Plan Manual Cut Switch');
    }

    // [55] v6.39 Garmin Watch Upload Lag, Can I Eat This Meal Checker, WoW Coach Strip, 14D Backup Reminder & Full-Screen KB Flow Stage HUD
    {
      const app39 = createAppHarness();
      try {
        // Feature #1: Garmin Watch Upload Lag chip displays cloud age + Watch age and flags .stale
        app39.ctx.renderSyncFreshnessStrip({
          sync_freshness: {
            garmin: { last_synced: new Date().toISOString(), age_minutes: 2, stale: false, watch_age_minutes: 185, watch_stale: true },
            mnd: { last_synced: new Date().toISOString(), age_minutes: 15, stale: false },
            renpho: { last_synced: new Date().toISOString(), age_minutes: 120, stale: false, weigh_in_age_hours: 4, weigh_in_stale: false }
          }
        });
        const gChipHtml = app39.document.getElementById('syncFreshnessStrip').innerHTML;
        assert(gChipHtml.includes('Garmin • 2m ago (Watch 3h ago)'), `Expected Watch 3h ago in chip, got: ${gChipHtml}`);
        assert(gChipHtml.includes('sync-chip stale'), 'Watch-lagged Garmin chip must have stale class');

        // Feature #2: Interactive "Can I Eat This?" Meal Checker + Real-Staple Close-Out Picker
        app39.eval(`
          window.PULSE_ANALYTICS_SUMMARY = window.PULSE_ANALYTICS_SUMMARY || {};
          window.PULSE_ANALYTICS_SUMMARY.frequent_mnd_foods = [
            { name: '0% Greek Yogurt 250g + Whey', calories: 265, protein: 48, carbs: 11, fat: 2, count: 6 },
            { name: 'Spinach & Ricotta Pasta 300g', calories: 580, protein: 22, carbs: 84, fat: 16, count: 2 }
          ];
          window.PULSE_ANALYTICS_SUMMARY.rolling_deficit = { avg_deficit_kcal_7d: -420 };
          window.BAKED_LIVE_STATE.garmin = Object.assign({}, window.BAKED_LIVE_STATE.garmin || {}, {
            active_calories: 660,
            today_activities: [],
            recent_activities: []
          });
          window.BAKED_LIVE_STATE.nutrition = Object.assign({}, window.BAKED_LIVE_STATE.nutrition || {}, {
            base_calorie_target: 2092,
            calorie_target: 2752,
            protein_target_g: 205,
            exercise_burn_kcal: 660
          });
          myNetDiaryData.totals = Object.assign({}, myNetDiaryData.totals || {}, {
            calories: 1950,
            protein: 160,
            carbs: 175,
            fat: 55
          });
        `);
        app39.ctx.renderFuelMealCheckerCard();
        const checkerHtml = app39.document.getElementById('fuelMealCheckerCard').innerHTML;
        assert(checkerHtml.includes('Can I Eat This?'), 'Fuel Meal Checker card must render');
        assert(checkerHtml.includes('0% Greek Yogurt 250g'), 'Real MND staple chip must render from frequent_mnd_foods');

        const resPasta = app39.ctx.evaluateCanIEatThisMeal({
          name: 'Spinach & Ricotta Pasta',
          calories: 580,
          protein: 22,
          carbs: 84,
          fat: 16,
          isSalty: true
        });
        assert.strictEqual(resPasta.level, 'green', `580 kcal fits 800 kcal remaining budget: ${JSON.stringify(resPasta)}`);
        assert.strictEqual(resPasta.waterSpikeRisk, true, 'High-carb/salty pasta must flag waterSpikeRisk=true');
        assert(resPasta.spikeNote.toLowerCase().includes('glycogen') || resPasta.spikeNote.toLowerCase().includes('water'), resPasta.spikeNote);

        const selRes = app39.ctx.selectStapleForMealCheck(0);
        assert(selRes && selRes.meal.name.includes('Greek Yogurt'), 'selectStapleForMealCheck(0) should select top staple');
        assert(app39.document.getElementById('mealCheckerVerdictSlot').innerHTML.includes('btnLogCheckedMeal'), 'Verdict card must show + Log This Meal button');
        const loggedOk = app39.ctx.logCheckedMealToFuel();
        assert.strictEqual(loggedOk, true, 'logCheckedMealToFuel() must return true');
        assert.strictEqual(app39.eval('myNetDiaryData.totals.calories'), 1950 + 265, 'Logged staple calories must add to myNetDiaryData.totals.calories');
        assert.strictEqual(app39.eval('myNetDiaryData.totals.protein'), 160 + 48, 'Logged staple protein must add to myNetDiaryData.totals.protein');

        // Feature #5: Week-over-Week Delta Strip in Overall Coach Assessment
        app39.eval(`
          renderWeeklyCoachReviewCard({
            window_days: 7,
            generated_date: getLocalDateStr(),
            engine: 'deterministic',
            status: { level: 'green', label: 'On Track', summary: 'Consistent 7D progress.' },
            headline: '96.4kg (16.7% BF)',
            highlights: ['Consistent 7D progress.'],
            actions: { keep: 'High protein', add: 'Oily fish', dial_back: 'Evening sugar' },
            pillars: { food: 'Good', training: 'Good', recovery: 'Good', trajectory: 'Good' },
            week_over_week: {
              weight_kg: { current: 96.4, previous: 97.1, delta: -0.7 },
              protein_g: { current: 225, previous: 195, delta: 30 },
              sugar_g: { current: 40, previous: 70, delta: -30 },
              strength_days: { current: 3, previous: 2, delta: 1 },
              sleep_score: { current: 85, previous: 76, delta: 9 },
              morning_bb: { current: 86, previous: 74, delta: 12 }
            },
            metrics_snapshot: {}
          });
        `);
        const wowHtml = app39.document.getElementById('weeklyCoachReviewCard').innerHTML;
        assert(wowHtml.includes('This Week vs Last Week (7D Avg)'), 'Coach card must render WoW delta strip');
        assert(wowHtml.includes('-0.70kg') && wowHtml.includes('+30g') && wowHtml.includes('-30g'), `WoW deltas missing: ${wowHtml}`);

        // Feature #6: 14-Day Backup Reminder Nudge
        app39.localStorage.removeItem('pulse_last_backup_at');
        app39.eval('window.BAKED_LIVE_STATE.renpho = { weight_kg: 96.4 };');
        const bkNever = app39.ctx.renderBackupReminderUi();
        assert.strictEqual(bkNever.overdue, true, 'Missing backup timestamp must mark backup overdue');
        assert.strictEqual(app39.document.getElementById('settingsBackupDot').style.display, 'inline-block');

        const oldIso16 = new Date(Date.now() - 16 * 86400000).toISOString();
        app39.localStorage.setItem('pulse_last_backup_at', oldIso16);
        const bkOld = app39.ctx.renderBackupReminderUi();
        assert.strictEqual(bkOld.overdue, true, '16-day-old backup must mark backup overdue');

        app39.localStorage.setItem('pulse_last_backup_at', new Date().toISOString());
        const bkFresh = app39.ctx.renderBackupReminderUi();
        assert.strictEqual(bkFresh.overdue, false, 'Fresh backup must clear overdue state');
        assert.strictEqual(app39.document.getElementById('settingsBackupDot').style.display, 'none');

        // Feature #3: Full-Screen Zero-Scroll KB Flow Stage HUD + Adjustable Rest Timer + Mid-Flow Tap-to-Scale
        app39.eval(`
          const kbEx = {
            id: 'kb_flow_skyline_39',
            name: '2H KB Flow Skyline',
            format: 'kb_flow',
            targetWeight: '20kg',
            durationSec: 1200,
            kbRepsPerRound: 42,
            flowSteps: [
              '6 KB Deadlifts',
              '6 KB Gorilla Rows',
              '6 KB Goblet Squats',
              '6 KB Overhead Tricep Extensions',
              '20s KB Overhead Hold'
            ]
          };
          activeWorkoutPlan = [kbEx];
          currentExIdx = 0;
          sessionLoggedSets = {};
        `);
        const opened = app39.ctx.openKbFlowStage();
        assert.strictEqual(opened, true, 'openKbFlowStage() must open HUD');
        const overlayEl = app39.document.getElementById('kbFlowStageOverlay');
        assert(overlayEl.classList.contains('active'), '#kbFlowStageOverlay must have .active class');
        assert(overlayEl.innerHTML.includes('Spotlight'), 'All Moves HUD must include Spotlight view toggle');
        assert(overlayEl.innerHTML.includes('KB Overhead Tricep Extensions'), 'All Moves view must display flow moves');

        // Adjustable rest timer (-15s / +15s / presets) & live update during active rest
        app39.ctx.setKbFlowRestSeconds(45);
        assert.strictEqual(app39.eval('inlineTimerState.kbRestSec'), 45);
        app39.ctx.logInlineCondRound('kb_flow_skyline_39');
        assert.strictEqual(app39.eval('inlineTimerState.amrapRounds'), 1);
        assert.strictEqual(app39.eval('inlineTimerState.kbRestActive'), true, 'Logging round in rest-only mode must start KB rest countdown');
        app39.ctx.adjustKbFlowRestSeconds(15);
        assert.strictEqual(app39.eval('inlineTimerState.kbRestSec'), 60, '+15s must bump rest target from 45s to 60s');
        assert(app39.eval('inlineTimerState.kbRestRemainingSec') >= 55, 'Active rest countdown must increase live by +15s');

        // Mid-flow tap-to-scale (drop tricep extensions to 4 reps, skip overhead hold)
        app39.ctx.selectKbFlowScaleStep(3);
        app39.ctx.scaleKbFlowStepReps(3, -2);
        app39.ctx.selectKbFlowScaleStep(3); // Done closes bar while keeping scale
        app39.ctx.toggleKbFlowStepSkip(4);
        const scaleStr = app39.ctx.formatKbFlowScaleSummary();
        assert(scaleStr.includes('R2+:'), `Scale summary should tag upcoming round R2+, got: ${scaleStr}`);
        assert(scaleStr.includes('4x') && scaleStr.includes('no '), `Scale summary must capture 4x rep trim and skipped hold: ${scaleStr}`);

        // Spotlight view toggle & bell weight cycler
        app39.ctx.setKbFlowStageView('spotlight');
        assert(overlayEl.innerHTML.includes('All Moves') && overlayEl.innerHTML.includes('MOVE 1 OF 5'), 'Spotlight view must display All Moves toggle and MOVE 1 OF 5');
        const cycledKg = app39.ctx.cycleKbFlowWeight();
        assert.strictEqual(cycledKg, '24kg', 'cycleKbFlowWeight() should advance 20kg -> 24kg');

        // Completing block closes Flow Stage HUD and saves restSec + scaling notes cleanly
        app39.ctx.completeInlineConditioning('kb_flow_skyline_39', { silentModal: true });
        assert.strictEqual(overlayEl.classList.contains('active'), false, 'Completing KB flow must close Flow Stage HUD');
        const savedSet = app39.eval("sessionLoggedSets['kb_flow_skyline_39_1']");
        assert.strictEqual(savedSet.restSec, 60, 'Saved KB flow set must persist restSec=60');
        assert(String(savedSet.notes || '').includes('R2+:'), `Saved KB flow set must persist scaling note: ${JSON.stringify(savedSet)}`);
      } finally {
        app39.localStorage.clear();
        app39.cleanupTimers();
      }
      console.log('PASS [55] v6.39 Garmin Watch Upload Lag, Can I Eat This Meal Checker, WoW Coach Strip, 14D Backup Reminder & Full-Screen KB Flow Stage HUD');
    }

    // [56] v6.40 Red Overtime Timer (+MM:SS), Today Action/Coach/Vitals Sub-Tabs, Minimised Completed Workout & Boot Cleanup
    {
      const app40 = createAppHarness();
      try {
        const todayIso40 = app40.ctx.getLocalDateStr();

        // 1. HTML Cleanup & Pinned Safety Banner Ordering
        assert.strictEqual(indexHtml.includes('id="todayHydrationVal"'), false, 'Today hydration widget must be removed from index.html');
        assert.strictEqual(indexHtml.includes('id="garminBannerTitle"'), false, 'Redundant bottom Garmin banner must be removed from index.html');
        assert.strictEqual(indexHtml.includes('id="garminBannerSub"'), false, 'Redundant bottom Garmin banner sub must be removed from index.html');
        const safetyIdx = indexHtml.indexOf('id="autonomicSafetyBanner"');
        const subviewNavIdx = indexHtml.indexOf('class="today-subview-nav"');
        assert(safetyIdx > 0 && subviewNavIdx > safetyIdx, 'Safety banners must remain pinned above .today-subview-nav');

        // 2. Boot 0-Work Restore Suppression vs With-Work Toast
        app40.localStorage.clear();
        const toastLog40 = [];
        app40.eval(`
          athleteInjuries = { lumbar: false, shoulders: false, knees: false, elbows: false, wrists: false, ankles: false };
          window._origToast40 = showToast;
          showToast = (msg) => { window._toastCapture40 = window._toastCapture40 || []; window._toastCapture40.push(String(msg)); };
        `);
        const sampleKbPlan = [{ id: 'kb_flow_2h_skyline_ladder', name: '2H KB Flow Skyline', format: 'kb_flow', durationSec: 1200, targetWeight: '20kg' }];
        app40.localStorage.setItem('pulse_active_session', JSON.stringify({
          date: todayIso40,
          currentArchetypeKey: 'option_kb',
          currentExIdx: 0,
          plan: sampleKbPlan,
          sets: {},
          inlineState: { exId: 'kb_flow_2h_skyline_ladder', format: 'kb_flow', secsLeft: 1200, elapsedSec: 0, amrapRounds: 0 }
        }));
        const resZero = app40.ctx.restoreActiveSessionFromLocalStorage();
        assert.strictEqual(resZero, true, '0-work restore must still restore activeWorkoutPlan silently');
        assert.strictEqual(app40.eval('window._lastRestoredHadWork'), false, '0-work session must set _lastRestoredHadWork = false');
        assert.strictEqual(app40.eval('(window._toastCapture40 || []).some(m => m.includes("Restored in-progress"))'), false, '0-work restore must NOT emit Restored toast');

        // With-work restore (elapsedSec > 0) MUST emit toast
        app40.eval('window._toastCapture40 = [];');
        app40.localStorage.setItem('pulse_active_session', JSON.stringify({
          date: todayIso40,
          currentArchetypeKey: 'option_kb',
          currentExIdx: 0,
          plan: sampleKbPlan,
          sets: {},
          inlineState: { exId: 'kb_flow_2h_skyline_ladder', format: 'kb_flow', secsLeft: 900, elapsedSec: 300, amrapRounds: 3 }
        }));
        const resWork = app40.ctx.restoreActiveSessionFromLocalStorage();
        assert.strictEqual(resWork, true);
        assert.strictEqual(app40.eval('window._lastRestoredHadWork'), true, 'In-progress session with rounds/elapsed must set _lastRestoredHadWork = true');
        assert.strictEqual(app40.eval('(window._toastCapture40 || []).some(m => m.includes("Restored in-progress"))'), true, 'In-progress session must show Restored toast');

        // 3. Red Overtime Timer: Entry at 00:00, Dual Silent Rest Cancel, UI & Locks, +1 vs Exact Commit
        app40.eval(`
          window._toastCapture40 = [];
          const kbEx40 = {
            id: 'kb_flow_ot_40',
            name: '2H KB Flow Overtime Test',
            format: 'kb_flow',
            targetWeight: '20kg',
            durationSec: 1200,
            kbRepsPerRound: 36,
            flowSteps: ['6 Deadlifts', '6 Rows', '6 Squats']
          };
          activeWorkoutPlan = [kbEx40, { id: 'deadbug_hold', name: 'Deadbug Hold', setsCount: 3, targetReps: 10, targetWeight: 'Body', rest: '45s' }];
          currentExIdx = 0;
          sessionLoggedSets = {};
          initInlineTimerForExercise(kbEx40, getExerciseFormatConfig(kbEx40));
          inlineTimerState.amrapRounds = 5;
          inlineTimerState.secsLeft = 5;
          inlineTimerState.elapsedSec = 1195;
          inlineTimerState.running = true;
          inlineTimerState.kbRestActive = true;
          inlineTimerState.kbRestRemainingSec = 35;
          restSecs = 40;
          restEndTimeMs = Date.now() + 40000;
        `);
        app40.ctx.openKbFlowStage();
        app40.eval('_stepInlineTimerSeconds(20, false);');
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), true, 'Crossing 00:00 on kb_flow must enter overtimeActive');
        assert.strictEqual(app40.eval('inlineTimerState.overtimeSec'), 15, 'Overtime must split remainder (+15s)');
        assert.strictEqual(app40.eval('inlineTimerState.secsLeft'), 0, 'secsLeft must clamp at 0 (never negative)');
        assert.strictEqual(app40.eval('inlineTimerState.checkpointedRounds'), 5, '00:00 checkpoint must snapshot 5 rounds');
        assert.strictEqual(app40.eval('inlineTimerState.kbRestActive'), false, 'KB Flow rest must be cancelled silently on overtime entry');
        assert.strictEqual(app40.eval('restSecs'), 0, 'Global rest must be cancelled silently on overtime entry');
        assert.strictEqual(app40.ctx.hasActivePulseTimer(), true, 'hasActivePulseTimer() must return true during overtime');

        const stageOtHtml = app40.document.getElementById('kbFlowStageOverlay').innerHTML;
        assert(stageOtHtml.includes('+00:15') && stageOtHtml.includes('OVERTIME'), `Stage HUD must display +00:15 and OVERTIME: ${stageOtHtml.slice(0, 300)}`);
        assert(stageOtHtml.includes('Finish with 6 Rounds (+1)') && stageOtHtml.includes('Finish with 5 Rounds'), 'Stage HUD must show concrete stacked overtime finish buttons');
        assert.strictEqual(stageOtHtml.includes('Spotlight'), false, 'Stage HUD overtime header must hide Spotlight toggle');

        const inlineOtHtml = app40.document.getElementById('setRows').innerHTML;
        assert(inlineOtHtml.includes('is-overtime') && inlineOtHtml.includes('Finish with 6 Rounds (+1)') && inlineOtHtml.includes('Finish with 5 Rounds'), 'Inline player must render overtime controls');
        assert.strictEqual(inlineOtHtml.includes('Swap Session'), false, 'Inline player must hide Swap Session during overtime');

        // Locks during overtime
        app40.ctx.logInlineCondRound('kb_flow_ot_40');
        app40.ctx.stepInlineRound('kb_flow_ot_40', -1);
        app40.ctx.toggleInlineTimer('kb_flow_ot_40');
        app40.ctx.nextExercise();
        app40.ctx.jumpToExercise(1);
        app40.ctx.loadDailyArchetype('option_a');
        app40.ctx.setKbSubMode('grinds');
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), true, 'Locked actions must not clear overtimeActive');
        assert.strictEqual(app40.eval('inlineTimerState.amrapRounds'), 5, 'Locked round buttons must not mutate amrapRounds during overtime');
        assert.strictEqual(app40.eval('currentExIdx'), 0, 'Locked navigation must not leave current exercise during overtime');

        // Manual +1 Final Round commit
        app40.ctx.finalizeInlineOvertime('kb_flow_ot_40', 'manual_plus_one', { silentModal: true });
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), false, 'Finalizing overtime must clear overtimeActive');
        assert.strictEqual(app40.ctx.hasActivePulseTimer(), false, 'Finalizing overtime must mark timer idle for Wake Lock');
        assert.strictEqual(app40.document.getElementById('kbFlowStageOverlay').classList.contains('active'), false, 'Finalizing overtime must close Stage HUD');
        const otSet = app40.eval("sessionLoggedSets['kb_flow_ot_40_1']");
        assert.strictEqual(otSet.rounds, 6, '+1 finish must log 6 rounds');
        assert.strictEqual(otSet.durationSec, 1215, '+1 finish must log planned + overtime duration (1215s)');
        assert.strictEqual(otSet.overtimeSec, 15, '+1 finish must persist overtimeSec = 15');
        assert.strictEqual(otSet.overtimeFinalizedBy, 'manual_plus_one');
        assert.strictEqual(otSet.checkpointedRounds, 5);
        const progSaved = JSON.parse(app40.localStorage.getItem('pulse_conditioning_progression') || '{}');
        assert.strictEqual(progSaved.kb_flow_ot_40.durationSec, 1200, 'Progression baseline must store planned durationSec (1200s), not inflated overtime');

        // Singular 1-round label + Auto-revert at +03:00 cap
        app40.eval(`
          const kbEx40b = activeWorkoutPlan[0];
          initInlineTimerForExercise(kbEx40b, getExerciseFormatConfig(kbEx40b));
          inlineTimerState.amrapRounds = 1;
          inlineTimerState.secsLeft = 10;
          inlineTimerState.elapsedSec = 1190;
          inlineTimerState.running = true;
          _stepInlineTimerSeconds(20, false);
        `);
        const singleInlineHtml = app40.document.getElementById('setRows').innerHTML;
        assert(singleInlineHtml.includes('Finish with 2 Rounds (+1)') && singleInlineHtml.includes('Finish with 1 Round') && !singleInlineHtml.includes('Finish with 1 Rounds'), 'Singular Round label must render for 1 round');
        app40.eval('_stepInlineTimerSeconds(180, true);');
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), false, '+03:00 cap catch-up must auto-finalize');
        const capSet = app40.eval("sessionLoggedSets['kb_flow_ot_40_1']");
        assert.strictEqual(capSet.rounds, 1, '+03:00 auto-revert must commit 00:00 checkpoint (1 round)');
        assert.strictEqual(capSet.durationSec, 1200, '+03:00 auto-revert must commit planned 1200s duration');
        assert.strictEqual(capSet.overtimeFinalizedBy, 'auto_revert_3m');

        // 0-Round Overtime Abort preserves prior logged strength sets
        app40.eval(`
          sessionLoggedSets = { barbell_squat_1: { weight: 100, reps: 8, logged: true } };
          const kbEx40c = activeWorkoutPlan[0];
          initInlineTimerForExercise(kbEx40c, getExerciseFormatConfig(kbEx40c));
          inlineTimerState.amrapRounds = 0;
          inlineTimerState.secsLeft = 5;
          inlineTimerState.elapsedSec = 1195;
          inlineTimerState.running = true;
          _stepInlineTimerSeconds(15, false);
        `);
        const zeroInlineHtml = app40.document.getElementById('setRows').innerHTML;
        assert(zeroInlineHtml.includes('Finish with 1 Round (+1)') && zeroInlineHtml.includes('Discard (0 Rounds)'), '0-round overtime must display Discard (0 Rounds)');
        app40.ctx.finalizeInlineOvertime('kb_flow_ot_40', 'manual_no_extra', { silentModal: true });
        assert.strictEqual(app40.eval("Boolean(sessionLoggedSets['barbell_squat_1'])"), true, '0-round abort must preserve previously logged strength sets');
        assert.strictEqual(app40.eval("Boolean(sessionLoggedSets['kb_flow_ot_40_1'])"), false, '0-round abort must NOT log conditioning entry');
        assert(app40.localStorage.getItem('pulse_active_session'), 'pulse_active_session must remain persisted when prior strength sets exist');

        // Crash Recovery: active overtime (<180s) resumes; expired (>=180s) finalizes silently
        app40.localStorage.setItem('pulse_active_session', JSON.stringify({
          date: todayIso40,
          currentArchetypeKey: 'option_kb',
          currentExIdx: 0,
          plan: sampleKbPlan,
          sets: {},
          inlineState: {
            exId: 'kb_flow_2h_skyline_ladder',
            format: 'kb_flow',
            secsLeft: 0,
            elapsedSec: 1200,
            durationSec: 1200,
            amrapRounds: 4,
            overtimeActive: true,
            overtimeSec: 10,
            overtimeStartedAtMs: Date.now() - 45000,
            checkpointedRounds: 4
          }
        }));
        app40.ctx.restoreActiveSessionFromLocalStorage();
        assert.strictEqual(app40.eval('window._lastRestoredHadWork'), true, 'Active non-expired overtime must count as work on boot');
        app40.ctx.recoverPendingInlineOvertime();
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), true, 'Active <180s overtime must resume live on boot');
        assert(app40.eval('inlineTimerState.overtimeSec >= 44 && inlineTimerState.overtimeSec < 180'), 'Recovered overtimeSec must reflect wall-clock elapsed time');
        app40.eval('clearInlineOvertimeState(); stopInlineTimer();');

        app40.localStorage.setItem('pulse_active_session', JSON.stringify({
          date: todayIso40,
          currentArchetypeKey: 'option_kb',
          currentExIdx: 0,
          plan: sampleKbPlan,
          sets: {},
          inlineState: {
            exId: 'kb_flow_2h_skyline_ladder',
            format: 'kb_flow',
            secsLeft: 0,
            elapsedSec: 1200,
            durationSec: 1200,
            amrapRounds: 7,
            overtimeActive: true,
            overtimeSec: 10,
            overtimeStartedAtMs: Date.now() - 240000,
            checkpointedRounds: 7
          }
        }));
        app40.ctx.restoreActiveSessionFromLocalStorage();
        assert.strictEqual(app40.eval('window._lastRestoredHadWork'), false, 'Expired (>=180s) overtime must suppress boot restore toast');
        app40.ctx.recoverPendingInlineOvertime();
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), false, 'Expired overtime must immediately auto-finalize on boot');
        assert.strictEqual(app40.eval("sessionLoggedSets['kb_flow_2h_skyline_ladder_1']?.overtimeFinalizedBy"), 'crash_recovery_revert');
        assert.strictEqual(app40.eval("sessionLoggedSets['kb_flow_2h_skyline_ladder_1']?.rounds"), 7);

        // Non-overtime format (EMOM) finishes at 00:00 without entering overtime
        app40.eval(`
          const emomEx = { id: 'emom_test_40', name: 'EMOM 10', format: 'emom', durationSec: 600 };
          activeWorkoutPlan = [emomEx];
          currentExIdx = 0;
          sessionLoggedSets = {};
          initInlineTimerForExercise(emomEx, getExerciseFormatConfig(emomEx));
          inlineTimerState.secsLeft = 5;
          inlineTimerState.elapsedSec = 595;
          inlineTimerState.running = true;
          _stepInlineTimerSeconds(10, false);
        `);
        assert.strictEqual(app40.eval('inlineTimerState.overtimeActive'), false, 'EMOM must NOT enter overtime');

        // 4. Today 3-Sub-Tab Switching, Glance Strip Sync, Alert Pill, Minimised Completed Card & Rest-Day Fix
        app40.localStorage.clear();
        assert.strictEqual(app40.ctx.switchTodayView('coach'), 'coach');
        assert.strictEqual(app40.eval('window.activeTodayView'), 'coach');
        assert.strictEqual(app40.document.getElementById('todayViewCoach').classList.contains('active'), true);
        assert.strictEqual(app40.document.getElementById('btnTodayCoach').getAttribute('aria-selected'), 'true');
        assert.strictEqual(app40.document.getElementById('todayViewAction').classList.contains('active'), false);
        assert.strictEqual(app40.ctx.switchTodayView('invalid_xss'), 'action', 'Unknown view key must safely default to action');
        assert.strictEqual(app40.document.getElementById('todayViewAction').classList.contains('active'), true);

        // Live state -> Glance Strip sync + Sleep override + Offline Manual Weight (no double units)
        app40.ctx.applyLiveStateToDom({
          date: todayIso40,
          garmin: { training_readiness: 79, sleep_score: 84, body_battery: 72, resting_hr: 48, steps: 6200, active_calories: 320, today_activities: [], recent_activities: [] },
          renpho: { weight_kg: 96.4, body_fat_pct: 16.8, lean_mass_kg: 80.2, last_synced: '2026-12-10 06:00:00' },
          nutrition: { calorie_target: 2400, protein_target_g: 225, carbs_target_g: 210, fat_target_g: 68 }
        });
        assert.strictEqual(app40.document.getElementById('glanceReadinessVal').innerText, '79');
        assert.strictEqual(app40.document.getElementById('glanceSleepVal').innerText, '84');
        assert.strictEqual(app40.document.getElementById('glanceBatteryVal').innerText, '72%');
        assert.strictEqual(app40.document.getElementById('glanceRhrVal').innerText, '48');
        assert.strictEqual(app40.document.getElementById('glanceWeightVal').innerText, '96.4 kg');
        assert.strictEqual(app40.document.getElementById('glanceBfVal').innerText, '16.8%');

        app40.eval(`TELEMETRY_OVERRIDE_CONFIGS.sleep.apply(91, '${todayIso40}');`);
        assert.strictEqual(app40.document.getElementById('glanceSleepVal').innerText, '91', 'Sleep override must immediately sync Action Glance Strip');

        app40.document.getElementById('inputManualWeight').value = '95.40';
        app40.document.getElementById('inputManualBf').value = '16.2';
        app40.ctx.saveManualWeight();
        assert.strictEqual(app40.document.getElementById('vitalScale').innerText, '95.4', '#vitalScale must contain plain numeric string (no duplicate kg)');
        assert.strictEqual(app40.document.getElementById('vitalScaleSub').innerText, '16.2', '#vitalScaleSub must contain plain numeric string (no duplicate %)');
        assert.strictEqual(app40.document.getElementById('glanceWeightVal').innerText, '95.4 kg', 'Manual weight must immediately sync Action Glance Strip');
        assert.strictEqual(app40.document.getElementById('glanceBfVal').innerText, '16.2%');
        app40.ctx.syncTodayActionGlanceStrip();
        assert.strictEqual(app40.document.getElementById('glanceWeightVal').innerText, '95.4 kg', 'Subsequent syncTodayActionGlanceStrip must preserve offline manual weigh-in');

        // Conditional Coach Alert Pill: hidden on green, shown on amber & spike
        app40.ctx.renderWeeklyCoachReviewCard({
          engine: 'deterministic', window_days: 7, headline: 'All good',
          status: { level: 'green', label: 'On Track', summary: 'Clean week' },
          actions: { keep: 'Protein', add: 'Fish', dial_back: 'None' },
          pillars: { food: 'ok', training: 'ok', recovery: 'ok', trajectory: 'ok' },
          scale_context: { is_spike: false, explanation: '' },
          highlights: ['ok'], next_week_focus: ['ok']
        });
        assert.strictEqual(app40.document.getElementById('todayActionCoachAlertPill').style.display, 'none', 'Green non-spike review must hide Action coach alert pill');
        app40.ctx.renderWeeklyCoachReviewCard({
          engine: 'deterministic', window_days: 7, headline: 'Load elevated',
          status: { level: 'amber', label: 'Solid Output • Trim Load', summary: 'Ease back' },
          actions: { keep: 'Protein', add: 'Fish', dial_back: 'Walk' },
          pillars: { food: 'ok', training: 'ok', recovery: 'ok', trajectory: 'ok' },
          scale_context: { is_spike: false, explanation: '' },
          highlights: ['ok'], next_week_focus: ['ok']
        });
        assert.strictEqual(app40.document.getElementById('todayActionCoachAlertPill').style.display, 'flex', 'Amber review must show Action coach alert pill');
        assert(app40.document.getElementById('todayActionCoachAlertPill').innerHTML.includes('Trim Load'));

        // Pre-Workout Coach Tomorrow Forecast + Canonical Closeout Targets + Read-Only Vitals Recovery
        app40.eval(`
          myNetDiaryData.targets = { calories: 2400, protein: 225, carbs: 210, fat: 68 };
          myNetDiaryData.totals = { calories: 1400, protein: 125, carbs: 110, fat: 38 };
        `);
        app40.ctx.renderTodayTrainingRecommendations();
        const preTomHtml = app40.document.getElementById('todayCoachTomorrowSlot').innerHTML;
        assert(preTomHtml.includes('id="tomorrowForecastCard"') && preTomHtml.includes('Tentative (Pre-Workout)'), 'Coach subview must render pre-workout Tomorrow Forecast with Tentative pill');
        const closeoutSlotHtml = app40.document.getElementById('todayCoachCloseoutSlot').innerHTML;
        assert(closeoutSlotHtml.includes('/ 225g') && closeoutSlotHtml.includes('/ 68g'), `Closeout must use canonical protein/fat targets (225g/68g): ${closeoutSlotHtml}`);
        const vitalsRecHtml = app40.document.getElementById('todayVitalsRecoverySlot').innerHTML;
        assert(vitalsRecHtml.includes('Muscle Recovery Map') && !vitalsRecHtml.includes('Tailor Equipment') && !vitalsRecHtml.includes('Mark Complete'), 'Vitals 72h recovery must be read-only without misplaced workout action buttons');
        const actionStripHtml = app40.document.getElementById('todayActionCloseoutPreviewSlot').innerHTML;
        assert(actionStripHtml.includes('Tomorrow:') && actionStripHtml.includes("switchTodayView('coach')"), 'Action must render 2-line closeout & tomorrow preview strip');

        // Minimised Completed Workout (strictly non-interactive <summary>, steps outside <details>)
        app40.ctx.toggleWorkoutCompleteManual(true, 'workout');
        const completedActionHtml = app40.document.getElementById('todayTrainingDynamicSlot').innerHTML;
        assert(completedActionHtml.includes('data-details-key="today_completed_workout"'), 'Completed workout must render collapsed <details>');
        const summaryMatch = completedActionHtml.match(/<summary[\s\S]*?<\/summary>/i);
        assert(summaryMatch && !/<button|<a\s|onclick=/i.test(summaryMatch[0]), 'Completed workout <summary> must contain zero interactive controls');
        const detailsEndIdx = completedActionHtml.indexOf('</details>');
        const stepsIdx = completedActionHtml.indexOf('Daily Total Steps');
        assert(detailsEndIdx > 0 && stepsIdx > detailsEndIdx, 'Daily Steps bar must render outside collapsed completed workout <details>');

        // Rest-Day Label Fix
        app40.ctx.toggleWorkoutCompleteManual(true, 'rest');
        const restActionHtml = app40.document.getElementById('todayTrainingDynamicSlot').innerHTML;
        assert(restActionHtml.includes('Rest / Recovery Day Logged'), `Rest day must display Rest / Recovery Day Logged: ${restActionHtml.slice(0, 300)}`);
        assert.strictEqual(restActionHtml.includes('Option A: Heavy Barbell Strength'), false, 'Rest day must NOT display Option A barbell title');
        assert.strictEqual(restActionHtml.includes('320 kcal'), false, 'Rest day must NOT display fabricated 320 kcal');
        assert.strictEqual(restActionHtml.includes('View Logged Sessions'), false, 'Rest day must omit View Logged Sessions button');
      } finally {
        app40.localStorage.clear();
        app40.cleanupTimers();
      }
      console.log('PASS [56] v6.40 Red Overtime Timer (+MM:SS), Today Action/Coach/Vitals Sub-Tabs, Minimised Completed Workout & Boot Cleanup');
    }

    // [57] v6.42 Custom Barbell Overhead Press Repair & Weighted Progression Fix
    {
      const app42 = createAppHarness();
      try {
        // 1. Corrupted custom exercise & prescription auto-repair
        app42.localStorage.setItem('pulse_custom_exercises', JSON.stringify([
          {
            id: 'custom_ohp_test',
            name: 'Barbell Overhead Press',
            family: 'horizontal_push',
            targetWeight: 'Body',
            targetReps: 8,
            rest: '60s',
            requiredGear: []
          }
        ]));
        app42.localStorage.setItem('pulse_strength_prescriptions', JSON.stringify({
          custom_ohp_test: {
            weight: 'Body',
            reps: 9,
            status: 'progressed',
            last_logged_weight: 40,
            last_logged_reps: 8
          }
        }));
        app42.ctx.window._pulseCustomExRepairSynced = false;

        const customs = app42.ctx.getCustomExercises();
        assert.strictEqual(customs.length, 1);
        assert.strictEqual(customs[0].family, 'vertical_push', 'Overhead Press must normalize to vertical_push');
        assert(customs[0].requiredGear.includes('barbell'), 'Barbell Overhead Press must include barbell requiredGear for plate calculator');
        assert.strictEqual(customs[0].rest, '90s', 'Barbell Overhead Press default rest must upgrade from 60s to 90s');
        assert.strictEqual(customs[0].targetWeight, 40, 'targetWeight must recover from last_logged_weight=40');

        const repairedRx = app42.ctx.getPrescribedLoad('custom_ohp_test', customs[0]);
        assert.strictEqual(repairedRx.weight, 42.5, `Expected progressed prescription 42.5kg, got ${repairedRx.weight}`);
        assert.strictEqual(repairedRx.reps, 8, `Expected repaired reps 8 (not 9), got ${repairedRx.reps}`);

        // 2. _parseNumericWeightOrBody handles "40kg" and "Body"
        assert.strictEqual(app42.ctx._parseNumericWeightOrBody('40kg'), 40);
        assert.strictEqual(app42.ctx._parseNumericWeightOrBody('42.5 kg'), 42.5);
        assert.strictEqual(app42.ctx._parseNumericWeightOrBody('Body'), 'Body');
        assert.strictEqual(app42.ctx._parseNumericWeightOrBody(''), 'Body');

        // 3. Logging 40 x 8 even if targetWeight starts as 'Body' uses WEIGHTED progression (+2.5kg), NOT +1 rep
        app42.eval(`
          activeWorkoutPlan = [{
            id: 'custom_ohp_log_test',
            name: 'Barbell Overhead Press',
            family: 'vertical_push',
            targetWeight: 'Body',
            targetReps: 8,
            setsCount: 3,
            rest: '90s',
            requiredGear: ['barbell']
          }];
          currentExIdx = 0;
          sessionLoggedSets = {};
        `);
        app42.document.getElementById('wIn_0_1').value = '40';
        app42.document.getElementById('rIn_0_1').value = '8';
        const btn = app42.document.createElement('button');
        btn.closest = () => app42.document.createElement('div');
        app42.ctx.logSet(btn, 1, 'custom_ohp_log_test', 'Body', 8);

        const bannerMsg = app42.document.getElementById('autoregMessage').innerText;
        assert(bannerMsg.includes('+2.5kg') && bannerMsg.includes('42.5kg'), `Expected +2.5kg -> 42.5kg message, got: ${bannerMsg}`);
        assert.strictEqual(bannerMsg.includes('+1 rep'), false, `Weighted OHP must NEVER trigger +1 rep message: ${bannerMsg}`);
        const savedRxMap = JSON.parse(app42.localStorage.getItem('pulse_strength_prescriptions'));
        assert.strictEqual(savedRxMap.custom_ohp_log_test.weight, 42.5);
        assert.strictEqual(savedRxMap.custom_ohp_log_test.reps, 8);
      } finally {
        app42.localStorage.clear();
        app42.cleanupTimers();
      }
      console.log('PASS [57] v6.42 Custom Barbell Overhead Press Repair & Weighted Progression Fix');
    }

    // [58] v6.43 Equipment-Aware Tomorrow Forecast, Archetype Filtering & Custom Gear Sync
    {
      const app43 = createAppHarness();
      try {
        app43.localStorage.clear();
        const nowIso = new Date().toISOString();
        app43.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
        app43.eval(`
          athleteInjuries = normalizeAthleteInjuries({});
          window._userManualArchetype = false;
          currentPreset = 'custom';
          gearConfig = {
            barbell: { active: true },
            bench: { active: true },
            pullupbar: { active: false },
            landmine: { active: false },
            dipbar: { active: false },
            db: { active: false, weight: '2×22.5kg' },
            kb: { active: false, weight: '20kg' },
            slamball: { active: false, weight: '10kg' },
            sandbag: { active: false, weight: '15kg' },
            ropes: { active: false },
            speedrope: { active: false },
            lowceiling: { active: true }
          };
          recentActivitiesData = [
            { id: 'g_walk_skip', name: 'Cardio', subTitle: 'Elmbridge Walking + Jump Rope', calories: 297, durationMin: 35, rawDate: ${JSON.stringify(nowIso)}, isToday: true, source: 'garmin_oauth' }
          ];
          window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
          window.BAKED_LIVE_STATE.session_history = [];
          window.BAKED_LIVE_STATE.garmin = { sleep_score: 85, training_readiness: 85, body_battery: 80, resting_hr: 50, steps: 6000 };
          window.tomorrowSleepScenario = 'good';
        `);

        // 1. Good sleep + lower fatigued -> Option A Upper-Body Barbell, zero KB/DB/Slam Ball/Speed Rope
        const completedLower = { title: 'Elmbridge Walking + Jump Rope', calories: 297, sessionCount: 1, isLightOrNonStrength: true, isStrength: false };
        const recGood43 = app43.ctx.generateTomorrowRecommendation(completedLower, 'good');
        assert.strictEqual(recGood43.presetKey, 'option_a', `Expected option_a for barbell+bench custom gear, got ${recGood43.presetKey}`);
        assert.strictEqual(recGood43.equipment, 'Barbell, Squat Rack & Flat Bench', `Unexpected equipment label: ${recGood43.equipment}`);
        const goodBlob = `${recGood43.title} ${recGood43.subtitle} ${recGood43.equipment} ${recGood43.blueprint.map(b => b.name).join(' | ')}`;
        assert.strictEqual(/kettlebell|dumbbell|slam ball|speed rope/i.test(goodBlob), false, `Good forecast leaked unchecked gear: ${goodBlob}`);

        // 2. Moderate sleep under same barbell+bench custom gear -> Barbell (NOT option_kb / KB / DB)
        const recMod43 = app43.ctx.generateTomorrowRecommendation(completedLower, 'moderate');
        assert.strictEqual(recMod43.presetKey, 'option_a', `Expected option_a on moderate sleep for barbell+bench custom gear, got ${recMod43.presetKey}`);
        const modBlob = `${recMod43.title} ${recMod43.subtitle} ${recMod43.equipment} ${recMod43.blueprint.map(b => b.name).join(' | ')}`;
        assert.strictEqual(/kettlebell|dumbbell|slam ball|speed rope/i.test(modBlob), false, `Moderate forecast leaked unchecked gear: ${modBlob}`);

        // 3. loadDailyArchetype('option_a') and ('option_b') must exclude unchecked gear
        app43.ctx.loadDailyArchetype('option_a');
        const planA = app43.eval('activeWorkoutPlan');
        const idsA = planA.map(e => e.id);
        assert.strictEqual(idsA.includes('pull_ups'), false, `option_a must exclude pull_ups when pullupbar unchecked: ${idsA.join(',')}`);
        assert.strictEqual(idsA.includes('landmine_press'), false, `option_a must exclude landmine_press when landmine unchecked: ${idsA.join(',')}`);
        assert.strictEqual(idsA.some(id => /^(kb_|db_)/.test(id)), false, `option_a must exclude KB/DB: ${idsA.join(',')}`);

        app43.ctx.loadDailyArchetype('option_b');
        const planB = app43.eval('activeWorkoutPlan');
        const idsB = planB.map(e => e.id);
        for (const forbidden of ['speed_rope_intervals', 'kb_swings', 'db_press', 'for_time_kb_chipper', 'emom_hybrid_10', 'amrap_hybrid_10']) {
          assert.strictEqual(idsB.includes(forbidden), false, `option_b must exclude ${forbidden} when unchecked: ${idsB.join(',')}`);
        }

        // 4. toggleGear() & closeEquipmentModal() clear stale pulse_tomorrow_gear and refresh forecast
        assert.strictEqual(app43.localStorage.getItem('pulse_tomorrow_gear'), 'kb_heavy');
        app43.ctx.toggleGear('dipbar');
        assert.strictEqual(app43.localStorage.getItem('pulse_tomorrow_gear'), 'gym', 'toggleGear must clear stale kb_heavy when barbell active and kb inactive');
        app43.ctx.closeEquipmentModal();
        const forecastHtml = app43.document.getElementById('tomorrowForecastSlot') ? app43.document.getElementById('tomorrowForecastSlot').innerHTML : '';
        assert.strictEqual(/Kettlebells \(24/i.test(forecastHtml), false, 'Closed modal refresh must not render stale KB forecast');
      } finally {
        app43.localStorage.clear();
        app43.cleanupTimers();
      }
      console.log('PASS [58] v6.43 Equipment-Aware Tomorrow Forecast, Archetype Filtering & Custom Gear Sync');
    }

    // [59] v6.44 Commando 4-Move Kettlebell Protocol
    {
      const app44 = createAppHarness();
      try {
        app44.localStorage.clear();
        const progCode = fs.readFileSync(path.join(ROOT_DIR, 'js', 'workout-programs.js'), 'utf8');
        const hexRx = /#[0-9a-fA-F]{3,8}\b/;
        assert.strictEqual(hexRx.test(progCode), false, 'js/workout-programs.js must contain 0 hardcoded hex colors');
        const cssBanner = '/* ==================== WORKOUT PROGRAMS (ZERO HARDCODED HEX) ==================== */';
        const cssIdx = stylesCss.indexOf(cssBanner);
        assert(cssIdx > 0, 'Expected Workout Programs CSS section in styles.css');
        assert.strictEqual(hexRx.test(stylesCss.slice(cssIdx)), false, 'Workout Programs CSS must contain 0 hardcoded hex colors');

        // 1. Seed schema integrity & guardrail banner
        const prog = app44.ctx.COMMANDO_4_MOVE_KB_PROGRAM;
        assert.strictEqual(prog.id, 'commando-4-move-kb-protocol');
        assert.strictEqual(prog.duration_weeks, 8);
        assert.strictEqual(prog.default_weight_kg, 20);
        assert.deepStrictEqual(Array.from(prog.recommended_weight_range_kg), [16, 24]);
        assert.strictEqual(prog.progression_plan.length, 5);
        assert.strictEqual(prog.weekly_schedule.filter((s) => s.type !== 'rest').length, 4);
        assert.strictEqual(prog.weekly_schedule.filter((s) => s.type === 'rest').length, 3);

        app44.ctx.switchTrainView('programs');
        assert.strictEqual(app44.document.getElementById('btnTrainPrograms').classList.contains('active'), true);
        const programsHtml = app44.document.getElementById('trainViewPrograms').innerHTML;
        assert(programsHtml.includes('Spread the 4 sessions across the week with 3 rest days.'), 'Guardrail banner must render overuse_warning verbatim');
        assert(programsHtml.includes('Week 1 • Baseline'), 'Default phase badge must show Week 1 • Baseline');

        // 2. Volume-matched Strength A vs Strength B parity (Week 1–2)
        const parityW1 = app44.ctx.computeCommandoVolumeMatch();
        assert.strictEqual(parityW1.volumeMatched, true, `Week 1 Strength A/B must be volume-matched: ${JSON.stringify(parityW1)}`);
        assert.strictEqual(parityW1.sameWeight, true);
        assert.strictEqual(parityW1.strengthATotal, 108, 'Strength A Week 1 total reps = 24+24+24+36 = 108');
        assert.strictEqual(parityW1.strengthBTotal, 108, 'Strength B Week 1 total reps = 24+24+24+36 = 108');
        assert(parityW1.rows.every((r) => r.bSets === r.aSets + 1 && r.bReps < r.aReps && r.aTotal === r.bTotal));

        // 3. Progression rules: Week 3–4 (+1 rep A/B, +2 EMOM rounds), Week 8 Deload (-1 set)
        app44.ctx.setCommandoProgramWeek(3);
        const condW3 = app44.ctx.resolveCommandoSessionPlan('conditioning');
        assert.strictEqual(condW3[0].id, 'kb_swings');
        assert.strictEqual(condW3[0].format, 'emom');
        assert.strictEqual(condW3[0].rounds, 12, 'Week 3–4 EMOM must add +2 rounds (10 -> 12)');
        const saW3 = app44.ctx.resolveCommandoSessionPlan('strength_a');
        assert.strictEqual(saW3[0].targetReps, 9, 'Week 3–4 Strength A must add +1 rep (8 -> 9)');
        const sbW3 = app44.ctx.resolveCommandoSessionPlan('strength_b');
        assert.strictEqual(sbW3[0].targetReps, 7, 'Week 3–4 Strength B must add +1 rep (6 -> 7)');

        app44.ctx.setCommandoProgramWeek(8);
        const saW8 = app44.ctx.resolveCommandoSessionPlan('strength_a');
        assert.strictEqual(saW8[0].setsCount, 2, 'Week 8 Deload must drop 1 set (3 -> 2)');
        const coreW8 = app44.ctx.resolveCommandoSessionPlan('core_mobility');
        assert.strictEqual(coreW8[3].setsCount, 1, 'Week 8 Deload must drop 1 set on mobility (2 -> 1)');

        // 4. Editable weight, overrides, syncStrengthBVolumeFromA & reset defaults
        app44.ctx.setCommandoProgramWeek(1);
        app44.ctx.setCommandoProgramWeight(24);
        assert.strictEqual(app44.ctx.getCommandoProgramState().user_weight_kg, 24);
        app44.ctx.updateCommandoBlockField('strength_a', 0, 'sets', 3);
        app44.ctx.updateCommandoBlockField('strength_a', 0, 'reps', 12);
        app44.ctx.updateCommandoBlockField('strength_a', 0, 'weight_kg', 16);
        assert.strictEqual(app44.ctx.computeCommandoVolumeMatch().volumeMatched, false);
        app44.ctx.syncStrengthBVolumeFromA();
        const syncedParity = app44.ctx.computeCommandoVolumeMatch();
        assert.strictEqual(syncedParity.volumeMatched, true, `Expected synced parity after syncStrengthBVolumeFromA: ${JSON.stringify(syncedParity)}`);
        const sbSynced = syncedParity.rows.find((r) => r.exercise_id === 'kb_spiral_clean_press');
        assert.strictEqual(sbSynced.bSets, 4);
        assert.strictEqual(sbSynced.bReps, 9);
        assert.strictEqual(sbSynced.bWeightKg, 16);

        app44.ctx.resetCommandoProgramDefaults();
        const resetSt = app44.ctx.getCommandoProgramState();
        assert.strictEqual(resetSt.active_week, 1);
        assert.strictEqual(resetSt.user_weight_kg, 20);
        assert.strictEqual(Object.keys(resetSt.block_overrides).length, 0);

        // 5. Launch Conditioning EMOM & Saturday rep-based strength overrides
        app44.ctx.launchCommandoSession('conditioning');
        const condFmt = app44.ctx.getExerciseFormatConfig(app44.eval('activeWorkoutPlan[0]'));
        assert.strictEqual(condFmt.format, 'emom');
        assert.strictEqual(condFmt.rounds, 10);
        assert.strictEqual(condFmt.workSec, 60);

        app44.ctx.launchCommandoSession('core_mobility');
        const satPlan = app44.eval('activeWorkoutPlan');
        const deadBugFmt = app44.ctx.getExerciseFormatConfig(satPlan[1]);
        const wgsFmt = app44.ctx.getExerciseFormatConfig(satPlan[3]);
        assert.strictEqual(satPlan[1].id, 'deadbug_hold');
        assert.strictEqual(deadBugFmt.isTimed, false, 'Commando Saturday deadbug_hold must render editable rep sets (not hold timer)');
        assert.strictEqual(satPlan[3].id, 'mob_worlds_greatest_stretch');
        assert.strictEqual(wgsFmt.isTimed, false, 'mob_worlds_greatest_stretch must render editable rep sets (not steady stretch timer)');
      } finally {
        app44.localStorage.clear();
        app44.cleanupTimers();
      }
      console.log('PASS [59] v6.44 Commando 4-Move Kettlebell Protocol');
    }

    // [60] v6.45 Holiday / Pause Tracking Mode
    {
      const app45 = createAppHarness();
      try {
        app45.localStorage.clear();
        const hexRx = /#[0-9a-fA-F]{3,8}\b/;
        const holBanner = '/* ==================== HOLIDAY / PAUSE TRACKING MODE (ZERO HARDCODED HEX) ==================== */';
        const holIdx = stylesCss.indexOf(holBanner);
        assert(holIdx > 0, 'Expected Holiday Mode CSS section in styles.css');
        assert.strictEqual(hexRx.test(stylesCss.slice(holIdx)), false, 'Holiday Mode CSS must contain 0 hardcoded hex colors');

        // Seed an active -250 plateau cut and 14d flat weigh-ins so we can verify suppression
        const nowSec = Math.floor(Date.now() / 1000);
        app45.eval(`
          window.PULSE_RENPHO_HISTORY = [
            { timestamp: ${nowSec - 12 * 86400}, weight_kg: 97.0, body_fat_pct: 17.0 },
            { timestamp: ${nowSec - 8 * 86400}, weight_kg: 97.0, body_fat_pct: 17.0 },
            { timestamp: ${nowSec - 4 * 86400}, weight_kg: 97.0, body_fat_pct: 17.0 },
            { timestamp: ${nowSec - 1 * 86400}, weight_kg: 97.0, body_fat_pct: 17.0 }
          ];
          window.PULSE_ANALYTICS_SUMMARY = {};
        `);
        app45.ctx.setPlateauKcalTrim({ active: true, trim_kcal: 250, effective_from: '' }, { fromBoot: true });
        assert.strictEqual(app45.ctx.getPlateauKcalTrimState().applied_today, true);

        // Activate Holiday Mode for 4 days
        const hol = app45.ctx.activateHolidayMode(4, 'Christmas Break');
        assert.strictEqual(hol.active_today, true);
        assert.strictEqual(hol.scale_shield_active, true);
        assert.strictEqual(hol.days_remaining, 4);
        assert.strictEqual(JSON.parse(app45.localStorage.getItem('pulse_holiday_mode')).label, 'Christmas Break');

        // Pauses -250 kcal cut, hides plateau trim banner, shows Fuel banner & calm coach copy, suppresses isPlateaued
        assert.strictEqual(app45.ctx.getPlateauKcalTrimState().applied_today, false, 'Holiday Mode must pause active -250 cut');
        assert.strictEqual(app45.document.getElementById('fuelPlateauTrimBanner').style.display, 'none');
        assert(app45.document.getElementById('fuelPlanHolidayModeCard').innerHTML.includes('Christmas Break'));
        assert(app45.document.getElementById('fuelTodayFlexBanner').innerHTML.includes('Tracking Paused'));

        app45.ctx.updateMndCoachAdvice(2000, 180, 200, 60, 2092);
        const adviceHtml = app45.document.getElementById('mndCoachAdvice').innerHTML;
        assert(adviceHtml.includes('no need to log food today'), `Expected calm holiday coach copy, got: ${adviceHtml}`);

        const verdictHol = app45.ctx.computeTodayWorkoutVerdict();
        assert.strictEqual(verdictHol.isPlateaued, false, 'Holiday Mode Scale Shield must suppress isPlateaued');
        assert.strictEqual(verdictHol.plateauSuppressedBySpike, true);

        // Resume tracking keeping 48h post-holiday Scale Shield
        const afterResume = app45.ctx.endHolidayMode(true);
        assert.strictEqual(afterResume.active_today, false);
        assert.strictEqual(afterResume.post_holiday_shield, true);
        assert.strictEqual(afterResume.scale_shield_active, true);
        assert.strictEqual(app45.ctx.computeTodayWorkoutVerdict().isPlateaued, false, '48h post-holiday shield must still suppress isPlateaued');
        assert(app45.document.getElementById('fuelTodayFlexBanner').innerHTML.includes('48h Post-Holiday Scale Shield'));

        // Clear shield completely
        const cleared = app45.ctx.endHolidayMode(false);
        assert.strictEqual(cleared.active, false);
        assert.strictEqual(cleared.scale_shield_active, false);
      } finally {
        app45.localStorage.clear();
        app45.cleanupTimers();
      }
      console.log('PASS [60] v6.45 Holiday / Pause Tracking Mode');
    }

    // [61] v6.49 In-App Performance Coach Chat (Phase 1 + Phase 2 Action Cards)
    {
      const app49 = createAppHarness();
      try {
        const origAuthFetch = app49.ctx.authFetch;
        const calls = [];
        const sampleMsg = {
          id: 'cmsg_a_test1',
          created_at: '2026-12-31T09:30:00+00:00',
          role: 'assistant',
          content: '**Solid workout.** <script>alert(1)</script> Tap **Apply** to protect your elbow.',
          has_image: false,
          engine: 'ai',
          proposed_actions: [
            {
              id: 'act_elbow1',
              action_type: 'set_injuries',
              title: 'Enable Elbows Guardrail',
              summary: 'Turns on elbows injury protection.',
              payload: { elbows: true }
            }
          ],
          applied_actions: {}
        };

        app49.ctx.authFetch = async (url, opts) => {
          calls.push({ url, opts });
          if (url.startsWith('/api/coach/chat/history')) {
            return { ok: true, json: async () => ({ success: true, ai_configured: true, model_id: 'gemini-3.8-flash', messages: [sampleMsg] }) };
          }
          if (url === '/api/coach/chat/apply-action') {
            const updatedMsg = {
              ...sampleMsg,
              applied_actions: { act_elbow1: { applied_at: '2026-12-31T09:31:00+00:00', summary: 'Updated injuries: elbows=ON' } }
            };
            return {
              ok: true,
              json: async () => ({
                success: true,
                already_applied: false,
                action_id: 'act_elbow1',
                summary: 'Updated injuries: elbows=ON',
                message: updatedMsg,
                state: { ...app49.ctx.BAKED_LIVE_STATE, injuries: { lumbar: false, shoulders: false, knees: false, elbows: true, wrists: false, ankles: false, notes: '' } }
              })
            };
          }
          return origAuthFetch ? origAuthFetch(url, opts) : { ok: true, json: async () => ({}) };
        };

        assert.strictEqual(typeof app49.ctx.initCoachChatUi, 'function');
        app49.ctx.initCoachChatUi();
        await new Promise((r) => setTimeout(r, 20));

        const threadHtml = app49.document.getElementById('coachChatMessages').innerHTML;
        assert(threadHtml.includes('<strong>Solid workout.</strong>'), 'Expected bold formatting');
        assert(!threadHtml.includes('<script>'), 'Must escape raw script tags for XSS safety');
        assert(threadHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'Escaped script text must remain safe');
        assert(threadHtml.includes('Enable Elbows Guardrail'), 'Action card title must render');
        assert(threadHtml.includes('Apply'), 'Apply button must render');

        const appliedRes = await app49.ctx.applyCoachChatAction('cmsg_a_test1', 'act_elbow1');
        assert(appliedRes && appliedRes.success === true);
        const afterHtml = app49.document.getElementById('coachChatMessages').innerHTML;
        assert(afterHtml.includes('✓ Applied'), 'Action card must flip to Applied badge');
        assert.strictEqual(app49.ctx.BAKED_LIVE_STATE.injuries.elbows, true, 'Live state must reflect applied injury guardrail');
        assert(calls.some((c) => c.url === '/api/coach/chat/apply-action'), 'apply-action endpoint must be called');
      } finally {
        app49.localStorage.clear();
        app49.cleanupTimers();
      }
      console.log('PASS [61] v6.49 In-App Performance Coach Chat (Phase 1 + Phase 2)');
    }

    // [62] v6.50 Evening Resilience Push Reminder & In-App Banner
    {
      const app50 = createAppHarness();
      try {
        // 1. Zero hardcoded hex in new CSS section
        const hexRx = /#[0-9a-fA-F]{3,8}\b/;
        const remBanner = '/* ==================== EVENING RESILIENCE REMINDER (ZERO HARDCODED HEX) ==================== */';
        const remIdx = stylesCss.indexOf(remBanner);
        assert(remIdx > 0, 'Expected Evening Resilience Reminder CSS section in css/styles.css');
        assert.strictEqual(hexRx.test(stylesCss.slice(remIdx)), false, 'Evening Resilience Reminder CSS must contain 0 hardcoded hex colors');

        // 2. Service Worker push & notificationclick listeners
        const swListeners = {};
        let shownNotif = null;
        let postedMsg = null;
        let focused = false;
        const swCtx = vm.createContext({
          URL,
          Promise,
          caches: { open: async () => ({ put: async () => {}, addAll: async () => {} }), keys: async () => [], match: async () => null },
          self: {
            location: { origin: 'https://pulse.local' },
            skipWaiting: () => {},
            addEventListener: (name, fn) => { (swListeners[name] = swListeners[name] || []).push(fn); },
            registration: { showNotification: async (title, opts) => { shownNotif = { title, opts }; } },
            clients: {
              claim: async () => {},
              matchAll: async () => [{
                url: 'https://pulse.local/?tab=fuel',
                postMessage: (m) => { postedMsg = m; },
                focus: async () => { focused = true; }
              }],
              openWindow: async () => {}
            }
          }
        });
        vm.runInContext(swJsCode, swCtx);
        assert(swListeners.push && swListeners.push.length === 1, 'SW must register push listener');
        assert(swListeners.notificationclick && swListeners.notificationclick.length === 1, 'SW must register notificationclick listener');

        let waitP = null;
        swListeners.push[0]({
          data: {
            json: () => ({
              title: 'PULSE • Evening Resilience Check-In',
              body: 'Log 6 metrics',
              url: '/?tab=today&view=action&open=resilience',
              tag: 'pulse-resilience-daily'
            })
          },
          waitUntil: (p) => { waitP = p; }
        });
        await waitP;
        assert.strictEqual(shownNotif.title, 'PULSE • Evening Resilience Check-In');
        assert.strictEqual(shownNotif.opts.data.url, '/?tab=today&view=action&open=resilience');

        let clickP = null;
        swListeners.notificationclick[0]({
          notification: { close: () => {}, data: { url: '/?tab=today&view=action&open=resilience' } },
          waitUntil: (p) => { clickP = p; }
        });
        await clickP;
        assert.strictEqual(focused, true, 'notificationclick must focus existing PULSE window');
        assert.strictEqual(postedMsg.type, 'PULSE_OPEN_RESILIENCE_CHECKIN');

        // 3. Evening banner timing, logged suppression & dismiss logic
        app50.localStorage.clear();
        app50.ctx._setPushReminderTestState({
          reminderConfig: { enabled: true, time_uk: '20:30', skip_if_logged: true },
          isSubscribed: false,
          subscriptionCount: 0,
          serverTodayLogged: false
        });
        app50.ctx.isTodayResilienceLogged = () => false;

        // Before 20:30 UK (GMT)
        assert.strictEqual(app50.ctx.shouldShowEveningResilienceBanner(new Date('2027-01-01T19:59:00Z')), false);
        app50.ctx.renderResilienceReminderBanner(new Date('2027-01-01T19:59:00Z'));
        assert.strictEqual(app50.document.getElementById('resilienceEveningReminderBanner').style.display, 'none');

        // At 20:35 UK (GMT) unlogged -> show banner
        assert.strictEqual(app50.ctx.shouldShowEveningResilienceBanner(new Date('2027-01-01T20:35:00Z')), true);
        app50.ctx.renderResilienceReminderBanner(new Date('2027-01-01T20:35:00Z'));
        const bannerEl = app50.document.getElementById('resilienceEveningReminderBanner');
        assert.strictEqual(bannerEl.style.display, 'block');
        assert(bannerEl.innerHTML.includes('Evening Check-In Due (20:30 UK)'));
        assert(bannerEl.innerHTML.includes('Log Now →'));

        // Logged -> hide immediately
        app50.ctx.isTodayResilienceLogged = () => true;
        assert.strictEqual(app50.ctx.shouldShowEveningResilienceBanner(new Date('2027-01-01T20:35:00Z')), false);
        app50.ctx.isTodayResilienceLogged = () => false;

        // Dismiss for tonight -> hide for rest of date
        app50.ctx.dismissResilienceReminderBanner(new Date('2027-01-01T20:35:00Z'));
        assert.strictEqual(app50.ctx.shouldShowEveningResilienceBanner(new Date('2027-01-01T21:10:00Z')), false);

        // 4. Settings card renders cleanly
        app50.ctx.renderSettingsReminderCard();
        const settingsSlot = app50.document.getElementById('settingsResilienceReminderSlot');
        assert(settingsSlot.innerHTML.includes('Evening Check-In Push (20:30 UK)'));

        // 5. focusResilienceCheckinCard highlights the card
        app50.ctx.focusResilienceCheckinCard();
        const slotEl = app50.document.getElementById('resilienceCheckinSlot');
        const cardEl = (typeof slotEl.querySelector === 'function' && slotEl.querySelector('.resilience-card')) || slotEl;
        assert(cardEl.classList.contains('resilience-card-highlight') || slotEl.classList.contains('resilience-card-highlight'), 'focusResilienceCheckinCard must highlight resilience card');
      } finally {
        app50.localStorage.clear();
        app50.cleanupTimers();
      }
      console.log('PASS [62] v6.50 Evening Resilience Push Reminder & In-App Banner');
    }

    // [63] v6.52 Tomorrow Forecast Preview Parity & KB Heavy Grinds Upper Push/Pull
    {
      const app52 = createAppHarness();
      try {
        app52.localStorage.clear();
        app52.localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
        app52.localStorage.setItem('pulse_kb_submode', 'flow_2h');
        app52.localStorage.setItem('pulse_today_time', '35m');
        app52.eval(`
          athleteInjuries = {};
          gearConfig.kb.active = true;
          gearConfig.kb.weight_kg = 20;
          window.BAKED_LIVE_STATE.garmin.training_readiness = 52;
          window.BAKED_LIVE_STATE.garmin.body_battery = 48;
          window.BAKED_LIVE_STATE.garmin.hrv_status = 'LOW';
          window.BAKED_LIVE_STATE.garmin.sleep_score = 62;
          window.BAKED_LIVE_STATE.session_history = [];
          recentActivitiesData = [];
          window.tomorrowSleepScenario = 'good';
          window._todayVerdictOrig = computeTodayWorkoutVerdict;
          computeTodayWorkoutVerdict = () => ({ mode: 'liss_cardio', archetypeKey: 'option_c' });
        `);

        const rec52 = app52.ctx.generateTomorrowRecommendation(null);
        assert.strictEqual(rec52.presetKey, 'option_kb');
        assert(rec52.title.includes('Upper Push/Pull Priority'), `Expected Upper Push/Pull Priority, got ${rec52.title}`);

        app52.ctx.previewTomorrowRecommendation(rec52);
        assert.strictEqual(app52.ctx.getKbSubMode(), 'grinds', 'Preview must switch KB sub-mode to grinds');
        const previewIds = app52.eval('activeWorkoutPlan.map((e) => e.id)');
        assert.deepStrictEqual(
          Array.from(previewIds),
          ['kb_clean_and_strict_press', 'pushups_renegade', 'kb_gorilla_row', 'kb_heavy_rdl', 'kb_suitcase_carry'],
          `Preview must load exact 5 Tomorrow Blueprint drills (no floor press), got ${JSON.stringify(previewIds)}`
        );

        // Direct Heavy Grinds load during liss_cardio must still include upper push/pull & exclude zone2_flush / floor press
        app52.ctx.setKbSubMode('grinds');
        app52.ctx.loadDailyArchetype('option_kb');
        const directIds = app52.eval('activeWorkoutPlan.map((e) => e.id)');
        assert(directIds.includes('half_kneeling_kb_press') && directIds.includes('kb_gorilla_row'), `Direct KB grinds during liss_cardio must include upper push/pull, got ${JSON.stringify(directIds)}`);
        assert(!directIds.includes('zone2_flush'), `Direct KB grinds must not include zone2_flush, got ${JSON.stringify(directIds)}`);

        // Verify zero floor press across all modes for option_a & option_kb (including barbell without bench)
        const modesToCheck = ['full_body_strength', 'upper_push_pull', 'lower_hinge', 'liss_cardio', 'active_conditioning'];
        for (const arch of ['option_a', 'option_kb']) {
          for (const m of modesToCheck) {
            app52.ctx.loadDailyArchetype(arch, { modeOverride: m, kbSubModeOverride: 'grinds' });
            const ids = Array.from(app52.eval('activeWorkoutPlan.map((e) => e.id)'));
            assert(!ids.includes('barbell_floor_press') && !ids.includes('kb_goblet_floor_press'), `${arch}/${m} must not contain floor press: ${JSON.stringify(ids)}`);
          }
        }
        // Barbell without bench must swap to landmine/overhead, NOT barbell_floor_press
        app52.eval('gearConfig.barbell.active = true; gearConfig.bench.active = false;');
        app52.ctx.loadDailyArchetype('option_a', { modeOverride: 'upper_push_pull' });
        const noBenchIds = Array.from(app52.eval('activeWorkoutPlan.map((e) => e.id)'));
        assert(!noBenchIds.includes('barbell_floor_press') && !noBenchIds.includes('kb_goblet_floor_press'), `No-bench option_a must not select floor press: ${JSON.stringify(noBenchIds)}`);

        // kb_flow_2h_tactical_upper must have zero "Floor Press" steps
        const tacUpper = app52.eval("getAllExercises().find((e) => e.id === 'kb_flow_2h_tactical_upper')");
        assert(tacUpper && !/floor press/i.test(JSON.stringify(tacUpper.flowSteps || [])), 'kb_flow_2h_tactical_upper must not contain Floor Press');
      } finally {
        app52.localStorage.clear();
        app52.cleanupTimers();
      }
      console.log('PASS [63] v6.52 Tomorrow Forecast Preview Parity & KB Heavy Grinds Upper Push/Pull');
    }
  } finally {
    app.cleanupTimers();
  }
}

runAllTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exitCode = 1;
});
