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
  const state = {
    appId: '',
    token: '',
    authMode: '',
    accounts: [],
    account: null,
    lastAccount: null,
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
    lossLimit: 10,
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
    manualBusy: false,
    chartRequestSequence: 0,
    chartSymbol: '',
    chartSubscriptionId: '',
    chartTicks: [],
    chartStatus: 'Connect a Deriv account to see live prices.'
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
    botForm: $('#bot-form'),
    botName: $('#bot-name'),
    market: $('#market-select'),
    tradeMode: $('#trade-mode-select'),
    stake: $('#stake-input'),
    stakeLabel: $('#stake-label'),
    contractType: $('#contract-type-select'),
    singleContractFields: $('#single-contract-fields'),
    hedgeContractFields: $('#hedge-contract-fields'),
    hedgeExpiry: $('#hedge-expiry-select'),
    duration: $('#duration-input'),
    durationUnit: $('#duration-unit-select'),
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
    quoteStatus: $('#quote-status'),
    quoteResults: $('#quote-results'),
    quoteTotals: $('#quote-totals'),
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
    riskCurrencyPrefix: $('#risk-currency-prefix'),
    positionLimit: $('#position-limit-value'),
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
      const detail = body.trim().replace(/\s+/g, ' ')
        .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
        .replace(/(access_token[=:]\s*)[^\s&,]+/gi, '$1[redacted]');
      if (fallbackMessage.startsWith('Deriv returned') &&
          response.status === 401 && /invalid application/i.test(detail)) {
        throw new Error('Deriv rejected this App ID as an invalid application. Enter the numeric App ID registered for your Deriv application, not its name or OAuth client ID.');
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
    const token = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.token));
    if (!appId || !token) return;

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
    els.riskStatusText.textContent = state.riskLocked
      ? (state.riskLockReason === 'loss_limit' ? 'Loss limit reached · bots stopped' : 'Trading paused · verify positions')
      : state.sessionIssue ? state.sessionIssue
      : state.sessionReady ? 'Guardrails active'
      : state.connected ? 'Syncing account state' : 'Waiting for connection';
    renderRiskLockBanner();
  }

  function getAccountType(account) {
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
          throw new Error('Deriv rejected this App ID as an invalid application. Enter the numeric App ID registered for your Deriv application, not its name or OAuth client ID.');
        }
        throw new Error(detail || `${service} request failed (${response.status}).`);
      }
      return payload;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function handleLoadAccounts(event, restored = false) {
    event.preventDefault();
    const appId = sanitizeCredentialInput(els.appId.value);
    const token = sanitizeCredentialInput(els.token.value);
    els.appId.value = appId;
    if (!appId || !/^\d+$/.test(appId) || appId.length > 128 || !/^[\x21-\x7E]+$/.test(appId)) {
      showToast('Enter the numeric App ID for your registered Deriv application (digits only, no spaces or hidden characters).', 'error');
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
      clearSavedPat();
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
      stripQuery();
      if (els.patFallback) els.patFallback.open = true;
      if (oauthErrorParam === 'not_configured') {
        if (els.oauthHint) els.oauthHint.textContent = 'OAuth sign-in requires the hosted Vercel deployment. Use a Personal Access Token below.';
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        showToast('Deriv OAuth sign-in is not configured on this server. Use a Personal Access Token below.', 'error');
      } else {
        showToast('Deriv OAuth sign-in could not be started. Try again or use a Personal Access Token below.', 'error');
      }
      return;
    }

    if (errorParam) {
      stripQuery();
      const message = errorDescription
        ? `Deriv sign-in failed: ${errorDescription}`
        : 'Deriv sign-in was cancelled or denied.';
      showToast(message, 'error');
      logActivity('Sign-in cancelled', message, 'error');
      return;
    }

    if (code) {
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
      stripQuery();
      showToast('Deriv sign-in did not return an authorization code. Please try again.', 'error');
      return;
    }

    try {
      const configResponse = await fetch('/api/oauth/config', { credentials: 'same-origin' });
      const config = await readJsonResponse(configResponse, 'OAuth configuration could not be read.');
      if (!configResponse.ok || !config || !config.enabled) {
        if (els.oauthHint) els.oauthHint.textContent = 'OAuth sign-in requires the hosted Vercel deployment. Use a Personal Access Token below.';
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        if (els.patFallback) els.patFallback.open = true;
        return;
      }
      if (els.oauthLogin) {
        els.oauthLogin.hidden = false;
        els.oauthLogin.href = config.startUrl || '/api/oauth/start';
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

  function getLatestChartTick(symbol) {
    if (state.chartSymbol !== symbol || !state.chartTicks.length) return null;
    return state.chartTicks[state.chartTicks.length - 1];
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

    if (Number.isFinite(currentPrice)) {
      const { plans } = currentProposalPlans('all');
      for (const plan of plans) {
        if (plan.symbol !== symbol || /^DIGIT/.test(plan.contractType || '')) continue;
        for (const [index, rawBarrier] of [plan.barrier, plan.barrierTwo].entries()) {
          const price = chartBarrierPrice(currentPrice, rawBarrier);
          if (price !== null) barriers.push({
            price,
            label: `${plan.label} · configured${index ? ' · B2' : ''}`,
            kind: 'configured'
          });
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
    if (symbol !== state.chartSymbol || !Number.isFinite(quote)) return;
    state.chartTicks.push({
      quote,
      displayQuote: String(tick.quote),
      epoch: Number.isFinite(Number(tick.epoch)) ? Number(tick.epoch) : Date.now() / 1000
    });
    if (state.chartTicks.length > 100) state.chartTicks.shift();
    setPriceChartStatus(`Live price feed · ${symbol}`, 'live');
    renderPriceChart();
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
      const savedToken = sanitizeCredentialInput(sessionStorage.getItem(PAT_SESSION_KEYS.token));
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

  async function connectAccount() {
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
      await openSocket(url, type);
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv connection request timed out. Try again.' : error.message;
      showToast(message, 'error');
      logActivity('Connection failed', message, 'error');
      state.connecting = false;
      state.account = null;
      setConnectionState('error', 'Connection failed');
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

    if (state.connected) {
      handleDisconnect('Connection interrupted while inactive.');
    }

    state.reconnecting = true;
    state.account = targetAccount;
    state.connecting = true;
    setConnectionState('connecting', 'Reconnecting…');
    try {
      const accountId = encodeURIComponent(getAccountId(targetAccount));
      const result = await apiRequest(`/trading/v1/options/accounts/${accountId}/otp`, state.token, state.appId, { method: 'POST' });
      const url = result && result.data && result.data.url;
      if (!url || !url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
        throw new Error('Deriv returned an unexpected WebSocket URL while reconnecting.');
      }
      await openSocket(url, getAccountType(targetAccount));
      logActivity('Reconnected', `Restored connection for ${getAccountId(targetAccount)}.`);
      showToast('Deriv connection restored.', 'success');
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv reconnection timed out.' : error.message;
      logActivity('Reconnect failed', message, 'error');
      state.connecting = false;
      state.account = null;
      setConnectionState('error', 'Reconnect failed');
    } finally {
      state.reconnecting = false;
    }
  }

  function openSocket(url, accountType) {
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
        state.riskLocked = false;
        state.riskLockReason = '';
        renderRiskLockBanner();
        state.openPositions = 0;
        state.sessionPnl = 0;
        state.currency = accountCurrency(state.account);
        els.connectionForm.hidden = true;
        els.accountPick.hidden = true;
        els.connectedSummary.hidden = false;
        const accountId = getAccountId(state.account);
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
    }
  }

  async function refreshActiveSymbols(preferredSymbol = '') {
    const symbols = await fetchPublicActiveSymbols();
    renderMarketsSelect(symbols, preferredSymbol);
    if (!state.symbols.length) throw new Error('Deriv did not return any active markets. Check your account and try reconnecting.');
    return state.symbols;
  }

  async function initializeSession() {
    try {
      const balanceResponse = await socketRequest({ balance: 1, subscribe: 1 });
      if (balanceResponse.balance) updateBalance(balanceResponse.balance);
    } catch (error) {
      logActivity('Balance unavailable', error.message, 'error');
    }
    try {
      const portfolioResponse = await socketRequest({ portfolio: 1 });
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
        if (!contract.contract_id) continue;
        try {
          await watchContract(contract.contract_id, null);
        } catch (error) {
          logActivity('Position sync warning', `Contract #${contract.contract_id}: ${error.message}`, 'error');
        }
      }
      logActivity('Portfolio synced', `${state.openPositions} existing open position${state.openPositions === 1 ? '' : 's'} found.`);
      renderOpenContracts();
    } catch (error) {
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
      logActivity('Markets ready', `${state.symbols.length} active markets loaded.`);
    } catch (error) {
      state.sessionIssue = 'Markets unavailable';
      logActivity('Markets unavailable', error.message, 'error');
      showToast(error.message, 'error');
      setConnectionState(getAccountType(state.account), 'Connected · markets unavailable');
      scheduleQuoteUpdate();
      return;
    }
    updatePriceChartSubscription();
    if (!await loadMarketContracts(true)) return;
    if (!state.connected) return;
    state.sessionIssue = '';
    state.sessionReady = true;
    setConnectionState(getAccountType(state.account), 'Connected');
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
    if (state.publicSocket && state.publicSocket.readyState === WebSocket.OPEN) {
      return Promise.resolve(state.publicSocket);
    }
    if (publicSocketPromise) return publicSocketPromise;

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
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (state.publicSocket === socket) {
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
    const pairByExpiry = new Map();
    for (const higher of supportedOptions.filter((item) => item.contract_type === 'HIGHER')) {
      const lower = supportedOptions.find((item) => item.contract_type === 'LOWER' && item.expiry_type === higher.expiry_type);
      if (lower && !pairByExpiry.has(higher.expiry_type)) pairByExpiry.set(higher.expiry_type, { higher, lower });
    }
    state.hedgeOptions = [...pairByExpiry.values()];
    els.hedgeExpiry.replaceChildren();
    for (const pair of state.hedgeOptions) {
      const option = document.createElement('option');
      option.value = pair.higher.expiry_type;
      option.textContent = expiryLabel(pair.higher.expiry_type);
      els.hedgeExpiry.append(option);
    }
    els.hedgeExpiry.disabled = state.hedgeOptions.length === 0;
    if (!state.hedgeOptions.length) {
      els.hedgeExpiry.replaceChildren(new Option('Higher/Lower hedge unavailable for this market', ''));
    }
    updateTradeTypeFields(true);
  }

  function expiryLabel(expiryType) {
    return ({ tick: 'Ticks', intraday: 'Intraday', daily: 'Daily' })[expiryType] || friendlyLabel(expiryType);
  }

  function selectedContractMetadata() {
    if (els.tradeMode.value === 'hedge') {
      const pair = state.hedgeOptions.find((item) => item.higher.expiry_type === els.hedgeExpiry.value);
      return pair ? pair.higher : null;
    }
    return state.marketContracts.find((item) => item.optionKey === els.contractType.value && item.supported) || null;
  }

  function selectedHedgePair() {
    return state.hedgeOptions.find((item) => item.higher.expiry_type === els.hedgeExpiry.value) || null;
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
    const category = metadata && metadata.contract_category;
    if (!metadata || ['callput', 'updown', 'asian', 'reset', 'run', 'turbos'].includes(category)) return 0;
    if (metadata.contract_type === 'DIGITEVEN' || metadata.contract_type === 'DIGITODD') return 0;
    return Math.max(0, Number(metadata.barriers) || 0);
  }

  function configureBarrierInputs(primary, second, primaryField, secondField, metadata, placeholder = 'e.g. +0.50') {
    const count = contractBarrierCount(metadata);
    const digitContract = metadata && metadata.contract_category === 'digits';
    primaryField.hidden = count === 0;
    secondField.hidden = count < 2;
    primary.required = count > 0;
    second.required = count > 1;
    primary.placeholder = digitContract ? '0–9' : placeholder;
    second.placeholder = 'Second barrier';
    if (count > 0) {
      if (!primary.value) primary.value = metadata.barrier || metadata.high_barrier || (digitContract ? '5' : '');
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
    const totalStake = Number(els.stake.value);
    if (!Number.isFinite(totalStake) || totalStake <= 0) return { plans: [], error: 'Enter a valid stake before requesting a quote.' };
    const fractionDigits = getCurrencyDecimals(state.currency);
    const metadata = selectedContractMetadata();
    if (!metadata || !durationUnits(metadata).includes(durationUnit)) {
      return { plans: [], error: 'Choose a supported contract type and duration.' };
    }
    const range = durationRange(metadata);
    if (els.tradeMode.value !== 'hedge' && range &&
        (durationInBaseUnits < range.minimum.base || durationInBaseUnits > range.maximum.base)) {
      return { plans: [], error: `This contract duration must be between ${range.minimum.value}${range.minimum.unit} and ${range.maximum.value}${range.maximum.unit}.` };
    }

    const createPlan = (contractMetadata, contractStake, label, barrier, barrierTwo) => ({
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
      if (!pair) return { plans: [], error: 'Higher/Lower hedge contracts are unavailable for this market.' };
      const higherRange = durationRange(pair.higher);
      const lowerRange = durationRange(pair.lower);
      if (action !== 'lower' && higherRange &&
          (durationInBaseUnits < higherRange.minimum.base || durationInBaseUnits > higherRange.maximum.base)) {
        return { plans: [], error: 'The selected duration is not available for the Higher contract.' };
      }
      if (action !== 'higher' && lowerRange &&
          (durationInBaseUnits < lowerRange.minimum.base || durationInBaseUnits > lowerRange.maximum.base)) {
        return { plans: [], error: action === 'lower'
          ? 'The selected duration is not available for the Lower contract.'
          : 'The selected duration is not available for both hedge legs.' };
      }
      const stakeMinorUnits = Math.round(totalStake * (10 ** fractionDigits));
      if (Math.abs(totalStake * (10 ** fractionDigits) - stakeMinorUnits) > 0.000001 || stakeMinorUnits % 2 !== 0) {
        return { plans: [], error: `The total stake must split evenly into two ${fractionDigits}-decimal amounts in ${state.currency}.` };
      }
      const higherBarrierError = action === 'lower' ? '' :
        barrierValidationMessage('Higher', pair.higher, els.higherBarrier.value.trim(), els.higherBarrierTwo.value.trim());
      if (higherBarrierError) return { plans: [], error: higherBarrierError };
      const lowerBarrierError = action === 'higher' ? '' :
        barrierValidationMessage('Lower', pair.lower, els.lowerBarrier.value.trim(), els.lowerBarrierTwo.value.trim());
      if (lowerBarrierError) return { plans: [], error: lowerBarrierError };
      const stakePerLeg = stakeMinorUnits / 2 / (10 ** fractionDigits);
      const plans = [
        createPlan(pair.higher, stakePerLeg, 'Higher', els.higherBarrier.value.trim(), els.higherBarrierTwo.value.trim()),
        createPlan(pair.lower, stakePerLeg, 'Lower', els.lowerBarrier.value.trim(), els.lowerBarrierTwo.value.trim())
      ];
      if (action === 'higher') return { plans: [plans[0]], error: '' };
      if (action === 'lower') return { plans: [plans[1]], error: '' };
      return { plans, error: '' };
    }

    if (action !== 'all' && action !== 'single') return { plans: [], error: 'Choose a valid manual trade action.' };
    const barrierError = barrierValidationMessage('selected', metadata, els.barrier.value.trim(), els.barrierTwo.value.trim());
    if (barrierError) return { plans: [], error: barrierError };
    return {
      plans: [createPlan(metadata, totalStake, contractSummary(metadata), els.barrier.value.trim(), els.barrierTwo.value.trim())],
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
      els.quoteTotalPayout.textContent = formatMoney(quotes.reduce((sum, quote) => sum + quote.payout, 0), state.currency);
      els.quoteTotalProfit.textContent = formatMoney(quotes.reduce((sum, quote) => sum + quote.profit, 0), state.currency);
      els.quoteTotals.hidden = false;
    } else {
      els.quoteTotals.hidden = true;
    }
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
    els.quoteStatus.textContent = `Live estimate · updated ${time}`;
    els.quoteStatus.className = 'quote-status';
    updateManualButtons();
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
    const market = state.symbols.find((item) => item.symbol === result.plans[0].symbol);
    return !!market && market.exchangeOpen &&
      state.openPositions + state.pendingPurchases + result.plans.length <= state.maxPositions;
  }

  function updateManualButtons() {
    const hedgeMode = els.tradeMode.value === 'hedge';
    els.manualSingleActions.hidden = hedgeMode;
    els.manualHedgeActions.hidden = !hedgeMode;
    els.manualSingle.disabled = !canManualTrade('single');
    els.manualHigher.disabled = !canManualTrade('higher');
    els.manualLower.disabled = !canManualTrade('lower');
    els.manualBoth.disabled = !canManualTrade('both');
  }

  function handleMarketClosedError(symbol) {
    if (!symbol) return;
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
    refreshActiveSymbols(els.market.value).catch(() => {});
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
    if (state.openPositions + state.pendingPurchases + plans.length > state.maxPositions) {
      return showToast(`This order needs ${plans.length} free position slot${plans.length === 1 ? '' : 's'}.`, 'error');
    }
    const market = state.symbols.find((item) => item.symbol === plans[0].symbol);
    if (!market || !market.exchangeOpen) return showToast('This market is currently closed. Choose an open market before trading.', 'error');
    if (!state.quotePreview || state.quotePreview.sequence !== state.quoteRequestSequence) {
      return showToast('Wait for a current payout estimate before placing a manual trade.', 'error');
    }
    const previewQuotes = plans.map((plan) =>
      state.quotePreview.quotes.find((quote) => quote.contractType === plan.contractType)
    );
    if (previewQuotes.some((quote) => !quote)) {
      return showToast('Wait for a current payout estimate before placing a manual trade.', 'error');
    }

    const connection = state.socket;
    const accountType = getAccountType(state.account);
    state.manualBusy = true;
    let reservedSlots = 0;
    let confirmed = 0;
    updateSummary();
    updateManualButtons();
    try {
      const orderDetails = previewQuotes.map((quote) =>
        `${quote.label}: ${formatMoney(quote.stake, state.currency)} stake, ${formatMoney(quote.payout, state.currency)} possible payout, ${formatMoney(quote.profit, state.currency)} possible profit`
      ).join('\n');
      const accepted = await showConfirmModal({
        title: `Place ${accountType === 'real' ? 'real' : 'demo'} manual order?`,
        message: `Place this one-time manual order on your ${accountType === 'real' ? 'REAL' : 'DEMO'} account?\n\n${orderDetails}\n\nPayout and profit are conditional on the contract winning. This will not create or start a repeating bot. Contracts can lose the full stake.`,
        confirmLabel: accountType === 'real' ? 'Place real order' : 'Place order',
        danger: accountType === 'real'
      });
      if (!accepted) return;

      if (!state.connected || state.socket !== connection || !state.sessionReady) {
        throw new Error('The Deriv connection changed before the order could be placed.');
      }
      if (state.riskLocked) throw new Error('The session risk guard stopped new trades before confirmation.');
      if (state.openPositions + state.pendingPurchases + plans.length > state.maxPositions) {
        throw new Error('The global open-position limit was reached before confirmation.');
      }

      reservedSlots = plans.length;
      state.pendingPurchases += reservedSlots;
      updateSummary();
      updateManualButtons();

      const quotes = await Promise.all(plans.map(async (plan) =>
        parseProposalQuote(await socketRequest(proposalRequest(plan)), plan)
      ));
      if (!state.connected || state.socket !== connection) throw new Error('The Deriv connection changed before the order could be placed.');
      if (state.riskLocked) throw new Error('The session risk guard stopped new trades before purchase.');

      for (const quote of quotes) {
        if (!state.connected || state.socket !== connection || state.riskLocked) {
          throw new Error('The account session or risk state changed before all orders were confirmed.');
        }
        let response;
        try {
          response = await socketRequest({ buy: quote.proposalId, price: quote.askPrice });
        } catch (buyError) {
          if (buyError && buyError.isApiError) {
            if (buyError.code === 'MarketIsClosed') handleMarketClosedError(quote.symbol);
            throw buyError;
          }
          triggerUncertainBuyLock('A manual purchase could not be confirmed. Verify open positions in Deriv before resuming.');
          throw new Error(`Manual purchase outcome is uncertain; check your Deriv positions before resuming. ${buyError.message}`);
        }
        const bought = response && response.buy;
        if (!bought || !bought.contract_id) {
          triggerUncertainBuyLock('A manual purchase response was incomplete. Verify open positions in Deriv before resuming.');
          throw new Error('Manual purchase response was incomplete; check your Deriv positions before resuming.');
        }
        confirmed += 1;
        reservedSlots -= 1;
        state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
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
        renderOpenContracts();
        renderPriceChart();
        updateSummary();
        watchContractWithRetry(contractId, null).catch((watchError) => {
          logActivity('Position update unavailable', `Contract #${contractId}: ${watchError.message}. Check it in Deriv.`, 'error');
        });
      }
      showToast(`${confirmed} manual contract${confirmed === 1 ? '' : 's'} purchased. No repeating bot was started.`, 'success');
    } catch (err) {
      const message = confirmed
        ? `Only ${confirmed} of ${plans.length} manual contract${plans.length === 1 ? '' : 's'} was confirmed; confirmed position${confirmed === 1 ? '' : 's'} remain open. ${err.message}`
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
        scheduleQuoteUpdate();
      }
    }
  }

  function updateTradeTypeFields(resetBarriers = false) {
    const hedgeMode = els.tradeMode.value === 'hedge';
    els.contractType.disabled = !state.marketContracts.some((item) => item.supported) || hedgeMode;
    els.hedgeExpiry.disabled = !state.hedgeOptions.length;
    els.singleContractFields.hidden = hedgeMode;
    els.hedgeContractFields.hidden = !hedgeMode;
    els.stakeLabel.textContent = hedgeMode ? 'Total stake per pair' : 'Stake per contract';
    if (resetBarriers) {
      els.barrier.value = '';
      els.barrierTwo.value = '';
      els.higherBarrier.value = '';
      els.higherBarrierTwo.value = '';
      els.lowerBarrier.value = '';
      els.lowerBarrierTwo.value = '';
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
      const higherCount = configureBarrierInputs(
        els.higherBarrier, els.higherBarrierTwo,
        els.higherBarrierField, els.higherBarrierTwoField,
        pair && pair.higher,
        'e.g. +0.50'
      );
      const lowerCount = configureBarrierInputs(
        els.lowerBarrier, els.lowerBarrierTwo,
        els.lowerBarrierField, els.lowerBarrierTwoField,
        pair && pair.lower,
        'e.g. -0.50'
      );
      els.hedgeBarrierFields.hidden = higherCount === 0 && lowerCount === 0;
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
    els.lossLimit.step = step;
    els.lossLimit.min = step;
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
  }

  function formatMoney(amount, currency) {
    if (!Number.isFinite(amount)) return '—';
    if (!currency) return amount.toFixed(2);
    const code = String(currency).trim();
    const upper = code.toUpperCase();
    const decimals = getCurrencyDecimals(code);
    const isKnownNonIso = Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, upper) && upper !== 'JPY';
    if (isKnownNonIso) {
      const formatted = Number(amount).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
      return `${formatted} ${code}`;
    }
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: upper,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(amount);
    } catch {
      return `${amount.toFixed(decimals)} ${code}`;
    }
  }

  function updateSummary() {
    const running = state.bots.filter((bot) => bot.status === 'running').length;
    els.activeBots.textContent = String(running);
    els.botSummary.textContent = running ? `${running} bot${running === 1 ? '' : 's'} running` : 'No bots running';
    els.positions.innerHTML = `${state.openPositions} <span class="metric-unit">/ ${state.maxPositions}</span>`;
    els.positionLimit.textContent = String(state.maxPositions);
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
    els.botCount.textContent = String(state.bots.length);
    els.botsHeadingCount.textContent = String(state.bots.length);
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
      badge.textContent = bot.status === 'running' ? 'Running' : bot.status === 'paused' ? 'Paused' : 'Stopped';
      top.append(avatar, title, badge);

      const details = document.createElement('div');
      details.className = 'bot-card-details';
      const contractSummary = bot.tradeMode === 'hedge'
        ? 'Higher + Lower'
        : CONTRACT_NAMES[bot.contractType] || friendlyLabel(bot.contractType);
      const detailValues = [
        [bot.tradeMode === 'hedge' ? 'TOTAL STAKE' : 'STAKE', formatMoney(bot.stake, state.currency)],
        ['CONTRACT', contractSummary],
        ['DURATION', `${bot.duration} ${bot.durationUnit.toUpperCase()}`]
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
    const stake = Number(els.stake.value);
    const duration = Number(els.duration.value);
    const durationUnit = els.durationUnit.value;
    const tradeMode = els.tradeMode.value;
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
    if (!Number.isFinite(stake) || stake <= 0 || !Number.isInteger(duration) || duration < 1) return showToast('Stake and duration must be valid positive values.', 'error');
    const range = durationRange(metadata);
    const durationInBaseUnits = duration * DURATION_FACTORS[durationUnit];
    if (range && (durationInBaseUnits < range.minimum.base || durationInBaseUnits > range.maximum.base)) {
      return showToast(`This contract duration must be between ${range.minimum.value}${range.minimum.unit} and ${range.maximum.value}${range.maximum.unit}.`, 'error');
    }
    if (tradeMode === 'hedge') {
      const pair = selectedHedgePair();
      const lowerRange = durationRange(pair && pair.lower);
      if (lowerRange && (durationInBaseUnits < lowerRange.minimum.base || durationInBaseUnits > lowerRange.maximum.base)) {
        return showToast('The selected duration is not available for both legs of this hedge.', 'error');
      }
      const fractionDigits = getCurrencyDecimals(state.currency);
      const minorUnits = Math.round(stake * (10 ** fractionDigits));
      if (Math.abs(stake * (10 ** fractionDigits) - minorUnits) > 0.000001 || minorUnits % 2 !== 0) {
        return showToast(`The total stake must split evenly into two ${fractionDigits}-decimal amounts in ${state.currency}.`, 'error');
      }
    }
    if (!Number.isInteger(maxTrades) || maxTrades < (tradeMode === 'hedge' ? 2 : 1) || maxTrades > 100) {
      return showToast(`Max purchased contracts must be from ${tradeMode === 'hedge' ? '2' : '1'} to 100.`, 'error');
    }
    if (!Number.isFinite(lossLimit) || lossLimit <= 0) return showToast('Set a session loss limit greater than zero before adding a bot.', 'error');
    if (tradeMode === 'hedge' && !selectedHedgePair()) return showToast('Higher/Lower hedge contracts are not available for this market and duration group.', 'error');
    if (tradeMode === 'hedge') {
      const pair = selectedHedgePair();
      if (!pair) return showToast('Higher/Lower hedge contracts are not available for this market and duration group.', 'error');
      if (!validateBarrierSet('Higher', pair.higher, higherBarrier, higherBarrierTwo) ||
          !validateBarrierSet('Lower', pair.lower, lowerBarrier, lowerBarrierTwo)) return;
    } else if (!validateBarrierSet('selected', metadata, barrier, barrierTwo)) {
      return;
    }
    if (tradeMode === 'hedge' && stake / 2 <= 0) return showToast('The total stake must be large enough to split between both contracts.', 'error');

    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (!symbolInfo.exchangeOpen) return showToast('This market is currently closed. Choose an open market before creating a bot.', 'error');
    state.lossLimit = lossLimit;
    const bot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      symbol,
      symbolName: symbolInfo.name,
      tradeMode,
      contractType: tradeMode === 'hedge' ? 'HIGHER+LOWER' : metadata.contract_type,
      expiryType: metadata.expiry_type,
      stake,
      duration,
      durationUnit,
      barrier: tradeMode === 'single' && barrierCount > 0 ? barrier : '',
      barrierTwo: tradeMode === 'single' && barrierCount > 1 ? barrierTwo : '',
      higherBarrier: tradeMode === 'hedge' && contractBarrierCount(selectedHedgePair().higher) > 0 ? higherBarrier : '',
      higherBarrierTwo: tradeMode === 'hedge' && contractBarrierCount(selectedHedgePair().higher) > 1 ? higherBarrierTwo : '',
      lowerBarrier: tradeMode === 'hedge' && contractBarrierCount(selectedHedgePair().lower) > 0 ? lowerBarrier : '',
      lowerBarrierTwo: tradeMode === 'hedge' && contractBarrierCount(selectedHedgePair().lower) > 1 ? lowerBarrierTwo : '',
      maxTrades,
      trades: 0,
      openPositions: 0,
      status: 'stopped',
      runId: 0,
      starting: false,
      pendingOrders: 0,
      pendingLegs: {},
      legsOpen: { HIGHER: 0, LOWER: 0 },
      pairOpening: false
    };
    state.bots.push(bot);
    els.botName.value = 'Trend scout';
    renderBots();
    logActivity('Bot created', `${bot.name} · ${bot.symbolName} · ${tradeMode === 'hedge' ? 'Higher + Lower' : contractSummary(metadata)} · ${formatMoney(stake, state.currency)} ${tradeMode === 'hedge' ? 'total stake' : 'stake'}.`);
    showToast(`${bot.name} added. Review its settings before starting.`, 'success');
  }

  function contractSummary(metadata) {
    return CONTRACT_NAMES[metadata.contract_type] || friendlyLabel(metadata.contract_type);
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
    if (isLossLimitReached(state.sessionPnl, limit)) {
      state.riskLocked = true;
      state.riskLockReason = 'loss_limit';
      setConnectionState(getAccountType(state.account), 'Connected · loss limit reached');
      renderBots();
      updateManualButtons();
      return showToast('Session loss limit has already been reached. Increase the loss limit before starting a bot.', 'error');
    }
    const initialOrders = bot.tradeMode === 'hedge' ? 2 : 1;
    if (bot.trades >= bot.maxTrades) return showToast('This bot reached its contract purchase limit. Remove and rebuild it to reset the limit.', 'error');
    if (bot.trades + initialOrders > bot.maxTrades) return showToast('The purchase limit must allow both legs of the initial hedge.', 'error');
    if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
      return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
    }

    const accountType = getAccountType(state.account);
    if (accountType === 'real' || (!state.liveConfirmed && accountType === 'demo')) {
      bot.starting = true;
      renderBots();
      let accepted = false;
      try {
        if (accountType === 'real') {
          const orders = bot.tradeMode === 'hedge'
            ? `Immediately buy HIGHER and LOWER contracts for ${bot.symbolName}, splitting the ${formatMoney(bot.stake, state.currency)} total stake equally.`
            : `Immediately buy a ${bot.contractType} contract for ${bot.symbolName} with a ${formatMoney(bot.stake, state.currency)} stake.`;
          accepted = await showConfirmModal({
            title: `Start "${bot.name}" on real account?`,
            message: `Start "${bot.name}" on a REAL account?\n\n${orders}\nIt will repeat/replenish contracts until stopped or a limit is reached (up to ${bot.maxTrades} total purchases). The session loss limit is ${formatMoney(limit, state.currency)}. Contracts can lose the full stake.`,
            confirmLabel: 'Start real bot',
            danger: true
          });
        } else {
          const orders = bot.tradeMode === 'hedge'
            ? `Immediately buy HIGHER and LOWER contracts, splitting the ${formatMoney(bot.stake, state.currency)} total stake equally.`
            : `Immediately buy ${bot.contractType} contracts at ${formatMoney(bot.stake, state.currency)} per contract.`;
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
      if (!state.connected || !state.sessionReady || state.riskLocked ||
          bot.status === 'running' || bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0) {
        renderBots();
        return;
      }
      if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
        renderBots();
        return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
      }
      if (isLossLimitReached(state.sessionPnl, limit)) {
        state.riskLocked = true;
        state.riskLockReason = 'loss_limit';
        setConnectionState(getAccountType(state.account), 'Connected · loss limit reached');
        renderBots();
        updateManualButtons();
        return showToast('Session loss limit has already been reached. Increase the loss limit before starting a bot.', 'error');
      }
      state.liveConfirmed = true;
    }

    state.lossLimit = limit;
    bot.runId = (bot.runId || 0) + 1;
    const runId = bot.runId;
    bot.status = 'running';
    renderBots();
    logActivity('Bot started', `${bot.name} · placing ${bot.tradeMode === 'hedge' ? 'Higher + Lower hedge' : bot.contractType} immediately.`);
    showToast(`${bot.name} started. Placing the initial contract${bot.tradeMode === 'hedge' ? ' pair' : ''} now.`, 'success');
    try {
      if (bot.tradeMode === 'hedge') await openHedgePair(bot, runId);
      else await executeTrade(bot, bot.contractType, bot.stake, null, false, runId);
    } catch (error) {
      stopBot(bot, 'Initial contract purchase failed.');
      showToast(error.message, 'error');
      logActivity('Trade request failed', `${bot.name}: ${error.message}`, 'error');
    }
  }

  async function fetchBotProposal(bot, contractType, stake) {
    const contractBarrier = bot.tradeMode === 'hedge'
      ? contractType === 'HIGHER' ? bot.higherBarrier : bot.lowerBarrier
      : bot.barrier;
    const contractBarrierTwo = bot.tradeMode === 'hedge'
      ? contractType === 'HIGHER' ? bot.higherBarrierTwo : bot.lowerBarrierTwo
      : bot.barrierTwo;
    const request = proposalRequest({
      contractType,
      stake,
      symbol: bot.symbol,
      duration: bot.duration,
      durationUnit: bot.durationUnit,
      barrier: contractBarrier,
      barrierTwo: contractBarrierTwo
    });
    const proposalResponse = await socketRequest(request);
    const proposal = proposalResponse.proposal;
    if (!proposal || !proposal.id || !Number.isFinite(Number(proposal.ask_price))) {
      throw new Error('Deriv did not return a valid price proposal; no trade was placed.');
    }
    return { proposal, contractBarrier, contractBarrierTwo };
  }

  async function openHedgePair(bot, runId = bot.runId) {
    if (state.openPositions + state.pendingPurchases + 2 > state.maxPositions) {
      throw new Error('Two free position slots are required to start a hedge.');
    }
    if (bot.trades + 2 > bot.maxTrades) throw new Error('The bot purchase limit does not allow both legs of the hedge.');
    let reservedRemaining = 2;
    state.pendingPurchases += reservedRemaining;
    bot.pairOpening = true;
    const consumeReservedSlot = () => {
      if (reservedRemaining > 0) {
        reservedRemaining -= 1;
        state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
      }
    };
    try {
      const stakePerLeg = bot.stake / 2;
      const [higherQuote, lowerQuote] = await Promise.all([
        fetchBotProposal(bot, 'HIGHER', stakePerLeg),
        fetchBotProposal(bot, 'LOWER', stakePerLeg)
      ]);
      if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
        throw new Error('The bot stopped before the hedge contracts were placed.');
      }
      const higherPurchased = await executeTrade(bot, 'HIGHER', stakePerLeg, 'HIGHER', true, runId, higherQuote, consumeReservedSlot);
      if (!higherPurchased) throw new Error('The Higher leg was not purchased.');
      if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
        throw new Error('The bot stopped before the second hedge leg was placed.');
      }
      const lowerPurchased = await executeTrade(bot, 'LOWER', stakePerLeg, 'LOWER', true, runId, lowerQuote, consumeReservedSlot);
      if (!lowerPurchased) throw new Error('The Lower leg was not purchased.');
      logActivity('Hedge opened', `${bot.name} · Higher + Lower · ${formatMoney(stakePerLeg, state.currency)} per leg.`, 'trade');
    } catch (error) {
      stopBot(bot, 'Hedge pair could not be completed; any purchased leg remains open.');
      throw new Error(`Hedge pair incomplete. Check open positions in Deriv; any confirmed leg remains open. ${error.message}`);
    } finally {
      bot.pairOpening = false;
      if (reservedRemaining > 0) {
        state.pendingPurchases = Math.max(0, state.pendingPurchases - reservedRemaining);
        reservedRemaining = 0;
      }
      renderBots();
      updateSummary();
    }
    if (bot.status === 'running' && bot.runId === runId) {
      await maintainHedgeLeg(bot, 'HIGHER');
      await maintainHedgeLeg(bot, 'LOWER');
    }
  }

  function stopBot(bot, reason) {
    if (bot.status !== 'running') return;
    bot.runId = (bot.runId || 0) + 1;
    bot.status = 'stopped';
    renderBots();
    logActivity('Bot stopped', `${bot.name} · ${reason}`);
  }

  function stopAllBots(reason) {
    let stopped = 0;
    for (const bot of state.bots) {
      if (bot.status === 'running') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        stopped += 1;
      }
    }
    if (stopped) {
      logActivity('All bots stopped', reason, 'error');
      renderBots();
    }
  }

  function removeBot(id) {
    const bot = state.bots.find((item) => item.id === id);
    if (!bot || bot.status === 'running' || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting) return;
    state.bots = state.bots.filter((item) => item.id !== id);
    renderBots();
    logActivity('Bot removed', bot.name);
  }

  async function executeTrade(bot, contractType, stake, leg = null, reservedSlot = false, runId = bot.runId, precomputedProposal = null, onReservedSlotConsumed = null) {
    if (!state.connected || !state.socket || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return false;
    if (bot.trades >= bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      throw new Error('The per-bot contract purchase limit has been reached.');
    }
    if (!reservedSlot && state.openPositions + state.pendingPurchases >= state.maxPositions) {
      throw new Error('The global open-position limit has no free slot for this contract.');
    }
    bot.pendingOrders += 1;
    let localSlotReserved = !reservedSlot;
    if (localSlotReserved) state.pendingPurchases += 1;
    renderBots();
    try {
      const proposalData = precomputedProposal || await fetchBotProposal(bot, contractType, stake);
      const { proposal, contractBarrier, contractBarrierTwo } = proposalData;
      if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return false;
      if (localSlotReserved && state.openPositions + state.pendingPurchases > state.maxPositions) {
        throw new Error('The global open-position limit was reached before purchase; no trade was placed.');
      }
      let buyResponse;
      try {
        buyResponse = await socketRequest({ buy: proposal.id, price: Number(proposal.ask_price) });
      } catch (error) {
        if (error && error.isApiError) {
          if (error.code === 'MarketIsClosed') handleMarketClosedError(bot.symbol);
          throw error;
        }
        triggerUncertainBuyLock('A purchase could not be confirmed. Verify open positions in Deriv before resuming.');
        throw new Error(`Purchase outcome is uncertain; check your Deriv positions before resuming. ${error.message}`);
      }
      const bought = buyResponse.buy;
      if (!bought || !bought.contract_id) {
        triggerUncertainBuyLock('A purchase response was incomplete. Verify open positions in Deriv before resuming.');
        throw new Error('Purchase response was incomplete; check your Deriv positions before resuming.');
      }
      if (localSlotReserved) {
        localSlotReserved = false;
        state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
      } else if (typeof onReservedSlotConsumed === 'function') {
        onReservedSlotConsumed();
      }
      bot.trades += 1;
      bot.openPositions += 1;
      state.openPositions += 1;
      if (leg) bot.legsOpen[leg] += 1;
      const symbolInfo = state.symbols.find((item) => item.symbol === bot.symbol);
      const entryTick = getLatestChartTick(bot.symbol);
      state.contracts.set(String(bought.contract_id), {
        botId: bot.id,
        settled: false,
        trackPnl: true,
        contractType,
        symbol: bot.symbol,
        symbolName: symbolInfo ? symbolInfo.name : bot.symbol,
        stake,
        barrier: contractBarrier,
        barrierTwo: contractBarrierTwo,
        entryPrice: entryTick ? entryTick.quote : null,
        entryEpoch: entryTick ? entryTick.epoch : null,
        profit: 0,
        status: 'Open',
        leg,
        existing: false,
        subscriptionId: ''
      });
      logActivity('Contract purchased', `${bot.name} · ${contractType} · ${formatMoney(stake, state.currency)} · #${bought.contract_id}`, 'trade');
      renderOpenContracts();
      renderPriceChart();
      if (bot.trades >= bot.maxTrades) {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        logActivity('Bot stopped', `${bot.name} · per-bot contract purchase limit reached.`);
      }
      watchContractWithRetry(bought.contract_id, bot.id).catch((error) => {
        logActivity('Position update unavailable', `Contract #${bought.contract_id}: ${error.message}. Check it in Deriv.`, 'error');
      });
      return true;
    } finally {
      if (localSlotReserved) state.pendingPurchases = Math.max(0, state.pendingPurchases - 1);
      bot.pendingOrders = Math.max(0, bot.pendingOrders - 1);
      renderBots();
    }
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
    if (record && subId) record.subscriptionId = subId;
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
    if (subscriptionId && !record.subscriptionId) record.subscriptionId = subscriptionId;
    const profit = Number(contract.profit);
    if (Number.isFinite(profit)) record.profit = profit;
    if (contract.status) record.status = contract.status;
    if (contract.contract_type) record.contractType = contract.contract_type;
    if (contract.barrier !== undefined && contract.barrier !== null && contract.barrier !== '') record.barrier = String(contract.barrier);
    if (contract.barrier2 !== undefined && contract.barrier2 !== null && contract.barrier2 !== '') record.barrierTwo = String(contract.barrier2);
    const entryPrice = Number(contract.entry_tick);
    if (contract.entry_tick !== undefined && contract.entry_tick !== null &&
        contract.entry_tick !== '' && Number.isFinite(entryPrice)) record.entryPrice = entryPrice;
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
    if (record.trackPnl && Number.isFinite(profit)) state.sessionPnl = roundCurrency(state.sessionPnl + profit);
    state.openPositions = Math.max(0, state.openPositions - 1);
    const bot = state.bots.find((item) => item.id === record.botId);
    if (bot) {
      bot.openPositions = Math.max(0, bot.openPositions - 1);
      if (record.leg) bot.legsOpen[record.leg] = Math.max(0, bot.legsOpen[record.leg] - 1);
    }
    state.contracts.delete(id);
    updateSummary();
    renderBots();
    renderOpenContracts();
    renderPriceChart();
    logActivity('Contract settled', `#${id} · P&L ${record.trackPnl && Number.isFinite(profit) ? formatMoney(profit, state.currency) : 'not included in this session'}`, record.trackPnl && profit < 0 ? 'error' : 'trade');

    if (isLossLimitReached(state.sessionPnl, state.lossLimit)) {
      state.riskLocked = true;
      state.riskLockReason = 'loss_limit';
      stopAllBots(`Realized session loss reached ${formatMoney(state.sessionPnl, state.currency)}.`);
      setConnectionState(getAccountType(state.account), 'Connected · loss limit reached');
      showToast('Session loss limit reached. All bots have stopped opening trades.', 'error');
      updateManualButtons();
    } else if (bot && bot.status === 'running') {
      if (bot.tradeMode === 'hedge') maintainHedgeLeg(bot, record.leg);
      else replenishSingleContract(bot);
    }
  }

  async function replenishSingleContract(bot) {
    if (bot.status !== 'running') return;
    const runId = bot.runId;
    if (bot.trades >= bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached.');
      return;
    }
    try {
      await executeTrade(bot, bot.contractType, bot.stake, null, false, runId);
    } catch (error) {
      stopBot(bot, 'A replacement contract could not be purchased.');
      logActivity('Repeat stopped', `${bot.name}: ${error.message}`, 'error');
      showToast(`${bot.name}: ${error.message}`, 'error');
    }
  }

  async function maintainHedgeLeg(bot, leg) {
    if (bot.status !== 'running' || bot.pairOpening || !leg || bot.legsOpen[leg] > 0 || bot.pendingLegs[leg]) return;
    const runId = bot.runId;
    if (bot.trades >= bot.maxTrades) {
      stopBot(bot, 'Per-bot contract purchase limit reached; remaining open legs will settle normally.');
      return;
    }
    if (state.openPositions + state.pendingPurchases >= state.maxPositions) {
      stopBot(bot, 'Global position limit prevented restoring both hedge legs.');
      logActivity('Hedge replenishment stopped', `${bot.name} · no free position slot for ${leg}.`, 'error');
      return;
    }
    bot.pendingLegs[leg] = true;
    try {
      await executeTrade(bot, leg, bot.stake / 2, leg, false, runId);
    } catch (error) {
      stopBot(bot, `${leg} hedge leg could not be replenished.`);
      logActivity('Hedge replenishment failed', `${bot.name}: ${error.message}`, 'error');
      showToast(`${bot.name}: ${error.message}`, 'error');
    } finally {
      delete bot.pendingLegs[leg];
      renderBots();
    }
  }

  function handleDisconnect(reason) {
    const openAtDisconnect = state.openPositions;
    stopPingTimer();
    closePublicSocket();
    state.connected = false;
    state.connecting = false;
    state.sessionReady = false;
    state.sessionIssue = '';
    state.socket = null;
    state.manualBusy = false;
    state.quotePreview = null;
    state.riskLocked = false;
    state.riskLockReason = '';
    state.chartRequestSequence += 1;
    state.chartSubscriptionId = '';
    state.chartSymbol = '';
    state.chartTicks = [];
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
      bot.pendingOrders = 0;
      bot.openPositions = 0;
      bot.pendingLegs = {};
      bot.legsOpen = { HIGHER: 0, LOWER: 0 };
      bot.pairOpening = false;
      bot.starting = false;
    }
    if (state.manualDisconnect) state.lastAccount = null;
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

  function updateLossLimit() {
    const value = Number(els.lossLimit.value);
    if (!Number.isFinite(value) || value <= 0) {
      els.lossLimit.value = String(state.lossLimit);
      showToast('The session loss limit must stay greater than zero.', 'error');
      return;
    }
    state.lossLimit = value;
    if (state.connected && isLossLimitReached(state.sessionPnl, value)) {
      state.riskLocked = true;
      state.riskLockReason = 'loss_limit';
      stopAllBots(`The configured loss limit is already reached at ${formatMoney(state.sessionPnl, state.currency)}.`);
      setConnectionState(getAccountType(state.account), 'Connected · loss limit reached');
      showToast('The updated session loss limit has already been reached. All bots were stopped.', 'error');
      updateManualButtons();
    }
  }

  function setPositionLimit(next) {
    state.maxPositions = Math.max(1, Math.min(10, next));
    updateSummary();
    renderOpenContracts();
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
  els.connect.addEventListener('click', connectAccount);
  els.botForm.addEventListener('submit', addBot);
  els.market.addEventListener('change', () => {
    loadMarketContracts(true);
    updatePriceChartSubscription();
  });
  els.tradeMode.addEventListener('change', () => updateTradeTypeFields(true));
  els.contractType.addEventListener('change', () => updateTradeTypeFields(true));
  els.hedgeExpiry.addEventListener('change', () => updateTradeTypeFields(true));
  els.duration.addEventListener('input', scheduleQuoteUpdate);
  els.durationUnit.addEventListener('change', () => {
    updateDurationConstraints(selectedContractMetadata());
    scheduleQuoteUpdate();
  });
  els.stake.addEventListener('input', () => {
    els.stake.dataset.userEdited = 'true';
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
  $('#position-minus').addEventListener('click', () => setPositionLimit(state.maxPositions - 1));
  $('#position-plus').addEventListener('click', () => setPositionLimit(state.maxPositions + 1));
  $('#clear-activity-button').addEventListener('click', () => {
    els.activity.replaceChildren();
    const empty = document.createElement('li');
    empty.className = 'activity-empty';
    empty.textContent = 'Activity will appear here when you connect and run a bot.';
    els.activity.append(empty);
  });
  window.addEventListener('pageshow', () => {
    if (els.oauthLogin) {
      els.oauthLogin.classList.remove('loading', 'disabled');
      els.oauthLogin.removeAttribute('aria-disabled');
      els.oauthLogin.style.pointerEvents = '';
    }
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

  updateSummary();
  renderOpenContracts();
  (async () => {
    try {
      await initializeOAuth();
      if (state.authMode !== 'oauth') await restorePatSession();
    } catch (error) {
      showToast(error.message || 'Could not restore the saved tab session.', 'error');
      logActivity('Tab session restore failed', error.message || 'Could not restore the saved tab session.', 'error');
    }
  })();
})();
