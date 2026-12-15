'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const strategySource = fs.readFileSync(path.join(root, 'strategy-engine.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('manual trade exposes hedge and auto-trade controls', () => {
  assert.match(html, /id="dt-hedge-button"/);
  assert.match(html, /id="dt-auto-button"/);
  assert.match(html, /id="dt-auto-runs"/);
  assert.match(html, /id="dt-auto-take-profit"/);
  assert.match(html, /id="dt-auto-stop-loss"/);
});

test('manual trade handlers use a shared execution path', () => {
  assert.match(app, /els\.dtHedgeButton\)\s+els\.dtHedgeButton\.addEventListener\('click', executeDTraderHedge\)/);
  assert.match(app, /els\.dtAutoButton\)\s+els\.dtAutoButton\.addEventListener\('click', runManualAutoTrade\)/);
  assert.match(app, /async function executeDTraderOrders\(plans, isHedge = false, options = \{\}\)/);
  assert.doesNotMatch(app, /executeDTraderBuyLegacy/);
});

// ---------------------------------------------------------------------------
// Minimal Mock DOM + Realistic Deriv MockWebSocket Harness for Real app.js VM
// ---------------------------------------------------------------------------

function createMockDom() {
  const byId = new Map();
  const listeners = new Map();

  class MockClassList {
    constructor(el) {
      this.el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
    _syncToString() {
      this.el._className = [...this._set].join(' ');
    }
    add(...names) {
      for (const n of names) if (n) this._set.add(n);
      this._syncToString();
    }
    remove(...names) {
      for (const n of names) this._set.delete(n);
      this._syncToString();
    }
    toggle(name, force) {
      if (force === undefined) {
        if (this._set.has(name)) this._set.delete(name);
        else this._set.add(name);
      } else if (force) {
        this._set.add(name);
      } else {
        this._set.delete(name);
      }
      this._syncToString();
      return this._set.has(name);
    }
    contains(name) {
      return this._set.has(name);
    }
  }

  class MockElement {
    constructor(tagName = 'div', id = '') {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.nodeType = 1;
      this._id = id;
      this._className = '';
      this.classList = new MockClassList(this);
      this.dataset = {};
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.hidden = false;
      this.disabled = false;
      this.checked = false;
      this.required = false;
      this.min = '';
      this.max = '';
      this.step = '';
      this.href = '';
      this._value = '';
      this._textContent = '';
      this._innerHTML = '';
      this.style = {};
      this._listeners = new Map();
      if (id) byId.set(id, this);
    }

    get id() { return this._id; }
    set id(val) {
      if (this._id && byId.get(this._id) === this) byId.delete(this._id);
      this._id = String(val || '');
      if (this._id) byId.set(this._id, this);
    }

    get className() { return this._className; }
    set className(val) {
      this._className = String(val || '');
      this.classList._syncFromString(this._className);
    }

    get value() {
      if (this.tagName === 'SELECT' && this._value === '' && this.options.length > 0) {
        const enabled = this.options.find((o) => !o.disabled) || this.options[0];
        return enabled ? enabled.value : '';
      }
      return this._value;
    }
    set value(val) {
      this._value = val === undefined || val === null ? '' : String(val);
    }

    get options() {
      const opts = [];
      const collect = (node) => {
        for (const child of node.children) {
          if (child.tagName === 'OPTION') opts.push(child);
          else if (child.tagName === 'OPTGROUP') collect(child);
        }
      };
      collect(this);
      return opts;
    }

    get textContent() { return this._textContent; }
    set textContent(val) { this._textContent = val === undefined || val === null ? '' : String(val); }

    get innerHTML() { return this._innerHTML; }
    set innerHTML(val) { this._innerHTML = val === undefined || val === null ? '' : String(val); }

    get lastElementChild() {
      for (let i = this.children.length - 1; i >= 0; i -= 1) {
        if (this.children[i] && this.children[i].nodeType === 1) return this.children[i];
      }
      return null;
    }

    get firstElementChild() {
      for (let i = 0; i < this.children.length; i += 1) {
        if (this.children[i] && this.children[i].nodeType === 1) return this.children[i];
      }
      return null;
    }

    setAttribute(name, val) {
      const key = String(name);
      const strVal = String(val);
      this.attributes.set(key, strVal);
      if (key === 'id') this.id = strVal;
      else if (key === 'class') this.className = strVal;
      else if (key.startsWith('data-')) {
        const camel = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = strVal;
      }
    }

    getAttribute(name) {
      const key = String(name);
      if (key === 'id') return this._id || null;
      if (key === 'class') return this._className || null;
      if (key.startsWith('data-')) {
        const camel = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (Object.prototype.hasOwnProperty.call(this.dataset, camel)) return this.dataset[camel];
      }
      return this.attributes.has(key) ? this.attributes.get(key) : null;
    }

    removeAttribute(name) {
      const key = String(name);
      this.attributes.delete(key);
      if (key.startsWith('data-')) {
        const camel = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        delete this.dataset[camel];
      }
    }

    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        if (typeof n === 'string') {
          this.children.push({ nodeType: 3, textContent: n });
        } else {
          n.parentNode = this;
          this.children.push(n);
        }
      }
    }

    prepend(...nodes) {
      const toInsert = [];
      for (const n of nodes) {
        if (!n) continue;
        if (typeof n === 'string') toInsert.push({ nodeType: 3, textContent: n });
        else {
          n.parentNode = this;
          toInsert.push(n);
        }
      }
      this.children.unshift(...toInsert);
    }

    replaceChildren(...nodes) {
      for (const c of this.children) {
        if (c && c.parentNode === this) c.parentNode = null;
      }
      this.children = [];
      this.append(...nodes);
    }

    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }

    focus() {
      document.activeElement = this;
    }

    blur() {
      if (document.activeElement === this) document.activeElement = document.body;
    }

    scrollIntoView() {}

    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }

    removeEventListener(type, fn) {
      const set = this._listeners.get(type);
      if (set) set.delete(fn);
    }

    dispatchEvent(event) {
      const evt = event || { type: '' };
      evt.target = evt.target || this;
      evt.currentTarget = this;
      if (typeof evt.preventDefault !== 'function') evt.preventDefault = () => {};
      if (typeof evt.stopPropagation !== 'function') evt.stopPropagation = () => {};
      const set = this._listeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn.call(this, evt);
      }
      return true;
    }

    click() {
      if (this.disabled) return;
      this.dispatchEvent({ type: 'click', target: this });
    }

    matches(selector) {
      const s = String(selector || '').trim();
      if (!s) return false;
      if (s.startsWith('#')) return this._id === s.slice(1);
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      const attrMatch = s.match(/^\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
      if (attrMatch) {
        const attrVal = this.getAttribute(attrMatch[1]);
        if (attrVal === null) return false;
        return attrMatch[2] === undefined ? true : attrVal === attrMatch[2];
      }
      const tagAttrMatch = s.match(/^([a-zA-Z0-9_-]+)\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
      if (tagAttrMatch) {
        if (this.tagName !== tagAttrMatch[1].toUpperCase()) return false;
        const attrVal = this.getAttribute(tagAttrMatch[2]);
        if (attrVal === null) return false;
        return tagAttrMatch[3] === undefined ? true : attrVal === tagAttrMatch[3];
      }
      return this.tagName === s.toUpperCase();
    }

    querySelectorAll(selector) {
      const results = [];
      const parts = String(selector || '').trim().split(/\s+/);
      const walk = (node, depthParts) => {
        for (const child of node.children) {
          if (!child || child.nodeType !== 1) continue;
          if (depthParts.length === 1) {
            if (child.matches(depthParts[0])) results.push(child);
            walk(child, depthParts);
          } else if (child.matches(depthParts[0])) {
            walk(child, depthParts.slice(1));
          } else {
            walk(child, depthParts);
          }
        }
      };
      walk(this, parts);
      return results;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  class MockOption extends MockElement {
    constructor(text = '', value = '', defaultSelected = false, selected = false) {
      super('option');
      this.textContent = text;
      this.value = value !== undefined && value !== null ? String(value) : String(text);
      this.defaultSelected = Boolean(defaultSelected);
      this.selected = Boolean(selected);
    }
  }

  const body = new MockElement('body');

  const ensureElement = (id, tag = 'div', setup = null) => {
    let el = byId.get(id);
    if (!el) {
      el = new MockElement(tag, id);
      body.append(el);
    }
    if (setup) setup(el);
    return el;
  };

  // Pre-build key sections, nav links, selects, and DTrader ticket DOM from index.html structure
  const nav = new MockElement('nav');
  nav.className = 'side-nav';
  for (const page of ['overview', 'bots', 'manual-trades', 'history']) {
    const a = new MockElement('a');
    a.className = 'nav-link';
    a.setAttribute('href', `#${page}`);
    a.setAttribute('data-page', page);
    nav.append(a);
  }
  body.append(nav);

  for (const page of ['overview', 'bots', 'manual-trades', 'history']) {
    const sec = new MockElement('section', page === 'manual-trades' ? 'manual-trades-section' : (page === 'history' ? 'history-section' : `${page}-section`));
    sec.setAttribute('data-page', page);
    sec.hidden = page !== 'overview';
    body.append(sec);
  }

  const envPill = new MockElement('div');
  envPill.className = 'environment-pill';
  body.append(envPill);

  const buildSelect = (id, options, defaultValue) => {
    const sel = ensureElement(id, 'select');
    sel.replaceChildren(...options.map(([val, label]) => new MockOption(label, val)));
    if (defaultValue !== undefined) sel.value = defaultValue;
    return sel;
  };

  buildSelect('dt-trade-type-select', [
    ['higher_lower', 'Higher/Lower'],
    ['rise_fall', 'Rise/Fall'],
    ['even_odd', 'Even/Odd'],
    ['over_under', 'Over/Under'],
    ['touch_no_touch', 'Touch/No Touch'],
    ['matches_differs', 'Matches/Differs']
  ], 'higher_lower');

  buildSelect('dt-duration-unit', [
    ['t', 'ticks'],
    ['s', 'seconds'],
    ['m', 'minutes']
  ], 't');

  buildSelect('dt-auto-mode', [
    ['single', 'Single'],
    ['hedge', 'Hedge']
  ], 'single');

  buildSelect('trade-mode-select', [
    ['single', 'Single contract'],
    ['hedge', 'Dual-Leg Hedge']
  ], 'single');

  buildSelect('hedge-pair-select', [
    ['rise_fall', 'Rise + Fall'],
    ['rise_fall_equal', 'Rise/Eq + Fall/Eq'],
    ['higher_lower', 'Higher + Lower'],
    ['even_odd', 'Even + Odd'],
    ['over_under', 'Over + Under']
  ], 'rise_fall');

  buildSelect('hedge-cycle-select', [
    ['synchronized', 'Synchronized'],
    ['rolling', 'Rolling'],
    ['gap_lock', 'Gap-Lock']
  ], 'synchronized');

  buildSelect('entry-trigger-select', [['immediate', 'Immediate']], 'immediate');
  buildSelect('stake-strategy-select', [['fixed', 'Fixed stake']], 'fixed');
  buildSelect('duration-unit-select', [['t', 'Ticks']], 't');
  buildSelect('bot-log-format', [['txt', 'txt'], ['csv', 'csv'], ['json', 'json']], 'txt');

  // Risk & Ticket numeric inputs matching index.html defaults
  ensureElement('dt-duration-input', 'input', (el) => { el.value = '5'; el.min = '1'; el.max = '10'; });
  ensureElement('dt-barrier-input', 'input', (el) => { el.value = ''; });
  ensureElement('dt-stake-input', 'input', (el) => { el.value = '2'; });
  ensureElement('dt-auto-runs', 'input', (el) => { el.value = '5'; });
  ensureElement('dt-auto-take-profit', 'input', (el) => { el.value = '10'; });
  ensureElement('dt-auto-stop-loss', 'input', (el) => { el.value = '10'; });
  ensureElement('loss-limit-input', 'input', (el) => { el.value = '10'; });
  ensureElement('take-profit-input', 'input', (el) => { el.value = '0'; });
  ensureElement('trailing-stop-input', 'input', (el) => { el.value = '0'; });
  ensureElement('max-consec-losses-input', 'input', (el) => { el.value = '0'; });
  ensureElement('min-stake-limit-input', 'input', (el) => { el.value = '0'; });
  ensureElement('max-stake-limit-input', 'input', (el) => { el.value = '0'; });
  ensureElement('max-positions-input', 'input', (el) => { el.value = '2'; });
  ensureElement('trade-limit-input', 'input', (el) => { el.value = '10'; });
  ensureElement('stake-input', 'input', (el) => { el.value = '2'; });
  ensureElement('duration-input', 'input', (el) => { el.value = '5'; });
  ensureElement('batch-count-input', 'input', (el) => { el.value = '1'; });

  ensureElement('dt-auto-button', 'button', (el) => {
    const span = new MockElement('span');
    span.textContent = 'Start auto trade';
    el.append(span);
  });

  ensureElement('dt-digit-grid', 'div', (el) => {
    for (let d = 0; d <= 9; d += 1) {
      const btn = new MockElement('button');
      btn.setAttribute('data-dt-digit', String(d));
      btn.textContent = String(d);
      el.append(btn);
    }
  });

  ensureElement('activity-list', 'ul', (el) => {
    const empty = new MockElement('li');
    empty.className = 'activity-empty';
    el.append(empty);
  });

  const document = {
    body,
    activeElement: body,
    title: 'Orbit',
    visibilityState: 'visible',
    createElement(tag) {
      if (String(tag).toLowerCase() === 'option') return new MockOption();
      return new MockElement(tag);
    },
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text ?? '') };
    },
    getElementById(id) {
      return byId.get(String(id)) || ensureElement(String(id), 'div');
    },
    querySelector(selector) {
      const s = String(selector || '').trim();
      if (s.startsWith('#') && !s.includes(' ')) {
        return byId.get(s.slice(1)) || ensureElement(s.slice(1), 'div');
      }
      return body.querySelector(s);
    },
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = listeners.get(type);
      if (set) set.delete(fn);
    }
  };

  return { document, Option: MockOption, byId };
}

function createHarness() {
  const { document, Option } = createMockDom();
  const activeTimeouts = new Set();
  const activeIntervals = new Set();
  const storage = new Map();

  // Pre-seed saved OAuth account so initializeOAuth auto-connects cleanly
  storage.set('orbit_last_account_v1', JSON.stringify({
    accountId: 'VRTC12345',
    type: 'demo',
    savedAt: Date.now()
  }));

  const localStorage = {
    getItem(k) { return storage.has(k) ? storage.get(k) : null; },
    setItem(k, v) { storage.set(k, String(v)); },
    removeItem(k) { storage.delete(k); },
    clear() { storage.clear(); }
  };

  const trackedSetTimeout = (fn, delay = 0, ...args) => {
    const ms = Number(delay) || 0;
    // Preserve long request/socket timeouts (>= 5s).
    // Scale proposal pacing/polling/retries to <= 2ms, and keep the 220ms quote debounce slightly longer (12ms)
    // so post-trade quote refreshes don't race immediate post-buy assertions.
    let effectiveDelay = ms;
    if (ms < 5000) {
      effectiveDelay = ms === 220 ? 12 : Math.min(Math.max(0, ms), 2);
    }
    const id = setTimeout(() => {
      activeTimeouts.delete(id);
      fn(...args);
    }, effectiveDelay);
    activeTimeouts.add(id);
    return id;
  };

  const trackedClearTimeout = (id) => {
    activeTimeouts.delete(id);
    clearTimeout(id);
  };

  const trackedSetInterval = (fn, delay = 1000, ...args) => {
    const id = setInterval(fn, Math.max(50, Number(delay) || 1000), ...args);
    activeIntervals.add(id);
    return id;
  };

  const trackedClearInterval = (id) => {
    activeIntervals.delete(id);
    clearInterval(id);
  };

  // Realistic Mock WebSocket recording every ws.send(...) payload
  const sentMessages = [];
  const tradingSent = [];
  const openSockets = new Set();
  const proposalsById = new Map();
  const contractsById = new Map();
  const activePocSubscriptions = new Map();
  let proposalSeq = 0;
  let proposalAckSeq = 0;
  let buySeq = 0;
  let subSeq = 0;

  const CONTRACTS_FOR_1HZ100V = [
    {
      contract_category: 'higherlower',
      contract_type: 'CALL',
      expiry_type: 'tick',
      barriers: 1,
      barrier: '+0.78',
      barrier_category: 'euro_non_atm',
      min_contract_duration: '5t',
      max_contract_duration: '10t',
      sentiment: 'up'
    },
    {
      contract_category: 'higherlower',
      contract_type: 'PUT',
      expiry_type: 'tick',
      barriers: 1,
      barrier: '+0.78',
      barrier_category: 'euro_non_atm',
      min_contract_duration: '5t',
      max_contract_duration: '10t',
      sentiment: 'down'
    },
    {
      contract_category: 'higherlower',
      contract_type: 'CALL',
      expiry_type: 'intraday',
      barriers: 1,
      barrier: '+0.78',
      barrier_category: 'euro_non_atm',
      min_contract_duration: '15s',
      max_contract_duration: '3600s',
      sentiment: 'up'
    },
    {
      contract_category: 'higherlower',
      contract_type: 'PUT',
      expiry_type: 'intraday',
      barriers: 1,
      barrier: '+0.78',
      barrier_category: 'euro_non_atm',
      min_contract_duration: '15s',
      max_contract_duration: '3600s',
      sentiment: 'down'
    },
    {
      contract_category: 'callput',
      contract_type: 'CALL',
      expiry_type: 'tick',
      barriers: 0,
      min_contract_duration: '1t',
      max_contract_duration: '10t',
      sentiment: 'up'
    },
    {
      contract_category: 'callput',
      contract_type: 'PUT',
      expiry_type: 'tick',
      barriers: 0,
      min_contract_duration: '1t',
      max_contract_duration: '10t',
      sentiment: 'down'
    }
  ];

  const ACTIVE_SYMBOLS = [
    {
      symbol: '1HZ100V',
      display_name: 'Volatility 100 (1s) Index',
      market: 'synthetic_index',
      market_display_name: 'Derived',
      submarket: 'random_index',
      submarket_display_name: 'Continuous Indices',
      exchange_is_open: 1,
      is_trading_suspended: 0
    }
  ];

  class MockWebSocket {
    constructor(url) {
      this.url = String(url || '');
      this.isPublic = this.url.includes('/public');
      this.readyState = MockWebSocket.CONNECTING;
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;
      openSockets.add(this);

      trackedSetTimeout(() => {
        if (this.readyState !== MockWebSocket.CONNECTING) return;
        this.readyState = MockWebSocket.OPEN;
        if (typeof this.onopen === 'function') this.onopen({ type: 'open' });
      }, 1);
    }

    _emit(payload) {
      if (this.readyState !== MockWebSocket.OPEN) return;
      if (typeof this.onmessage === 'function') {
        this.onmessage({ data: JSON.stringify(payload) });
      }
    }

    send(raw) {
      const msg = JSON.parse(raw);
      const record = {
        socketType: this.isPublic ? 'public' : 'trading',
        payload: msg
      };
      sentMessages.push(record);
      if (!this.isPublic) tradingSent.push(record);

      const reqId = msg.req_id;
      trackedSetTimeout(() => {
        if (this.readyState !== MockWebSocket.OPEN) return;

        if (msg.ping) {
          return this._emit({ req_id: reqId, msg_type: 'ping', ping: 'pong' });
        }
        if (msg.forget) {
          activePocSubscriptions.delete(String(msg.forget));
          return this._emit({ req_id: reqId, msg_type: 'forget', forget: 1 });
        }
        if (msg.balance) {
          return this._emit({
            req_id: reqId,
            msg_type: 'balance',
            subscription: { id: 'sub_balance_1' },
            balance: { balance: 10000, currency: 'USD', loginid: 'VRTC12345' }
          });
        }
        if (msg.portfolio) {
          return this._emit({
            req_id: reqId,
            msg_type: 'portfolio',
            portfolio: { contracts: [] }
          });
        }
        if (msg.active_symbols) {
          return this._emit({
            req_id: reqId,
            msg_type: 'active_symbols',
            active_symbols: ACTIVE_SYMBOLS
          });
        }
        if (msg.contracts_for) {
          return this._emit({
            req_id: reqId,
            msg_type: 'contracts_for',
            contracts_for: { available: CONTRACTS_FOR_1HZ100V }
          });
        }
        if (msg.ticks_history) {
          const resp = {
            req_id: reqId,
            msg_type: 'ticks_history',
            pip_size: 2,
            history: {
              times: [1700000000, 1700000001],
              prices: ['1234.50', '1234.56']
            }
          };
          if (msg.subscribe) resp.subscription = { id: `sub_ticks_${++subSeq}` };
          return this._emit(resp);
        }
        if (msg.profit_table) {
          return this._emit({
            req_id: reqId,
            msg_type: 'profit_table',
            profit_table: { transactions: [] }
          });
        }
        if (msg.proposal) {
          const seq = ++proposalSeq;
          const id = `prop_${seq}_${msg.contract_type}_${msg.barrier ?? ''}`;
          const amount = Number(msg.amount);
          const payout = Number((amount * 1.9).toFixed(2));
          proposalsById.set(id, {
            id,
            contract_type: msg.contract_type,
            barrier: msg.barrier ?? '',
            amount,
            payout,
            underlying_symbol: msg.underlying_symbol
          });
          this._emit({
            req_id: reqId,
            msg_type: 'proposal',
            proposal: {
              id,
              ask_price: amount,
              payout
            }
          });
          proposalAckSeq += 1;
          return;
        }
        if (msg.buy !== undefined) {
          const propId = String(msg.buy);
          const prop = proposalsById.get(propId);
          const contractId = 900000 + (++buySeq);
          const buyPrice = Number(msg.price);
          const payout = Number((buyPrice * 1.9).toFixed(2));
          contractsById.set(String(contractId), {
            contract_id: contractId,
            proposal_id: propId,
            contract_type: prop ? prop.contract_type : 'CALL',
            barrier: prop ? prop.barrier : '',
            underlying: prop ? prop.underlying_symbol : '1HZ100V',
            buy_price: buyPrice,
            payout,
            settled: false
          });
          return this._emit({
            req_id: reqId,
            msg_type: 'buy',
            buy: {
              contract_id: contractId,
              buy_price: buyPrice,
              payout,
              longcode: `Mock ${prop ? prop.contract_type : 'CALL'} ${prop ? prop.barrier : ''}`
            }
          });
        }
        if (msg.proposal_open_contract) {
          const c = contractsById.get(String(msg.contract_id)) || {
            contract_id: msg.contract_id,
            contract_type: 'CALL',
            barrier: '+1',
            underlying: '1HZ100V',
            buy_price: 2,
            payout: 3.8,
            settled: false
          };
          const subscriptionId = msg.subscribe ? `sub_poc_${++subSeq}` : undefined;
          if (subscriptionId) activePocSubscriptions.set(subscriptionId, c.contract_id);

          const openPayload = {
            req_id: reqId,
            msg_type: 'proposal_open_contract',
            ...(subscriptionId ? { subscription: { id: subscriptionId } } : {}),
            proposal_open_contract: {
              contract_id: c.contract_id,
              contract_type: c.contract_type,
              underlying: c.underlying,
              buy_price: c.buy_price,
              payout: c.payout,
              barrier: c.barrier,
              entry_tick: 1234.56,
              entry_tick_time: 1700000001,
              current_spot: 1234.60,
              current_spot_time: 1700000002,
              profit: 0,
              is_sold: 0,
              is_expired: 0,
              status: 'open'
            }
          };
          this._emit(openPayload);

          // Settle shortly after so waitForManualContracts completes and positions clear
          if (subscriptionId && !c.settled) {
            trackedSetTimeout(() => {
              if (this.readyState !== MockWebSocket.OPEN) return;
              if (!activePocSubscriptions.has(subscriptionId) || c.settled) return;
              c.settled = true;
              const isWin = c.contract_type === 'CALL';
              const sellPrice = isWin ? c.payout : 0;
              const profit = Number((sellPrice - c.buy_price).toFixed(2));
              this._emit({
                msg_type: 'proposal_open_contract',
                subscription: { id: subscriptionId },
                proposal_open_contract: {
                  contract_id: c.contract_id,
                  contract_type: c.contract_type,
                  underlying: c.underlying,
                  buy_price: c.buy_price,
                  payout: c.payout,
                  barrier: c.barrier,
                  entry_tick: 1234.56,
                  entry_tick_time: 1700000001,
                  exit_tick: isWin ? 1236.00 : 1234.20,
                  exit_tick_time: 1700000010,
                  current_spot: isWin ? 1236.00 : 1234.20,
                  current_spot_time: 1700000010,
                  sell_price: sellPrice,
                  bid_price: sellPrice,
                  profit,
                  is_sold: 1,
                  is_expired: 1,
                  status: isWin ? 'won' : 'lost'
                }
              });
            }, 4);
          }
          return;
        }
      }, 1);
    }

    close(code = 1000, reason = '') {
      if (this.readyState === MockWebSocket.CLOSED) return;
      this.readyState = MockWebSocket.CLOSED;
      openSockets.delete(this);
      if (typeof this.onclose === 'function') this.onclose({ code, reason });
    }
  }
  MockWebSocket.CONNECTING = 0;
  MockWebSocket.OPEN = 1;
  MockWebSocket.CLOSING = 2;
  MockWebSocket.CLOSED = 3;

  const mockFetch = async (url) => {
    const u = String(url || '');
    const jsonResp = (data, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null) },
      async text() { return JSON.stringify(data); },
      async json() { return data; }
    });
    if (u.startsWith('/api/oauth/config')) {
      return jsonResp({ enabled: true, startUrl: '/api/oauth/start' });
    }
    if (u.startsWith('/api/oauth/session')) {
      return jsonResp({ authenticated: true, expiresAt: Date.now() + 3600000 });
    }
    if (u.startsWith('/api/deriv/accounts')) {
      return jsonResp({
        data: {
          accounts: [{ account_id: 'VRTC12345', account_type: 'demo', currency: 'USD' }]
        }
      });
    }
    if (u.startsWith('/api/deriv/otp')) {
      return jsonResp({
        data: { url: 'wss://api.derivws.com/trading/v1/options/ws/mock_otp_123' }
      });
    }
    return jsonResp({ error: `Unhandled mock fetch: ${u}` }, 404);
  };

  const windowObj = {
    location: {
      href: 'https://orbit.example.com/#manual-trades',
      hash: '#manual-trades',
      pathname: '/'
    },
    history: {
      replaceState(_s, _t, nextUrl) {
        if (typeof nextUrl === 'string') {
          windowObj.location.href = `https://orbit.example.com${nextUrl}`;
        }
      }
    },
    localStorage,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    setInterval: trackedSetInterval,
    clearInterval: trackedClearInterval,
    requestAnimationFrame(cb) {
      return trackedSetTimeout(() => cb(Date.now()), 0);
    },
    addEventListener() {},
    devicePixelRatio: 1
  };

  const sandbox = {
    window: windowObj,
    document,
    Option,
    WebSocket: MockWebSocket,
    fetch: mockFetch,
    localStorage,
    navigator: { onLine: true },
    URL,
    AbortController,
    Blob,
    Intl,
    Math,
    Number,
    String,
    Object,
    Array,
    Boolean,
    Date,
    Error,
    Map,
    Set,
    Promise,
    JSON,
    console,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    setInterval: trackedSetInterval,
    clearInterval: trackedClearInterval
  };
  sandbox.globalThis = sandbox;
  windowObj.window = windowObj;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(strategySource, ctx, { filename: 'strategy-engine.js' });
  vm.runInContext(app, ctx, { filename: 'app.js' });

  const waitUntil = async (predicate, label = 'condition', maxMs = 2000) => {
    const deadline = Date.now() + maxMs;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise((r) => setTimeout(r, 2));
    }
    assert.fail(`Timed out waiting for ${label}`);
  };

  const getEl = (id) => document.getElementById(id);

  const clearTradingLog = () => {
    tradingSent.length = 0;
  };

  const getProposals = () => tradingSent.map((m) => m.payload).filter((p) => p && p.proposal === 1);
  const getBuys = () => tradingSent.map((m) => m.payload).filter((p) => p && p.buy !== undefined);

  const boot = async () => {
    await waitUntil(() => {
      const buyBtn = getEl('dt-buy-button');
      const hedgeBtn = getEl('dt-hedge-button');
      const tradeType = getEl('dt-trade-type-select');
      const barrierInput = getEl('dt-barrier-input');
      return !buyBtn.disabled && !hedgeBtn.disabled && tradeType.value === 'higher_lower' &&
        barrierInput.value === '+0.78' && proposalAckSeq >= 1 && proposalAckSeq >= proposalSeq;
    }, 'DTrader connected and initial quote ready');
    // Allow any duplicate initial quote debounce from bootstrap/session init to drain cleanly
    await new Promise((r) => setTimeout(r, 18));
    await waitUntil(() => proposalAckSeq >= proposalSeq, 'initial boot quotes to settle');
    clearTradingLog();
  };

  const setBarrier = (value) => {
    const input = getEl('dt-barrier-input');
    input.value = value;
    input.dispatchEvent({ type: 'input', target: input });
  };

  const settleAllOpen = async () => {
    await waitUntil(() => {
      const posCount = getEl('dt-positions-count').textContent;
      const openText = getEl('open-contract-count').textContent;
      const posHtml = getEl('positions-value').innerHTML;
      return posCount === '0' && openText.startsWith('0/') && posHtml.startsWith('0 ');
    }, 'open positions to settle');
  };

  const cleanup = () => {
    for (const sock of [...openSockets]) {
      sock.onclose = null;
      sock.close();
    }
    for (const id of [...activeTimeouts]) clearTimeout(id);
    activeTimeouts.clear();
    for (const id of [...activeIntervals]) clearInterval(id);
    activeIntervals.clear();
  };

  const waitForQuoteProposal = async (expectedBarrier) => {
    await waitUntil(
      () => {
        const proposals = getProposals();
        const matching = proposals.filter((p) => p.barrier === expectedBarrier);
        return !getEl('dt-buy-button').disabled && matching.length > 0 && proposalAckSeq >= proposalSeq;
      },
      `quote proposal & response for barrier ${expectedBarrier}`
    );
    // Ensure microtasks from socket.onmessage -> refreshDTraderQuote() have updated state.dt.quote
    await new Promise((r) => setTimeout(r, 3));
  };

  const waitForQuoteSettled = async (expectedBarrier = null) => {
    if (expectedBarrier !== null && expectedBarrier !== '') {
      await waitForQuoteProposal(expectedBarrier);
      return;
    }
    // For empty barrier, wait past the 12ms debounce so quoteTimer has fired and cleared
    await new Promise((r) => setTimeout(r, 18));
    await waitUntil(() => proposalAckSeq >= proposalSeq, 'pending proposals to settle');
  };

  return {
    getEl,
    boot,
    setBarrier,
    clearTradingLog,
    getProposals,
    getBuys,
    waitUntil,
    waitForQuoteProposal,
    waitForQuoteSettled,
    settleAllOpen,
    cleanup
  };
}

function assertHedgePairRequests(proposals, buys, expectedHigherBarrier, expectedLowerBarrier, seenProposalIds = null) {
  assert.equal(proposals.length, 2, `Expected 2 proposal requests, got ${proposals.length}: ${JSON.stringify(proposals)}`);
  assert.equal(buys.length, 2, `Expected 2 buy requests, got ${buys.length}: ${JSON.stringify(buys)}`);

  const callProposal = proposals.find((p) => p.contract_type === 'CALL');
  const putProposal = proposals.find((p) => p.contract_type === 'PUT');
  assert.ok(callProposal, `Missing CALL proposal in ${JSON.stringify(proposals)}`);
  assert.ok(putProposal, `Missing PUT proposal in ${JSON.stringify(proposals)}`);
  assert.equal(callProposal.barrier, expectedHigherBarrier, `CALL barrier should be ${expectedHigherBarrier}`);
  assert.equal(putProposal.barrier, expectedLowerBarrier, `PUT barrier should be ${expectedLowerBarrier}`);

  const expectedCallIdSuffix = `_CALL_${expectedHigherBarrier}`;
  const expectedPutIdSuffix = `_PUT_${expectedLowerBarrier}`;
  const callBuy = buys.find((b) => String(b.buy).endsWith(expectedCallIdSuffix));
  const putBuy = buys.find((b) => String(b.buy).endsWith(expectedPutIdSuffix));
  assert.ok(callBuy, `Expected buy matching CALL proposal (*${expectedCallIdSuffix}), got ${JSON.stringify(buys)}`);
  assert.ok(putBuy, `Expected buy matching PUT proposal (*${expectedPutIdSuffix}), got ${JSON.stringify(buys)}`);
  assert.notEqual(callBuy.buy, putBuy.buy, 'CALL and PUT buys must use distinct proposal IDs');

  if (seenProposalIds) {
    assert.ok(!seenProposalIds.has(callBuy.buy), `Stale/reused CALL proposalId: ${callBuy.buy}`);
    assert.ok(!seenProposalIds.has(putBuy.buy), `Stale/reused PUT proposalId: ${putBuy.buy}`);
    seenProposalIds.add(callBuy.buy);
    seenProposalIds.add(putBuy.buy);
  }
}

async function runManualHedgeAndAssert(h, barrierInputValue, expectedHigher, expectedLower, seenProposalIds = null) {
  const hedgeBtn = h.getEl('dt-hedge-button');
  h.clearTradingLog();
  h.setBarrier(barrierInputValue);
  await h.waitForQuoteSettled(barrierInputValue);
  await h.waitUntil(() => !hedgeBtn.disabled, `hedge button enabled for barrier "${barrierInputValue}"`);
  h.clearTradingLog();

  hedgeBtn.click();
  await h.waitUntil(() => h.getBuys().length === 2, `2 buy calls for barrier "${barrierInputValue}"`);
  await h.settleAllOpen();

  // Only inspect proposals sent during executeDTraderOrders (before any post-trade quote refresh)
  const buys = h.getBuys();
  const proposals = h.getProposals().slice(0, 2);
  assertHedgePairRequests(proposals, buys, expectedHigher, expectedLower, seenProposalIds);
}

// ---------------------------------------------------------------------------
// Real Execution Tests (1 - 7)
// ---------------------------------------------------------------------------

test('1. Manual Buy Hedge (#dt-hedge-button): Higher +1, Lower -1 from activeSide A keeps barrier +1', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  h.setBarrier('+1');
  await h.waitUntil(() => !h.getEl('dt-buy-button').disabled, 'quote ready for +1');
  h.clearTradingLog();

  h.getEl('dt-hedge-button').click();
  await h.waitUntil(() => h.getBuys().length === 2, '2 buys after hedge click');

  const proposals = h.getProposals().slice(0, 2);
  const buys = h.getBuys();
  assertHedgePairRequests(proposals, buys, '+1', '-1');
  assert.equal(h.getEl('dt-barrier-input').value, '+1', '#dt-barrier-input must remain +1');
  await h.settleAllOpen();
});

test('2. Manual Buy Hedge starting from Lower side (activeSide B, barrier -1) sends CALL +1 and PUT -1', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  h.setBarrier('+1');
  h.getEl('dt-side-b').click();
  assert.equal(h.getEl('dt-barrier-input').value, '-1', 'Side B flips barrier input to -1');
  assert.equal(h.getEl('dt-side-b').classList.contains('is-active'), true);

  await h.waitUntil(() => !h.getEl('dt-hedge-button').disabled, 'hedge enabled on Side B');
  h.clearTradingLog();

  h.getEl('dt-hedge-button').click();
  await h.waitUntil(() => h.getBuys().length === 2, '2 buys from Side B hedge');

  const proposals = h.getProposals().slice(0, 2);
  const buys = h.getBuys();
  assertHedgePairRequests(proposals, buys, '+1', '-1');
  assert.equal(h.getEl('dt-barrier-input').value, '-1', '#dt-barrier-input must remain -1');
  await h.settleAllOpen();
});

test('3. Manual Buy Hedge supports +0.5, -2.25, unsigned 1.5, and empty fallback (+0.78 / -0.78)', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  const seen = new Set();
  await runManualHedgeAndAssert(h, '+0.5', '+0.5', '-0.5', seen);
  await runManualHedgeAndAssert(h, '-2.25', '+2.25', '-2.25', seen);
  await runManualHedgeAndAssert(h, '1.5', '+1.5', '-1.5', seen);
  // Deriv contracts_for returned barrier: '+0.78' for BOTH CALL and PUT; PUT must resolve to '-0.78'
  await runManualHedgeAndAssert(h, '', '+0.78', '-0.78', seen);
});

test('4. Repeated Manual Buy Hedge executions (3 consecutive clicks with +1) use distinct fresh proposalIds', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  const seenProposalIds = new Set();
  for (let i = 1; i <= 3; i += 1) {
    h.clearTradingLog();
    h.setBarrier('+1');
    await h.waitForQuoteSettled('+1');
    await h.waitUntil(() => !h.getEl('dt-hedge-button').disabled, `hedge ready before click #${i}`);
    h.clearTradingLog();

    h.getEl('dt-hedge-button').click();
    await h.waitUntil(() => h.getBuys().length === 2, `2 buys for click #${i}`);
    await h.settleAllOpen();

    const proposals = h.getProposals().slice(0, 2);
    const buys = h.getBuys();
    assertHedgePairRequests(proposals, buys, '+1', '-1', seenProposalIds);
    assert.equal(h.getEl('dt-barrier-input').value, '+1');
  }
  assert.equal(seenProposalIds.size, 6, 'All 6 buys across 3 hedge runs must use 6 unique proposal IDs');
});

test('5. Auto Trader Hedge Mode (#dt-auto-button, mode=hedge, runs=3, barrier +1) executes 3 complete hedge runs', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  h.setBarrier('+1');
  await h.waitForQuoteProposal('+1');
  h.getEl('dt-auto-mode').value = 'hedge';
  h.getEl('dt-auto-runs').value = '3';
  h.getEl('dt-auto-take-profit').value = '0';
  h.getEl('dt-auto-stop-loss').value = '0';
  h.clearTradingLog();

  h.getEl('dt-auto-button').click();
  await h.waitUntil(
    () => h.getEl('dt-auto-status').textContent === 'Completed 3 runs',
    'auto trader to complete 3 hedge runs'
  );

  const proposals = h.getProposals();
  const buys = h.getBuys();
  assert.equal(proposals.length, 6, '3 hedge runs must send exactly 6 proposals');
  assert.equal(buys.length, 6, '3 hedge runs must send exactly 6 buys');

  const seenProposalIds = new Set();
  for (let runIdx = 0; runIdx < 3; runIdx += 1) {
    const runProposals = proposals.slice(runIdx * 2, runIdx * 2 + 2);
    const runBuys = buys.slice(runIdx * 2, runIdx * 2 + 2);
    assertHedgePairRequests(runProposals, runBuys, '+1', '-1', seenProposalIds);
  }
  assert.equal(seenProposalIds.size, 6);
});

test('6. Auto Trader Hedge Mode from Side B (-1) and +2.5 (runs=2) sends mirrored + and - barriers every run', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  // Case A: Side B with -1
  h.setBarrier('+1');
  await h.waitForQuoteProposal('+1');
  h.clearTradingLog();
  h.getEl('dt-side-b').click();
  assert.equal(h.getEl('dt-barrier-input').value, '-1');
  await h.waitForQuoteProposal('-1');
  h.getEl('dt-auto-mode').value = 'hedge';
  h.getEl('dt-auto-runs').value = '2';
  h.getEl('dt-auto-take-profit').value = '0';
  h.getEl('dt-auto-stop-loss').value = '0';
  h.clearTradingLog();

  h.getEl('dt-auto-button').click();
  await h.waitUntil(
    () => h.getEl('dt-auto-status').textContent === 'Completed 2 runs',
    'auto trader Side B 2 runs complete'
  );

  const seen = new Set();
  let proposals = h.getProposals();
  let buys = h.getBuys();
  assert.equal(proposals.length, 4);
  assert.equal(buys.length, 4);
  for (let r = 0; r < 2; r += 1) {
    assertHedgePairRequests(proposals.slice(r * 2, r * 2 + 2), buys.slice(r * 2, r * 2 + 2), '+1', '-1', seen);
  }

  // Case B: +2.5
  h.clearTradingLog();
  h.setBarrier('+2.5');
  await h.waitForQuoteProposal('+2.5');
  h.clearTradingLog();

  h.getEl('dt-auto-button').click();
  await h.waitUntil(
    () => h.getEl('dt-auto-status').textContent === 'Completed 2 runs',
    'auto trader +2.5 2 runs complete'
  );

  proposals = h.getProposals();
  buys = h.getBuys();
  assert.equal(proposals.length, 4);
  assert.equal(buys.length, 4);
  for (let r = 0; r < 2; r += 1) {
    assertHedgePairRequests(proposals.slice(r * 2, r * 2 + 2), buys.slice(r * 2, r * 2 + 2), '+2.5', '-2.5', seen);
  }
  assert.equal(seen.size, 8);
});

test('7. Normal Manual Higher / Lower single trade regression (#dt-buy-button and #dt-side-b)', async (t) => {
  const h = createHarness();
  t.after(h.cleanup);
  await h.boot();

  // Single Higher +1
  h.setBarrier('+1');
  await h.waitForQuoteSettled('+1');
  h.getEl('dt-buy-button').click();
  await h.waitUntil(() => h.getBuys().length === 1, '1 buy for single Higher');

  let proposals = h.getProposals();
  let buys = h.getBuys();
  assert.equal(proposals.length, 1, `Single Higher must send ONLY 1 proposal, got proposals=${JSON.stringify(proposals)}, buys=${JSON.stringify(buys)}`);
  assert.equal(buys.length, 1, 'Single Higher must send ONLY 1 buy');
  assert.equal(proposals[0].contract_type, 'CALL');
  assert.equal(proposals[0].barrier, '+1');
  assert.match(String(buys[0].buy), /_CALL_\+1$/);
  await h.settleAllOpen();
  await h.waitForQuoteSettled('+1');

  // Click Side B -> flips #dt-barrier-input to -1 -> Single Lower -1
  h.clearTradingLog();
  h.getEl('dt-side-b').click();
  assert.equal(h.getEl('dt-barrier-input').value, '-1', 'Clicking #dt-side-b must flip barrier input to -1');

  await h.waitForQuoteSettled('-1');
  h.getEl('dt-buy-button').click();
  await h.waitUntil(() => h.getBuys().length === 1, '1 buy for single Lower');

  proposals = h.getProposals();
  buys = h.getBuys();
  assert.equal(proposals.length, 1, `Single Lower must send ONLY 1 proposal, got: ${JSON.stringify(proposals)}`);
  assert.equal(buys.length, 1, 'Single Lower must send ONLY 1 buy');
  assert.equal(proposals[0].contract_type, 'PUT');
  assert.equal(proposals[0].barrier, '-1');
  assert.match(String(buys[0].buy), /_PUT_-1$/);
  await h.settleAllOpen();
});
