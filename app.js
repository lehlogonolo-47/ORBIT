(() => {
  'use strict';

  const API_BASE = 'https://api.derivws.com';
  const MAX_ACTIVITY = 50;
  const SUPPORTED_CONTRACT_TYPES = new Set([
    'CALL', 'PUT', 'CALLE', 'PUTE', 'HIGHER', 'LOWER',
    'DIGITMATCH', 'DIGITDIFF', 'DIGITOVER', 'DIGITUNDER', 'DIGITEVEN', 'DIGITODD',
    'ONETOUCH', 'NOTOUCH', 'EXPIRYRANGE', 'EXPIRYRANGEE', 'EXPIRYMISS', 'EXPIRYMISSE',
    'RANGE', 'UPORDOWN', 'ASIANU', 'ASIAND', 'RESETCALL', 'RESETPUT',
    'TICKHIGH', 'TICKLOW'
  ]);
  const CONTRACT_GROUP_NAMES = {
    callput: 'Rise / Fall',
    callputequal: 'Rise / Fall · Equal',
    higherlower: 'Higher / Lower',
    digits: 'Digits',
    touch: 'Touch / No Touch',
    endsinout: 'Ends In / Out',
    staysinout: 'Stays In / Out',
    asian: 'Asian',
    reset: 'Reset',
    updown: 'Up / Down',
    range: 'Range',
    run: 'Run'
  };
  const CONTRACT_NAMES = {
    CALL: 'Rise',
    PUT: 'Fall',
    CALLE: 'Rise · Equal',
    PUTE: 'Fall · Equal',
    DIGITMATCH: 'Digit Match',
    DIGITDIFF: 'Digit Differs',
    DIGITOVER: 'Digit Over',
    DIGITUNDER: 'Digit Under',
    DIGITEVEN: 'Even',
    DIGITODD: 'Odd',
    ONETOUCH: 'One Touch',
    NOTOUCH: 'No Touch',
    EXPIRYRANGE: 'Expiry Range',
    EXPIRYRANGEE: 'Expiry Range · Equal',
    EXPIRYMISS: 'Expiry Outside Range',
    EXPIRYMISSE: 'Expiry Outside Range · Equal',
    ASIANU: 'Asian Up',
    ASIAND: 'Asian Down',
    RESETCALL: 'Reset Rise',
    RESETPUT: 'Reset Fall',
    TURBOSLONG: 'Turbos Long',
    TURBOSSHORT: 'Turbos Short',
    UPORDOWN: 'Up / Down',
    TICKHIGH: 'Tick High',
    TICKLOW: 'Tick Low',
    RUNHIGH: 'Run High',
    RUNLOW: 'Run Low'
  };
  const PAGE_TITLES = {
    overview: 'Overview',
    bots: 'Bot Trades',
    'manual-trades': 'Manual Trades'
  };
  const DURATION_FACTORS = { t: 1, s: 1, m: 60, h: 3600, d: 86400 };
  const CURRENCY_DECIMALS = {
    BTC: 8,
    ETH: 8,
    LTC: 8,
    BCH: 8,
    XRP: 6,
    USDT: 2,
    USDC: 2,
    TUSDT: 2,
    EUSDT: 2,
    UST: 2,
    JPY: 0
  };
  const PAT_SESSION_KEYS = {
    appId: 'orbit_pat_app_id',
    token: 'orbit_pat_token',
    accountId: 'orbit_pat_account_id'
  };
  const PRESET_STORAGE_KEY = 'orbit_bot_presets_v1';
  const Strategy = window.OrbitStrategy;

  const state = {
    appId: '',
    token: '',
    authMode: '',
    oauthCallbackAttempted: false,
    accounts: [],
    account: null,
    lastAccount: null,
    connectedAccountId: '',
    socket: null,
    publicSocket: null,
    publicPending: new Map(),
    pingTimer: null,
    requestSequence: 0,
    pending: new Map(),
    bots: [],
    symbols: [],
    marketContracts: [],
    hedgeOptions: [],
    marketRequestSequence: 0,
    contracts: new Map(),
    openPositions: 0,
    pendingPurchases: 0,
    maxPositions: 2,
    currency: '',
    balance: null,
    sessionPnl: 0,
    peakSessionPnl: 0,
    consecutiveLosses: 0,
    lossLimit: 10,
    takeProfit: 0,
    trailingStop: 0,
    maxConsecutiveLosses: 0,
    connected: false,
    connecting: false,
    reconnecting: false,
    sessionReady: false,
    sessionIssue: '',
    liveConfirmed: false,
    riskLocked: false,
    riskLockReason: '',
    manualDisconnect: false,
    quoteTimer: null,
    quoteRequestSequence: 0,
    quotePreview: null,
    scanRequestSequence: 0,
    manualBusy: false,
    chartRequestSequence: 0,
    chartSymbol: '',
    chartSubscriptionId: '',
    chartTicks: [],
    chartStatus: 'Connect a Deriv account to see live prices.',
    botTickStreams: new Map(),
    presets: []
  };

  const $ = (selector) => document.querySelector(selector);
  const els = {
    form: $('#credentials-form'),
    appId: $('#app-id'),
    token: $('#api-token'),
    toggleTokenVisibility: $('#toggle-token-visibility'),
    loadAccounts: $('#load-accounts-button'),
    rememberToken: $('#remember-token'),
    forgetSavedCredentials: $('#forget-saved-credentials'),
    oauthConnectBlock: $('#oauth-connect-block'),
    oauthLogin: $('#oauth-login-button'),
    oauthHint: $('#oauth-hint'),
    patFallback: $('#pat-fallback'),
    oauthLogout: $('#oauth-logout-button'),
    accountPick: $('#account-pick'),
    accountSelect: $('#account-select'),
    connect: $('#connect-button'),
    connectionForm: $('#connection-form-wrap'),
    connectedSummary: $('#connected-summary'),
    disconnect: $('#disconnect-button'),
    environment: $('.environment-pill'),
    environmentLabel: $('#environment-label'),
    pageTitle: $('#breadcrumb-page-title'),
    connectionStatus: $('#connection-status'),
    connectionDot: $('#connection-dot'),
    sideStatusText: $('#side-status-text'),
    sideStatusDot: $('#side-status-dot'),
    riskDot: $('#risk-dot'),
    riskStatusText: $('#risk-status-text'),
    riskLockBanner: $('#risk-lock-banner'),
    riskLockMessage: $('#risk-lock-message'),
    unlockRiskButton: $('#unlock-risk-button'),
    confirmModal: $('#confirm-modal'),
    confirmModalTitle: $('#confirm-modal-title'),
    confirmModalMessage: $('#confirm-modal-message'),
    confirmModalCancel: $('#confirm-modal-cancel'),
    confirmModalOk: $('#confirm-modal-ok'),
    accountLabel: $('#account-label'),
    balance: $('#balance-value'),
    pnl: $('#pnl-value'),
    positions: $('#positions-value'),
    activeBots: $('#active-bots-value'),
    botSummary: $('#bot-summary'),
    botCount: $('#nav-bot-count'),
    botsHeadingCount: $('#bots-heading-count'),
    botList: $('#bot-list'),
    botEmpty: $('#bot-empty'),
    presetBar: $('#preset-bar'),
    presetSelect: $('#preset-select'),
    loadPreset: $('#load-preset-button'),
    savePreset: $('#save-preset-button'),
    deletePreset: $('#delete-preset-button'),
    exportPresets: $('#export-presets-button'),
    importPresets: $('#import-presets-button'),
    importPresetsFile: $('#import-presets-file'),
    botForm: $('#bot-form'),
    botName: $('#bot-name'),
    market: $('#market-select'),
    tradeMode: $('#trade-mode-select'),
    stake: $('#stake-input'),
    stakeLabel: $('#stake-label'),
    contractType: $('#contract-type-select'),
    singleContractFields: $('#single-contract-fields'),
    hedgeOptionsGroup: $('#hedge-options-group'),
    hedgePair: $('#hedge-pair-select'),
    hedgeCycle: $('#hedge-cycle-select'),
    gapLockOffsetWrap: $('#gap-lock-offset-wrap'),
    gapLockOffset: $('#gap-lock-offset-input'),
    gapLockMaxTicks: $('#gap-lock-max-ticks-input'),
    asymmetricStakeToggle: $('#asymmetric-stake-toggle'),
    asymmetricStakeWrap: $('#asymmetric-stake-wrap'),
    stakeLegA: $('#stake-leg-a-input'),
    stakeLegB: $('#stake-leg-b-input'),
    payoutScannerBox: $('#payout-scanner-box'),
    minProfitPct: $('#min-profit-pct-input'),
    autoOptimizeTicks: $('#auto-optimize-ticks'),
    scanPayoutsButton: $('#scan-payouts-button'),
    scanResults: $('#scan-results'),
    hedgeContractFields: $('#hedge-contract-fields'),
    hedgeExpiry: $('#hedge-expiry-select'),
    duration: $('#duration-input'),
    durationUnit: $('#duration-unit-select'),
    batchCount: $('#batch-count-input'),
    batchRiskHint: $('#batch-risk-hint'),
    barrierFields: $('#barrier-fields'),
    barrier: $('#barrier-input'),
    barrierTwoField: $('#barrier-two-field'),
    barrierTwo: $('#barrier-two-input'),
    hedgeBarrierFields: $('#hedge-barrier-fields'),
    higherBarrierField: $('#higher-barrier-field'),
    higherBarrier: $('#higher-barrier-input'),
    higherBarrierTwoField: $('#higher-barrier-two-field'),
    higherBarrierTwo: $('#higher-barrier-two-input'),
    lowerBarrierField: $('#lower-barrier-field'),
    lowerBarrier: $('#lower-barrier-input'),
    lowerBarrierTwoField: $('#lower-barrier-two-field'),
    lowerBarrierTwo: $('#lower-barrier-two-input'),
    advancedBotOptions: $('#advanced-bot-options'),
    entryTrigger: $('#entry-trigger-select'),
    triggerParamWrap: $('#trigger-param-wrap'),
    triggerParamLabel: $('#trigger-param-label'),
    triggerParamInput: $('#trigger-param-input'),
    stakeStrategy: $('#stake-strategy-select'),
    stakeStepsWrap: $('#stake-steps-wrap'),
    stakeStepsLabel: $('#stake-steps-label'),
    stakeStepsInput: $('#stake-steps-input'),
    quoteStatus: $('#quote-status'),
    quoteResults: $('#quote-results'),
    quoteTotals: $('#quote-totals'),
    quotePayoffBadge: $('#quote-payoff-badge'),
    quoteSingleLegA: $('#quote-single-leg-a'),
    quoteSingleLegB: $('#quote-single-leg-b'),
    quoteDeadzoneLoss: $('#quote-deadzone-loss'),
    quoteTotalPayout: $('#quote-total-payout'),
    quoteTotalProfit: $('#quote-total-profit'),
    chartMarketName: $('#chart-market-name'),
    chartStatusDot: $('#chart-status-dot'),
    chartStatus: $('#chart-status'),
    chartLastPrice: $('#chart-last-price'),
    priceChart: $('#price-chart-svg'),
    chartEmpty: $('#chart-empty'),
    chartGrid: $('#chart-grid'),
    chartBarrierLines: $('#chart-barrier-lines'),
    chartPriceLine: $('#chart-price-line'),
    chartTradeMarkers: $('#chart-trade-markers'),
    chartLastMarker: $('#chart-last-marker'),
    manualSingleActions: $('#manual-single-actions'),
    manualHedgeActions: $('#manual-hedge-actions'),
    manualSingle: $('#manual-single-button'),
    manualHigher: $('#manual-higher-button'),
    manualLower: $('#manual-lower-button'),
    manualBoth: $('#manual-both-button'),
    openContractList: $('#open-contract-list'),
    openContractCount: $('#open-contract-count'),
    tradeLimit: $('#trade-limit-input'),
    currencyPrefix: $('#currency-prefix'),
    lossLimit: $('#loss-limit-input'),
    takeProfitInput: $('#take-profit-input'),
    trailingStopInput: $('#trailing-stop-input'),
    maxConsecLossesInput: $('#max-consec-losses-input'),
    riskCurrencyPrefix: $('#risk-currency-prefix'),
    positionMinus: $('#position-minus'),
    positionPlus: $('#position-plus'),
    positionLimit: $('#position-limit-value'),
    maxPositionsInput: $('#max-positions-input'),
    activity: $('#activity-list'),
    toastRegion: $('#toast-region')
  };

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
  let activeModalClose = null;
  let publicSocketPromise = null;
  let connectPromptOpen = false;

  function sanitizeCredentialInput(value) {
    return String(value || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  }

  function setTokenVisibility(visible) {
    if (!els.token || !els.toggleTokenVisibility) return;
    els.token.type = visible ? 'text' : 'password';
    els.toggleTokenVisibility.textContent = visible ? 'Hide' : 'Show';
    els.toggleTokenVisibility.setAttribute('aria-label', visible ? 'Hide token' : 'Show token');
    els.toggleTokenVisibility.setAttribute('aria-pressed', visible ? 'true' : 'false');
  }

  function showConfirmModal({ title = 'Confirm action', message = '', confirmLabel = 'Continue', danger = false } = {}) {
    if (!els.confirmModal) return Promise.resolve(false);
    if (typeof activeModalClose === 'function') activeModalClose(false);

    const previouslyFocused = document.activeElement;
    els.confirmModalTitle.textContent = title;
    els.confirmModalMessage.replaceChildren();
    String(message || '').split('\n').forEach((line, index) => {
      if (index > 0) els.confirmModalMessage.append(document.createElement('br'));
      els.confirmModalMessage.append(document.createTextNode(line));
    });
    els.confirmModalOk.textContent = confirmLabel;
    els.confirmModalOk.classList.toggle('button-danger', Boolean(danger));
    els.confirmModalOk.classList.toggle('button-dark', !danger);
    els.confirmModal.hidden = false;

    return new Promise((resolve) => {
      let settled = false;
      const cleanupAndClose = (accepted) => {
        if (settled) return;
        settled = true;
        activeModalClose = null;
        els.confirmModalOk.removeEventListener('click', onConfirm);
        els.confirmModalCancel.removeEventListener('click', onCancel);
        els.confirmModal.removeEventListener('click', onBackdropClick);
        document.removeEventListener('keydown', onKeyDown, true);
        els.confirmModal.hidden = true;
        if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
          previouslyFocused.focus();
        }
        resolve(accepted);
      };
      const onConfirm = () => cleanupAndClose(true);
      const onCancel = () => cleanupAndClose(false);
      const onBackdropClick = (event) => {
        if (event.target === els.confirmModal) cleanupAndClose(false);
      };
      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          cleanupAndClose(false);
          return;
        }
        if (event.key === 'Tab') {
          const focusables = [els.confirmModalCancel, els.confirmModalOk].filter((btn) => btn && !btn.disabled);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          } else if (!focusables.includes(document.activeElement)) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      activeModalClose = cleanupAndClose;
      els.confirmModalOk.addEventListener('click', onConfirm);
      els.confirmModalCancel.addEventListener('click', onCancel);
      els.confirmModal.addEventListener('click', onBackdropClick);
      document.addEventListener('keydown', onKeyDown, true);
      window.requestAnimationFrame(() => {
        const target = danger ? els.confirmModalCancel : els.confirmModalOk;
        if (target && typeof target.focus === 'function') target.focus();
      });
    });
  }

  async function readJsonResponse(response, fallbackMessage) {
    const body = await response.text();
    try {
      return JSON.parse(body);
    } catch {
      const contentType = response.headers.get('content-type') || 'unknown content type';
      const isHtml = /text\/html/i.test(contentType) || /^\s*</.test(body);
      const isPlainText = /text\/plain/i.test(contentType) && !isHtml;
      const detail = body.trim().replace(/\s+/g, ' ')
        .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
        .replace(/(access_token[=:]\s*)[^\s&,]+/gi, '$1[redacted]');
      if (fallbackMessage.startsWith('Deriv returned') &&
          response.status === 401 && /invalid application/i.test(detail)) {
        throw new Error('Deriv rejected this App ID as an invalid application. Enter the App ID registered for your Deriv application, not its name or OAuth client ID.');
      }
      if (!response.ok && isPlainText && detail) {
        const prefix = fallbackMessage.startsWith('Deriv returned') ? 'Deriv' : 'The server';
        throw new Error(`${prefix} rejected the request (${response.status}): ${detail.slice(0, 180)}`);
      }
      const excerpt = detail && !isHtml ? ` Response: ${detail.slice(0, 180)}` : '';
      throw new Error(`${fallbackMessage} (HTTP ${response.status}, ${contentType}).${excerpt}`);
    }
  }

  function showToast(message, type = '') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`.trim();
    toast.textContent = message;
    els.toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 5500);
  }

  function clearSavedPat() {
    for (const key of Object.values(PAT_SESSION_KEYS)) sessionStorage.removeItem(key);
  }

  function savePatCredentials(appId, token) {
    if (!els.rememberToken.checked) {
      clearSavedPat();
      els.forgetSavedCredentials.hidden = true;
      return;
    }
    sessionStorage.setItem(PAT_SESSION_KEYS.appId, appId);
    sessionStorage.setItem(PAT_SESSION_KEYS.token, token);
    els.forgetSavedCredentials.hidden = false;
  }

  async function restorePatSession() {
    const appId = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.appId));
    const token = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.token)).replace(/^bearer\s+/i, '');
    if (!appId || !token || appId.length > 128 || !/^[\x21-\x7E]+$/.test(appId) || !/^[\x21-\x7E]+$/.test(token)) return;

    els.appId.value = appId;
    els.token.value = token;
    els.rememberToken.checked = true;
    els.forgetSavedCredentials.hidden = false;
    if (els.patFallback) els.patFallback.open = true;
    await handleLoadAccounts({ preventDefault() {} }, true);
  }

  function logActivity(type, detail, tone = 'info') {
    const empty = els.activity.querySelector('.activity-empty');
    if (empty) empty.remove();
    const item = document.createElement('li');
    item.className = 'activity-item';
    const event = document.createElement('span');
    event.className = 'activity-type';
    const marker = document.createElement('i');
    if (tone === 'error') marker.className = 'error';
    if (tone === 'trade') marker.className = 'trade';
    event.append(marker, document.createTextNode(type));
    const details = document.createElement('span');
    details.className = 'activity-detail';
    details.textContent = detail;
    const time = document.createElement('time');
    time.className = 'activity-time';
    time.dateTime = new Date().toISOString();
    time.textContent = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date());
    item.append(event, details, time);
    els.activity.prepend(item);
    while (els.activity.children.length > MAX_ACTIVITY) els.activity.lastElementChild.remove();
  }

  function renderRiskLockBanner() {
    if (!els.riskLockBanner) return;
    els.riskLockBanner.hidden = !state.riskLocked;
    if (!state.riskLocked) return;
    if (state.riskLockReason === 'loss_limit') {
      els.riskLockMessage.textContent = `Session loss limit reached (${formatMoney(state.sessionPnl, state.currency)}). Increase the session loss limit in Risk controls before unlocking.`;
    } else if (state.riskLockReason === 'take_profit') {
      els.riskLockMessage.textContent = `Take-profit target reached (${formatMoney(state.sessionPnl, state.currency, true)}). Raise or clear Take profit before unlocking.`;
    } else if (state.riskLockReason === 'trailing_stop') {
      els.riskLockMessage.textContent = `Trailing profit lock triggered from peak ${formatMoney(state.peakSessionPnl, state.currency, true)}. Acknowledge to reset trailing baseline and unlock.`;
    } else if (state.riskLockReason === 'consecutive_losses') {
      els.riskLockMessage.textContent = `Max consecutive losses reached (${state.consecutiveLosses}/${state.maxConsecutiveLosses}). Acknowledge to reset streak counter and unlock.`;
    } else {
      els.riskLockMessage.textContent = 'Trading paused because a purchase outcome could not be confirmed. Verify open positions in Deriv before unlocking.';
    }
  }

  function unlockRiskLock() {
    if (!state.riskLocked) return;
    if (state.riskLockReason === 'loss_limit') {
      const limit = Number(els.lossLimit.value);
      if (!Number.isFinite(limit) || limit <= 0 || isLossLimitReached(state.sessionPnl, limit)) {
        showToast('Increase the session loss limit above your current session loss before unlocking.', 'error');
        els.lossLimit.focus();
        return;
      }
      state.lossLimit = limit;
    } else if (state.riskLockReason === 'take_profit') {
      const tp = Math.max(0, Number(els.takeProfitInput && els.takeProfitInput.value) || 0);
      if (tp > 0 && state.sessionPnl >= tp - 1e-9) {
        showToast('Raise Take profit above your current Session P&L (or set to 0) before unlocking.', 'error');
        if (els.takeProfitInput) els.takeProfitInput.focus();
        return;
      }
      state.takeProfit = tp;
    } else if (state.riskLockReason === 'trailing_stop') {
      state.peakSessionPnl = state.sessionPnl;
    } else if (state.riskLockReason === 'consecutive_losses') {
      state.consecutiveLosses = 0;
    }
    state.riskLocked = false;
    state.riskLockReason = '';
    renderRiskLockBanner();
    if (state.connected && state.account) {
      setConnectionState(getAccountType(state.account), state.sessionReady ? 'Connected' : 'Connected · syncing');
    }
    renderBots();
    updateManualButtons();
    logActivity('Risk lock cleared', 'Trading unlocked by user.');
    showToast('Trading unlocked. Review your bots before starting.', 'success');
  }

  function setConnectionState(kind, label) {
    els.connectionStatus.textContent = label;
    els.sideStatusText.textContent = label;
    els.environmentLabel.textContent = kind === 'real' ? 'REAL ACCOUNT' :
      kind === 'demo' ? 'DEMO ACCOUNT' :
      kind === 'connecting' ? 'CONNECTING' :
      kind === 'error' ? 'CONNECTION ERROR' : 'NOT CONNECTED';
    els.environment.dataset.mode = kind === 'real' ? 'real' :
      kind === 'demo' ? 'demo' :
      kind === 'connecting' ? 'connected' : '';
    els.connectionDot.className = `status-dot ${kind === 'real' || kind === 'demo' ? 'connected' : kind}`;
    els.sideStatusDot.className = `status-dot ${kind === 'real' || kind === 'demo' ? 'connected' : kind}`;
    els.disconnect.hidden = !state.connected && !state.connecting;
    els.riskDot.className = `status-dot ${state.riskLocked ? 'error' : state.connected ? 'connected' : ''}`;
    const lockLabel = state.riskLockReason === 'loss_limit' ? 'Loss limit reached · bots stopped' :
      state.riskLockReason === 'take_profit' ? 'Take-profit target reached · bots stopped' :
      state.riskLockReason === 'trailing_stop' ? 'Trailing profit lock triggered · bots stopped' :
      state.riskLockReason === 'consecutive_losses' ? 'Max streak losses reached · bots stopped' :
      'Trading paused · verify positions';
    els.riskStatusText.textContent = state.riskLocked
      ? lockLabel
      : state.sessionIssue ? state.sessionIssue
      : state.sessionReady ? 'Guardrails active'
      : state.connected ? 'Syncing account state' : 'Waiting for connection';
    renderRiskLockBanner();
  }

  function getAccountType(account) {
    if (!account || typeof account !== 'object') return 'idle';
    const type = String(account.account_type || account.type || '').toLowerCase();
    if (type.includes('demo') || type.includes('virtual') || account.is_virtual === true || account.is_virtual === 1 ||
        String(account.account_id || '').startsWith('VRTC')) return 'demo';
    return 'real';
  }

  function getAccountId(account) {
    return account.account_id || account.id || account.loginid || '';
  }

  function getAccountsFromResponse(payload) {
    const data = payload && payload.data;
    const accounts = (data && (data.accounts || data)) || (payload && payload.accounts);
    if (Array.isArray(accounts)) return accounts;
    if (accounts && typeof accounts === 'object') return Object.values(accounts);
    return [];
  }

  async function apiRequest(path, token, appId, options = {}) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      let requestUrl = `${API_BASE}${path}`;
      let requestOptions;
      if (state.authMode === 'oauth') {
        const accountMatch = path.match(/^\/trading\/v1\/options\/accounts\/([^/]+)\/otp$/);
        if (path === '/trading/v1/options/accounts') {
          requestUrl = '/api/deriv/accounts';
          requestOptions = { method: 'GET', credentials: 'same-origin' };
        } else if (accountMatch) {
          requestUrl = '/api/deriv/otp';
          requestOptions = {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accountId: decodeURIComponent(accountMatch[1]) })
          };
        } else {
          throw new Error('This Deriv request is not available for OAuth sign-in.');
        }
      } else {
        requestOptions = {
          ...options,
          headers: {
            Authorization: `Bearer ${token}`,
            'Deriv-App-ID': appId,
            ...(options.headers || {})
          }
        };
      }
      const response = await fetch(requestUrl, { ...requestOptions, signal: controller.signal });
      const service = requestUrl.startsWith('/api/') ? 'Orbit’s server API' : 'Deriv';
      const payload = await readJsonResponse(response, `${service} returned a response that was not valid JSON`);
      if (!response.ok) {
        const rawErr = payload && payload.error;
        const detail = (typeof rawErr === 'string' ? rawErr : rawErr?.message) ||
          (payload && payload.errors && payload.errors[0] && payload.errors[0].message);
        if (state.authMode !== 'oauth' && response.status === 401 && /invalid application/i.test(detail || '')) {
          const err = new Error('Deriv rejected this App ID as an invalid application. Enter the App ID registered for your Deriv application, not its name or OAuth client ID.');
          err.status = response.status;
          throw err;
        }
        const err = new Error(detail || `${service} request failed (${response.status}).`);
        err.status = response.status;
        throw err;
      }
      return payload;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function handleLoadAccounts(event, restored = false) {
    event.preventDefault();
    const appId = sanitizeCredentialInput(els.appId.value);
    const rawToken = sanitizeCredentialInput(els.token.value);
    const token = rawToken.replace(/^bearer\s+/i, '');
    els.appId.value = appId;
    if (!appId || appId.length > 128 || !/^[\x21-\x7E]+$/.test(appId)) {
      showToast('Enter the App ID for your registered Deriv application (letters, numbers, or symbols; no spaces or hidden characters).', 'error');
      els.appId.focus();
      return;
    }
    if (!token) {
      showToast('Enter a Deriv Personal Access Token with trade scope.', 'error');
      els.token.focus();
      return;
    }
    if (!/^[\x21-\x7E]+$/.test(token)) {
      showToast('The Personal Access Token contains invalid or whitespace characters. Paste only the token.', 'error');
      els.token.focus();
      return;
    }

    const previousAuthMode = state.authMode;
    state.authMode = 'pat';
    els.loadAccounts.disabled = true;
    els.loadAccounts.textContent = 'Loading accounts…';
    try {
      const payload = await apiRequest('/trading/v1/options/accounts', token, appId);
      const accounts = getAccountsFromResponse(payload)
        .filter((account) => getAccountId(account))
        .sort((a, b) => getAccountType(a) === getAccountType(b) ? 0 : getAccountType(a) === 'demo' ? -1 : 1);
      if (!accounts.length) throw new Error('No Options accounts were returned for this token. Check its trade scope and account access.');

      state.appId = appId;
      state.token = token;
      populateAccountPicker(accounts);
      try {
        savePatCredentials(appId, token);
      } catch {
        els.forgetSavedCredentials.hidden = true;
        showToast('Accounts loaded, but this browser could not save the token for this tab.', 'error');
      }
      els.token.value = '';
      setTokenVisibility(false);
      const savedAccountId = sessionStorage.getItem(PAT_SESSION_KEYS.accountId);
      if (savedAccountId && state.accounts.some((account) => getAccountId(account) === savedAccountId)) {
        els.accountSelect.value = savedAccountId;
      }
      showToast(restored ? 'Saved tab session restored. Choose your account to reconnect.' :
        `${accounts.length} account${accounts.length === 1 ? '' : 's'} loaded. Choose an account to connect.`, 'success');
      logActivity(restored ? 'Tab session restored' : 'Accounts loaded',
        `${accounts.length} Deriv account${accounts.length === 1 ? '' : 's'} available.`);
    } catch (error) {
      if (previousAuthMode !== 'pat') state.authMode = previousAuthMode;
      const message = error.name === 'AbortError' ? 'Deriv account request timed out. Check your connection and try again.' : error.message;
      showToast(message, 'error');
      logActivity('Account request failed', message, 'error');
    } finally {
      els.loadAccounts.disabled = false;
      els.loadAccounts.innerHTML = 'Load my accounts <span aria-hidden="true">→</span>';
    }
  }

  function populateAccountPicker(accounts) {
    state.accounts = accounts;
    els.accountSelect.replaceChildren();
    for (const account of accounts) {
      const option = document.createElement('option');
      const type = getAccountType(account);
      const id = getAccountId(account);
      const currency = account.currency ? ` · ${account.currency}` : '';
      option.value = id;
      option.textContent = `${type === 'demo' ? 'Demo' : 'Real'} · ${id}${currency}`;
      option.dataset.type = type;
      els.accountSelect.append(option);
    }

    els.accountPick.hidden = false;
    if (els.oauthLogout) els.oauthLogout.hidden = state.authMode !== 'oauth';
  }

  function forgetPatSession() {
    try {
      clearSavedPat();
    } catch {
      showToast('This browser could not clear the saved tab credentials. Close this tab to end its session.', 'error');
      return;
    }
    state.appId = '';
    state.token = '';
    if (state.authMode === 'pat') state.authMode = '';
    state.accounts = [];
    state.lastAccount = null;
    els.appId.value = '';
    els.token.value = '';
    setTokenVisibility(false);
    els.rememberToken.checked = false;
    els.accountPick.hidden = true;
    els.forgetSavedCredentials.hidden = true;
    showToast('Saved App ID and token cleared from this tab.', 'success');
  }

  function resetOAuthLoginButton() {
    if (!els.oauthLogin) return;
    els.oauthLogin.classList.remove('loading', 'disabled');
    els.oauthLogin.removeAttribute('aria-disabled');
    els.oauthLogin.style.pointerEvents = '';
    els.oauthLogin.innerHTML = 'Continue with Deriv <span aria-hidden="true">→</span>';
  }

  function resetExpiredOAuthSession() {
    state.authMode = '';
    state.appId = '';
    state.token = '';
    state.accounts = [];
    state.lastAccount = null;
    els.accountSelect.replaceChildren();
    els.accountPick.hidden = true;
    els.connectionForm.hidden = false;
    if (els.oauthLogout) els.oauthLogout.hidden = true;
    resetOAuthLoginButton();
  }

  function formatOAuthDiagnosticsHint(diagnostics) {
    const reason = diagnostics && diagnostics.reason;
    switch (reason) {
      case 'missing_client_id':
        return 'missing DERIV_CLIENT_ID';
      case 'missing_redirect_uri':
        return 'missing DERIV_REDIRECT_URI';
      case 'redirect_has_fragment':
        return 'DERIV_REDIRECT_URI includes a # fragment (remove #...)';
      case 'invalid_redirect_uri':
        return 'invalid DERIV_REDIRECT_URI (must be a valid https:// URL)';
      case 'invalid_session_secret':
        return 'missing or invalid SESSION_SECRET';
      default:
        return 'missing or invalid OAuth environment variables';
    }
  }

  async function loadOAuthAccounts() {
    const previousMode = state.authMode;
    state.authMode = 'oauth';
    try {
      const payload = await apiRequest('/trading/v1/options/accounts', '', '');
      const accounts = getAccountsFromResponse(payload)
        .filter((account) => getAccountId(account))
        .sort((a, b) => getAccountType(a) === getAccountType(b) ? 0 : getAccountType(a) === 'demo' ? -1 : 1);
      if (!accounts.length) {
        throw new Error('No Options accounts were returned. Confirm that your Deriv authorization includes trade access.');
      }

      state.appId = '';
      state.token = '';
      try {
        clearSavedPat();
      } catch {
        // Ignore storage clear errors
      }
      els.token.value = '';
      setTokenVisibility(false);
      els.forgetSavedCredentials.hidden = true;
      els.rememberToken.checked = false;
      populateAccountPicker(accounts);
      els.connectionForm.hidden = true;
      if (els.oauthLogout) els.oauthLogout.hidden = false;
      setConnectionState('idle', 'Signed in · choose an account');
      return accounts;
    } catch (error) {
      state.authMode = previousMode;
      throw error;
    }
  }

  async function initializeOAuth() {
    const callbackUrl = new URL(window.location.href);
    const oauthErrorParam = callbackUrl.searchParams.get('oauth_error');
    const errorParam = callbackUrl.searchParams.get('error');
    const errorDescription = callbackUrl.searchParams.get('error_description');
    const code = callbackUrl.searchParams.get('code');
    const returnedState = callbackUrl.searchParams.get('state');

    const stripQuery = () => {
      callbackUrl.search = '';
      window.history.replaceState(null, '', `${callbackUrl.pathname}${callbackUrl.hash}`);
    };

    if (oauthErrorParam) {
      state.oauthCallbackAttempted = true;
      stripQuery();
      if (els.patFallback) els.patFallback.open = true;
      if (oauthErrorParam === 'not_configured') {
        let diagDetail = 'missing or invalid OAuth environment variables';
        try {
          const cfgResp = await fetch('/api/oauth/config', { credentials: 'same-origin' });
          const cfg = await readJsonResponse(cfgResp, 'OAuth configuration could not be read.');
          if (cfg && cfg.diagnostics) {
            diagDetail = formatOAuthDiagnosticsHint(cfg.diagnostics);
          }
        } catch {
          // Use fallback detail
        }
        if (els.oauthHint) els.oauthHint.textContent = `1-click Deriv OAuth is waiting on Vercel setting: ${diagDetail}. Use Personal Access Token below for now.`;
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        showToast('Deriv OAuth sign-in is not configured on this server. Use a Personal Access Token below.', 'error');
      } else {
        showToast('Deriv OAuth sign-in could not be started. Try again or use a Personal Access Token below.', 'error');
      }
      return;
    }

    if (errorParam) {
      state.oauthCallbackAttempted = true;
      stripQuery();
      const message = errorDescription
        ? `Deriv sign-in failed: ${errorDescription}`
        : 'Deriv sign-in was cancelled or denied.';
      showToast(message, 'error');
      logActivity('Sign-in cancelled', message, 'error');
      return;
    }

    if (code) {
      state.oauthCallbackAttempted = true;
      stripQuery();
      try {
        const response = await fetch('/api/oauth/exchange', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state: returnedState || '' })
        });
        const payload = await readJsonResponse(response, 'The OAuth service returned an unexpected response.');
        if (!response.ok) {
          if (payload && payload.code === 'pkce_missing' && els.patFallback) {
            els.patFallback.open = true;
          }
          throw new Error((payload && payload.error) || 'Could not complete Deriv sign-in.');
        }
        await loadOAuthAccounts();
        showToast('Signed in with Deriv. Choose an account to connect.', 'success');
        logActivity('Signed in', 'Deriv OAuth sign-in completed.');
      } catch (error) {
        const message = error.message || 'Could not complete Deriv sign-in.';
        showToast(message, 'error');
        logActivity('Sign-in failed', message, 'error');
      }
      return;
    }

    if (returnedState) {
      state.oauthCallbackAttempted = true;
      stripQuery();
      showToast('Deriv sign-in did not return an authorization code. Please try again.', 'error');
      return;
    }

    try {
      const configResponse = await fetch('/api/oauth/config', { credentials: 'same-origin' });
      let config = null;
      try {
        config = await readJsonResponse(configResponse, 'OAuth configuration could not be read.');
      } catch {
        // Non-JSON response (e.g., 404 HTML page from static server)
      }
      if (configResponse.status === 503) {
        const detail = formatOAuthDiagnosticsHint(config && config.diagnostics);
        if (els.oauthHint) els.oauthHint.textContent = `1-click Deriv OAuth is waiting on Vercel setting: ${detail}. Use Personal Access Token below for now.`;
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        if (els.patFallback) els.patFallback.open = true;
        return;
      }
      if (!configResponse.ok || !config || !config.enabled) {
        if (els.oauthHint) els.oauthHint.textContent = 'OAuth sign-in requires the hosted Vercel deployment. Use a Personal Access Token below.';
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        if (els.patFallback) els.patFallback.open = true;
        return;
      }
      if (els.oauthLogin) {
        els.oauthLogin.hidden = false;
        els.oauthLogin.href = config.startUrl || '/api/oauth/start';
        resetOAuthLoginButton();
      }
      if (els.patFallback) els.patFallback.open = false;
      if (els.oauthHint) {
        els.oauthHint.textContent = 'Sign in on Deriv’s secure website to load and connect your demo or real accounts in one click.';
      }
    } catch {
      if (els.oauthHint) els.oauthHint.textContent = 'OAuth sign-in requires the hosted Vercel deployment. Use a Personal Access Token below.';
      if (els.oauthLogin) els.oauthLogin.hidden = true;
      if (els.patFallback) els.patFallback.open = true;
      return;
    }

    try {
      const sessionResponse = await fetch('/api/oauth/session', { credentials: 'same-origin' });
      if (!sessionResponse.ok) return;
      const payload = await readJsonResponse(sessionResponse, 'The OAuth service returned an unexpected response.');
      if (payload && payload.authenticated) await loadOAuthAccounts();
    } catch {
      // Ignore transient session checks on startup
    }
  }

  async function signOutOAuth() {
    try {
      const response = await fetch('/api/oauth/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
      const payload = await readJsonResponse(response, 'The OAuth service returned an unexpected response.');
      if (!response.ok) throw new Error((payload && payload.error) || 'Could not sign out.');
      state.authMode = '';
      state.appId = '';
      state.token = '';
      state.accounts = [];
      state.lastAccount = null;
      els.accountSelect.replaceChildren();
      els.accountPick.hidden = true;
      els.connectionForm.hidden = false;
      if (els.oauthLogout) els.oauthLogout.hidden = true;
      setConnectionState('idle', 'Not connected');
      showToast('Signed out of Deriv.', 'success');
      logActivity('Signed out', 'Deriv OAuth session ended.');
    } catch (error) {
      showToast(error.message || 'Could not sign out.', 'error');
    }
  }

  function selectedAccount() {
    return state.accounts.find((account) => getAccountId(account) === els.accountSelect.value) || null;
  }

  function rememberSelectedAccount() {
    if (state.authMode !== 'pat' || !els.rememberToken.checked || !els.accountSelect.value) return;
    try {
      sessionStorage.setItem(PAT_SESSION_KEYS.accountId, els.accountSelect.value);
    } catch {
      showToast('Could not remember the selected account for this tab.', 'error');
    }
  }

  function socketRequest(payload, timeoutMs = 12000) {
    if (!state.socket || state.socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Deriv connection is not open.'));
    }
    const reqId = ++state.requestSequence;
    const request = { ...payload, req_id: reqId };
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        state.pending.delete(reqId);
        reject(new Error('Deriv did not respond in time.'));
      }, timeoutMs);
      state.pending.set(reqId, {
        resolve: (message) => { window.clearTimeout(timeout); resolve(message); },
        reject: (error) => { window.clearTimeout(timeout); reject(error); }
      });
      try {
        state.socket.send(JSON.stringify(request));
      } catch (error) {
        window.clearTimeout(timeout);
        state.pending.delete(reqId);
        reject(error);
      }
    });
  }

  function stopPingTimer() {
    if (state.pingTimer) {
      window.clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
  }

  function startPingTimer(socket) {
    stopPingTimer();
    state.pingTimer = window.setInterval(() => {
      if (state.socket !== socket || socket.readyState !== WebSocket.OPEN) {
        stopPingTimer();
        return;
      }
      socketRequest({ ping: 1 }).catch(() => {});
    }, 25000);
  }

  function clearPending(error) {
    for (const pending of state.pending.values()) pending.reject(error);
    state.pending.clear();
  }

  function parseSocketMessage(event) {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      logActivity('Invalid response', 'Deriv sent a response that could not be read.', 'error');
      return;
    }

    const handledByPending = Boolean(message.req_id && state.pending.has(message.req_id));
    if (handledByPending) {
      const pending = state.pending.get(message.req_id);
      state.pending.delete(message.req_id);
      if (message.error) {
        const err = new Error(message.error.message || 'Deriv request failed.');
        err.isApiError = true;
        err.code = message.error.code || '';
        pending.reject(err);
      } else {
        pending.resolve(message);
      }
    } else if (message.error) {
      const errMsg = message.error.message || 'An unexpected API error occurred.';
      logActivity('Deriv error', errMsg, 'error');
      showToast(errMsg, 'error');
    }

    if (message.msg_type === 'balance' && message.balance) updateBalance(message.balance);
    if (message.msg_type === 'proposal_open_contract' && message.proposal_open_contract) {
      processContract(message.proposal_open_contract, message.subscription && message.subscription.id);
    }
    if (message.msg_type === 'tick' && message.tick) handlePriceTick(message.tick);
  }

  function getSymbolTicks(symbol) {
    if (state.chartSymbol === symbol && state.chartTicks.length) {
      return state.chartTicks;
    }
    const stream = state.botTickStreams.get(symbol);
    return stream ? stream.ticks : [];
  }

  function getLatestChartTick(symbol) {
    const ticks = getSymbolTicks(symbol);
    return ticks.length ? ticks[ticks.length - 1] : null;
  }

  function setPriceChartStatus(message, tone = '') {
    state.chartStatus = message;
    els.chartStatus.textContent = message;
    els.chartStatusDot.className = `status-dot${tone === 'live' ? ' connected' : tone === 'error' ? ' error' : tone === 'loading' ? ' connecting' : ''}`;
  }

  function createChartElement(tag, attributes = {}, text = '') {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    if (text) element.textContent = text;
    return element;
  }

  function formatChartPrice(value, decimalPlaces = 5) {
    return Number(value).toLocaleString(undefined, {
      minimumFractionDigits: Math.min(decimalPlaces, 2),
      maximumFractionDigits: Math.min(Math.max(decimalPlaces, 2), 8)
    });
  }

  function chartBarrierPrice(entryPrice, barrier) {
    const valueText = String(barrier || '').trim();
    const value = Number(valueText);
    if (!valueText || !Number.isFinite(value)) return null;
    return /^[+-]/.test(valueText) ? entryPrice + value : value;
  }

  function getPriceChartBarriers(symbol, currentPrice) {
    const barriers = [];
    for (const [id, record] of state.contracts) {
      if (record.settled || record.symbol !== symbol || /^DIGIT/.test(record.contractType || '') ||
          !Number.isFinite(record.entryPrice)) continue;
      for (const [index, rawBarrier] of [record.barrier, record.barrierTwo].entries()) {
        const price = chartBarrierPrice(record.entryPrice, rawBarrier);
        if (price !== null) barriers.push({
          price,
          label: `${record.contractType || 'Open'} #${id}${index ? ' · B2' : ''}`,
          kind: 'active'
        });
      }
    }

    if (Number.isFinite(currentPrice) && els.market.value === symbol) {
      if (els.tradeMode.value === 'hedge') {
        const pairType = els.hedgePair ? els.hedgePair.value : 'rise_fall';
        if (pairType === 'higher_lower') {
          const pair = selectedHedgePair();
          const legALabel = pair ? pair.legALabel : 'Higher';
          const legBLabel = pair ? pair.legBLabel : 'Lower';
          const legSpecs = [
            { label: legALabel, rawList: [els.higherBarrier.value.trim(), els.higherBarrierTwo.value.trim()] },
            { label: legBLabel, rawList: [els.lowerBarrier.value.trim(), els.lowerBarrierTwo.value.trim()] }
          ];
          for (const spec of legSpecs) {
            for (const [index, rawBarrier] of spec.rawList.entries()) {
              const price = chartBarrierPrice(currentPrice, rawBarrier);
              if (price !== null) barriers.push({
                price,
                label: `${spec.label} · configured${index ? ' · B2' : ''}`,
                kind: 'configured'
              });
            }
          }
        }
      } else {
        const metadata = selectedContractMetadata();
        if (!metadata || !/^DIGIT/.test(metadata.contract_type || '')) {
          const label = metadata ? contractSummary(metadata) : 'Selected';
          for (const [index, rawBarrier] of [els.barrier.value.trim(), els.barrierTwo.value.trim()].entries()) {
            const price = chartBarrierPrice(currentPrice, rawBarrier);
            if (price !== null) barriers.push({
              price,
              label: `${label} · configured${index ? ' · B2' : ''}`,
              kind: 'configured'
            });
          }
        }
      }
    }
    return barriers.slice(0, 8);
  }

  function renderPriceChart() {
    const symbol = els.market.value;
    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    els.chartMarketName.textContent = symbolInfo ? `${symbolInfo.name} · ${symbol}` : 'Select a market in Bot Builder';
    const ticks = state.chartSymbol === symbol ? state.chartTicks : [];
    const hasTicks = ticks.length > 0;
    if (hasTicks) els.priceChart.removeAttribute('hidden');
    else els.priceChart.setAttribute('hidden', '');
    els.chartEmpty.hidden = hasTicks;
    if (!hasTicks) {
      els.chartLastPrice.textContent = '—';
      els.chartEmpty.textContent = state.connected
        ? (symbol ? `Waiting for live prices for ${symbol}…` : 'Choose a market in Bot Builder to start the live price chart.')
        : 'Connect a Deriv account to start the live price chart.';
      return;
    }

    const currentPrice = ticks[ticks.length - 1].quote;
    const decimalPlaces = (ticks[ticks.length - 1].displayQuote.split('.')[1] || '').length;
    els.chartLastPrice.textContent = formatChartPrice(currentPrice, decimalPlaces);
    const barriers = getPriceChartBarriers(symbol, currentPrice);
    const prices = ticks.map((tick) => tick.quote).concat(barriers.map((barrier) => barrier.price));
    let minimum = Math.min(...prices);
    let maximum = Math.max(...prices);
    const padding = Math.max((maximum - minimum) * 0.12, Math.abs(currentPrice) * 0.00002, 0.000001);
    minimum -= padding;
    maximum += padding;

    const left = 78;
    const right = 824;
    const top = 18;
    const bottom = 292;
    const plotHeight = bottom - top;
    const yFor = (price) => bottom - ((price - minimum) / (maximum - minimum)) * plotHeight;
    const xFor = (index) => ticks.length === 1 ? right : left + (right - left) * index / (ticks.length - 1);
    const points = ticks.map((tick, index) => `${xFor(index).toFixed(2)},${yFor(tick.quote).toFixed(2)}`).join(' ');
    els.chartPriceLine.setAttribute('points', points);
    els.chartLastMarker.setAttribute('cx', xFor(ticks.length - 1));
    els.chartLastMarker.setAttribute('cy', yFor(currentPrice));

    els.chartGrid.replaceChildren();
    for (let index = 0; index <= 4; index += 1) {
      const y = top + plotHeight * index / 4;
      const price = maximum - (maximum - minimum) * index / 4;
      els.chartGrid.append(
        createChartElement('line', { x1: left, x2: right, y1: y, y2: y, class: 'chart-grid-line' }),
        createChartElement('text', { x: left - 9, y: y + 4, class: 'chart-axis-label', 'text-anchor': 'end' }, formatChartPrice(price, decimalPlaces))
      );
    }

    els.chartBarrierLines.replaceChildren();
    for (const barrier of barriers) {
      const y = Math.max(top, Math.min(bottom, yFor(barrier.price)));
      const className = barrier.kind === 'active' ? 'chart-barrier-line active' : 'chart-barrier-line configured';
      els.chartBarrierLines.append(
        createChartElement('line', { x1: left, x2: right, y1: y, y2: y, class: className }),
        createChartElement('text', {
          x: right - 5,
          y: Math.max(top + 10, y - 5),
          class: `chart-barrier-label ${barrier.kind}`,
          'text-anchor': 'end'
        }, `${barrier.label} · ${formatChartPrice(barrier.price, decimalPlaces)}`)
      );
    }

    els.chartTradeMarkers.replaceChildren();
    for (const record of state.contracts.values()) {
      if (record.settled || record.symbol !== symbol || !Number.isFinite(record.entryPrice)) continue;
      const entryIndex = Number.isFinite(record.entryEpoch)
        ? Math.max(0, ticks.findIndex((tick) => tick.epoch >= record.entryEpoch))
        : ticks.length - 1;
      const markerX = xFor(entryIndex < 0 ? 0 : entryIndex);
      const markerY = yFor(record.entryPrice);
      els.chartTradeMarkers.append(
        createChartElement('line', { x1: markerX, x2: markerX, y1: top, y2: bottom, class: 'chart-entry-line' }),
        createChartElement('circle', { cx: markerX, cy: markerY, r: 4, class: 'chart-entry-marker' })
      );
    }
  }

  function handlePriceTick(tick) {
    const symbol = tick.symbol || state.chartSymbol;
    const quote = Number(tick.quote);
    if (!symbol || !Number.isFinite(quote)) return;
    const tickItem = {
      quote,
      displayQuote: String(tick.quote),
      epoch: Number.isFinite(Number(tick.epoch)) ? Number(tick.epoch) : Date.now() / 1000
    };
    const pipSize = Number(tick.pip_size);

    if (symbol === state.chartSymbol) {
      state.chartTicks.push(tickItem);
      if (state.chartTicks.length > 100) state.chartTicks.shift();
      setPriceChartStatus(`Live price feed · ${symbol}`, 'live');
      renderPriceChart();
    }

    const stream = state.botTickStreams.get(symbol);
    if (stream) {
      if (Number.isFinite(pipSize) && pipSize > 0) stream.pipSize = pipSize;
      stream.ticks.push(tickItem);
      if (stream.ticks.length > 100) stream.ticks.shift();
    } else if (symbol === state.chartSymbol && Number.isFinite(pipSize) && pipSize > 0) {
      state.botTickStreams.set(symbol, {
        ticks: [],
        subscriptionId: '',
        pipSize,
        subscribing: false
      });
    }

    onSymbolTickForBots(symbol, tickItem);
  }

  async function updatePriceChartSubscription() {
    const requestId = ++state.chartRequestSequence;
    const socket = state.socket;
    const symbol = els.market.value;
    const previousSubscription = state.chartSubscriptionId;
    state.chartSubscriptionId = '';
    state.chartSymbol = symbol || '';
    state.chartTicks = [];

    if (previousSubscription && socket && socket.readyState === WebSocket.OPEN) {
      socketRequest({ forget: previousSubscription }).catch((error) => {
        logActivity('Chart feed cleanup failed', error.message, 'error');
      });
    }
    if (!state.connected || !symbol || !socket || socket.readyState !== WebSocket.OPEN) {
      setPriceChartStatus(state.connected ? 'Choose a market to view live prices.' : 'Connect an account to see live prices.');
      renderPriceChart();
      return;
    }

    setPriceChartStatus(`Starting live feed for ${symbol}…`, 'loading');
    renderPriceChart();
    try {
      const response = await socketRequest({ ticks: symbol, subscribe: 1 });
      const subscriptionId = response.subscription && response.subscription.id;
      if (requestId !== state.chartRequestSequence || state.socket !== socket || state.chartSymbol !== symbol) {
        if (subscriptionId) socketRequest({ forget: subscriptionId }).catch(() => {});
        return;
      }
      state.chartSubscriptionId = subscriptionId || '';
      setPriceChartStatus(`Live price feed · ${symbol}`, 'live');
      renderPriceChart();
    } catch (error) {
      if (requestId !== state.chartRequestSequence || state.socket !== socket) return;
      setPriceChartStatus(`Live chart unavailable: ${error.message}`, 'error');
      renderPriceChart();
    }
  }

  function accountCurrency(account) {
    return account && (account.currency || account.account_currency) || '';
  }

  function recoverPatCredentialsFromSession() {
    if (state.authMode === 'oauth') return true;
    if (state.token && state.appId) return true;
    try {
      const savedAppId = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.appId));
      const savedToken = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.token)).replace(/^bearer\s+/i, '');
      if (savedAppId && savedToken) {
        state.appId = savedAppId;
        state.token = savedToken;
        return true;
      }
    } catch {
      // Ignore sessionStorage read failures
    }
    return false;
  }

  async function connectAccount(options = {}) {
    const preserveSessionRisk = Boolean(options && options.preserveSessionRisk === true);
    if (state.connecting || state.connected || connectPromptOpen) return;
    rememberSelectedAccount();
    const account = selectedAccount();
    if (!account) {
      showToast('Choose a Deriv account first.', 'error');
      return;
    }
    const type = getAccountType(account);
    if (type === 'real') {
      connectPromptOpen = true;
      els.connect.disabled = true;
      let accepted = false;
      try {
        accepted = await showConfirmModal({
          title: 'Connect real account?',
          message: 'You selected a REAL Deriv account. Bots you start may place trades using real funds. Continue connecting?',
          confirmLabel: 'Connect real account',
          danger: true
        });
      } finally {
        connectPromptOpen = false;
        els.connect.disabled = false;
      }
      if (!accepted || state.connecting || state.connected) return;
    }
    if (state.authMode !== 'oauth' && !recoverPatCredentialsFromSession()) {
      showToast('Load your saved accounts before connecting. If your token expired, enter it again.', 'error');
      return;
    }

    state.account = account;
    state.lastAccount = account;
    state.connecting = true;
    state.manualDisconnect = false;
    setConnectionState('connecting', 'Connecting…');
    els.connect.disabled = true;
    els.connect.textContent = 'Connecting…';
    try {
      const accountId = encodeURIComponent(getAccountId(account));
      const result = await apiRequest(`/trading/v1/options/accounts/${accountId}/otp`, state.token, state.appId, { method: 'POST' });
      const url = result && result.data && result.data.url;
      if (!url || !url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
        throw new Error('Deriv returned an unexpected WebSocket URL. No connection was opened.');
      }
      await openSocket(url, type, { preserveSessionRisk });
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv connection request timed out. Try again.' : error.message;
      if (state.authMode === 'oauth' && error && error.status === 401) {
        resetExpiredOAuthSession();
      }
      showToast(message, 'error');
      logActivity('Connection failed', message, 'error');
      state.connecting = false;
      state.account = null;
      setConnectionState('error', state.authMode ? 'Connection failed' : 'Not connected');
    } finally {
      els.connect.disabled = false;
      els.connect.innerHTML = 'Connect account <span aria-hidden="true">→</span>';
    }
  }

  async function maybeAutoReconnect() {
    if (state.reconnecting || state.connecting || state.manualDisconnect) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const targetAccount = state.account || state.lastAccount;
    if (!targetAccount) return;
    if (state.socket && state.socket.readyState === WebSocket.OPEN && state.connected) return;
    if (state.authMode !== 'oauth' && !recoverPatCredentialsFromSession()) return;

    const targetAccountId = getAccountId(targetAccount);
    const preserveSessionRisk = Boolean(state.connectedAccountId && targetAccountId === state.connectedAccountId);

    if (state.connected) {
      handleDisconnect('Connection interrupted while inactive.');
    }

    state.reconnecting = true;
    state.account = targetAccount;
    state.connecting = true;
    setConnectionState('connecting', 'Reconnecting…');
    try {
      const accountId = encodeURIComponent(targetAccountId);
      const result = await apiRequest(`/trading/v1/options/accounts/${accountId}/otp`, state.token, state.appId, { method: 'POST' });
      const url = result && result.data && result.data.url;
      if (!url || !url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
        throw new Error('Deriv returned an unexpected WebSocket URL while reconnecting.');
      }
      await openSocket(url, getAccountType(targetAccount), { preserveSessionRisk });
      logActivity('Reconnected', `Restored connection for ${targetAccountId}.`);
      showToast('Deriv connection restored.', 'success');
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv reconnection timed out.' : error.message;
      if (state.authMode === 'oauth' && error && error.status === 401) {
        resetExpiredOAuthSession();
        showToast(message, 'error');
      }
      logActivity('Reconnect failed', message, 'error');
      state.connecting = false;
      state.account = null;
      setConnectionState('error', state.authMode ? 'Reconnect failed' : 'Not connected');
    } finally {
      state.reconnecting = false;
    }
  }

  function openSocket(url, accountType, { preserveSessionRisk = false } = {}) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new WebSocket(url);
      state.socket = socket;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        socket.close();
        reject(new Error('Deriv WebSocket connection timed out.'));
      }, 15000);

      socket.onopen = async () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        state.connected = true;
        state.connecting = false;
        state.sessionReady = false;
        state.sessionIssue = '';
        scheduleQuoteUpdate();
        state.liveConfirmed = false;
        const accountId = getAccountId(state.account);
        const keepRisk = Boolean(preserveSessionRisk) && Boolean(accountId) && state.connectedAccountId === accountId;
        if (!keepRisk) {
          state.riskLocked = false;
          state.riskLockReason = '';
          state.sessionPnl = 0;
          state.peakSessionPnl = 0;
          state.consecutiveLosses = 0;
        }
        state.connectedAccountId = accountId;
        renderRiskLockBanner();
        state.openPositions = 0;
        state.currency = accountCurrency(state.account);
        els.connectionForm.hidden = true;
        els.accountPick.hidden = true;
        els.connectedSummary.hidden = false;
        $('#connected-account-name').textContent = `${accountType === 'demo' ? 'Demo' : 'Real'} account connected`;
        $('#connected-account-detail').textContent = `${accountId}${state.currency ? ` · ${state.currency}` : ''}`;
        els.accountLabel.textContent = `${accountType === 'demo' ? 'Demo' : 'Real'} account · ${accountId}`;
        els.lossLimit.value = String(state.lossLimit);
        updateCurrencyLabels();
        setConnectionState(accountType, 'Connected');
        logActivity('Connected', `${accountType === 'demo' ? 'Demo' : 'Real'} account ${accountId}.`);
        els.token.value = '';
        setTokenVisibility(false);
        startPingTimer(socket);
        try {
          await initializeSession();
          resolve();
        } catch (error) {
          showToast(error.message, 'error');
          logActivity('Initialization failed', error.message, 'error');
          resolve();
        }
      };

      socket.onmessage = parseSocketMessage;
      socket.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error('Could not establish the Deriv WebSocket. Check your App ID, account access, and connection.'));
        }
      };
      socket.onclose = () => {
        window.clearTimeout(timeout);
        if (state.socket !== socket) return;
        stopPingTimer();
        clearPending(new Error('Deriv connection closed.'));
        if (state.connecting && !state.connected) {
          if (!settled) {
            settled = true;
            reject(new Error('Deriv closed the connection before it was ready. The one-time password may have expired; try again.'));
          }
          return;
        }
        if (state.connected) handleDisconnect(state.manualDisconnect ? 'Disconnected by user.' : 'Connection closed. Bots were stopped.');
      };
    });
  }

  function renderMarketsSelect(symbols, preferredSymbol = '') {
    const previousSymbol = preferredSymbol || els.market.value;
    state.symbols = symbols
      .map((item) => ({
        symbol: item.underlying_symbol || item.symbol,
        name: item.underlying_symbol_name || item.display_name || item.underlying_symbol || item.symbol,
        market: item.market_display_name || item.market || 'Other markets',
        submarket: item.submarket_display_name || item.submarket || '',
        exchangeOpen: !(item.exchange_is_open === false || item.exchange_is_open === 0 || item.exchange_is_open === '0' || item.exchange_is_open === 'false' || item.exchange_is_open === 'closed'),
        suspended: item.is_trading_suspended === true || item.is_trading_suspended === 1 || item.is_trading_suspended === '1' || item.is_trading_suspended === 'true'
      }))
      .filter((item) => item.symbol && item.name && !item.suspended)
      .map(({ symbol, name, market, submarket, exchangeOpen }) => ({ symbol, name, market, submarket, exchangeOpen }))
      .sort((a, b) => Number(b.exchangeOpen) - Number(a.exchangeOpen) || a.name.localeCompare(b.name));
    els.market.replaceChildren();
    const marketGroups = new Map();
    for (const item of state.symbols) {
      const groupName = [friendlyLabel(item.market), friendlyLabel(item.submarket)].filter(Boolean).join(' · ');
      if (!marketGroups.has(groupName)) {
        const group = document.createElement('optgroup');
        group.label = groupName || 'Other markets';
        marketGroups.set(groupName, group);
      }
      const option = document.createElement('option');
      option.value = item.symbol;
      option.textContent = `${item.name} (${item.symbol})${item.exchangeOpen ? '' : ' · Market closed'}`;
      option.disabled = !item.exchangeOpen;
      marketGroups.get(groupName).append(option);
    }
    for (const group of marketGroups.values()) els.market.append(group);
    els.market.disabled = state.symbols.length === 0;
    if (previousSymbol && state.symbols.some((item) => item.symbol === previousSymbol && item.exchangeOpen)) {
      els.market.value = previousSymbol;
    } else {
      const firstOpen = state.symbols.find((item) => item.exchangeOpen);
      if (firstOpen) els.market.value = firstOpen.symbol;
    }
  }

  async function refreshActiveSymbols(preferredSymbol = '') {
    const symbols = await fetchPublicActiveSymbols();
    renderMarketsSelect(symbols, preferredSymbol);
    if (!state.symbols.length) throw new Error('Deriv did not return any active markets. Check your account and try reconnecting.');
    return state.symbols;
  }

  async function initializeSession() {
    const connection = state.socket;
    if (!connection || !state.connected) return;
    try {
      const balanceResponse = await socketRequest({ balance: 1, subscribe: 1 });
      if (state.socket !== connection || !state.connected) return;
      if (balanceResponse.balance) updateBalance(balanceResponse.balance);
    } catch (error) {
      if (state.socket !== connection || !state.connected) return;
      logActivity('Balance unavailable', error.message, 'error');
    }
    try {
      const portfolioResponse = await socketRequest({ portfolio: 1 });
      if (state.socket !== connection || !state.connected) return;
      const contracts = portfolioResponse.portfolio && portfolioResponse.portfolio.contracts;
      if (!Array.isArray(contracts)) throw new Error('Deriv returned an unexpected portfolio response.');
      state.openPositions = 0;
      for (const contract of contracts) {
        if (!contract.contract_id) continue;
        const id = String(contract.contract_id);
        if (!state.contracts.has(id)) {
          state.contracts.set(id, {
            botId: null,
            settled: false,
            trackPnl: false,
            contractType: contract.contract_type || 'Contract',
            symbol: contract.underlying || contract.underlying_symbol || '',
            symbolName: contract.underlying || contract.underlying_symbol || 'Existing position',
            stake: Number(contract.buy_price) || 0,
            profit: Number(contract.profit) || 0,
            status: contract.status || 'Open',
            existing: true
          });
          state.openPositions += 1;
        }
      }
      for (const contract of contracts) {
        if (state.socket !== connection || !state.connected) return;
        if (!contract.contract_id) continue;
        try {
          await watchContract(contract.contract_id, null);
        } catch (error) {
          if (state.socket !== connection || !state.connected) return;
          logActivity('Position sync warning', `Contract #${contract.contract_id}: ${error.message}`, 'error');
        }
      }
      if (state.socket !== connection || !state.connected) return;
      logActivity('Portfolio synced', `${state.openPositions} existing open position${state.openPositions === 1 ? '' : 's'} found.`);
      renderOpenContracts();
    } catch (error) {
      if (state.socket !== connection || !state.connected) return;
      state.sessionReady = false;
      state.sessionIssue = 'Portfolio sync failed';
      showToast(`Could not verify existing positions. Bot starts are disabled; reconnect before trading. ${error.message}`, 'error');
      logActivity('Portfolio sync failed', error.message, 'error');
      setConnectionState(getAccountType(state.account), 'Connected · sync failed');
      scheduleQuoteUpdate();
      return;
    }
    try {
      await refreshActiveSymbols();
      if (state.socket !== connection || !state.connected) return;
      logActivity('Markets ready', `${state.symbols.length} active markets loaded.`);
    } catch (error) {
      if (state.socket !== connection || !state.connected) return;
      state.sessionIssue = 'Markets unavailable';
      logActivity('Markets unavailable', error.message, 'error');
      showToast(error.message, 'error');
      setConnectionState(getAccountType(state.account), 'Connected · markets unavailable');
      scheduleQuoteUpdate();
      return;
    }
    updatePriceChartSubscription();
    if (!await loadMarketContracts(true)) return;
    if (state.socket !== connection || !state.connected) return;
    state.sessionIssue = '';
    state.sessionReady = true;
    setConnectionState(getAccountType(state.account), state.riskLocked ? 'Connected · risk guard active' : 'Connected');
    renderBots();
    updateSummary();
    scheduleQuoteUpdate();
  }

  function friendlyLabel(value) {
    return String(value || '').replace(/_/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  }

  function fetchPublicActiveSymbols() {
    return requestPublicData({ active_symbols: 'brief' }, 'active_symbols');
  }

  function closePublicSocket(reason = 'Public market-data connection closed.') {
    if (state.publicSocket) {
      const sock = state.publicSocket;
      state.publicSocket = null;
      publicSocketPromise = null;
      try {
        sock.close();
      } catch {
        // Ignore close errors
      }
    }
    publicSocketPromise = null;
    if (state.publicPending.size) {
      const err = new Error(reason);
      for (const pending of state.publicPending.values()) pending.reject(err);
      state.publicPending.clear();
    }
  }

  function ensurePublicSocket() {
    if (state.publicSocket) {
      if (state.publicSocket.readyState === WebSocket.OPEN) {
        publicSocketPromise = null;
        return Promise.resolve(state.publicSocket);
      }
      if (state.publicSocket.readyState === WebSocket.CONNECTING && publicSocketPromise) {
        return publicSocketPromise;
      }
      state.publicSocket = null;
      publicSocketPromise = null;
    } else if (publicSocketPromise) {
      publicSocketPromise = null;
    }

    publicSocketPromise = new Promise((resolve, reject) => {
      const socket = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public');
      state.publicSocket = socket;
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        if (state.publicSocket === socket) {
          state.publicSocket = null;
          publicSocketPromise = null;
        }
        try { socket.close(); } catch { /* ignore */ }
        reject(new Error('Deriv public market connection timed out.'));
      }, 12000);

      socket.onopen = () => {
        publicSocketPromise = null;
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (state.publicSocket === socket && socket.readyState === WebSocket.OPEN) {
          resolve(socket);
        } else {
          try { socket.close(); } catch { /* ignore */ }
          reject(new Error('Deriv public market connection was replaced.'));
        }
      };

      socket.onmessage = (event) => {
        let response;
        try {
          response = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!response.req_id || !state.publicPending.has(response.req_id)) return;
        const pending = state.publicPending.get(response.req_id);
        state.publicPending.delete(response.req_id);
        if (response.error) {
          const err = new Error(response.error.message || 'Deriv public data request failed.');
          err.isApiError = true;
          err.code = response.error.code || '';
          pending.reject(err);
          return;
        }
        if (response[pending.resultField] === undefined) {
          pending.reject(new Error(`Deriv returned an unexpected ${pending.resultField} response.`));
          return;
        }
        pending.resolve(response[pending.resultField]);
      };

      socket.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          if (state.publicSocket === socket) {
            state.publicSocket = null;
            publicSocketPromise = null;
          }
          reject(new Error("Could not connect to Deriv's public data feed."));
        }
      };

      socket.onclose = () => {
        window.clearTimeout(timeout);
        if (state.publicSocket === socket) {
          state.publicSocket = null;
          publicSocketPromise = null;
        }
        if (!settled) {
          settled = true;
          reject(new Error('Deriv closed the public market-data connection.'));
        }
        for (const [reqId, pending] of state.publicPending.entries()) {
          if (pending.socket === socket) {
            state.publicPending.delete(reqId);
            pending.reject(new Error('Deriv closed the public market-data connection.'));
          }
        }
      };
    });

    return publicSocketPromise;
  }

  async function requestPublicData(payload, resultField) {
    const socket = await ensurePublicSocket();
    const reqId = ++state.requestSequence;
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        state.publicPending.delete(reqId);
        reject(new Error('Deriv public market request timed out.'));
      }, 12000);
      state.publicPending.set(reqId, {
        socket,
        resultField,
        resolve: (value) => { window.clearTimeout(timeout); resolve(value); },
        reject: (error) => { window.clearTimeout(timeout); reject(error); }
      });
      try {
        socket.send(JSON.stringify({ ...payload, req_id: reqId }));
      } catch (error) {
        window.clearTimeout(timeout);
        state.publicPending.delete(reqId);
        reject(new Error(`Could not request Deriv public data: ${error.message}`));
      }
    });
  }

  async function loadMarketContracts(notify = true) {
    const requestId = ++state.marketRequestSequence;
    const symbol = els.market.value;
    state.sessionReady = false;
    state.sessionIssue = '';
    scheduleQuoteUpdate();
    state.marketContracts = [];
    state.hedgeOptions = [];
    els.barrier.value = '';
    els.barrierTwo.value = '';
    els.higherBarrier.value = '';
    els.higherBarrierTwo.value = '';
    els.lowerBarrier.value = '';
    els.lowerBarrierTwo.value = '';
    els.contractType.replaceChildren(new Option('Loading contract types…', ''));
    els.contractType.disabled = true;
    els.hedgeExpiry.replaceChildren(new Option('Loading hedge durations…', ''));
    els.hedgeExpiry.disabled = true;
    els.duration.disabled = true;
    els.durationUnit.disabled = true;
    els.barrierFields.hidden = true;
    els.hedgeBarrierFields.hidden = true;
    renderBots();
    if (!symbol) return false;
    try {
      const response = await requestPublicData({ contracts_for: symbol }, 'contracts_for');
      if (requestId !== state.marketRequestSequence) return false;
      const available = response && response.available;
      if (!Array.isArray(available)) throw new Error('Deriv did not return contract availability for this market.');
      state.marketContracts = available
        .map((item, index) => ({
          ...item,
          supported: item.expiry_type !== 'no_expiry' && SUPPORTED_CONTRACT_TYPES.has(item.contract_type),
          optionKey: `${item.contract_type}:${item.expiry_type}:${index}`
        }));
      if (!state.marketContracts.some((item) => item.supported)) throw new Error('No supported expiring contract types are available for this market.');
      renderContractChoices();
      state.sessionIssue = '';
      state.sessionReady = true;
      setConnectionState(getAccountType(state.account), 'Connected');
      renderBots();
      scheduleQuoteUpdate();
      if (notify) logActivity('Contract types ready', `${state.marketContracts.length} contract choices loaded for ${symbol}.`);
      return true;
    } catch (error) {
      if (requestId !== state.marketRequestSequence) return false;
      state.sessionIssue = 'Contract types unavailable';
      state.sessionReady = false;
      setConnectionState(getAccountType(state.account), 'Connected · contract types unavailable');
      renderContractChoices();
      renderBots();
      scheduleQuoteUpdate();
      if (notify) {
        logActivity('Contract types unavailable', `${symbol}: ${error.message}`, 'error');
        showToast(error.message, 'error');
      }
      return false;
    }
  }

  function renderContractChoices() {
    const groups = new Map();
    for (const optionData of state.marketContracts) {
      const category = optionData.contract_category || 'other';
      if (!groups.has(category)) groups.set(category, document.createElement('optgroup'));
      const option = document.createElement('option');
      option.value = optionData.optionKey;
      const contractName = CONTRACT_NAMES[optionData.contract_type] || friendlyLabel(optionData.contract_type);
      const unsupportedReason = optionData.expiry_type === 'no_expiry' ? 'non-expiring type not supported' : 'advanced type not supported';
      option.textContent = `${contractName} · ${expiryLabel(optionData.expiry_type)}${optionData.supported ? '' : ` · ${unsupportedReason}`}`;
      option.disabled = !optionData.supported;
      groups.get(category).append(option);
    }
    els.contractType.replaceChildren();
    for (const [category, group] of groups) {
      group.label = CONTRACT_GROUP_NAMES[category] || friendlyLabel(category);
      els.contractType.append(group);
    }
    const supportedOptions = state.marketContracts.filter((item) => item.supported);
    els.contractType.disabled = supportedOptions.length === 0 || els.tradeMode.value === 'hedge';
    if (supportedOptions.length) els.contractType.value = supportedOptions[0].optionKey;
    renderHedgeExpiryChoices();
    updateTradeTypeFields(true);
  }

  function getDualLegPairOptions(pairType = 'rise_fall') {
    const supportedOptions = state.marketContracts.filter((item) => item.supported);
    const normalized = String(pairType || 'rise_fall').toLowerCase();
    const pairs = [];
    const seenExpiries = new Set();

    const addPair = (legA, legB, legALabel, legBLabel) => {
      if (!legA || !legB || seenExpiries.has(legA.expiry_type)) return;
      seenExpiries.add(legA.expiry_type);
      pairs.push({
        expiryType: legA.expiry_type,
        pairType: normalized,
        legA,
        legB,
        legALabel,
        legBLabel,
        higher: legA,
        lower: legB
      });
    };

    if (normalized === 'rise_fall') {
      const isRise = (m) => m.contract_type === 'CALL' && m.contract_category !== 'higherlower' && m.barrier_category !== 'euro_non_atm' && !(Number(m.barriers) > 0);
      const isFall = (m) => m.contract_type === 'PUT' && m.contract_category !== 'higherlower' && m.barrier_category !== 'euro_non_atm' && !(Number(m.barriers) > 0);
      for (const legA of supportedOptions.filter(isRise)) {
        const legB = supportedOptions.find((m) => isFall(m) && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Rise', 'Fall');
      }
    } else if (normalized === 'higher_lower') {
      for (const legA of supportedOptions.filter((m) => m.contract_type === 'HIGHER')) {
        const legB = supportedOptions.find((m) => m.contract_type === 'LOWER' && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Higher', 'Lower');
      }
      const isHlCall = (m) => m.contract_type === 'CALL' && (m.contract_category === 'higherlower' || m.barrier_category === 'euro_non_atm' || Number(m.barriers) > 0);
      const isHlPut = (m) => m.contract_type === 'PUT' && (m.contract_category === 'higherlower' || m.barrier_category === 'euro_non_atm' || Number(m.barriers) > 0);
      for (const legA of supportedOptions.filter(isHlCall)) {
        const legB = supportedOptions.find((m) => isHlPut(m) && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Higher', 'Lower');
      }
    } else if (normalized === 'even_odd') {
      for (const legA of supportedOptions.filter((m) => m.contract_type === 'DIGITEVEN')) {
        const legB = supportedOptions.find((m) => m.contract_type === 'DIGITODD' && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Even', 'Odd');
      }
    } else if (normalized === 'over_under') {
      for (const legA of supportedOptions.filter((m) => m.contract_type === 'DIGITOVER')) {
        const legB = supportedOptions.find((m) => m.contract_type === 'DIGITUNDER' && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Over', 'Under');
      }
    }

    return pairs;
  }

  function renderHedgeExpiryChoices() {
    const pairType = els.hedgePair ? els.hedgePair.value : 'rise_fall';
    const previousExpiry = els.hedgeExpiry.value;
    state.hedgeOptions = getDualLegPairOptions(pairType);
    els.hedgeExpiry.replaceChildren();
    for (const pair of state.hedgeOptions) {
      const option = document.createElement('option');
      option.value = pair.expiryType;
      option.textContent = expiryLabel(pair.expiryType);
      els.hedgeExpiry.append(option);
    }
    els.hedgeExpiry.disabled = state.hedgeOptions.length === 0;
    if (!state.hedgeOptions.length) {
      els.hedgeExpiry.replaceChildren(new Option('Dual-leg pair unavailable for this market', ''));
      return;
    }
    if (previousExpiry && state.hedgeOptions.some((p) => p.expiryType === previousExpiry)) {
      els.hedgeExpiry.value = previousExpiry;
    } else {
      const tickPair = state.hedgeOptions.find((p) => p.expiryType === 'tick');
      els.hedgeExpiry.value = tickPair ? 'tick' : state.hedgeOptions[0].expiryType;
    }
  }

  function expiryLabel(expiryType) {
    return ({ tick: 'Ticks', intraday: 'Intraday', daily: 'Daily' })[expiryType] || friendlyLabel(expiryType);
  }

  function selectedContractMetadata() {
    if (els.tradeMode.value === 'hedge') {
      const pair = selectedHedgePair();
      return pair ? pair.legA : null;
    }
    return state.marketContracts.find((item) => item.optionKey === els.contractType.value && item.supported) || null;
  }

  function selectedHedgePair() {
    if (!state.hedgeOptions.length) return null;
    return state.hedgeOptions.find((item) => item.expiryType === els.hedgeExpiry.value) || state.hedgeOptions[0];
  }

  function durationRange(metadata) {
    const parse = (value) => {
      const match = String(value || '').match(/^(\d+)([tsmhd])$/);
      return match ? { value: Number(match[1]), unit: match[2], base: Number(match[1]) * DURATION_FACTORS[match[2]] } : null;
    };
    const minimum = parse(metadata && metadata.min_contract_duration);
    const maximum = parse(metadata && metadata.max_contract_duration);
    return minimum && maximum ? { minimum, maximum } : null;
  }

  function durationUnits(metadata) {
    if (!metadata) return [];
    if (metadata.expiry_type === 'tick') return ['t'];
    if (metadata.expiry_type === 'daily') return ['d'];
    if (metadata.expiry_type === 'intraday') return ['s', 'm', 'h', 'd'];
    return [];
  }

  function unitDurationBounds(range, unit) {
    const factor = DURATION_FACTORS[unit];
    const min = Math.ceil(range.minimum.base / factor);
    const max = Math.floor(range.maximum.base / factor);
    return { min, max, valid: max >= min && max >= 1 };
  }

  function updateDurationConstraints(metadata) {
    const units = durationUnits(metadata);
    const previousUnit = els.durationUnit.value;
    const range = durationRange(metadata);
    els.durationUnit.replaceChildren();
    for (const unit of units) {
      const option = document.createElement('option');
      option.value = unit;
      option.textContent = ({ t: 'Ticks', s: 'Seconds', m: 'Minutes', h: 'Hours', d: 'Days' })[unit];
      if (range && !unitDurationBounds(range, unit).valid) option.disabled = true;
      els.durationUnit.append(option);
    }
    if (!units.length) {
      els.durationUnit.disabled = true;
      els.duration.disabled = true;
      return false;
    }
    let chosenUnit = units.includes(previousUnit) ? previousUnit : units[0];
    if (range && !unitDurationBounds(range, chosenUnit).valid) {
      const validUnit = units.find((unit) => unitDurationBounds(range, unit).valid);
      if (validUnit) chosenUnit = validUnit;
    }
    els.durationUnit.value = chosenUnit;
    els.durationUnit.disabled = false;
    els.duration.disabled = false;
    if (range) {
      const bounds = unitDurationBounds(range, chosenUnit);
      const safeMin = Math.max(1, bounds.min);
      const safeMax = Math.max(safeMin, bounds.max);
      els.duration.min = String(safeMin);
      els.duration.max = String(safeMax);
      const current = Number(els.duration.value);
      if (!Number.isFinite(current) || current < safeMin) {
        els.duration.value = String(safeMin);
      } else if (current > safeMax) {
        els.duration.value = String(safeMax);
      }
    }
    return true;
  }

  function contractBarrierCount(metadata) {
    if (!metadata) return 0;
    const category = metadata.contract_category;
    if (category === 'higherlower' || metadata.barrier_category === 'euro_non_atm') {
      return Math.max(1, Number(metadata.barriers) || 1);
    }
    if (['callput', 'updown', 'asian', 'reset', 'run', 'turbos'].includes(category)) return 0;
    if (metadata.contract_type === 'DIGITEVEN' || metadata.contract_type === 'DIGITODD') return 0;
    return Math.max(0, Number(metadata.barriers) || 0);
  }

  function configureBarrierInputs(primary, second, primaryField, secondField, metadata, placeholder = 'e.g. +0.50', isLowerLeg = false) {
    const count = contractBarrierCount(metadata);
    const digitContract = metadata && metadata.contract_category === 'digits';
    primaryField.hidden = count === 0;
    secondField.hidden = count < 2;
    primary.required = count > 0;
    second.required = count > 1;
    primary.placeholder = digitContract ? '0–9' : placeholder;
    second.placeholder = 'Second barrier';
    if (count > 0) {
      if (!primary.value) {
        if (digitContract) {
          primary.value = (isLowerLeg || (metadata && metadata.contract_type === 'DIGITUNDER')) ? '4' : '5';
        } else {
          primary.value = isLowerLeg
            ? (metadata.low_barrier || metadata.barrier || metadata.high_barrier || '')
            : (metadata.barrier || metadata.high_barrier || '');
        }
      }
    } else {
      primary.value = '';
    }
    if (count > 1) {
      if (!second.value) second.value = metadata.low_barrier || '';
    } else {
      second.value = '';
    }
    return count;
  }

  function barrierValidationMessage(label, metadata, primary, second) {
    const count = contractBarrierCount(metadata);
    if (count > 0 && (!primary || !Number.isFinite(Number(primary)))) {
      return `Enter a numeric barrier for the ${label} contract.`;
    }
    if (metadata.contract_category === 'digits' && count > 0 &&
        (!Number.isInteger(Number(primary)) || Number(primary) < 0 || Number(primary) > 9)) {
      return 'Digit contract barriers must be a whole number from 0 to 9.';
    }
    if (count > 1 && (!second || !Number.isFinite(Number(second)))) {
      return `Enter a numeric second barrier for the ${label} contract.`;
    }
    return '';
  }

  function validateBarrierSet(label, metadata, primary, second) {
    const message = barrierValidationMessage(label, metadata, primary, second);
    if (message) {
      showToast(message, 'error');
      return false;
    }
    return true;
  }

  function getBatchCount() {
    const raw = Number(els.batchCount ? els.batchCount.value : 1);
    if (!Number.isFinite(raw)) return 1;
    return Math.max(1, Math.min(10, Math.floor(raw)));
  }

  function getConfiguredPairStakes() {
    const currency = state.currency || 'USD';
    const totalStake = Number(els.stake.value);
    const asymmetric = Boolean(els.asymmetricStakeToggle && els.asymmetricStakeToggle.checked);
    const customA = asymmetric && els.stakeLegA ? els.stakeLegA.value : null;
    const customB = asymmetric && els.stakeLegB ? els.stakeLegB.value : null;
    return Strategy.splitPairStake(totalStake, currency, customA, customB);
  }

  function currentProposalPlans(action = 'all') {
    if (!state.connected || !state.socket) return { plans: [], error: 'Connect a Deriv account to request live payout estimates.' };
    if (!state.sessionReady) return { plans: [], error: 'Account setup is still loading. Try again when it is ready.' };
    const symbol = els.market.value;
    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (!symbolInfo) return { plans: [], error: 'Choose an available market.' };
    if (!symbolInfo.exchangeOpen) return { plans: [], error: 'This market is closed. Choose an open market for a live quote.' };
    const duration = Number(els.duration.value);
    const durationUnit = els.durationUnit.value;
    const durationInBaseUnits = duration * DURATION_FACTORS[durationUnit];
    if (!Number.isInteger(duration) || duration < 1 || !DURATION_FACTORS[durationUnit]) {
      return { plans: [], error: 'Enter a valid duration before requesting a quote.' };
    }
    const metadata = selectedContractMetadata();
    if (!metadata || !durationUnits(metadata).includes(durationUnit)) {
      return { plans: [], error: 'Choose a supported contract type and duration.' };
    }
    const range = durationRange(metadata);
    if (els.tradeMode.value !== 'hedge' && range &&
        (durationInBaseUnits < range.minimum.base || durationInBaseUnits > range.maximum.base)) {
      return { plans: [], error: `This contract duration must be between ${range.minimum.value}${range.minimum.unit} and ${range.maximum.value}${range.maximum.unit}.` };
    }

    const createPlan = (contractMetadata, contractStake, label, barrier, barrierTwo, legKey) => ({
      legKey,
      contractType: contractMetadata.contract_type,
      label,
      stake: contractStake,
      symbol,
      symbolName: symbolInfo.name,
      duration,
      durationUnit,
      barrier: barrier || '',
      barrierTwo: barrierTwo || ''
    });

    if (els.tradeMode.value === 'hedge') {
      const pair = selectedHedgePair();
      if (!pair) return { plans: [], error: 'Dual-leg contracts are unavailable for this market and pair type.' };
      const rangeA = durationRange(pair.legA);
      const rangeB = durationRange(pair.legB);
      if (action !== 'lower' && rangeA &&
          (durationInBaseUnits < rangeA.minimum.base || durationInBaseUnits > rangeA.maximum.base)) {
        return { plans: [], error: `The selected duration is not available for the ${pair.legALabel} contract.` };
      }
      if (action !== 'higher' && rangeB &&
          (durationInBaseUnits < rangeB.minimum.base || durationInBaseUnits > rangeB.maximum.base)) {
        return { plans: [], error: action === 'lower'
          ? `The selected duration is not available for the ${pair.legBLabel} contract.`
          : 'The selected duration is not available for both dual-leg contracts.' };
      }
      const split = getConfiguredPairStakes();
      if (!split.valid) {
        return { plans: [], error: split.error || 'Enter valid stakes for both legs.' };
      }
      const needsBarriers = pair.pairType === 'higher_lower' || pair.pairType === 'over_under';
      const barrierA = needsBarriers ? els.higherBarrier.value.trim() : '';
      const barrierATwo = needsBarriers ? els.higherBarrierTwo.value.trim() : '';
      const barrierB = needsBarriers ? els.lowerBarrier.value.trim() : '';
      const barrierBTwo = needsBarriers ? els.lowerBarrierTwo.value.trim() : '';

      const legABarrierError = (action === 'lower' || !needsBarriers) ? '' :
        barrierValidationMessage(pair.legALabel, pair.legA, barrierA, barrierATwo);
      if (legABarrierError) return { plans: [], error: legABarrierError };
      const legBBarrierError = (action === 'higher' || !needsBarriers) ? '' :
        barrierValidationMessage(pair.legBLabel, pair.legB, barrierB, barrierBTwo);
      if (legBBarrierError) return { plans: [], error: legBBarrierError };

      const plans = [
        createPlan(pair.legA, split.legA, pair.legALabel, barrierA, barrierATwo, 'A'),
        createPlan(pair.legB, split.legB, pair.legBLabel, barrierB, barrierBTwo, 'B')
      ];
      if (action === 'higher') return { plans: [plans[0]], error: '' };
      if (action === 'lower') return { plans: [plans[1]], error: '' };
      return { plans, error: '' };
    }

    const totalStake = Number(els.stake.value);
    if (!Number.isFinite(totalStake) || totalStake <= 0) return { plans: [], error: 'Enter a valid stake before requesting a quote.' };
    if (action !== 'all' && action !== 'single') return { plans: [], error: 'Choose a valid manual trade action.' };
    const barrierError = barrierValidationMessage('selected', metadata, els.barrier.value.trim(), els.barrierTwo.value.trim());
    if (barrierError) return { plans: [], error: barrierError };
    return {
      plans: [createPlan(metadata, totalStake, contractSummary(metadata), els.barrier.value.trim(), els.barrierTwo.value.trim(), 'SINGLE')],
      error: ''
    };
  }

  function proposalRequest(plan) {
    const request = {
      proposal: 1,
      amount: plan.stake,
      basis: 'stake',
      contract_type: plan.contractType,
      currency: state.currency,
      duration: plan.duration,
      duration_unit: plan.durationUnit,
      underlying_symbol: plan.symbol
    };
    if (plan.barrier) request.barrier = plan.barrier;
    if (plan.barrierTwo) request.barrier2 = plan.barrierTwo;
    if (plan.contractType === 'TICKHIGH' || plan.contractType === 'TICKLOW') request.selected_tick = plan.duration;
    return request;
  }

  function parseProposalQuote(response, plan) {
    const proposal = response && response.proposal;
    const askPrice = Number(proposal && proposal.ask_price);
    const payout = Number(proposal && proposal.payout);
    if (!proposal || !proposal.id || !Number.isFinite(askPrice) || !Number.isFinite(payout)) {
      throw new Error('Deriv did not return a valid proposal with payout and purchase price.');
    }
    return {
      ...plan,
      proposalId: proposal.id,
      askPrice,
      payout,
      profit: payout - askPrice
    };
  }

  function setQuoteMessage(message, tone = '') {
    els.quoteStatus.textContent = message;
    els.quoteStatus.className = `quote-status${tone ? ` ${tone}` : ''}`;
    els.quoteResults.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'quote-empty';
    empty.textContent = message;
    els.quoteResults.append(empty);
    els.quoteTotals.hidden = true;
    updateManualButtons();
  }

  function renderQuotePreview(quotes, sequence) {
    state.quotePreview = { quotes, sequence };
    els.quoteResults.replaceChildren();
    for (const quote of quotes) {
      const card = document.createElement('article');
      card.className = 'quote-leg-card';
      const title = document.createElement('strong');
      title.textContent = quote.label;
      const details = document.createElement('div');
      details.className = 'quote-leg-details';
      for (const [label, value] of [
        ['Stake', formatMoney(quote.stake, state.currency)],
        ['Possible payout', formatMoney(quote.payout, state.currency)],
        ['Possible profit', formatMoney(quote.profit, state.currency)]
      ]) {
        const row = document.createElement('div');
        const name = document.createElement('span');
        name.textContent = label;
        const amount = document.createElement('strong');
        amount.textContent = value;
        row.append(name, amount);
        details.append(row);
      }
      card.append(title, details);
      els.quoteResults.append(card);
    }
    if (els.tradeMode.value === 'hedge' && quotes.length === 2) {
      const pairType = els.hedgePair ? els.hedgePair.value : 'rise_fall';
      const minNetProfitPct = Math.max(0, Number(els.minProfitPct && els.minProfitPct.value) || 0);
      const payoff = Strategy.evaluateDualLegPayoff({
        legA: quotes[0],
        legB: quotes[1],
        pairType,
        minNetProfitPct,
        currency: state.currency || 'USD'
      });
      const combinedPayout = quotes[0].payout + quotes[1].payout;
      const combinedProfit = combinedPayout - payoff.totalStake;
      els.quoteTotalPayout.textContent = formatMoney(combinedPayout, state.currency);
      els.quoteTotalProfit.textContent = formatMoney(combinedProfit, state.currency, true);
      if (els.quotePayoffBadge) {
        els.quotePayoffBadge.className = `payoff-badge ${payoff.passesProfitGate ? 'good' : 'warn'}`;
        if (payoff.passesProfitGate) {
          els.quotePayoffBadge.textContent = `PROFIT GATE OK (+${payoff.minSingleLegRoiPct.toFixed(1)}%)`;
        } else if (payoff.minSingleLegNet > 0) {
          els.quotePayoffBadge.textContent = `BELOW GATE (+${payoff.minSingleLegRoiPct.toFixed(1)}% < +${minNetProfitPct}%)`;
        } else {
          els.quotePayoffBadge.textContent = `NEGATIVE (${payoff.minSingleLegRoiPct.toFixed(1)}%)`;
        }
      }
      if (els.quoteSingleLegA) {
        els.quoteSingleLegA.textContent = `${formatMoney(payoff.legAOnlyNet, state.currency, true)} (${payoff.legAOnlyRoiPct >= 0 ? '+' : ''}${payoff.legAOnlyRoiPct.toFixed(1)}%)`;
      }
      if (els.quoteSingleLegB) {
        els.quoteSingleLegB.textContent = `${formatMoney(payoff.legBOnlyNet, state.currency, true)} (${payoff.legBOnlyRoiPct >= 0 ? '+' : ''}${payoff.legBOnlyRoiPct.toFixed(1)}%)`;
      }
      if (els.quoteDeadzoneLoss) {
        els.quoteDeadzoneLoss.textContent = formatMoney(payoff.bothLoseNet, state.currency, true);
      }
      els.quoteTotals.hidden = false;
    } else {
      els.quoteTotals.hidden = true;
    }
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
    els.quoteStatus.textContent = `Live estimate · updated ${time}`;
    els.quoteStatus.className = 'quote-status';
    updateManualButtons();
  }

  function getTickBoundsForPair(pair) {
    if (!pair) return null;
    if (!durationUnits(pair.legA).includes('t') || !durationUnits(pair.legB).includes('t')) return null;
    const rangeA = durationRange(pair.legA);
    const rangeB = durationRange(pair.legB);
    const boundsA = rangeA ? unitDurationBounds(rangeA, 't') : { min: 1, max: 10, valid: true };
    const boundsB = rangeB ? unitDurationBounds(rangeB, 't') : { min: 1, max: 10, valid: true };
    if (!boundsA.valid || !boundsB.valid) return null;
    const min = Math.max(1, boundsA.min, boundsB.min);
    const max = Math.min(10, boundsA.max, boundsB.max);
    if (max < min) return null;
    return { min, max };
  }

  async function scanCandidatePairQuotes({
    symbol,
    symbolName,
    pair,
    stakeA,
    stakeB,
    barrierA = '',
    barrierATwo = '',
    barrierB = '',
    barrierBTwo = '',
    durations,
    minNetProfitPct,
    shouldAbort = null
  }) {
    const candidates = [];
    const batchSize = 3;
    for (let i = 0; i < durations.length; i += batchSize) {
      if (typeof shouldAbort === 'function' && shouldAbort()) return null;
      const chunk = durations.slice(i, i + batchSize);
      const chunkResults = await Promise.all(chunk.map(async (dur) => {
        const planA = {
          legKey: 'A',
          contractType: pair.legA.contract_type,
          label: pair.legALabel,
          stake: stakeA,
          symbol,
          symbolName,
          duration: dur,
          durationUnit: 't',
          barrier: barrierA,
          barrierTwo: barrierATwo
        };
        const planB = {
          legKey: 'B',
          contractType: pair.legB.contract_type,
          label: pair.legBLabel,
          stake: stakeB,
          symbol,
          symbolName,
          duration: dur,
          durationUnit: 't',
          barrier: barrierB,
          barrierTwo: barrierBTwo
        };
        try {
          const [resA, resB] = await Promise.all([
            socketRequest(proposalRequest(planA)),
            socketRequest(proposalRequest(planB))
          ]);
          const legA = parseProposalQuote(resA, planA);
          const legB = parseProposalQuote(resB, planB);
          return {
            duration: dur,
            durationUnit: 't',
            pairType: pair.pairType,
            currency: state.currency || 'USD',
            legA,
            legB
          };
        } catch {
          return null;
        }
      }));
      for (const item of chunkResults) {
        if (item) candidates.push(item);
      }
    }
    if (typeof shouldAbort === 'function' && shouldAbort()) return null;
    return Strategy.rankScannedPairs(candidates, {
      minNetProfitPct,
      currency: state.currency || 'USD'
    });
  }

  function renderScanResults(ranked, minNetProfitPct) {
    if (!els.scanResults) return;
    els.scanResults.replaceChildren();
    if (!ranked || !ranked.allCandidates.length) {
      els.scanResults.hidden = false;
      const empty = document.createElement('span');
      empty.className = 'batch-risk-hint';
      empty.textContent = 'No live quotes returned for tick durations on this market.';
      els.scanResults.append(empty);
      return;
    }
    els.scanResults.hidden = false;
    for (const candidate of ranked.allCandidates) {
      const isBest = Boolean(ranked.best && candidate.duration === ranked.best.duration && candidate.durationUnit === ranked.best.durationUnit);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `scan-pill ${isBest ? 'is-best' : (candidate.profitable ? 'is-profitable' : 'is-unprofitable')}`;
      const roi = candidate.payoff.minSingleLegRoiPct;
      pill.textContent = `${candidate.duration}t · ${formatMoney(candidate.payoff.minSingleLegNet, state.currency, true)} (${roi >= 0 ? '+' : ''}${roi.toFixed(1)}%)`;
      pill.title = candidate.payoff.summary;
      pill.addEventListener('click', () => {
        const metadata = selectedContractMetadata();
        if (metadata && durationUnits(metadata).includes('t')) {
          els.durationUnit.value = 't';
          updateDurationConstraints(metadata);
        }
        els.duration.value = String(candidate.duration);
        state.quoteRequestSequence += 1;
        refreshQuote(state.quoteRequestSequence);
        renderPriceChart();
      });
      els.scanResults.append(pill);
    }
    if (!ranked.best) {
      showToast(`No tick duration cleared the +${minNetProfitPct}% net profit gate on this market.`, 'error');
    } else {
      showToast(`Best tick found: ${ranked.best.duration}t (+${ranked.best.payoff.minSingleLegRoiPct.toFixed(1)}% ROI). Click any pill to apply.`, 'success');
    }
  }

  async function scanProfitableDurations() {
    if (!state.connected || !state.sessionReady) {
      showToast('Connect your Deriv account before scanning tick payouts.', 'error');
      return;
    }
    const symbol = els.market.value;
    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (!symbolInfo || !symbolInfo.exchangeOpen) {
      showToast('Choose an open market before scanning tick payouts.', 'error');
      return;
    }
    const pair = selectedHedgePair();
    if (!pair) {
      showToast('Selected dual-leg pair is unavailable on this market.', 'error');
      return;
    }
    const tickBounds = getTickBoundsForPair(pair);
    if (!tickBounds) {
      showToast('Tick duration scanning is unavailable for this expiry group.', 'error');
      return;
    }
    const split = getConfiguredPairStakes();
    if (!split.valid) {
      showToast(split.error || 'Enter valid stakes before scanning.', 'error');
      return;
    }
    const needsBarriers = pair.pairType === 'higher_lower' || pair.pairType === 'over_under';
    const barrierA = needsBarriers ? els.higherBarrier.value.trim() : '';
    const barrierATwo = needsBarriers ? els.higherBarrierTwo.value.trim() : '';
    const barrierB = needsBarriers ? els.lowerBarrier.value.trim() : '';
    const barrierBTwo = needsBarriers ? els.lowerBarrierTwo.value.trim() : '';
    if (needsBarriers) {
      if (!validateBarrierSet(pair.legALabel, pair.legA, barrierA, barrierATwo) ||
          !validateBarrierSet(pair.legBLabel, pair.legB, barrierB, barrierBTwo)) {
        return;
      }
    }

    const minNetProfitPct = Math.max(0, Number(els.minProfitPct && els.minProfitPct.value) || 0);
    const durations = Strategy.getCandidateTickDurations(tickBounds.min, tickBounds.max, pair.pairType);
    const scanSeq = ++state.scanRequestSequence;
    const connection = state.socket;

    if (els.scanPayoutsButton) {
      els.scanPayoutsButton.disabled = true;
      els.scanPayoutsButton.textContent = 'Scanning…';
    }
    if (els.scanResults) {
      els.scanResults.hidden = false;
      els.scanResults.replaceChildren();
      const loading = document.createElement('span');
      loading.className = 'batch-risk-hint';
      loading.textContent = `Scanning ${durations.length} tick durations for ${symbolInfo.name}…`;
      els.scanResults.append(loading);
    }

    try {
      const ranked = await scanCandidatePairQuotes({
        symbol,
        symbolName: symbolInfo.name,
        pair,
        stakeA: split.legA,
        stakeB: split.legB,
        barrierA,
        barrierATwo,
        barrierB,
        barrierBTwo,
        durations,
        minNetProfitPct,
        shouldAbort: () => scanSeq !== state.scanRequestSequence || !state.connected || state.socket !== connection
      });
      if (!ranked) return;
      renderScanResults(ranked, minNetProfitPct);
    } catch (error) {
      if (scanSeq === state.scanRequestSequence) {
        showToast(`Tick scan failed: ${error.message}`, 'error');
      }
    } finally {
      if (els.scanPayoutsButton) {
        els.scanPayoutsButton.disabled = false;
        els.scanPayoutsButton.textContent = 'Scan ticks for >200% payout';
      }
    }
  }

  async function refreshQuote(sequence) {
    const { plans, error } = currentProposalPlans();
    if (error) {
      if (sequence === state.quoteRequestSequence) setQuoteMessage(error);
      return;
    }
    els.quoteStatus.textContent = 'Requesting live quote…';
    els.quoteStatus.className = 'quote-status loading';
    try {
      const quotes = await Promise.all(plans.map(async (plan) =>
        parseProposalQuote(await socketRequest(proposalRequest(plan)), plan)
      ));
      if (sequence !== state.quoteRequestSequence || !state.connected) return;
      renderQuotePreview(quotes, sequence);
    } catch (error) {
      if (sequence !== state.quoteRequestSequence) return;
      state.quotePreview = null;
      setQuoteMessage(`Live quote unavailable: ${error.message}`, 'error');
    }
  }

  function scheduleQuoteUpdate() {
    state.quoteRequestSequence += 1;
    const sequence = state.quoteRequestSequence;
    if (state.quoteTimer) window.clearTimeout(state.quoteTimer);
    state.quoteTimer = null;
    state.quotePreview = null;
    if (!state.connected || !state.sessionReady) {
      const message = !state.connected
        ? 'Connect a Deriv account to request live payout estimates.'
        : state.sessionIssue
          ? `Live quotes unavailable: ${state.sessionIssue}.`
          : 'Account setup is still loading.';
      setQuoteMessage(message);
      return;
    }
    setQuoteMessage('Updating estimate…', 'loading');
    state.quoteTimer = window.setTimeout(() => {
      state.quoteTimer = null;
      refreshQuote(sequence);
    }, 400);
  }

  function manualActionPlans(action) {
    return currentProposalPlans(action);
  }

  function canManualTrade(action) {
    if (!state.connected || !state.sessionReady || state.riskLocked || state.manualBusy ||
        !state.quotePreview || state.quotePreview.sequence !== state.quoteRequestSequence) return false;
    const result = manualActionPlans(action);
    if (result.error || !result.plans.length) return false;
    const batchCount = getBatchCount();
    const market = state.symbols.find((item) => item.symbol === result.plans[0].symbol);
    return !!market && market.exchangeOpen &&
      state.openPositions + state.pendingPurchases + result.plans.length * batchCount <= state.maxPositions;
  }

  function updateManualButtons() {
    const hedgeMode = els.tradeMode.value === 'hedge';
    const batchCount = getBatchCount();
    const batchSuffix = batchCount > 1 ? ` (${batchCount}x)` : '';
    const pair = selectedHedgePair();
    const legALabel = pair ? pair.legALabel : 'Leg A';
    const legBLabel = pair ? pair.legBLabel : 'Leg B';

    els.manualSingleActions.hidden = hedgeMode;
    els.manualHedgeActions.hidden = !hedgeMode;
    els.manualSingle.textContent = batchCount > 1 ? `Buy ${batchCount}x selected contracts once` : 'Buy selected contract once';
    els.manualHigher.textContent = `Buy ${legALabel}${batchSuffix} once`;
    els.manualLower.textContent = `Buy ${legBLabel}${batchSuffix} once`;
    els.manualBoth.textContent = `Buy ${legALabel} + ${legBLabel}${batchSuffix} once`;
    els.manualSingle.disabled = !canManualTrade('single');
    els.manualHigher.disabled = !canManualTrade('higher');
    els.manualLower.disabled = !canManualTrade('lower');
    els.manualBoth.disabled = !canManualTrade('both');
  }

  async function handleMarketClosedError(symbol) {
    if (!symbol) return;
    const previousMarket = els.market.value;
    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (symbolInfo) symbolInfo.exchangeOpen = false;
    const option = els.market.querySelector(`option[value="${CSS.escape(symbol)}"]`);
    if (option) {
      option.disabled = true;
      if (!option.textContent.includes('Market closed')) {
        option.textContent = `${option.textContent} · Market closed`;
      }
    }
    for (const item of state.bots) {
      if (item.symbol === symbol && item.status === 'running') {
        stopBot(item, 'Market is currently closed.');
      }
    }
    updateManualButtons();
    scheduleQuoteUpdate();
    try {
      await refreshActiveSymbols(previousMarket);
      if (els.market.value && els.market.value !== previousMarket) {
        await loadMarketContracts(true);
        updatePriceChartSubscription();
      }
    } catch {
      // Ignore transient active symbol refresh errors
    }
  }

  function triggerUncertainBuyLock(reason) {
    state.riskLocked = true;
    state.riskLockReason = 'buy_uncertain';
    stopAllBots(reason);
    if (state.connected && state.account) {
      setConnectionState(getAccountType(state.account), 'Connected · verify positions');
    } else {
      renderRiskLockBanner();
    }
    updateManualButtons();
  }

  async function executeManualTrade(action) {
    if (state.manualBusy) return;
    const { plans, error } = manualActionPlans(action);
    if (error) return showToast(error, 'error');
    if (state.riskLocked) return showToast('The session risk guard has stopped new trades.', 'error');
    const batchCount = getBatchCount();
    const totalOrders = plans.length * batchCount;
    if (state.openPositions + state.pendingPurchases + totalOrders > state.maxPositions) {
      return showToast(`This order needs ${totalOrders} free position slot${totalOrders === 1 ? '' : 's'}.`, 'error');
    }
    const market = state.symbols.find((item) => item.symbol === plans[0].symbol);
    if (!market || !market.exchangeOpen) return showToast('This market is currently closed. Choose an open market before trading.', 'error');
    if (!state.quotePreview || state.quotePreview.sequence !== state.quoteRequestSequence) {
      return showToast('Wait for a current payout estimate before placing a manual trade.', 'error');
    }
    const previewQuotes = plans.map((plan) =>
      state.quotePreview.quotes.find((quote) => quote.legKey === plan.legKey)
    );
    if (previewQuotes.some((quote) => !quote)) {
      return showToast('Wait for a current payout estimate before placing a manual trade.', 'error');
    }

    const connection = state.socket;
    const accountType = getAccountType(state.account);
    state.manualBusy = true;
    let reservedSlots = 0;
    let confirmed = 0;
    let driftAborted = false;
    updateSummary();
    updateManualButtons();
    try {
      const batchNote = batchCount > 1 ? ` × ${batchCount} simultaneous orders (${totalOrders} contracts total)` : '';
      const orderDetails = previewQuotes.map((quote) =>
        `${quote.label}${batchCount > 1 ? ` (${batchCount}x)` : ''}: ${formatMoney(quote.stake * batchCount, state.currency)} stake, ${formatMoney(quote.payout * batchCount, state.currency)} possible payout, ${formatMoney(quote.profit * batchCount, state.currency)} possible profit`
      ).join('\n');
      const accepted = await showConfirmModal({
        title: `Place ${accountType === 'real' ? 'real' : 'demo'} manual order?`,
        message: `Place this one-time manual order${batchNote} on your ${accountType === 'real' ? 'REAL' : 'DEMO'} account?\n\n${orderDetails}\n\nPayout and profit are conditional on the contract winning. This will not create or start a repeating bot. Contracts can lose the full stake.`,
        confirmLabel: accountType === 'real' ? 'Place real order' : 'Place order',
        danger: accountType === 'real'
      });
      if (!accepted) return;

      if (!state.connected || state.socket !== connection || !state.sessionReady) {
        throw new Error('The Deriv connection changed before the order could be placed.');
      }
      if (state.riskLocked) throw new Error('The session risk guard stopped new trades before confirmation.');
      if (state.openPositions + state.pendingPurchases + totalOrders > state.maxPositions) {
        throw new Error('The global open-position limit was reached before confirmation.');
      }

      const expandedPlans = [];
      for (let b = 0; b < batchCount; b += 1) {
        for (const plan of plans) expandedPlans.push({ ...plan });
      }

      reservedSlots = expandedPlans.length;
      state.pendingPurchases += reservedSlots;
      updateSummary();
      updateManualButtons();

      const freshQuotes = await Promise.all(expandedPlans.map(async (plan) =>
        parseProposalQuote(await socketRequest(proposalRequest(plan)), plan)
      ));
      if (!state.connected || state.socket !== connection) throw new Error('The Deriv connection changed before the order could be placed.');
      if (state.riskLocked) throw new Error('The session risk guard stopped new trades before purchase.');

      for (const freshQuote of freshQuotes) {
        const previewQuote = previewQuotes.find((q) => q.legKey === freshQuote.legKey);
        if (freshQuote.askPrice > freshQuote.stake + 1e-9 ||
            (previewQuote && Number.isFinite(previewQuote.payout) && previewQuote.payout > 0 && freshQuote.payout < previewQuote.payout * 0.97)) {
          driftAborted = true;
          showToast('Live quote drifted (>3% payout drop or ask price exceeded stake). Order cancelled and quote refreshed.', 'error');
          logActivity('Manual quote drifted', `${freshQuote.label} · payout or price drifted before purchase; aborted cleanly.`, 'error');
          state.quoteRequestSequence += 1;
          refreshQuote(state.quoteRequestSequence);
          return;
        }
      }

      const buyResults = await Promise.allSettled(
        freshQuotes.map((quote) => socketRequest({ buy: quote.proposalId, price: quote.askPrice }))
      );

      let apiErrorMessage = '';
      let marketClosedSymbol = '';
      let uncertainBuy = false;

      for (let i = 0; i < buyResults.length; i += 1) {
        const quote = freshQuotes[i];
        const settledResult = buyResults[i];
        if (settledResult.status === 'fulfilled') {
          const bought = settledResult.value && settledResult.value.buy;
          if (!bought || !bought.contract_id) {
            uncertainBuy = true;
            continue;
          }
          confirmed += 1;
          if (reservedSlots > 0) {
            reservedSlots -= 1;
            state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
          }
          state.openPositions += 1;
          const contractId = String(bought.contract_id);
          const entryTick = getLatestChartTick(quote.symbol);
          state.contracts.set(contractId, {
            botId: null,
            settled: false,
            trackPnl: true,
            manual: true,
            contractType: quote.contractType,
            symbol: quote.symbol,
            symbolName: quote.symbolName,
            stake: quote.stake,
            barrier: quote.barrier,
            barrierTwo: quote.barrierTwo,
            entryPrice: entryTick ? entryTick.quote : null,
            entryEpoch: entryTick ? entryTick.epoch : null,
            profit: 0,
            status: 'Open',
            leg: null,
            existing: false,
            subscriptionId: ''
          });
          logActivity('Manual contract purchased', `${quote.label} · ${quote.symbolName} · ${formatMoney(quote.stake, state.currency)} · #${contractId}`, 'trade');
          watchContractWithRetry(contractId, null).catch((watchError) => {
            logActivity('Position update unavailable', `Contract #${contractId}: ${watchError.message}. Check it in Deriv.`, 'error');
          });
        } else {
          const buyError = settledResult.reason;
          if (buyError && buyError.isApiError) {
            if (buyError.code === 'MarketIsClosed') marketClosedSymbol = quote.symbol;
            if (!apiErrorMessage) apiErrorMessage = buyError.message;
          } else {
            uncertainBuy = true;
            if (!apiErrorMessage) apiErrorMessage = (buyError && buyError.message) || 'Purchase could not be confirmed.';
          }
        }
      }

      renderOpenContracts();
      renderPriceChart();
      updateSummary();

      if (marketClosedSymbol) handleMarketClosedError(marketClosedSymbol);
      if (uncertainBuy) {
        triggerUncertainBuyLock('A manual purchase could not be confirmed. Verify open positions in Deriv before resuming.');
        throw new Error(`Manual purchase outcome is uncertain; check your Deriv positions before resuming. ${apiErrorMessage}`);
      }
      if (apiErrorMessage) throw new Error(apiErrorMessage);

      showToast(`${confirmed} manual contract${confirmed === 1 ? '' : 's'} purchased. No repeating bot was started.`, 'success');
    } catch (err) {
      const message = confirmed
        ? `Only ${confirmed} of ${plans.length * batchCount} manual contracts were confirmed; confirmed position${confirmed === 1 ? '' : 's'} remain open. ${err.message}`
        : err.message;
      showToast(message, 'error');
      logActivity(confirmed ? 'Manual order partially completed' : 'Manual trade failed', message, 'error');
    } finally {
      if (state.socket === connection) {
        if (reservedSlots > 0) {
          state.pendingPurchases = Math.max(0, state.pendingPurchases - reservedSlots);
        }
        state.manualBusy = false;
        updateSummary();
        renderOpenContracts();
        updateManualButtons();
        if (!driftAborted) scheduleQuoteUpdate();
      }
    }
  }

  function updateBatchRiskHint() {
    if (!els.batchRiskHint) return;
    const batchCount = getBatchCount();
    const hedgeMode = els.tradeMode.value === 'hedge';
    if (hedgeMode) {
      const split = getConfiguredPairStakes();
      const pairTotal = split.valid ? split.total : (Number(els.stake.value) || 0);
      const cycleTotal = roundCurrency(pairTotal * batchCount, state.currency);
      const formatted = state.currency ? formatMoney(cycleTotal, state.currency) : cycleTotal.toFixed(2);
      const slotCount = batchCount * 2;
      const slotWarn = slotCount > state.maxPositions ? ` (needs ${slotCount}/${state.maxPositions} slots)` : '';
      els.batchRiskHint.textContent = `${batchCount} pair${batchCount === 1 ? '' : 's'} (${slotCount} contracts) · ${formatted} / cycle${slotWarn}`;
    } else {
      const singleStake = Number(els.stake.value) || 0;
      const cycleTotal = roundCurrency(singleStake * batchCount, state.currency);
      const formatted = state.currency ? formatMoney(cycleTotal, state.currency) : cycleTotal.toFixed(2);
      const slotWarn = batchCount > state.maxPositions ? ` (needs ${batchCount}/${state.maxPositions} slots)` : '';
      els.batchRiskHint.textContent = `${batchCount} contract${batchCount === 1 ? '' : 's'} / cycle · ${formatted}${slotWarn}`;
    }
  }

  function updateAdvancedOptionsUI(resetDefaults = false) {
    if (!els.entryTrigger || !els.stakeStrategy) return;
    const trigger = els.entryTrigger.value;
    if (trigger === 'immediate') {
      els.triggerParamWrap.hidden = true;
    } else if (trigger === 'tick_streak') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'Streak length (ticks)';
      els.triggerParamInput.min = '1';
      els.triggerParamInput.max = '20';
      els.triggerParamInput.step = '1';
      if (resetDefaults) els.triggerParamInput.value = '3';
    } else if (trigger === 'volatility_squeeze') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'Max price range (10-tick squeeze)';
      els.triggerParamInput.min = '0.01';
      els.triggerParamInput.max = '1000';
      els.triggerParamInput.step = '0.05';
      if (resetDefaults) els.triggerParamInput.value = '0.30';
    } else if (trigger === 'digit_streak') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'Digit streak length (even/odd)';
      els.triggerParamInput.min = '1';
      els.triggerParamInput.max = '20';
      els.triggerParamInput.step = '1';
      if (resetDefaults) els.triggerParamInput.value = '4';
    }

    const stakeStrat = els.stakeStrategy.value;
    if (stakeStrat === 'fixed') {
      els.stakeStepsWrap.hidden = true;
    } else if (stakeStrat === 'paroli') {
      els.stakeStepsWrap.hidden = false;
      els.stakeStepsLabel.textContent = 'Max compounding steps (Paroli)';
      els.stakeStepsInput.min = '1';
      els.stakeStepsInput.max = '10';
      els.stakeStepsInput.step = '1';
      if (resetDefaults) els.stakeStepsInput.value = '3';
    } else if (stakeStrat === 'smart_recovery') {
      els.stakeStepsWrap.hidden = false;
      els.stakeStepsLabel.textContent = 'Max recovery steps (capped)';
      els.stakeStepsInput.min = '1';
      els.stakeStepsInput.max = '5';
      els.stakeStepsInput.step = '1';
      if (resetDefaults) els.stakeStepsInput.value = '2';
    }
  }

  function updateHedgeBarrierLabels(pairType) {
    const legAHeading = els.higherBarrierField && els.higherBarrierField.parentElement && els.higherBarrierField.parentElement.querySelector('strong');
    const legBHeading = els.lowerBarrierField && els.lowerBarrierField.parentElement && els.lowerBarrierField.parentElement.querySelector('strong');
    const legALabel = els.higherBarrierField && els.higherBarrierField.querySelector('label');
    const legBLabel = els.lowerBarrierField && els.lowerBarrierField.querySelector('label');
    if (pairType === 'over_under') {
      if (legAHeading) legAHeading.textContent = 'Over contract (Leg A)';
      if (legBHeading) legBHeading.textContent = 'Under contract (Leg B)';
      if (legALabel) legALabel.textContent = 'Over digit (0–9)';
      if (legBLabel) legBLabel.textContent = 'Under digit (0–9)';
    } else {
      if (legAHeading) legAHeading.textContent = 'Higher contract';
      if (legBHeading) legBHeading.textContent = 'Lower contract';
      if (legALabel) legALabel.textContent = 'Higher barrier';
      if (legBLabel) legBLabel.textContent = 'Lower barrier';
    }
  }

  function updateTradeTypeFields(resetBarriers = false) {
    const hedgeMode = els.tradeMode.value === 'hedge';
    const pairType = els.hedgePair ? els.hedgePair.value : 'rise_fall';
    const cycleMode = els.hedgeCycle ? els.hedgeCycle.value : 'synchronized';
    const asymmetric = Boolean(els.asymmetricStakeToggle && els.asymmetricStakeToggle.checked);

    els.contractType.disabled = !state.marketContracts.some((item) => item.supported) || hedgeMode;
    els.hedgeExpiry.disabled = !state.hedgeOptions.length;
    els.singleContractFields.hidden = hedgeMode;
    els.hedgeContractFields.hidden = !hedgeMode;
    if (els.hedgeOptionsGroup) els.hedgeOptionsGroup.hidden = !hedgeMode;
    if (els.gapLockOffsetWrap) els.gapLockOffsetWrap.hidden = !(hedgeMode && cycleMode === 'gap_lock');
    if (els.asymmetricStakeWrap) els.asymmetricStakeWrap.hidden = !(hedgeMode && asymmetric);
    els.stakeLabel.textContent = hedgeMode ? 'Total stake per pair' : 'Stake per contract';
    if (resetBarriers) {
      els.barrier.value = '';
      els.barrierTwo.value = '';
      els.higherBarrier.value = '';
      els.higherBarrierTwo.value = '';
      els.lowerBarrier.value = '';
      els.lowerBarrierTwo.value = '';
      if (els.scanResults) {
        els.scanResults.hidden = true;
        els.scanResults.replaceChildren();
      }
    }
    const metadata = selectedContractMetadata();
    if (!metadata) {
      els.duration.disabled = true;
      els.durationUnit.disabled = true;
      els.barrierFields.hidden = true;
      els.hedgeBarrierFields.hidden = true;
      for (const input of [els.barrier, els.barrierTwo, els.higherBarrier, els.higherBarrierTwo, els.lowerBarrier, els.lowerBarrierTwo]) {
        input.required = false;
      }
      updateBatchRiskHint();
      updateManualButtons();
      scheduleQuoteUpdate();
      renderPriceChart();
      return;
    }
    if (resetBarriers && !els.stake.dataset.userEdited) {
      const suggestedStake = Number(metadata.default_stake);
      if (Number.isFinite(suggestedStake) && suggestedStake > 0) {
        els.stake.value = String(hedgeMode ? suggestedStake * 2 : suggestedStake);
      }
    }
    updateDurationConstraints(metadata);
    if (hedgeMode) {
      const pair = selectedHedgePair();
      els.barrierFields.hidden = true;
      els.barrier.required = false;
      els.barrierTwo.required = false;
      updateHedgeBarrierLabels(pairType);
      const showBarriersForPair = pairType === 'higher_lower' || pairType === 'over_under';
      if (showBarriersForPair && pair) {
        const legACount = configureBarrierInputs(
          els.higherBarrier, els.higherBarrierTwo,
          els.higherBarrierField, els.higherBarrierTwoField,
          pair.legA,
          pairType === 'over_under' ? '0–9' : 'e.g. +0.50',
          false
        );
        const legBCount = configureBarrierInputs(
          els.lowerBarrier, els.lowerBarrierTwo,
          els.lowerBarrierField, els.lowerBarrierTwoField,
          pair.legB,
          pairType === 'over_under' ? '0–9' : 'e.g. -0.50',
          true
        );
        els.hedgeBarrierFields.hidden = legACount === 0 && legBCount === 0;
      } else {
        els.hedgeBarrierFields.hidden = true;
        for (const input of [els.higherBarrier, els.higherBarrierTwo, els.lowerBarrier, els.lowerBarrierTwo]) {
          input.required = false;
        }
      }
    } else {
      els.hedgeBarrierFields.hidden = true;
      for (const input of [els.higherBarrier, els.higherBarrierTwo, els.lowerBarrier, els.lowerBarrierTwo]) {
        input.required = false;
      }
      const barrierCount = configureBarrierInputs(
        els.barrier, els.barrierTwo,
        els.barrierFields, els.barrierTwoField,
        metadata
      );
      els.barrierFields.hidden = barrierCount === 0;
    }
    updateBatchRiskHint();
    updateManualButtons();
    scheduleQuoteUpdate();
    renderPriceChart();
  }

  function updateBalance(balance) {
    const amount = Number(balance.balance);
    if (Number.isFinite(amount)) {
      state.balance = amount;
      const currency = balance.currency || state.currency;
      if (currency) state.currency = currency;
      els.balance.textContent = formatMoney(amount, currency);
      updateCurrencyLabels();
    }
  }

  function getCurrencyDecimals(currency) {
    if (!currency) return 2;
    const code = String(currency).trim();
    if (Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, code)) {
      return CURRENCY_DECIMALS[code];
    }
    const upper = code.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, upper)) {
      return CURRENCY_DECIMALS[upper];
    }
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: upper
      }).resolvedOptions().maximumFractionDigits;
    } catch {
      return 2;
    }
  }

  function roundCurrency(value, currency = state.currency) {
    if (!Number.isFinite(value)) return 0;
    const decimals = getCurrencyDecimals(currency);
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  function isLossLimitReached(pnl, limit, currency = state.currency) {
    if (!Number.isFinite(pnl) || !Number.isFinite(limit) || limit <= 0) return false;
    const roundedPnl = roundCurrency(pnl, currency);
    const roundedLimit = roundCurrency(Math.abs(limit), currency);
    return roundedPnl <= -roundedLimit + 1e-9;
  }

  function updateCurrencyLabels() {
    els.currencyPrefix.textContent = state.currency || '—';
    els.riskCurrencyPrefix.textContent = state.currency || '—';
    const decimals = getCurrencyDecimals(state.currency);
    const step = decimals > 0 ? (10 ** -decimals).toFixed(decimals) : '1';
    els.stake.step = step;
    els.stake.min = state.currency && decimals > 2 ? step : (decimals === 0 ? '1' : '0.35');
    if (els.stakeLegA) {
      els.stakeLegA.step = step;
      els.stakeLegA.min = els.stake.min;
    }
    if (els.stakeLegB) {
      els.stakeLegB.step = step;
      els.stakeLegB.min = els.stake.min;
    }
    els.lossLimit.step = step;
    els.lossLimit.min = step;
    if (els.takeProfitInput) els.takeProfitInput.step = step;
    if (els.trailingStopInput) els.trailingStopInput.step = step;
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
  }

  function formatMoney(amount, currency, showPlus = false) {
    if (!Number.isFinite(amount)) return '—';
    const plusPrefix = showPlus && amount > 0 ? '+' : '';
    if (!currency) return `${plusPrefix}${amount.toFixed(2)}`;
    const code = String(currency).trim();
    const upper = code.toUpperCase();
    const decimals = getCurrencyDecimals(code);
    const isKnownNonIso = Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, upper) && upper !== 'JPY';
    if (isKnownNonIso) {
      const formatted = Number(amount).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
      return `${plusPrefix}${formatted} ${code}`;
    }
    try {
      const formatted = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: upper,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(amount);
      return `${plusPrefix}${formatted}`;
    } catch {
      return `${plusPrefix}${amount.toFixed(decimals)} ${code}`;
    }
  }

  function updateSummary() {
    const running = state.bots.filter((bot) => bot.status === 'running').length;
    els.activeBots.textContent = String(running);
    els.botSummary.textContent = running ? `${running} bot${running === 1 ? '' : 's'} running` : 'No bots running';
    els.positions.innerHTML = `${state.openPositions} <span class="metric-unit">/ ${state.maxPositions}</span>`;
    els.positionLimit.textContent = String(state.maxPositions);
    if (els.maxPositionsInput) els.maxPositionsInput.value = String(state.maxPositions);
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
    els.botCount.textContent = String(state.bots.length);
    els.botsHeadingCount.textContent = String(state.bots.length);
    updateBatchRiskHint();
    updateManualButtons();
  }

  function renderOpenContracts() {
    const records = [...state.contracts.entries()]
      .filter(([, record]) => !record.settled)
      .map(([id, record]) => ({ id, record }));
    els.openContractCount.textContent = `${records.length}/${state.maxPositions}`;
    els.openContractList.replaceChildren();
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'open-contract-empty';
      empty.textContent = state.connected
        ? 'No open contracts. Start a bot or place a one-time manual trade when ready.'
        : 'Connect an account to monitor open contracts.';
      els.openContractList.append(empty);
      return;
    }
    for (const { id, record } of records) {
      const card = document.createElement('article');
      card.className = 'open-contract-card';
      const top = document.createElement('div');
      top.className = 'open-contract-card-top';
      const title = document.createElement('div');
      title.className = 'open-contract-title';
      const heading = document.createElement('strong');
      heading.textContent = `${record.contractType || 'Contract'} · ${record.symbolName || record.symbol || 'Market'}`;
      const subtitle = document.createElement('small');
      const bot = state.bots.find((item) => item.id === record.botId);
      subtitle.textContent = bot ? `${bot.name} · #${id}` :
        record.manual ? `Manual trade · #${id}` : `Existing position · #${id}`;
      title.append(heading, subtitle);
      const status = document.createElement('span');
      status.className = `open-contract-status${record.existing ? ' existing' : ''}`;
      status.textContent = record.status || 'Open';
      top.append(title, status);
      const metrics = document.createElement('div');
      metrics.className = 'open-contract-metrics';
      const values = [
        ['Stake', formatMoney(record.stake, state.currency)],
        ['Unrealized P&L', formatMoney(record.profit || 0, state.currency)],
        ['Expires', record.expiry ? new Date(Number(record.expiry) * 1000).toLocaleTimeString() : '—']
      ];
      for (const [label, value] of values) {
        const metric = document.createElement('div');
        metric.className = 'open-contract-metric';
        const small = document.createElement('span');
        small.textContent = label;
        const strong = document.createElement('strong');
        strong.textContent = value;
        if (label === 'Unrealized P&L' && Number(record.profit) < 0) strong.className = 'negative';
        metric.append(small, strong);
        metrics.append(metric);
      }
      card.append(top, metrics);
      els.openContractList.append(card);
    }
  }

  function renderBots() {
    for (const oldCard of els.botList.querySelectorAll('.bot-card')) oldCard.remove();
    els.botEmpty.hidden = state.bots.length > 0;
    for (const bot of state.bots) {
      const card = document.createElement('article');
      card.className = 'bot-card';
      card.dataset.botId = bot.id;

      const top = document.createElement('div');
      top.className = 'bot-card-top';
      const avatar = document.createElement('span');
      avatar.className = 'bot-avatar';
      avatar.textContent = '∿';
      const title = document.createElement('div');
      title.className = 'bot-title';
      const name = document.createElement('strong');
      name.textContent = bot.name;
      const market = document.createElement('small');
      market.textContent = bot.symbolName;
      title.append(name, market);
      const badge = document.createElement('span');
      badge.className = `bot-state ${bot.status}`;
      if (bot.status === 'running') {
        badge.textContent = (bot.gapLockState && bot.gapLockState.active)
          ? 'Gap-Lock'
          : bot.waitingTrigger
            ? 'Waiting trigger'
            : 'Running';
      } else {
        badge.textContent = bot.status === 'paused' ? 'Paused' : 'Stopped';
      }
      top.append(avatar, title, badge);

      const details = document.createElement('div');
      details.className = 'bot-card-details';
      const batchTag = (bot.batchCount || 1) > 1 ? ` · ${bot.batchCount}x` : '';
      const cycleTag = bot.tradeMode === 'hedge'
        ? (bot.hedgeCycle === 'rolling' ? ' · Rolling' : bot.hedgeCycle === 'gap_lock' ? ' · Gap-Lock' : ' · Sync')
        : '';
      const contractSummary = bot.tradeMode === 'hedge'
        ? `${bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg'}${batchTag}${cycleTag}`
        : `${CONTRACT_NAMES[bot.contractType] || friendlyLabel(bot.contractType)}${batchTag}`;
      const stakeLabel = bot.tradeMode === 'hedge' ? (bot.asymmetricStake ? 'ASYM STAKE' : 'PAIR STAKE') : 'STAKE';
      const stakeText = bot.asymmetricStake && bot.tradeMode === 'hedge'
        ? `${formatMoney(bot.legAStake, state.currency)} / ${formatMoney(bot.legBStake, state.currency)}`
        : formatMoney(bot.stake, state.currency);
      const durationText = `${bot.duration} ${bot.durationUnit.toUpperCase()}${bot.autoOptimizeTicks && bot.tradeMode === 'hedge' ? ' · Auto' : ''}`;
      const detailValues = [
        [stakeLabel, stakeText],
        ['CONTRACT', contractSummary],
        ['DURATION', durationText]
      ];
      for (const [label, value] of detailValues) {
        const detail = document.createElement('div');
        detail.className = 'bot-detail';
        const small = document.createElement('span');
        small.textContent = label;
        const strong = document.createElement('strong');
        strong.textContent = value;
        detail.append(small, strong);
        details.append(detail);
      }

      const actions = document.createElement('div');
      actions.className = 'bot-card-actions';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = `bot-action ${bot.status === 'running' ? 'stop' : 'start'}`;
      const settling = bot.status !== 'running' && (bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0);
      if (settling) {
        toggle.textContent = 'Settling…';
        toggle.disabled = true;
      } else if (bot.status !== 'running' && bot.starting) {
        toggle.textContent = 'Starting…';
        toggle.disabled = true;
      } else {
        toggle.textContent = bot.status === 'running' ? 'Stop bot' : 'Start bot';
        toggle.disabled = bot.status !== 'running' && (!state.connected || !state.sessionReady || state.riskLocked || !state.currency);
      }
      toggle.addEventListener('click', () => bot.status === 'running' ? stopBot(bot, 'Paused by user.') : startBot(bot));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'bot-action';
      remove.textContent = 'Remove';
      remove.disabled = bot.status === 'running' || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting;
      remove.addEventListener('click', () => removeBot(bot.id));
      const count = document.createElement('span');
      count.className = 'trade-count';
      count.textContent = `${bot.trades}/${bot.maxTrades} contracts`;
      actions.append(toggle, remove, count);
      card.append(top, details, actions);
      els.botList.append(card);
    }
    updateSummary();
  }

  function addBot(event) {
    event.preventDefault();
    const name = els.botName.value.trim();
    const symbol = els.market.value;
    const duration = Number(els.duration.value);
    const durationUnit = els.durationUnit.value;
    const tradeMode = els.tradeMode.value;
    const pairType = els.hedgePair ? els.hedgePair.value : 'rise_fall';
    const hedgeCycle = els.hedgeCycle ? els.hedgeCycle.value : 'synchronized';
    const gapLockOffset = Math.max(0.01, Number(els.gapLockOffset && els.gapLockOffset.value) || 0.2);
    const gapLockMaxTicks = Math.max(1, Math.min(20, Math.floor(Number(els.gapLockMaxTicks && els.gapLockMaxTicks.value) || 4)));
    const asymmetricStake = Boolean(els.asymmetricStakeToggle && els.asymmetricStakeToggle.checked);
    const minProfitPct = Math.max(0, Number(els.minProfitPct && els.minProfitPct.value) || 0);
    const autoOptimizeTicks = Boolean(els.autoOptimizeTicks && els.autoOptimizeTicks.checked);
    const batchCount = getBatchCount();
    const entryTrigger = els.entryTrigger ? els.entryTrigger.value : 'immediate';
    const triggerParam = Number(els.triggerParamInput && els.triggerParamInput.value) || 3;
    const stakeStrategy = els.stakeStrategy ? els.stakeStrategy.value : 'fixed';
    const stakeSteps = Math.max(1, Math.floor(Number(els.stakeStepsInput && els.stakeStepsInput.value) || 2));

    const maxTrades = Number(els.tradeLimit.value);
    const lossLimit = Number(els.lossLimit.value);
    const metadata = selectedContractMetadata();
    const barrierCount = contractBarrierCount(metadata);
    const barrier = els.barrier.value.trim();
    const barrierTwo = els.barrierTwo.value.trim();
    const higherBarrier = els.higherBarrier.value.trim();
    const higherBarrierTwo = els.higherBarrierTwo.value.trim();
    const lowerBarrier = els.lowerBarrier.value.trim();
    const lowerBarrierTwo = els.lowerBarrierTwo.value.trim();

    if (!state.connected) return showToast('Connect a Deriv account before creating bots.', 'error');
    if (!state.sessionReady) return showToast('Your account is connected, but setup is incomplete. Check Recent activity for the details, then reconnect.', 'error');
    if (!name || !symbol || !state.symbols.some((item) => item.symbol === symbol)) return showToast('Enter a name and choose an active market.', 'error');
    if (!metadata || !durationUnits(metadata).includes(durationUnit)) return showToast('Choose a contract type and valid duration unit for this market.', 'error');
    if (!Number.isInteger(duration) || duration < 1) return showToast('Duration must be a valid positive whole number.', 'error');

    const range = durationRange(metadata);
    const durationInBaseUnits = duration * DURATION_FACTORS[durationUnit];
    if (range && (durationInBaseUnits < range.minimum.base || durationInBaseUnits > range.maximum.base)) {
      return showToast(`This contract duration must be between ${range.minimum.value}${range.minimum.unit} and ${range.maximum.value}${range.maximum.unit}.`, 'error');
    }

    let effectiveStake = Number(els.stake.value);
    let legAStake = 0;
    let legBStake = 0;
    let pair = null;
    let needsBarriers = false;

    if (tradeMode === 'hedge') {
      pair = selectedHedgePair();
      if (!pair) return showToast('Dual-leg contracts are not available for this market and pair type.', 'error');
      const rangeB = durationRange(pair.legB);
      if (rangeB && (durationInBaseUnits < rangeB.minimum.base || durationInBaseUnits > rangeB.maximum.base)) {
        return showToast('The selected duration is not available for both legs of this dual-leg pair.', 'error');
      }
      if (hedgeCycle === 'gap_lock' && pair.pairType !== 'rise_fall' && pair.pairType !== 'higher_lower') {
        return showToast('Staggered Gap-Lock corridor mode requires Rise + Fall or Higher + Lower.', 'error');
      }
      const split = getConfiguredPairStakes();
      if (!split.valid) {
        return showToast(split.error || 'Enter valid positive stakes for both legs.', 'error');
      }
      effectiveStake = split.total;
      legAStake = split.legA;
      legBStake = split.legB;
      needsBarriers = pair.pairType === 'higher_lower' || pair.pairType === 'over_under';
      if (needsBarriers) {
        if (!validateBarrierSet(pair.legALabel, pair.legA, higherBarrier, higherBarrierTwo) ||
            !validateBarrierSet(pair.legBLabel, pair.legB, lowerBarrier, lowerBarrierTwo)) return;
      }
    } else {
      if (!Number.isFinite(effectiveStake) || effectiveStake <= 0) {
        return showToast('Stake must be a valid positive amount.', 'error');
      }
      if (!validateBarrierSet('selected', metadata, barrier, barrierTwo)) {
        return;
      }
    }

    const minBotMaxTrades = tradeMode === 'hedge' ? batchCount * 2 : batchCount;
    if (!Number.isInteger(maxTrades) || maxTrades < minBotMaxTrades || maxTrades > 100) {
      return showToast(`Max purchased contracts must be from ${minBotMaxTrades} to 100 for this batch size.`, 'error');
    }
    if (!Number.isFinite(lossLimit) || lossLimit <= 0) return showToast('Set a session loss limit greater than zero before adding a bot.', 'error');

    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (!symbolInfo.exchangeOpen) return showToast('This market is currently closed. Choose an open market before creating a bot.', 'error');
    readRiskControlsFromInputs();

    const bot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      symbol,
      symbolName: symbolInfo.name,
      tradeMode,
      pairType: tradeMode === 'hedge' ? pair.pairType : 'single',
      pairContracts: tradeMode === 'hedge' ? { A: pair.legA.contract_type, B: pair.legB.contract_type } : null,
      pairLabels: tradeMode === 'hedge' ? { A: pair.legALabel, B: pair.legBLabel } : null,
      pairMeta: tradeMode === 'hedge' ? { A: pair.legA, B: pair.legB } : null,
      hedgeCycle: tradeMode === 'hedge' ? hedgeCycle : 'synchronized',
      gapLockOffset,
      gapLockMaxTicks,
      asymmetricStake,
      baseStake: effectiveStake,
      stake: effectiveStake,
      baseLegAStake: legAStake,
      baseLegBStake: legBStake,
      legAStake,
      legBStake,
      minProfitPct,
      autoOptimizeTicks,
      batchCount,
      contractType: tradeMode === 'hedge' ? `${pair.legA.contract_type}+${pair.legB.contract_type}` : metadata.contract_type,
      expiryType: metadata.expiry_type,
      duration,
      durationUnit,
      barrier: tradeMode === 'single' && barrierCount > 0 ? barrier : '',
      barrierTwo: tradeMode === 'single' && barrierCount > 1 ? barrierTwo : '',
      higherBarrier: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legA) > 0 ? higherBarrier : '',
      higherBarrierTwo: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legA) > 1 ? higherBarrierTwo : '',
      lowerBarrier: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legB) > 0 ? lowerBarrier : '',
      lowerBarrierTwo: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legB) > 1 ? lowerBarrierTwo : '',
      entryTrigger,
      triggerParam,
      stakeStrategy,
      stakeSteps,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      cumulativeLoss: 0,
      recoveryStep: 0,
      paroliStep: 0,
      lastPayoutRatio: 1.9,
      cycleNetPnl: 0,
      cycleStakeTotal: 0,
      cyclePayoutTotal: 0,
      maxTrades,
      trades: 0,
      openPositions: 0,
      status: 'stopped',
      runId: 0,
      starting: false,
      pendingOrders: 0,
      pendingLegs: { A: 0, B: 0 },
      legsOpen: { A: 0, B: 0 },
      pairOpening: false,
      waitingTrigger: false,
      gapLockState: null,
      retryTimer: null
    };
    state.bots.push(bot);
    els.botName.value = 'Trend scout';
    renderBots();
    const labelSummary = tradeMode === 'hedge'
      ? `${pair.legALabel} + ${pair.legBLabel}${batchCount > 1 ? ` (${batchCount}x)` : ''}`
      : `${contractSummary(metadata)}${batchCount > 1 ? ` (${batchCount}x)` : ''}`;
    logActivity('Bot created', `${bot.name} · ${bot.symbolName} · ${labelSummary} · ${formatMoney(effectiveStake, state.currency)} ${tradeMode === 'hedge' ? 'pair stake' : 'stake'}.`);
    showToast(`${bot.name} added. Review its settings before starting.`, 'success');
  }

  function contractSummary(metadata) {
    return CONTRACT_NAMES[metadata.contract_type] || friendlyLabel(metadata.contract_type);
  }

  function clearBotRuntimeState(bot) {
    if (bot.retryTimer) {
      window.clearTimeout(bot.retryTimer);
      bot.retryTimer = null;
    }
    bot.waitingTrigger = false;
    bot.gapLockState = null;
  }

  function ensureBotTickStream(symbol) {
    if (!state.connected || !state.socket || !symbol) return;
    if (symbol === state.chartSymbol && state.chartSubscriptionId) return;
    const existing = state.botTickStreams.get(symbol);
    if (existing && (existing.subscriptionId || existing.subscribing)) return;

    const entry = existing || { ticks: [], subscriptionId: '', pipSize: 0.1, subscribing: false };
    entry.subscribing = true;
    state.botTickStreams.set(symbol, entry);
    const sock = state.socket;

    socketRequest({ ticks: symbol, subscribe: 1 })
      .then((response) => {
        const subId = response && response.subscription && response.subscription.id;
        entry.subscribing = false;
        const stillNeeded = state.connected && state.socket === sock && state.bots.some(
          (b) => b.status === 'running' && b.symbol === symbol && (b.entryTrigger !== 'immediate' || b.hedgeCycle === 'gap_lock')
        );
        if (!stillNeeded) {
          if (subId && state.socket === sock && state.socket.readyState === WebSocket.OPEN) {
            socketRequest({ forget: subId }).catch(() => {});
          }
          state.botTickStreams.delete(symbol);
          return;
        }
        entry.subscriptionId = subId || '';
      })
      .catch(() => {
        entry.subscribing = false;
      });
  }

  function cleanupUnusedBotTickStreams() {
    for (const [symbol, entry] of state.botTickStreams.entries()) {
      const stillNeeded = state.bots.some(
        (b) => b.status === 'running' && b.symbol === symbol && (b.entryTrigger !== 'immediate' || b.hedgeCycle === 'gap_lock')
      );
      if (!stillNeeded && symbol !== state.chartSymbol) {
        if (entry.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
          socketRequest({ forget: entry.subscriptionId }).catch(() => {});
        }
        state.botTickStreams.delete(symbol);
      }
    }
  }

  function evaluateBotTriggerNow(bot) {
    if (!bot.entryTrigger || bot.entryTrigger === 'immediate') {
      return { triggered: true, direction: 'both', reason: 'Immediate entry' };
    }
    const ticks = getSymbolTicks(bot.symbol);
    const stream = state.botTickStreams.get(bot.symbol);
    const pipSize = (stream && stream.pipSize) || 0.1;
    return Strategy.evaluateEntryTrigger({
      triggerType: bot.entryTrigger,
      ticks,
      streakLength: bot.triggerParam,
      squeezeWindow: 10,
      squeezeMaxRange: bot.triggerParam,
      digitStreakLength: bot.triggerParam,
      pipSize
    });
  }

  function getBotLegStakes(bot) {
    if (bot.tradeMode !== 'hedge') return { legA: bot.stake, legB: 0, total: bot.stake };
    if (bot.asymmetricStake) {
      const split = Strategy.splitPairStake(bot.stake, state.currency || 'USD', bot.legAStake, bot.legBStake);
      if (split.valid) return split;
    }
    const split = Strategy.splitPairStake(bot.stake, state.currency || 'USD');
    return split.valid ? split : { legA: roundCurrency(bot.stake / 2), legB: roundCurrency(bot.stake / 2), total: bot.stake };
  }

  function applyBotCycleStakeUpdate(bot, cycleNetPnl, cycleStakeTotal, cyclePayoutTotal) {
    const curr = state.currency || 'USD';
    const outcome = cycleNetPnl > 0 ? 'win' : 'loss';
    if (outcome === 'win') {
      bot.consecutiveWins += 1;
      bot.consecutiveLosses = 0;
      bot.cumulativeLoss = 0;
      state.consecutiveLosses = 0;
    } else {
      bot.consecutiveLosses += 1;
      bot.consecutiveWins = 0;
      bot.cumulativeLoss = Strategy.roundCurrency(bot.cumulativeLoss + Math.abs(cycleNetPnl), curr);
      state.consecutiveLosses += 1;
    }
    if (cyclePayoutTotal > 0 && cycleStakeTotal > 0) {
      bot.lastPayoutRatio = Number((cyclePayoutTotal / cycleStakeTotal).toFixed(4));
    }

    const next = Strategy.computeNextStake({
      strategy: bot.stakeStrategy || 'fixed',
      baseStake: bot.baseStake,
      currentStake: bot.stake,
      lastOutcome: outcome,
      consecutiveWins: bot.consecutiveWins,
      consecutiveLosses: bot.consecutiveLosses,
      cumulativeLoss: bot.cumulativeLoss,
      lastPayoutRatio: bot.lastPayoutRatio,
      maxRecoverySteps: bot.stakeSteps || 2,
      recoveryStep: bot.recoveryStep || 0,
      paroliSteps: bot.stakeSteps || 3,
      currency: curr
    });
    const prevBase = bot.baseStake || 1;
    bot.stake = next.stake;
    bot.recoveryStep = next.recoveryStep;
    bot.paroliStep = next.paroliStep;
    if (bot.asymmetricStake && bot.tradeMode === 'hedge' && prevBase > 0) {
      const ratio = bot.stake / prevBase;
      bot.legAStake = Strategy.roundCurrency(bot.baseLegAStake * ratio, curr);
      bot.legBStake = Strategy.roundCurrency(bot.baseLegBStake * ratio, curr);
    }
  }

  async function startBot(bot) {
    if (bot.status === 'running' || bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0 || bot.starting) return;
    if (!state.connected) return showToast('Connect a Deriv account before starting a bot.', 'error');
    if (!state.sessionReady) return showToast('Your account is connected, but setup is incomplete. Check Recent activity before starting a bot.', 'error');
    if (state.riskLocked) return showToast('The session risk guard has stopped bot trading.', 'error');
    const market = state.symbols.find((item) => item.symbol === bot.symbol);
    if (market && !market.exchangeOpen) return showToast('This market is currently closed. Choose an open market and create a new bot.', 'error');
    const limit = Number(els.lossLimit.value);
    if (!Number.isFinite(limit) || limit <= 0) return showToast('Set a session loss limit greater than zero before starting a bot.', 'error');
    readRiskControlsFromInputs();
    if (checkSessionRiskGuard(true)) {
      renderBots();
      return;
    }

    const batchCount = bot.batchCount || 1;
    const initialOrders = bot.tradeMode === 'hedge' ? batchCount * 2 : batchCount;
    if (bot.trades >= bot.maxTrades) return showToast('This bot reached its contract purchase limit. Remove and rebuild it to reset the limit.', 'error');
    if (bot.trades + bot.pendingOrders + initialOrders > bot.maxTrades) {
      return showToast(`The bot purchase limit needs at least ${initialOrders} remaining contract${initialOrders === 1 ? '' : 's'} for one batch.`, 'error');
    }
    if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
      return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
    }

    const connection = state.socket;
    const accountType = getAccountType(state.account);
    if (accountType === 'real' || (!state.liveConfirmed && accountType === 'demo')) {
      bot.starting = true;
      renderBots();
      let accepted = false;
      try {
        const batchLabel = batchCount > 1 ? ` (${batchCount}x simultaneous batch)` : '';
        const pairTitle = bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg';
        if (accountType === 'real') {
          const orders = bot.tradeMode === 'hedge'
            ? `Open ${pairTitle} contracts${batchLabel} for ${bot.symbolName} at ${formatMoney(bot.stake, state.currency)} per pair.`
            : `Open ${bot.contractType} contracts${batchLabel} for ${bot.symbolName} at ${formatMoney(bot.stake, state.currency)} per contract.`;
          accepted = await showConfirmModal({
            title: `Start "${bot.name}" on real account?`,
            message: `Start "${bot.name}" on a REAL account?\n\n${orders}\nIt will repeat/replenish contracts until stopped or a limit is reached (up to ${bot.maxTrades} total purchases). The session loss limit is ${formatMoney(limit, state.currency)}. Contracts can lose the full stake.`,
            confirmLabel: 'Start real bot',
            danger: true
          });
        } else {
          const orders = bot.tradeMode === 'hedge'
            ? `Open ${pairTitle} contracts${batchLabel} at ${formatMoney(bot.stake, state.currency)} per pair.`
            : `Open ${bot.contractType} contracts${batchLabel} at ${formatMoney(bot.stake, state.currency)} per contract.`;
          accepted = await showConfirmModal({
            title: `Start "${bot.name}" on demo account?`,
            message: `Start "${bot.name}" on a DEMO account?\n\n${orders}\nIt will repeat/replenish contracts until stopped or a limit is reached (up to ${bot.maxTrades} total purchases).`,
            confirmLabel: 'Start bot',
            danger: false
          });
        }
      } finally {
        bot.starting = false;
      }
      if (!accepted) {
        renderBots();
        return;
      }
      if (!state.connected || state.socket !== connection || !state.sessionReady || state.riskLocked ||
          bot.status === 'running' || bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0) {
        renderBots();
        return;
      }
      if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
        renderBots();
        return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
      }
      if (checkSessionRiskGuard(true)) {
        renderBots();
        return;
      }
      state.liveConfirmed = true;
    }

    state.lossLimit = limit;
    clearBotRuntimeState(bot);
    bot.cycleNetPnl = 0;
    bot.cycleStakeTotal = 0;
    bot.cyclePayoutTotal = 0;
    bot.runId = (bot.runId || 0) + 1;
    const runId = bot.runId;
    bot.status = 'running';
    if (bot.entryTrigger !== 'immediate' || bot.hedgeCycle === 'gap_lock') {
      ensureBotTickStream(bot.symbol);
    }
    renderBots();
    const startLabel = bot.tradeMode === 'hedge'
      ? `${bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg'}`
      : bot.contractType;
    logActivity('Bot started', `${bot.name} · ${startLabel}${batchCount > 1 ? ` (${batchCount}x)` : ''}.`);
    showToast(`${bot.name} started.`, 'success');
    await launchBotCycle(bot, runId);
  }

  async function launchBotCycle(bot, runId) {
    if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return;
    const triggerCheck = evaluateBotTriggerNow(bot);
    if (!triggerCheck.triggered) {
      bot.waitingTrigger = true;
      ensureBotTickStream(bot.symbol);
      renderBots();
      return;
    }
    bot.waitingTrigger = false;
    try {
      if (bot.tradeMode === 'hedge') {
        if (bot.hedgeCycle === 'gap_lock') await openGapLockCycle(bot, runId);
        else await openDualLegBatch(bot, runId);
      } else {
        await openSingleBatch(bot, runId);
      }
    } catch (error) {
      if (bot.status === 'running' && bot.runId === runId) {
        stopBot(bot, 'Contract purchase failed.');
      }
      showToast(error.message, 'error');
      logActivity('Trade request failed', `${bot.name}: ${error.message}`, 'error');
    }
  }

  function scheduleBotRetry(bot, runId, delayMs = 5000) {
    if (bot.status !== 'running' || bot.runId !== runId) return;
    if (bot.retryTimer) window.clearTimeout(bot.retryTimer);
    bot.retryTimer = window.setTimeout(() => {
      bot.retryTimer = null;
      if (bot.status === 'running' && bot.runId === runId && !state.riskLocked && state.connected) {
        launchBotCycle(bot, runId);
      }
    }, delayMs);
  }

  function buildBotLegPlan(bot, legKey, stake, durationOverride = null) {
    if (bot.tradeMode === 'hedge') {
      const contractType = bot.pairContracts ? bot.pairContracts[legKey] : (legKey === 'A' ? 'CALL' : 'PUT');
      const label = bot.pairLabels ? bot.pairLabels[legKey] : legKey;
      const barrier = legKey === 'A' ? bot.higherBarrier : bot.lowerBarrier;
      const barrierTwo = legKey === 'A' ? bot.higherBarrierTwo : bot.lowerBarrierTwo;
      return {
        legKey,
        contractType,
        label,
        stake,
        symbol: bot.symbol,
        symbolName: bot.symbolName,
        duration: durationOverride !== null ? durationOverride : bot.duration,
        durationUnit: bot.durationUnit,
        barrier: barrier || '',
        barrierTwo: barrierTwo || ''
      };
    }
    return {
      legKey: null,
      contractType: bot.contractType,
      label: CONTRACT_NAMES[bot.contractType] || bot.contractType,
      stake,
      symbol: bot.symbol,
      symbolName: bot.symbolName,
      duration: durationOverride !== null ? durationOverride : bot.duration,
      durationUnit: bot.durationUnit,
      barrier: bot.barrier || '',
      barrierTwo: bot.barrierTwo || ''
    };
  }

  async function fireParallelBotOrders(bot, runId, plans) {
    const count = plans.length;
    if (!count) return { confirmed: 0, firstEntrySpot: null };
    if (!state.connected || !state.socket || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return { confirmed: 0, firstEntrySpot: null };
    }
    if (bot.trades + bot.pendingOrders + count > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return { confirmed: 0, firstEntrySpot: null };
    }
    if (state.openPositions + state.pendingPurchases + count > state.maxPositions) {
      throw new Error(`Global open-position limit requires ${count} free slot${count === 1 ? '' : 's'}.`);
    }

    let reservedGlobal = count;
    let reservedBot = count;
    state.pendingPurchases += reservedGlobal;
    bot.pendingOrders += reservedBot;
    if (bot.tradeMode === 'hedge') bot.pairOpening = true;
    renderBots();

    let confirmed = 0;
    let firstEntrySpot = null;

    try {
      const quotes = await Promise.all(plans.map(async (plan) =>
        parseProposalQuote(await socketRequest(proposalRequest(plan)), plan)
      ));

      if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
        return { confirmed: 0, firstEntrySpot: null };
      }

      if (bot.tradeMode === 'hedge' && quotes.length >= 2 && quotes[0].legKey === 'A' && quotes[1].legKey === 'B') {
        const payoff = Strategy.evaluateDualLegPayoff({
          legA: quotes[0],
          legB: quotes[1],
          pairType: bot.pairType,
          minNetProfitPct: bot.minProfitPct || 0,
          currency: state.currency || 'USD'
        });
        if (!payoff.passesProfitGate) {
          logActivity('Profit gate skipped cycle', `${bot.name} · live quote dropped to ${payoff.minSingleLegRoiPct.toFixed(1)}% (< +${bot.minProfitPct || 0}%); retrying in 5s.`);
          scheduleBotRetry(bot, runId, 5000);
          return { confirmed: 0, firstEntrySpot: null, skippedProfitGate: true };
        }
      }

      const buyResults = await Promise.allSettled(
        quotes.map((quote) => socketRequest({ buy: quote.proposalId, price: quote.askPrice }))
      );

      let apiErrorMessage = '';
      let marketClosedSymbol = '';
      let uncertainBuy = false;

      for (let i = 0; i < buyResults.length; i += 1) {
        const quote = quotes[i];
        const settledResult = buyResults[i];
        if (settledResult.status === 'fulfilled') {
          const bought = settledResult.value && settledResult.value.buy;
          if (!bought || !bought.contract_id) {
            uncertainBuy = true;
            continue;
          }
          confirmed += 1;
          if (reservedGlobal > 0) {
            reservedGlobal -= 1;
            state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
          }
          if (reservedBot > 0) {
            reservedBot -= 1;
            bot.pendingOrders = Math.max(0, bot.pendingOrders - 1);
          }
          bot.trades += 1;
          bot.openPositions += 1;
          state.openPositions += 1;
          bot.cycleStakeTotal = Strategy.roundCurrency(bot.cycleStakeTotal + quote.stake, state.currency || 'USD');
          if (quote.legKey) {
            bot.legsOpen[quote.legKey] = (bot.legsOpen[quote.legKey] || 0) + 1;
          }
          const latestTick = getLatestChartTick(bot.symbol);
          const entrySpot = Number.isFinite(Number(bought.spot))
            ? Number(bought.spot)
            : (latestTick ? latestTick.quote : null);
          if (firstEntrySpot === null && Number.isFinite(entrySpot)) firstEntrySpot = entrySpot;
          const contractId = String(bought.contract_id);
          state.contracts.set(contractId, {
            botId: bot.id,
            settled: false,
            trackPnl: true,
            contractType: quote.contractType,
            symbol: bot.symbol,
            symbolName: bot.symbolName,
            stake: quote.stake,
            barrier: quote.barrier,
            barrierTwo: quote.barrierTwo,
            entryPrice: entrySpot,
            entryEpoch: latestTick ? latestTick.epoch : null,
            profit: 0,
            status: 'Open',
            leg: quote.legKey || null,
            existing: false,
            subscriptionId: ''
          });
          logActivity('Contract purchased', `${bot.name} · ${quote.contractType} · ${formatMoney(quote.stake, state.currency)} · #${contractId}`, 'trade');
          watchContractWithRetry(contractId, bot.id).catch((watchError) => {
            logActivity('Position update unavailable', `Contract #${contractId}: ${watchError.message}. Check it in Deriv.`, 'error');
          });
        } else {
          const buyError = settledResult.reason;
          if (buyError && buyError.isApiError) {
            if (buyError.code === 'MarketIsClosed') marketClosedSymbol = quote.symbol;
            if (!apiErrorMessage) apiErrorMessage = buyError.message;
          } else {
            uncertainBuy = true;
            if (!apiErrorMessage) apiErrorMessage = (buyError && buyError.message) || 'Purchase could not be confirmed.';
          }
        }
      }

      renderOpenContracts();
      renderPriceChart();

      if (marketClosedSymbol) handleMarketClosedError(marketClosedSymbol);
      if (uncertainBuy) {
        triggerUncertainBuyLock('A purchase could not be confirmed. Verify open positions in Deriv before resuming.');
        throw new Error(`Purchase outcome is uncertain; check your Deriv positions before resuming. ${apiErrorMessage}`);
      }
      if (apiErrorMessage) throw new Error(apiErrorMessage);

      if (bot.trades >= bot.maxTrades && bot.status === 'running') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        logActivity('Bot stopped', `${bot.name} · per-bot contract purchase limit reached.`);
        cleanupUnusedBotTickStreams();
      }
      return { confirmed, firstEntrySpot };
    } finally {
      if (reservedGlobal > 0) state.pendingPurchases = Math.max(0, state.pendingPurchases - reservedGlobal);
      if (reservedBot > 0) bot.pendingOrders = Math.max(0, bot.pendingOrders - reservedBot);
      bot.pairOpening = false;
      renderBots();
      updateSummary();
    }
  }

  async function ensureProfitableDualLegDuration(bot, stakeA, stakeB, runId) {
    const pair = bot.pairMeta
      ? { pairType: bot.pairType, legA: bot.pairMeta.A, legB: bot.pairMeta.B, legALabel: bot.pairLabels.A, legBLabel: bot.pairLabels.B }
      : null;
    const minNetProfitPct = bot.minProfitPct || 0;

    if (!bot.autoOptimizeTicks) {
      const [resA, resB] = await Promise.all([
        socketRequest(proposalRequest(buildBotLegPlan(bot, 'A', stakeA))),
        socketRequest(proposalRequest(buildBotLegPlan(bot, 'B', stakeB)))
      ]);
      const qA = parseProposalQuote(resA, buildBotLegPlan(bot, 'A', stakeA));
      const qB = parseProposalQuote(resB, buildBotLegPlan(bot, 'B', stakeB));
      const payoff = Strategy.evaluateDualLegPayoff({
        legA: qA,
        legB: qB,
        pairType: bot.pairType,
        minNetProfitPct,
        currency: state.currency || 'USD'
      });
      if (payoff.passesProfitGate) return true;
    }

    if (bot.durationUnit === 't' && pair) {
      const bounds = getTickBoundsForPair(pair) || { min: 1, max: 10 };
      const durations = Strategy.getCandidateTickDurations(bounds.min, bounds.max, bot.pairType);
      const ranked = await scanCandidatePairQuotes({
        symbol: bot.symbol,
        symbolName: bot.symbolName,
        pair,
        stakeA,
        stakeB,
        barrierA: bot.higherBarrier,
        barrierATwo: bot.higherBarrierTwo,
        barrierB: bot.lowerBarrier,
        barrierBTwo: bot.lowerBarrierTwo,
        durations,
        minNetProfitPct,
        shouldAbort: () => !state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId
      });
      if (!ranked) return false;
      if (ranked.best) {
        if (bot.duration !== ranked.best.duration) {
          bot.duration = ranked.best.duration;
          logActivity('Tick duration optimized', `${bot.name} · switched to ${bot.duration}t (+${ranked.best.payoff.minSingleLegRoiPct.toFixed(1)}% ROI).`);
          renderBots();
        }
        return true;
      }
    }

    logActivity('Profit gate hold', `${bot.name} · no duration clears +${minNetProfitPct}% profit gate; retrying in 5s.`);
    scheduleBotRetry(bot, runId, 5000);
    return false;
  }

  async function openSingleBatch(bot, runId = bot.runId) {
    const batchCount = bot.batchCount || 1;
    if (bot.trades + bot.pendingOrders + batchCount > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return;
    }
    if (state.openPositions + state.pendingPurchases + batchCount > state.maxPositions) {
      throw new Error(`Global position limit requires ${batchCount} free slot${batchCount === 1 ? '' : 's'}.`);
    }
    const plans = [];
    for (let i = 0; i < batchCount; i += 1) {
      plans.push(buildBotLegPlan(bot, null, bot.stake));
    }
    await fireParallelBotOrders(bot, runId, plans);
  }

  async function openDualLegBatch(bot, runId = bot.runId) {
    const batchCount = bot.batchCount || 1;
    const totalNeeded = batchCount * 2;
    if (bot.trades + bot.pendingOrders + totalNeeded > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return;
    }
    if (state.openPositions + state.pendingPurchases + totalNeeded > state.maxPositions) {
      throw new Error(`Global position limit requires ${totalNeeded} free slots for ${batchCount}x dual-leg batch.`);
    }
    const stakes = getBotLegStakes(bot);
    const gatePassed = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId);
    if (!gatePassed || !state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return;
    }
    const plans = [];
    for (let i = 0; i < batchCount; i += 1) {
      plans.push(buildBotLegPlan(bot, 'A', stakes.legA));
      plans.push(buildBotLegPlan(bot, 'B', stakes.legB));
    }
    await fireParallelBotOrders(bot, runId, plans);
  }

  async function openGapLockCycle(bot, runId = bot.runId) {
    const batchCount = bot.batchCount || 1;
    const totalNeeded = batchCount * 2;
    if (bot.trades + bot.pendingOrders + totalNeeded > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return;
    }
    if (state.openPositions + state.pendingPurchases + totalNeeded > state.maxPositions) {
      throw new Error(`Gap-Lock needs ${totalNeeded} free slots (${batchCount}x pair).`);
    }
    const stakes = getBotLegStakes(bot);
    const gatePassed = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId);
    if (!gatePassed || !state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return;
    }
    ensureBotTickStream(bot.symbol);
    const legAPlans = [];
    for (let i = 0; i < batchCount; i += 1) {
      legAPlans.push(buildBotLegPlan(bot, 'A', stakes.legA));
    }
    const { confirmed, firstEntrySpot } = await fireParallelBotOrders(bot, runId, legAPlans);
    if (!confirmed || bot.status !== 'running' || bot.runId !== runId) return;

    const fallbackTick = getLatestChartTick(bot.symbol);
    const entrySpot = Number.isFinite(firstEntrySpot) ? firstEntrySpot : (fallbackTick ? fallbackTick.quote : null);
    bot.gapLockState = {
      active: true,
      runId,
      leg1Direction: legAPlans[0].contractType,
      entrySpot,
      ticksElapsed: 0,
      maxTicks: bot.gapLockMaxTicks || 4,
      minGap: bot.gapLockOffset || 0.2,
      targetBatches: confirmed,
      leg2Fired: false
    };
    renderBots();
    logActivity('Gap-Lock Leg 1 opened', `${bot.name} · ${confirmed}x ${legAPlans[0].contractType}; watching corridor (+${bot.gapLockOffset || 0.2} in <=${bot.gapLockMaxTicks || 4} ticks).`, 'trade');
  }

  async function handleGapLockTick(bot, tick, runId) {
    const gl = bot.gapLockState;
    if (!gl || !gl.active || gl.leg2Fired || gl.runId !== runId || bot.status !== 'running' || bot.runId !== runId) return;
    if (!Number.isFinite(gl.entrySpot)) {
      gl.entrySpot = tick.quote;
      return;
    }
    gl.ticksElapsed += 1;
    const check = Strategy.evaluateGapLockTrigger({
      leg1Direction: gl.leg1Direction,
      leg1EntrySpot: gl.entrySpot,
      currentSpot: tick.quote,
      minGap: gl.minGap
    });
    if (check.ready) {
      gl.leg2Fired = true;
      gl.active = false;
      const remainingDuration = bot.durationUnit === 't'
        ? Math.max(1, bot.duration - gl.ticksElapsed)
        : bot.duration;
      const stakes = getBotLegStakes(bot);
      const targetCount = Math.min(gl.targetBatches, bot.maxTrades - (bot.trades + bot.pendingOrders));
      if (targetCount <= 0) {
        renderBots();
        return;
      }
      const legBPlans = [];
      for (let i = 0; i < targetCount; i += 1) {
        legBPlans.push(buildBotLegPlan(bot, 'B', stakes.legB, remainingDuration));
      }
      logActivity('Gap-Lock corridor opened', `${bot.name} · width ${check.corridorWidth} · firing ${targetCount}x ${legBPlans[0].contractType} (${remainingDuration}${bot.durationUnit}).`, 'trade');
      try {
        await fireParallelBotOrders(bot, runId, legBPlans);
      } catch (error) {
        logActivity('Gap-Lock Leg 2 failed', `${bot.name}: ${error.message}`, 'error');
      }
      return;
    }
    if (gl.ticksElapsed >= gl.maxTicks) {
      gl.active = false;
      logActivity('Gap-Lock window expired', `${bot.name} · corridor did not reach ${gl.minGap} within ${gl.maxTicks} ticks; waiting for Leg 1 settlement.`);
      renderBots();
    }
  }

  function onSymbolTickForBots(symbol, tick) {
    for (const bot of state.bots) {
      if (bot.status !== 'running' || bot.symbol !== symbol) continue;
      if (bot.gapLockState && bot.gapLockState.active && !bot.gapLockState.leg2Fired) {
        handleGapLockTick(bot, tick, bot.gapLockState.runId);
      } else if (bot.waitingTrigger && bot.openPositions === 0 && bot.pendingOrders === 0 && !bot.pairOpening) {
        const triggerCheck = evaluateBotTriggerNow(bot);
        if (triggerCheck.triggered) {
          bot.waitingTrigger = false;
          logActivity('Entry trigger fired', `${bot.name} · ${triggerCheck.reason}`);
          launchBotCycle(bot, bot.runId);
        }
      }
    }
  }

  function stopBot(bot, reason) {
    if (bot.status !== 'running') return;
    bot.runId = (bot.runId || 0) + 1;
    bot.status = 'stopped';
    clearBotRuntimeState(bot);
    cleanupUnusedBotTickStreams();
    renderBots();
    logActivity('Bot stopped', `${bot.name} · ${reason}`);
  }

  function stopAllBots(reason) {
    let stopped = 0;
    for (const bot of state.bots) {
      if (bot.status === 'running') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        clearBotRuntimeState(bot);
        stopped += 1;
      }
    }
    cleanupUnusedBotTickStreams();
    if (stopped) {
      logActivity('All bots stopped', reason, 'error');
      renderBots();
    }
  }

  function removeBot(id) {
    const bot = state.bots.find((item) => item.id === id);
    if (!bot || bot.status === 'running' || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting) return;
    clearBotRuntimeState(bot);
    state.bots = state.bots.filter((item) => item.id !== id);
    cleanupUnusedBotTickStreams();
    renderBots();
    logActivity('Bot removed', bot.name);
  }

  async function watchContract(contractId, botId) {
    const id = String(contractId);
    if (!state.contracts.has(id)) state.contracts.set(id, {
      botId,
      settled: false,
      trackPnl: botId !== null,
      contractType: 'Contract',
      symbolName: 'Existing position',
      stake: 0,
      profit: 0,
      status: 'Open',
      existing: botId === null,
      subscriptionId: ''
    });
    const response = await socketRequest({ proposal_open_contract: 1, contract_id: Number(contractId), subscribe: 1 });
    const subId = response.subscription && response.subscription.id;
    const record = state.contracts.get(id);
    if (record && subId) {
      if (record.subscriptionId && record.subscriptionId !== subId && state.socket && state.socket.readyState === WebSocket.OPEN) {
        socketRequest({ forget: record.subscriptionId }).catch(() => {});
      }
      record.subscriptionId = subId;
    }
    if (response.proposal_open_contract) processContract(response.proposal_open_contract, subId);
  }

  async function watchContractWithRetry(contractId, botId, delays = [2000, 5000, 10000]) {
    const connection = state.socket;
    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      if (!state.connected || state.socket !== connection) return;
      try {
        await watchContract(contractId, botId);
        return;
      } catch (error) {
        if (attempt === delays.length || !state.connected || state.socket !== connection) {
          throw error;
        }
        await sleep(delays[attempt]);
      }
    }
  }

  function processContract(contract, subscriptionId = '') {
    if (!contract.contract_id) return;
    const id = String(contract.contract_id);
    const record = state.contracts.get(id);
    if (!record) return;
    if (subscriptionId && record.subscriptionId !== subscriptionId) {
      if (record.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
        socketRequest({ forget: record.subscriptionId }).catch(() => {});
      }
      record.subscriptionId = subscriptionId;
    }
    const profit = Number(contract.profit);
    if (Number.isFinite(profit)) record.profit = profit;
    if (contract.status) record.status = contract.status;
    if (contract.contract_type) record.contractType = contract.contract_type;
    if (contract.barrier !== undefined && contract.barrier !== null && contract.barrier !== '') record.barrier = String(contract.barrier);
    if (contract.barrier2 !== undefined && contract.barrier2 !== null && contract.barrier2 !== '') record.barrierTwo = String(contract.barrier2);
    const entryPrice = Number(contract.entry_tick);
    if (contract.entry_tick !== undefined && contract.entry_tick !== null &&
        contract.entry_tick !== '' && Number.isFinite(entryPrice)) {
      record.entryPrice = entryPrice;
      const owningBot = state.bots.find((item) => item.id === record.botId);
      if (owningBot && owningBot.gapLockState && owningBot.gapLockState.active && record.leg === 'A') {
        owningBot.gapLockState.entrySpot = entryPrice;
      }
    }
    const entryEpoch = Number(contract.entry_tick_time ?? contract.date_start);
    if ((contract.entry_tick_time !== undefined && contract.entry_tick_time !== null && contract.entry_tick_time !== '') ||
        (contract.date_start !== undefined && contract.date_start !== null && contract.date_start !== '')) {
      if (Number.isFinite(entryEpoch) && entryEpoch > 0) record.entryEpoch = entryEpoch;
    }
    if (contract.underlying) {
      record.symbol = contract.underlying;
      const symbolInfo = state.symbols.find((item) => item.symbol === contract.underlying);
      record.symbolName = symbolInfo ? symbolInfo.name : contract.underlying;
    }
    if (Number.isFinite(Number(contract.buy_price))) record.stake = Number(contract.buy_price);
    if (contract.date_expiry) record.expiry = contract.date_expiry;
    renderOpenContracts();
    renderPriceChart();
    if (!(contract.is_sold === 1 || contract.is_sold === true || contract.is_sold === '1') || record.settled) return;
    record.settled = true;
    if (record.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
      socketRequest({ forget: record.subscriptionId }).catch(() => {});
    }
    if (record.trackPnl && Number.isFinite(profit)) {
      state.sessionPnl = Strategy.roundCurrency(state.sessionPnl + profit, state.currency || 'USD');
    }
    state.openPositions = Math.max(0, state.openPositions - 1);
    const bot = state.bots.find((item) => item.id === record.botId);
    if (bot) {
      bot.openPositions = Math.max(0, bot.openPositions - 1);
      if (record.leg) bot.legsOpen[record.leg] = Math.max(0, (bot.legsOpen[record.leg] || 0) - 1);
      if (record.trackPnl && Number.isFinite(profit)) {
        bot.cycleNetPnl = Strategy.roundCurrency((bot.cycleNetPnl || 0) + profit, state.currency || 'USD');
        const payoutEarned = Math.max(0, (record.stake || 0) + profit);
        bot.cyclePayoutTotal = Strategy.roundCurrency((bot.cyclePayoutTotal || 0) + payoutEarned, state.currency || 'USD');
      }
    }
    state.contracts.delete(id);
    updateSummary();
    renderBots();
    renderOpenContracts();
    renderPriceChart();
    logActivity('Contract settled', `#${id} · P&L ${record.trackPnl && Number.isFinite(profit) ? formatMoney(profit, state.currency, true) : 'not included in this session'}`, record.trackPnl && profit < 0 ? 'error' : 'trade');

    if (record.trackPnl && Number.isFinite(profit)) {
      if (!bot) {
        state.consecutiveLosses = profit < 0 ? state.consecutiveLosses + 1 : 0;
      } else if (bot.tradeMode === 'hedge' && bot.hedgeCycle === 'rolling') {
        const payoutEarned = Math.max(0, (record.stake || 0) + profit);
        applyBotCycleStakeUpdate(bot, profit, record.stake || 0, payoutEarned);
      } else if (bot.openPositions === 0 && bot.pendingOrders === 0 && !bot.pairOpening) {
        applyBotCycleStakeUpdate(bot, bot.cycleNetPnl, bot.cycleStakeTotal, bot.cyclePayoutTotal);
        bot.cycleNetPnl = 0;
        bot.cycleStakeTotal = 0;
        bot.cyclePayoutTotal = 0;
      }
    }

    if (checkSessionRiskGuard(true)) return;

    if (bot && bot.status === 'running') {
      if (bot.tradeMode === 'hedge' && bot.hedgeCycle === 'rolling') {
        maintainRollingDualLeg(bot, record.leg, bot.runId);
      } else if (bot.openPositions === 0 && bot.pendingOrders === 0 && !bot.pairOpening) {
        onBotBatchSettled(bot, bot.runId);
      }
    }
  }

  async function onBotBatchSettled(bot, runId) {
    if (bot.status !== 'running' || bot.runId !== runId || state.riskLocked) return;
    const needed = bot.tradeMode === 'hedge' ? (bot.batchCount || 1) * 2 : (bot.batchCount || 1);
    if (bot.trades + bot.pendingOrders + needed > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return;
    }
    await launchBotCycle(bot, runId);
  }

  async function maintainRollingDualLeg(bot, legKey, runId) {
    if (bot.status !== 'running' || bot.runId !== runId || bot.pairOpening || !legKey) return;
    const batchCount = bot.batchCount || 1;
    const pendingForLeg = bot.pendingLegs[legKey] || 0;
    if ((bot.legsOpen[legKey] || 0) + pendingForLeg >= batchCount) return;
    if (bot.trades + bot.pendingOrders + 1 > bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached; remaining open legs will settle normally.');
      return;
    }
    if (state.openPositions + state.pendingPurchases + 1 > state.maxPositions) {
      stopBot(bot, 'Global position limit prevented restoring rolling dual-leg.');
      logActivity('Rolling replenishment stopped', `${bot.name} · no free position slot for Leg ${legKey}.`, 'error');
      return;
    }

    const stakes = getBotLegStakes(bot);
    const targetStake = legKey === 'A' ? stakes.legA : stakes.legB;
    bot.pendingLegs[legKey] = pendingForLeg + 1;

    try {
      const gatePassed = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId);
      if (!gatePassed || bot.status !== 'running' || bot.runId !== runId || state.riskLocked) return;
      const plan = buildBotLegPlan(bot, legKey, targetStake);
      await fireParallelBotOrders(bot, runId, [plan]);
    } catch (error) {
      stopBot(bot, `Rolling Leg ${legKey} could not be replenished.`);
      logActivity('Rolling replenishment failed', `${bot.name}: ${error.message}`, 'error');
      showToast(`${bot.name}: ${error.message}`, 'error');
    } finally {
      bot.pendingLegs[legKey] = Math.max(0, (bot.pendingLegs[legKey] || 1) - 1);
      renderBots();
    }
  }

  function handleDisconnect(reason) {
    const openAtDisconnect = state.openPositions;
    if (typeof activeModalClose === 'function') activeModalClose(false);
    stopPingTimer();
    closePublicSocket();
    state.connected = false;
    state.connecting = false;
    state.sessionReady = false;
    state.sessionIssue = '';
    state.socket = null;
    state.manualBusy = false;
    state.quotePreview = null;
    if (state.manualDisconnect) {
      state.riskLocked = false;
      state.riskLockReason = '';
      state.sessionPnl = 0;
      state.peakSessionPnl = 0;
      state.consecutiveLosses = 0;
      state.connectedAccountId = '';
      state.lastAccount = null;
    }
    state.chartRequestSequence += 1;
    state.chartSubscriptionId = '';
    state.chartSymbol = '';
    state.chartTicks = [];
    state.botTickStreams.clear();
    setPriceChartStatus('Connect an account to see live prices.');
    renderPriceChart();
    if (state.quoteTimer) window.clearTimeout(state.quoteTimer);
    state.quoteTimer = null;
    state.quoteRequestSequence += 1;
    state.marketRequestSequence += 1;
    state.symbols = [];
    state.marketContracts = [];
    state.hedgeOptions = [];
    state.contracts.clear();
    state.openPositions = 0;
    state.pendingPurchases = 0;
    for (const bot of state.bots) {
      if (bot.status === 'running') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
      }
      clearBotRuntimeState(bot);
      bot.pendingOrders = 0;
      bot.openPositions = 0;
      bot.pendingLegs = { A: 0, B: 0 };
      bot.legsOpen = { A: 0, B: 0 };
      bot.pairOpening = false;
      bot.starting = false;
    }
    state.account = null;
    state.balance = null;
    state.currency = '';
    updateCurrencyLabels();
    els.balance.textContent = '—';
    els.accountLabel.textContent = 'Connect an account to begin';
    els.connectedSummary.hidden = true;

    let hasPatToken = Boolean(state.token && state.appId);
    if (state.authMode === 'pat' && !hasPatToken) {
      hasPatToken = recoverPatCredentialsFromSession();
    }
    const canShowAccountPick = state.accounts.length > 0 && (state.authMode !== 'pat' || hasPatToken);
    els.accountPick.hidden = !canShowAccountPick;
    els.connectionForm.hidden = state.authMode === 'oauth' && canShowAccountPick;
    if (els.oauthLogout) els.oauthLogout.hidden = state.authMode !== 'oauth' || !canShowAccountPick;
    if (state.authMode === 'pat' && !hasPatToken && els.patFallback) {
      els.patFallback.open = true;
    }

    els.market.disabled = true;
    els.market.replaceChildren(new Option('Connect to load markets', ''));
    els.contractType.replaceChildren(new Option('Connect to load contract types', ''));
    els.contractType.disabled = true;
    els.hedgeExpiry.replaceChildren(new Option('Connect to load hedge durations', ''));
    els.hedgeExpiry.disabled = true;
    els.duration.disabled = true;
    els.durationUnit.disabled = true;
    els.barrierFields.hidden = true;
    els.hedgeBarrierFields.hidden = true;
    els.barrier.required = false;
    els.barrierTwo.required = false;
    els.higherBarrier.required = false;
    els.higherBarrierTwo.required = false;
    els.lowerBarrier.required = false;
    els.lowerBarrierTwo.required = false;
    renderOpenContracts();
    setConnectionState('idle', 'Not connected');
    renderBots();
    updateSummary();
    updateActiveNavigation();
    if (reason) {
      const openNote = openAtDisconnect ? ` Check ${openAtDisconnect} open position${openAtDisconnect === 1 ? '' : 's'} in Deriv; existing contracts are not closed by disconnecting.` : '';
      logActivity('Disconnected', `${reason}${openNote}`, 'error');
    }
  }

  function disconnect() {
    state.manualDisconnect = true;
    state.lastAccount = null;
    els.token.value = '';
    setTokenVisibility(false);
    stopAllBots('Connection closed by user.');
    if (state.socket) state.socket.close();
    else handleDisconnect('Disconnected by user.');
  }

  function readRiskControlsFromInputs() {
    const lossVal = Number(els.lossLimit.value);
    if (Number.isFinite(lossVal) && lossVal > 0) state.lossLimit = lossVal;
    state.takeProfit = Math.max(0, Number(els.takeProfitInput && els.takeProfitInput.value) || 0);
    state.trailingStop = Math.max(0, Number(els.trailingStopInput && els.trailingStopInput.value) || 0);
    state.maxConsecutiveLosses = Math.max(0, Math.floor(Number(els.maxConsecLossesInput && els.maxConsecLossesInput.value) || 0));
  }

  function checkSessionRiskGuard(triggerToast = true) {
    const guard = Strategy.evaluateSessionGuard({
      sessionPnl: state.sessionPnl,
      peakSessionPnl: state.peakSessionPnl,
      lossLimit: state.lossLimit,
      takeProfit: state.takeProfit,
      trailingStop: state.trailingStop,
      consecutiveLosses: state.consecutiveLosses,
      maxConsecutiveLosses: state.maxConsecutiveLosses,
      currency: state.currency || 'USD'
    });
    state.peakSessionPnl = guard.peakSessionPnl;
    if (!guard.blocked) return false;
    state.riskLocked = true;
    state.riskLockReason = guard.reason || 'loss_limit';
    stopAllBots(guard.message);
    if (state.connected && state.account) {
      setConnectionState(getAccountType(state.account), `Connected · ${state.riskLockReason.replace(/_/g, ' ')}`);
    } else {
      renderRiskLockBanner();
    }
    updateManualButtons();
    if (triggerToast) {
      const isProfitLock = guard.reason === 'take_profit' || guard.reason === 'trailing_stop';
      showToast(guard.message, isProfitLock ? 'success' : 'error');
    }
    return true;
  }

  function updateLossLimit() {
    const value = Number(els.lossLimit.value);
    if (!Number.isFinite(value) || value <= 0) {
      els.lossLimit.value = String(state.lossLimit);
      showToast('The session loss limit must stay greater than zero.', 'error');
      return;
    }
    readRiskControlsFromInputs();
    if (state.connected) checkSessionRiskGuard(true);
  }

  function setPositionLimit(next) {
    const parsed = Number(next);
    const value = Number.isFinite(parsed) ? Math.floor(parsed) : state.maxPositions;
    state.maxPositions = Math.max(1, Math.min(20, value));
    updateSummary();
    renderOpenContracts();
  }

  const BUILT_IN_PRESETS = [
    {
      id: 'builtin-step100-2t-autoscan',
      name: 'Step 100 · 2t Rise+Fall (>200% Auto-Scan)',
      builtIn: true,
      config: {
        botName: 'Step 100 Auto-Scan',
        market: 'stpRNG',
        tradeMode: 'hedge',
        hedgePair: 'rise_fall',
        hedgeCycle: 'synchronized',
        gapLockOffset: 0.2,
        gapLockMaxTicks: 4,
        asymmetricStake: false,
        stake: 2,
        stakeLegA: 1,
        stakeLegB: 1,
        minProfitPct: 5,
        autoOptimizeTicks: true,
        duration: 2,
        durationUnit: 't',
        batchCount: 1,
        higherBarrier: '',
        lowerBarrier: '',
        barrier: '',
        barrierTwo: '',
        entryTrigger: 'immediate',
        triggerParam: 3,
        stakeStrategy: 'fixed',
        stakeSteps: 2,
        maxTrades: 20
      }
    },
    {
      id: 'builtin-step100-5x-batch',
      name: 'Step 100 · 5x Batch Rise+Fall (2t)',
      builtIn: true,
      config: {
        botName: 'Step 100 5x Batch',
        market: 'stpRNG',
        tradeMode: 'hedge',
        hedgePair: 'rise_fall',
        hedgeCycle: 'synchronized',
        gapLockOffset: 0.2,
        gapLockMaxTicks: 4,
        asymmetricStake: false,
        stake: 2,
        stakeLegA: 1,
        stakeLegB: 1,
        minProfitPct: 5,
        autoOptimizeTicks: true,
        duration: 2,
        durationUnit: 't',
        batchCount: 5,
        higherBarrier: '',
        lowerBarrier: '',
        barrier: '',
        barrierTwo: '',
        entryTrigger: 'immediate',
        triggerParam: 3,
        stakeStrategy: 'fixed',
        stakeSteps: 2,
        maxTrades: 50
      }
    },
    {
      id: 'builtin-hl-strangle',
      name: 'Higher/Lower · Breakout Strangle (+0.5 / -0.5)',
      builtIn: true,
      config: {
        botName: 'HL Breakout Strangle',
        market: '',
        tradeMode: 'hedge',
        hedgePair: 'higher_lower',
        hedgeCycle: 'synchronized',
        gapLockOffset: 0.2,
        gapLockMaxTicks: 4,
        asymmetricStake: false,
        stake: 2,
        stakeLegA: 1,
        stakeLegB: 1,
        minProfitPct: 5,
        autoOptimizeTicks: false,
        duration: 5,
        durationUnit: 't',
        batchCount: 1,
        higherBarrier: '+0.50',
        lowerBarrier: '-0.50',
        barrier: '',
        barrierTwo: '',
        entryTrigger: 'volatility_squeeze',
        triggerParam: 0.3,
        stakeStrategy: 'fixed',
        stakeSteps: 2,
        maxTrades: 20
      }
    }
  ];

  function sanitizePresetEntry(raw, fallbackIndex = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const cfg = raw.config && typeof raw.config === 'object' ? raw.config : null;
    if (!cfg) return null;
    const name = String(raw.name || '').trim().slice(0, 80);
    if (!name) return null;
    const id = String(raw.id || `custom-${Date.now()}-${fallbackIndex}`).replace(/[^a-zA-Z0-9_-]/g, '');
    return {
      id: id || `custom-${Date.now()}-${fallbackIndex}`,
      name,
      builtIn: false,
      config: {
        botName: String(cfg.botName || name).slice(0, 32),
        market: String(cfg.market || ''),
        tradeMode: cfg.tradeMode === 'single' ? 'single' : 'hedge',
        hedgePair: ['rise_fall', 'higher_lower', 'even_odd', 'over_under'].includes(cfg.hedgePair) ? cfg.hedgePair : 'rise_fall',
        hedgeCycle: ['synchronized', 'rolling', 'gap_lock'].includes(cfg.hedgeCycle) ? cfg.hedgeCycle : 'synchronized',
        gapLockOffset: Math.max(0.01, Number(cfg.gapLockOffset) || 0.2),
        gapLockMaxTicks: Math.max(1, Math.min(20, Math.floor(Number(cfg.gapLockMaxTicks) || 4))),
        asymmetricStake: Boolean(cfg.asymmetricStake),
        stake: Math.max(0.01, Number(cfg.stake) || 2),
        stakeLegA: Math.max(0.01, Number(cfg.stakeLegA) || 1),
        stakeLegB: Math.max(0.01, Number(cfg.stakeLegB) || 1),
        minProfitPct: Math.max(0, Number(cfg.minProfitPct) || 0),
        autoOptimizeTicks: cfg.autoOptimizeTicks !== false,
        duration: Math.max(1, Math.floor(Number(cfg.duration) || 2)),
        durationUnit: ['t', 's', 'm', 'h', 'd'].includes(cfg.durationUnit) ? cfg.durationUnit : 't',
        batchCount: Math.max(1, Math.min(10, Math.floor(Number(cfg.batchCount) || 1))),
        higherBarrier: String(cfg.higherBarrier || ''),
        lowerBarrier: String(cfg.lowerBarrier || ''),
        barrier: String(cfg.barrier || ''),
        barrierTwo: String(cfg.barrierTwo || ''),
        entryTrigger: ['immediate', 'tick_streak', 'volatility_squeeze', 'digit_streak'].includes(cfg.entryTrigger) ? cfg.entryTrigger : 'immediate',
        triggerParam: Number.isFinite(Number(cfg.triggerParam)) ? Number(cfg.triggerParam) : 3,
        stakeStrategy: ['fixed', 'paroli', 'smart_recovery'].includes(cfg.stakeStrategy) ? cfg.stakeStrategy : 'fixed',
        stakeSteps: Math.max(1, Math.min(10, Math.floor(Number(cfg.stakeSteps) || 2))),
        maxTrades: Math.max(1, Math.min(100, Math.floor(Number(cfg.maxTrades) || 20)))
      }
    };
  }

  function loadPresets() {
    let customPresets = [];
    try {
      const raw = localStorage.getItem(PRESET_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          customPresets = parsed.map((item, idx) => sanitizePresetEntry(item, idx)).filter(Boolean);
        }
      }
    } catch {
      customPresets = [];
    }
    state.presets = [...BUILT_IN_PRESETS, ...customPresets];
    renderPresetSelect();
  }

  function savePresets() {
    const customOnly = state.presets.filter((p) => !p.builtIn);
    try {
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      showToast('Could not save presets to browser storage.', 'error');
    }
  }

  function renderPresetSelect() {
    if (!els.presetSelect) return;
    const prev = els.presetSelect.value;
    els.presetSelect.replaceChildren(new Option('Load a saved preset…', ''));
    for (const preset of state.presets) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.builtIn ? `★ ${preset.name}` : preset.name;
      els.presetSelect.append(opt);
    }
    if (prev && state.presets.some((p) => p.id === prev)) {
      els.presetSelect.value = prev;
    }
    const selected = state.presets.find((p) => p.id === els.presetSelect.value);
    if (els.deletePreset) {
      els.deletePreset.disabled = !selected || selected.builtIn;
    }
  }

  function captureCurrentBuilderConfig() {
    return {
      botName: els.botName.value.trim() || 'Custom bot',
      market: els.market.value || '',
      tradeMode: els.tradeMode.value,
      hedgePair: els.hedgePair ? els.hedgePair.value : 'rise_fall',
      hedgeCycle: els.hedgeCycle ? els.hedgeCycle.value : 'synchronized',
      gapLockOffset: Number(els.gapLockOffset && els.gapLockOffset.value) || 0.2,
      gapLockMaxTicks: Number(els.gapLockMaxTicks && els.gapLockMaxTicks.value) || 4,
      asymmetricStake: Boolean(els.asymmetricStakeToggle && els.asymmetricStakeToggle.checked),
      stake: Number(els.stake.value) || 1,
      stakeLegA: Number(els.stakeLegA && els.stakeLegA.value) || 1,
      stakeLegB: Number(els.stakeLegB && els.stakeLegB.value) || 1,
      minProfitPct: Number(els.minProfitPct && els.minProfitPct.value) || 0,
      autoOptimizeTicks: Boolean(els.autoOptimizeTicks && els.autoOptimizeTicks.checked),
      duration: Number(els.duration.value) || 2,
      durationUnit: els.durationUnit.value || 't',
      batchCount: getBatchCount(),
      higherBarrier: els.higherBarrier.value.trim(),
      lowerBarrier: els.lowerBarrier.value.trim(),
      barrier: els.barrier.value.trim(),
      barrierTwo: els.barrierTwo.value.trim(),
      entryTrigger: els.entryTrigger ? els.entryTrigger.value : 'immediate',
      triggerParam: Number(els.triggerParamInput && els.triggerParamInput.value) || 3,
      stakeStrategy: els.stakeStrategy ? els.stakeStrategy.value : 'fixed',
      stakeSteps: Number(els.stakeStepsInput && els.stakeStepsInput.value) || 2,
      maxTrades: Number(els.tradeLimit.value) || 10
    };
  }

  async function applyPreset(preset) {
    if (!preset || !preset.config) return;
    const cfg = preset.config;

    if (cfg.market && state.symbols.length) {
      let targetMarket = state.symbols.find((s) => s.symbol === cfg.market && s.exchangeOpen);
      if (!targetMarket && cfg.market === 'stpRNG') {
        targetMarket = state.symbols.find((s) => /step index/i.test(s.name) && s.exchangeOpen);
      }
      if (targetMarket && els.market.value !== targetMarket.symbol) {
        els.market.value = targetMarket.symbol;
        updatePriceChartSubscription();
        await loadMarketContracts(false);
      }
    }

    els.botName.value = cfg.botName || preset.name;
    els.tradeMode.value = cfg.tradeMode || 'hedge';
    if (els.hedgePair) els.hedgePair.value = cfg.hedgePair || 'rise_fall';
    if (els.hedgeCycle) els.hedgeCycle.value = cfg.hedgeCycle || 'synchronized';
    if (els.gapLockOffset) els.gapLockOffset.value = String(cfg.gapLockOffset ?? 0.2);
    if (els.gapLockMaxTicks) els.gapLockMaxTicks.value = String(cfg.gapLockMaxTicks ?? 4);
    if (els.asymmetricStakeToggle) els.asymmetricStakeToggle.checked = Boolean(cfg.asymmetricStake);
    els.stake.value = String(cfg.stake ?? 2);
    els.stake.dataset.userEdited = 'true';
    if (els.stakeLegA) els.stakeLegA.value = String(cfg.stakeLegA ?? 1);
    if (els.stakeLegB) els.stakeLegB.value = String(cfg.stakeLegB ?? 1);
    if (els.minProfitPct) els.minProfitPct.value = String(cfg.minProfitPct ?? 5);
    if (els.autoOptimizeTicks) els.autoOptimizeTicks.checked = cfg.autoOptimizeTicks !== false;
    if (els.batchCount) els.batchCount.value = String(cfg.batchCount ?? 1);
    els.tradeLimit.value = String(cfg.maxTrades ?? 20);
    if (els.entryTrigger) els.entryTrigger.value = cfg.entryTrigger || 'immediate';
    if (els.stakeStrategy) els.stakeStrategy.value = cfg.stakeStrategy || 'fixed';
    updateAdvancedOptionsUI(false);
    if (els.triggerParamInput && cfg.triggerParam != null) els.triggerParamInput.value = String(cfg.triggerParam);
    if (els.stakeStepsInput && cfg.stakeSteps != null) els.stakeStepsInput.value = String(cfg.stakeSteps);

    renderHedgeExpiryChoices();
    updateTradeTypeFields(true);

    if (cfg.durationUnit && [...els.durationUnit.options].some((o) => o.value === cfg.durationUnit && !o.disabled)) {
      els.durationUnit.value = cfg.durationUnit;
      updateDurationConstraints(selectedContractMetadata());
    }
    if (cfg.duration) els.duration.value = String(cfg.duration);
    if (cfg.higherBarrier) els.higherBarrier.value = cfg.higherBarrier;
    if (cfg.lowerBarrier) els.lowerBarrier.value = cfg.lowerBarrier;
    if (cfg.barrier) els.barrier.value = cfg.barrier;
    if (cfg.barrierTwo) els.barrierTwo.value = cfg.barrierTwo;

    updateBatchRiskHint();
    updateManualButtons();
    renderPriceChart();
    scheduleQuoteUpdate();
    showToast(`Loaded preset "${preset.name}".`, 'success');
  }

  function saveCurrentAsPreset() {
    const baseName = els.botName.value.trim() || 'Custom Preset';
    const isBuiltInName = BUILT_IN_PRESETS.some((p) => p.name.toLowerCase() === baseName.toLowerCase());
    const name = isBuiltInName ? `${baseName} (Custom)` : baseName;
    const config = captureCurrentBuilderConfig();
    const existingIdx = state.presets.findIndex((p) => !p.builtIn && p.name.toLowerCase() === name.toLowerCase());
    let id;
    if (existingIdx >= 0) {
      id = state.presets[existingIdx].id;
      state.presets[existingIdx] = { id, name, builtIn: false, config };
    } else {
      id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      state.presets.push({ id, name, builtIn: false, config });
    }
    savePresets();
    renderPresetSelect();
    if (els.presetSelect) els.presetSelect.value = id;
    if (els.deletePreset) els.deletePreset.disabled = false;
    showToast(`Saved preset "${name}".`, 'success');
  }

  function deleteSelectedPreset() {
    if (!els.presetSelect) return;
    const id = els.presetSelect.value;
    const target = state.presets.find((p) => p.id === id);
    if (!target) return showToast('Select a saved preset to delete.', 'error');
    if (target.builtIn) return showToast('Built-in presets cannot be deleted.', 'error');
    state.presets = state.presets.filter((p) => p.id !== id);
    savePresets();
    renderPresetSelect();
    showToast(`Deleted preset "${target.name}".`, 'success');
  }

  function exportPresets() {
    const customPresets = state.presets.filter((p) => !p.builtIn);
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      presets: customPresets.length ? customPresets : state.presets
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'orbit-bot-presets.json';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${payload.presets.length} preset${payload.presets.length === 1 ? '' : 's'}.`, 'success');
  }

  async function importPresetsFromFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.presets) ? parsed.presets : null);
      if (!list) throw new Error('Invalid preset JSON format (expected an array or { presets: [...] }).');
      const imported = list.map((item, idx) => sanitizePresetEntry(item, idx)).filter(Boolean);
      if (!imported.length) throw new Error('No valid bot presets were found in the file.');
      let added = 0;
      for (const preset of imported) {
        const existingIdx = state.presets.findIndex((p) => !p.builtIn && p.name.toLowerCase() === preset.name.toLowerCase());
        if (existingIdx >= 0) {
          state.presets[existingIdx] = { ...preset, id: state.presets[existingIdx].id };
        } else {
          state.presets.push({ ...preset, id: `custom-${Date.now()}-${added}-${Math.random().toString(36).slice(2, 5)}` });
        }
        added += 1;
      }
      savePresets();
      renderPresetSelect();
      showToast(`Imported ${added} preset${added === 1 ? '' : 's'}.`, 'success');
    } catch (error) {
      showToast(`Preset import failed: ${error.message}`, 'error');
    }
  }

  function updateActiveNavigation(explicitHash) {
    const links = [...document.querySelectorAll('.side-nav .nav-link')];
    const hash = typeof explicitHash === 'string' ? explicitHash : window.location.hash.slice(1);
    const page = hash === 'bots' || hash === 'bot-builder'
      ? 'bots'
      : (hash === 'manual-trades' ? 'manual-trades' : 'overview');
    const navigationPage = hash === 'activity' ? 'activity' : page;
    const activeLink = links.find((link) => link.dataset.page === navigationPage) || links[0];
    for (const section of document.querySelectorAll('section[data-page]')) {
      section.hidden = section.dataset.page !== page;
    }
    for (const link of links) {
      const active = link === activeLink;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    els.pageTitle.textContent = PAGE_TITLES[page];
    document.title = `${PAGE_TITLES[page]} — Orbit`;
    if (hash === 'connection' || hash === 'bot-builder' || hash === 'activity') {
      window.requestAnimationFrame(() => {
        const target = document.getElementById(hash);
        if (target) target.scrollIntoView({ block: 'start' });
      });
    }
  }

  for (const link of document.querySelectorAll('.side-nav .nav-link')) {
    link.addEventListener('click', () => {
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) return;
      updateActiveNavigation(href.slice(1));
    });
  }
  window.addEventListener('hashchange', () => updateActiveNavigation());
  updateActiveNavigation();

  els.form.addEventListener('submit', handleLoadAccounts);
  if (els.toggleTokenVisibility) {
    els.toggleTokenVisibility.addEventListener('click', () => {
      setTokenVisibility(els.token.type === 'password');
    });
  }
  if (els.oauthLogin) {
    els.oauthLogin.addEventListener('click', (event) => {
      if (els.oauthLogin.classList.contains('loading')) {
        event.preventDefault();
        return;
      }
      els.oauthLogin.classList.add('loading');
      els.oauthLogin.setAttribute('aria-disabled', 'true');
      els.oauthLogin.textContent = 'Redirecting to Deriv…';
    });
  }
  if (els.oauthLogout) els.oauthLogout.addEventListener('click', signOutOAuth);
  if (els.unlockRiskButton) els.unlockRiskButton.addEventListener('click', unlockRiskLock);
  els.accountSelect.addEventListener('change', rememberSelectedAccount);
  els.rememberToken.addEventListener('change', () => {
    if (els.rememberToken.checked) return;
    try {
      clearSavedPat();
      els.forgetSavedCredentials.hidden = true;
    } catch {
      showToast('Could not clear the saved tab credentials.', 'error');
    }
  });
  els.forgetSavedCredentials.addEventListener('click', forgetPatSession);
  els.connect.addEventListener('click', () => connectAccount());
  els.botForm.addEventListener('submit', addBot);
  els.market.addEventListener('change', () => {
    loadMarketContracts(true);
    updatePriceChartSubscription();
  });
  els.tradeMode.addEventListener('change', () => updateTradeTypeFields(true));
  els.contractType.addEventListener('change', () => updateTradeTypeFields(true));
  if (els.hedgePair) {
    els.hedgePair.addEventListener('change', () => {
      renderHedgeExpiryChoices();
      updateTradeTypeFields(true);
    });
  }
  if (els.hedgeCycle) {
    els.hedgeCycle.addEventListener('change', () => updateTradeTypeFields(false));
  }
  if (els.asymmetricStakeToggle) {
    els.asymmetricStakeToggle.addEventListener('change', () => updateTradeTypeFields(false));
  }
  if (els.stakeLegA) {
    els.stakeLegA.addEventListener('input', () => {
      updateBatchRiskHint();
      scheduleQuoteUpdate();
    });
  }
  if (els.stakeLegB) {
    els.stakeLegB.addEventListener('input', () => {
      updateBatchRiskHint();
      scheduleQuoteUpdate();
    });
  }
  if (els.minProfitPct) {
    els.minProfitPct.addEventListener('input', () => {
      if (state.quotePreview && state.quotePreview.sequence === state.quoteRequestSequence) {
        renderQuotePreview(state.quotePreview.quotes, state.quotePreview.sequence);
      }
    });
  }
  if (els.scanPayoutsButton) {
    els.scanPayoutsButton.addEventListener('click', scanProfitableDurations);
  }
  if (els.batchCount) {
    els.batchCount.addEventListener('input', () => {
      updateBatchRiskHint();
      updateManualButtons();
    });
  }
  if (els.entryTrigger) {
    els.entryTrigger.addEventListener('change', () => updateAdvancedOptionsUI(true));
  }
  if (els.stakeStrategy) {
    els.stakeStrategy.addEventListener('change', () => updateAdvancedOptionsUI(true));
  }
  if (els.presetSelect) {
    els.presetSelect.addEventListener('change', () => {
      const selected = state.presets.find((p) => p.id === els.presetSelect.value);
      if (els.deletePreset) els.deletePreset.disabled = !selected || selected.builtIn;
    });
  }
  if (els.loadPreset) {
    els.loadPreset.addEventListener('click', () => {
      const selected = state.presets.find((p) => p.id === (els.presetSelect && els.presetSelect.value));
      if (!selected) return showToast('Choose a preset from the dropdown first.', 'error');
      applyPreset(selected);
    });
  }
  if (els.savePreset) els.savePreset.addEventListener('click', saveCurrentAsPreset);
  if (els.deletePreset) els.deletePreset.addEventListener('click', deleteSelectedPreset);
  if (els.exportPresets) els.exportPresets.addEventListener('click', exportPresets);
  if (els.importPresets && els.importPresetsFile) {
    els.importPresets.addEventListener('click', () => els.importPresetsFile.click());
    els.importPresetsFile.addEventListener('change', importPresetsFromFile);
  }
  els.hedgeExpiry.addEventListener('change', () => updateTradeTypeFields(true));
  els.duration.addEventListener('input', scheduleQuoteUpdate);
  els.durationUnit.addEventListener('change', () => {
    updateDurationConstraints(selectedContractMetadata());
    scheduleQuoteUpdate();
  });
  els.stake.addEventListener('input', () => {
    els.stake.dataset.userEdited = 'true';
    updateBatchRiskHint();
    scheduleQuoteUpdate();
  });
  for (const input of [els.barrier, els.barrierTwo, els.higherBarrier, els.higherBarrierTwo, els.lowerBarrier, els.lowerBarrierTwo]) {
    input.addEventListener('input', () => {
      scheduleQuoteUpdate();
      renderPriceChart();
    });
  }
  els.manualSingle.addEventListener('click', () => executeManualTrade('single'));
  els.manualHigher.addEventListener('click', () => executeManualTrade('higher'));
  els.manualLower.addEventListener('click', () => executeManualTrade('lower'));
  els.manualBoth.addEventListener('click', () => executeManualTrade('both'));
  els.disconnect.addEventListener('click', disconnect);
  els.lossLimit.addEventListener('change', updateLossLimit);
  for (const riskEl of [els.takeProfitInput, els.trailingStopInput, els.maxConsecLossesInput]) {
    if (riskEl) {
      riskEl.addEventListener('change', () => {
        readRiskControlsFromInputs();
        if (state.connected) checkSessionRiskGuard(true);
      });
    }
  }
  $('#position-minus').addEventListener('click', () => setPositionLimit(state.maxPositions - 1));
  $('#position-plus').addEventListener('click', () => setPositionLimit(state.maxPositions + 1));
  if (els.maxPositionsInput) {
    els.maxPositionsInput.addEventListener('input', () => setPositionLimit(els.maxPositionsInput.value));
    els.maxPositionsInput.addEventListener('change', () => setPositionLimit(els.maxPositionsInput.value));
  }
  $('#clear-activity-button').addEventListener('click', () => {
    els.activity.replaceChildren();
    const empty = document.createElement('li');
    empty.className = 'activity-empty';
    empty.textContent = 'Activity will appear here when you connect and run a bot.';
    els.activity.append(empty);
  });
  window.addEventListener('pageshow', () => {
    resetOAuthLoginButton();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') maybeAutoReconnect();
  });
  window.addEventListener('online', () => {
    maybeAutoReconnect();
  });
  window.addEventListener('beforeunload', (event) => {
    if (state.connected && state.bots.some((bot) => bot.status === 'running')) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  loadPresets();
  updateAdvancedOptionsUI(false);
  updateSummary();
  renderOpenContracts();
  (async () => {
    try {
      await initializeOAuth();
      if (state.authMode !== 'oauth' && !state.oauthCallbackAttempted) await restorePatSession();
    } catch (error) {
      showToast(error.message || 'Could not restore the saved tab session.', 'error');
      logActivity('Tab session restore failed', error.message || 'Could not restore the saved tab session.', 'error');
    }
  })();
})();
