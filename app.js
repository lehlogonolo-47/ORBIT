(() => {
  'use strict';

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
    HIGHER: 'Higher',
    LOWER: 'Lower',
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
    RANGE: 'Range',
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
    'manual-trades': 'Manual Trades',
    history: 'Trades History'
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
  const PRESET_STORAGE_KEY = 'orbit_bot_presets_v1';
  const LAST_ACCOUNT_STORAGE_KEY = 'orbit_last_account_v1';
  const RISK_CONTROLS_STORAGE_KEY = 'orbit_risk_controls_v1';
  const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 25000];
  const Strategy = window.OrbitStrategy;
  const LogSaver = window.OrbitLogSaver || null;
  let riskSaveBtnTimer = null;
  let riskControlsSavedAt = 0;
  let sessionRestorePromise = null;

  const state = {
    authMode: '',
    oauthCallbackAttempted: false,
    oauthInitInFlight: false,
    sessionRestoreInFlight: false,
    lastWakeCheckAt: 0,
    sessionExpiresAt: 0,
    sessionExpiryWarned: false,
    accounts: [],
    account: null,
    lastAccount: null,
    connectedAccountId: '',
    socket: null,
    publicSocket: null,
    publicPending: new Map(),
    publicPingTimer: null,
    pingTimer: null,
    pingWorker: null,
    pingFailureCount: 0,
    lastSocketActivityAt: 0,
    reconnectTimer: null,
    reconnectAttempts: 0,
    reconnectInGrace: false,
    pausedBotsForReconnect: [],
    reconnectContractMeta: new Map(),
    rateLimitUntil: 0,
    consecutiveRateLimits: 0,
    scanCache: new Map(),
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
    minStakeLimit: 0,
    maxStakeLimit: 0,
    connected: false,
    connecting: false,
    reconnecting: false,
    sessionReady: false,
    sessionIssue: '',
    liveConfirmed: false,
    riskLocked: false,
    riskLockReason: '',
    manualDisconnect: false,
    scanRequestSequence: 0,
    botTickStreams: new Map(),
    recentSettledContracts: [],
    closedTradeHistory: new Map(),
    historySynced: false,
    historyLoading: false,
    historyFilters: { tab: 'all', source: 'all', result: 'all', period: 'all' },
    liveMonitorBotId: null,
    detailTradeId: null,
    blmFullscreen: false,
    blmCollapsed: false,
    blmSavingLog: false,
    blmChartTab: 'price',
    blmFeedSymbol: '',
    blmFeedSubId: '',
    blmFeedSocket: null,
    blmFeedSeq: 0,
    blmLastPrice: null,
    blmPipSize: 2,
    activePage: 'overview',
    presets: [],
    editingBotId: null,
    botLibraryCategory: 'all',
    dt: {
      symbol: '1HZ100V',
      symbols: [],
      contracts: [],
      tradeType: 'higher_lower',
      activeSide: 'A',
      durationUnit: 't',
      duration: 10,
      barrier: '',
      digit: 5,
      stake: 2,
      allowEquals: false,
      chartType: 'area',
      interval: '1t',
      granularity: 0,
      indicators: { sma: false, ema: false, bb: false, rsi: false },
      theme: 'dark',
      subscribedSymbol: '',
      subscriptionId: '',
      subscriptionSocket: null,
      feedSeq: 0,
      contractsSeq: 0,
      quoteSeq: 0,
      quoteTimer: null,
      quote: null,
      quoteTimestamp: 0,
      auto: {
        running: false,
        completedRuns: 0,
        totalRuns: 0,
        initialPnl: 0,
        status: 'Ready'
      },
      lastPrice: null,
      prevPrice: null,
      pipSize: 2,
      ticks: [],
      busy: false,
      initialized: false,
      focusedContractId: null
    }
  };

  const $ = (selector) => document.querySelector(selector);
  const els = {
    oauthConnectBlock: $('#oauth-connect-block'),
    oauthLogin: $('#oauth-login-button'),
    oauthHint: $('#oauth-hint'),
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
    botLibrary: $('#bot-library'),
    botLibraryFilters: $('#bot-library-filters'),
    botLibraryGrid: $('#bot-library-grid'),
    botBuilder: $('#bot-builder'),
    botEditBanner: $('#bot-edit-banner'),
    botEditLabel: $('#bot-edit-label'),
    cancelBotEditButton: $('#cancel-bot-edit-button'),
    createBotButton: $('#create-bot-button'),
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
    botMinStakeInput: $('#bot-min-stake-input'),
    botMaxStakeInput: $('#bot-max-stake-input'),
    manualTradesSection: $('#manual-trades-section'),
    dtraderWorkspace: $('#dtrader-workspace'),
    dtMarketTrigger: $('#dt-market-trigger'),
    dtMarketBadge: $('#dt-market-badge'),
    dtMarketName: $('#dt-market-name'),
    dtMarketPrice: $('#dt-market-price'),
    dtMarketChange: $('#dt-market-change'),
    dtTradeTypeSelect: $('#dt-trade-type-select'),
    dtMarketPopover: $('#dt-market-popover'),
    dtMarketSearch: $('#dt-market-search'),
    dtMarketList: $('#dt-market-list'),
    dtBalanceMode: $('#dt-balance-mode'),
    dtAccountBalance: $('#dt-account-balance'),
    dtChartCanvas: $('#dt-chart-canvas'),
    dtCrosshairHud: $('#dt-crosshair-hud'),
    dtChartTypeBtn: $('#dt-chart-type-btn'),
    dtIntervalTag: $('#dt-interval-tag'),
    dtChartTypeMenu: $('#dt-chart-type-menu'),
    dtIndicatorsBtn: $('#dt-indicators-btn'),
    dtIndicatorsMenu: $('#dt-indicators-menu'),
    dtIndSma: $('#dt-ind-sma'),
    dtIndEma: $('#dt-ind-ema'),
    dtIndBb: $('#dt-ind-bb'),
    dtIndRsi: $('#dt-ind-rsi'),
    dtThemeToggle: $('#dt-theme-toggle'),
    dtZoomOut: $('#dt-zoom-out'),
    dtZoomReset: $('#dt-zoom-reset'),
    dtZoomIn: $('#dt-zoom-in'),
    dtChartOverlay: $('#dt-chart-overlay'),
    dtContractCard: $('#dt-contract-card'),
    dtCcStatus: $('#dt-cc-status'),
    dtCcTitle: $('#dt-cc-title'),
    dtCcProgressText: $('#dt-cc-progress-text'),
    dtCcDismiss: $('#dt-cc-dismiss'),
    dtCcProgress: $('#dt-cc-progress'),
    dtCcStake: $('#dt-cc-stake'),
    dtCcPayout: $('#dt-cc-payout'),
    dtCcEntry: $('#dt-cc-entry'),
    dtCcBarrier: $('#dt-cc-barrier'),
    dtCcPnlLabel: $('#dt-cc-pnl-label'),
    dtCcPnl: $('#dt-cc-pnl'),
    dtCcSellBtn: $('#dt-cc-sell-btn'),
    dtOrderTicket: $('#dt-order-ticket'),
    dtSideToggle: $('#dt-side-toggle'),
    dtSideA: $('#dt-side-a'),
    dtSideB: $('#dt-side-b'),
    dtDurationUnit: $('#dt-duration-unit'),
    dtDurationInput: $('#dt-duration-input'),
    dtDurMinus: $('#dt-dur-minus'),
    dtDurPlus: $('#dt-dur-plus'),
    dtBarrierCard: $('#dt-barrier-card'),
    dtBarrierLabel: $('#dt-barrier-label'),
    dtBarrierInput: $('#dt-barrier-input'),
    dtDigitCard: $('#dt-digit-card'),
    dtDigitGrid: $('#dt-digit-grid'),
    dtCurrencyCode: $('#dt-currency-code'),
    dtStakeInput: $('#dt-stake-input'),
    dtStakeMinus: $('#dt-stake-minus'),
    dtStakePlus: $('#dt-stake-plus'),
    dtEqualsRow: $('#dt-equals-row'),
    dtAllowEquals: $('#dt-allow-equals'),
    dtBuyButton: $('#dt-buy-button'),
    dtHedgeButton: $('#dt-hedge-button'),
    dtAutoButton: $('#dt-auto-button'),
    dtAutoMode: $('#dt-auto-mode'),
    dtAutoRuns: $('#dt-auto-runs'),
    dtAutoTakeProfit: $('#dt-auto-take-profit'),
    dtAutoStopLoss: $('#dt-auto-stop-loss'),
    dtAutoStatus: $('#dt-auto-status'),
    dtBuyTitle: $('#dt-buy-title'),
    dtBuyPayout: $('#dt-buy-payout'),
    dtQuoteStatus: $('#dt-quote-status'),
    dtFeedDot: $('#dt-feed-dot'),
    dtGmtDate: $('#dt-gmt-date'),
    dtGmtClock: $('#dt-gmt-clock'),
    dtPositionsStrip: $('#dt-positions-strip'),
    dtPositionsCount: $('#dt-positions-count'),
    dtSessionPnl: $('#dt-session-pnl'),
    dtPositionsList: $('#dt-positions-list'),
    openContractList: $('#open-contract-list'),
    openContractCount: $('#open-contract-count'),
    tradeLimit: $('#trade-limit-input'),
    currencyPrefix: $('#currency-prefix'),
    lossLimit: $('#loss-limit-input'),
    takeProfitInput: $('#take-profit-input'),
    trailingStopInput: $('#trailing-stop-input'),
    maxConsecLossesInput: $('#max-consec-losses-input'),
    minStakeLimitInput: $('#min-stake-limit-input'),
    maxStakeLimitInput: $('#max-stake-limit-input'),
    riskCurrencyPrefix: $('#risk-currency-prefix'),
    positionMinus: $('#position-minus'),
    positionPlus: $('#position-plus'),
    positionLimit: $('#position-limit-value'),
    maxPositionsInput: $('#max-positions-input'),
    saveRiskControlsBtn: $('#save-risk-controls-button'),
    riskSaveStatus: $('#risk-save-status'),
    activity: $('#activity-list'),
    toastRegion: $('#toast-region'),
    historySection: $('#history-section'),
    histRefreshButton: $('#hist-refresh-button'),
    histExportCsv: $('#hist-export-csv'),
    histBalance: $('#hist-balance'),
    histFloatingPnl: $('#hist-floating-pnl'),
    histRealizedPnl: $('#hist-realized-pnl'),
    histWinRate: $('#hist-win-rate'),
    histWlSub: $('#hist-wl-sub'),
    histProfitFactor: $('#hist-profit-factor'),
    histVolumeSub: $('#hist-volume-sub'),
    histSubtabs: $('#hist-subtabs'),
    histTabAll: $('#hist-tab-all'),
    histAllCount: $('#hist-all-count'),
    histTabLive: $('#hist-tab-live'),
    histLiveCount: $('#hist-live-count'),
    histTabClosed: $('#hist-tab-closed'),
    histClosedCount: $('#hist-closed-count'),
    histSourceFilter: $('#hist-source-filter'),
    histResultFilter: $('#hist-result-filter'),
    histPeriodFilter: $('#hist-period-filter'),
    histTable: $('#hist-table'),
    histTableBody: $('#hist-table-body'),
    histTableFoot: $('#hist-table-foot'),
    histFootSummary: $('#hist-foot-summary'),
    histFootStake: $('#hist-foot-stake'),
    histFootPayout: $('#hist-foot-payout'),
    histFootGross: $('#hist-foot-gross'),
    histFootNet: $('#hist-foot-net'),
    histEmpty: $('#hist-empty'),
    botLiveModal: $('#bot-live-modal'),
    blmStatusPill: $('#blm-status-pill'),
    blmTitle: $('#blm-title'),
    blmSubtitle: $('#blm-subtitle'),
    blmCollapseBtn: $('#blm-collapse-btn'),
    blmFullscreenBtn: $('#blm-fullscreen-btn'),
    blmToggleBtn: $('#blm-toggle-btn'),
    blmCloseBtn: $('#blm-close-btn'),
    blmLiveBanner: $('#blm-live-banner'),
    blmLiveDot: $('#blm-live-dot'),
    blmLiveStatus: $('#blm-live-status'),
    blmStopDetail: $('#blm-stop-detail'),
    blmUnlockBtn: $('#blm-unlock-btn'),
    blmNetPnl: $('#blm-net-pnl'),
    blmFloatingPnl: $('#blm-floating-pnl'),
    blmTradesText: $('#blm-trades-text'),
    blmTradesProgress: $('#blm-trades-progress'),
    blmWinRate: $('#blm-win-rate'),
    blmStakeInfo: $('#blm-stake-info'),
    blmLogBar: $('#blm-log-bar'),
    blmFolderLabel: $('#blm-folder-label'),
    blmLogFormat: $('#blm-log-format'),
    blmFolderBtn: $('#blm-folder-btn'),
    blmSaveLogBtn: $('#blm-save-log-btn'),
    blmPeakInfo: $('#blm-peak-info'),
    blmChartTabs: $('#blm-chart-tabs'),
    blmTabPrice: $('#blm-tab-price'),
    blmTabEquity: $('#blm-tab-equity'),
    blmLivePrice: $('#blm-live-price'),
    blmPriceStage: $('#blm-price-stage'),
    blmPriceCanvas: $('#blm-price-canvas'),
    blmZoomOut: $('#blm-zoom-out'),
    blmZoomReset: $('#blm-zoom-reset'),
    blmZoomIn: $('#blm-zoom-in'),
    blmPriceOverlay: $('#blm-price-overlay'),
    blmEquityStage: $('#blm-equity-stage'),
    blmEquityCanvas: $('#blm-equity-canvas'),
    blmOpenCount: $('#blm-open-count'),
    blmOpenList: $('#blm-open-list'),
    blmClosedCount: $('#blm-closed-count'),
    blmClosedBody: $('#blm-closed-body'),
    blmClosedEmpty: $('#blm-closed-empty'),
    blmCollapsedBar: $('#blm-collapsed-bar'),
    blmMiniStatusPill: $('#blm-mini-status-pill'),
    blmMiniTitle: $('#blm-mini-title'),
    blmMiniPnl: $('#blm-mini-pnl'),
    blmMiniTrades: $('#blm-mini-trades'),
    blmExpandBtn: $('#blm-expand-btn'),
    blmMiniToggleBtn: $('#blm-mini-toggle-btn'),
    blmMiniCloseBtn: $('#blm-mini-close-btn'),
    tradeDetailModal: $('#trade-detail-modal'),
    tdmStatusPill: $('#tdm-status-pill'),
    tdmTitle: $('#tdm-title'),
    tdmSubtitle: $('#tdm-subtitle'),
    tdmCloseBtn: $('#tdm-close-btn'),
    tdmProfitStrip: $('#tdm-profit-strip'),
    tdmProfit: $('#tdm-profit'),
    tdmRoiText: $('#tdm-roi-text'),
    tdmSourceBadge: $('#tdm-source-badge'),
    tdmId: $('#tdm-id'),
    tdmDuration: $('#tdm-duration'),
    tdmStake: $('#tdm-stake'),
    tdmPayout: $('#tdm-payout'),
    tdmEntry: $('#tdm-entry'),
    tdmBarrier: $('#tdm-barrier'),
    tdmExit: $('#tdm-exit'),
    tdmTimes: $('#tdm-times'),
    tdmTicksBox: $('#tdm-ticks-box'),
    tdmTicksMeta: $('#tdm-ticks-meta'),
    tdmTickCanvas: $('#tdm-tick-canvas'),
    tdmTickList: $('#tdm-tick-list'),
    tdmLongcode: $('#tdm-longcode')
  };

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
  let activeModalClose = null;
  let publicSocketPromise = null;
  let connectPromptOpen = false;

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

  function getSessionRiskLockDetail() {
    const curr = state.currency || 'USD';
    if (state.riskLockReason === 'loss_limit') {
      return `Session loss limit reached (${formatMoney(state.sessionPnl, curr)} / -${formatMoney(Math.abs(state.lossLimit), curr)}). Raise your Loss Limit in Risk Controls or unlock to resume.`;
    }
    if (state.riskLockReason === 'take_profit') {
      return `Session take-profit target hit (${formatMoney(state.sessionPnl, curr, true)}). Profits locked!`;
    }
    if (state.riskLockReason === 'trailing_stop') {
      return `Trailing profit lock triggered from peak ${formatMoney(state.peakSessionPnl, curr, true)}.`;
    }
    if (state.riskLockReason === 'consecutive_losses') {
      return `Reached max consecutive losses (${state.consecutiveLosses} in a row).`;
    }
    return 'Paused for safety after an unconfirmed order timeout. Verify open positions and click Acknowledge & unlock.';
  }

  function renderRiskLockBanner() {
    if (!els.riskLockBanner) return;
    els.riskLockBanner.hidden = !state.riskLocked;
    if (!state.riskLocked) return;
    if (state.riskLockReason === 'loss_limit') {
      els.riskLockMessage.textContent = getSessionRiskLockDetail();
    } else if (state.riskLockReason === 'take_profit') {
      els.riskLockMessage.textContent = `Take-profit target reached (${formatMoney(state.sessionPnl, state.currency, true)}). Raise or clear Take profit before unlocking.`;
    } else if (state.riskLockReason === 'trailing_stop') {
      els.riskLockMessage.textContent = `Trailing profit lock triggered from peak ${formatMoney(state.peakSessionPnl, state.currency, true)}. Acknowledge to reset trailing baseline and unlock.`;
    } else if (state.riskLockReason === 'consecutive_losses') {
      els.riskLockMessage.textContent = `Max consecutive losses reached (${state.consecutiveLosses}/${state.maxConsecutiveLosses}). Acknowledge to reset streak counter and unlock.`;
    } else {
      els.riskLockMessage.textContent = getSessionRiskLockDetail();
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
    updateDTraderActionButtons();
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
    els.disconnect.hidden = !state.connected && !state.connecting && !state.reconnectInGrace;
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

  function loadSavedLastAccount() {
    try {
      const raw = localStorage.getItem(LAST_ACCOUNT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const accountId = typeof parsed.accountId === 'string' ? parsed.accountId.trim() : '';
      if (!accountId) return null;
      return {
        accountId,
        type: parsed.type === 'demo' || parsed.type === 'real' ? parsed.type : '',
        savedAt: Number(parsed.savedAt) || 0
      };
    } catch {
      return null;
    }
  }

  function saveLastConnectedAccount(account) {
    if (!account || typeof account !== 'object') return;
    const accountId = getAccountId(account);
    if (!accountId) return;
    try {
      localStorage.setItem(LAST_ACCOUNT_STORAGE_KEY, JSON.stringify({
        accountId,
        type: getAccountType(account),
        savedAt: Date.now()
      }));
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
  }

  function clearSavedLastAccount() {
    try {
      localStorage.removeItem(LAST_ACCOUNT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function getAccountsFromResponse(payload) {
    const data = payload && payload.data;
    const accounts = (data && (data.accounts || data)) || (payload && payload.accounts);
    if (Array.isArray(accounts)) return accounts;
    if (accounts && typeof accounts === 'object') return Object.values(accounts);
    return [];
  }

  async function apiRequest(path) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      if (state.authMode !== 'oauth') {
        throw new Error('Please connect via official Deriv OAuth first.');
      }
      let requestUrl;
      let requestOptions;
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
      const response = await fetch(requestUrl, { ...requestOptions, signal: controller.signal });
      const payload = await readJsonResponse(response, 'Orbit’s server API returned a response that was not valid JSON');
      if (!response.ok) {
        const rawErr = payload && payload.error;
        const detail = (typeof rawErr === 'string' ? rawErr : rawErr?.message) ||
          (payload && payload.errors && payload.errors[0] && payload.errors[0].message);
        const err = new Error(detail || `Orbit’s server API request failed (${response.status}).`);
        err.status = response.status;
        throw err;
      }
      return payload;
    } finally {
      window.clearTimeout(timeout);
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

  function resetOAuthLoginButton() {
    if (!els.oauthLogin) return;
    els.oauthLogin.classList.remove('loading', 'disabled');
    els.oauthLogin.removeAttribute('aria-disabled');
    els.oauthLogin.innerHTML = 'Connect on auth.deriv.com <span aria-hidden="true">→</span>';
  }

  function cancelReconnectTimer() {
    if (state.reconnectTimer) {
      window.clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
  }

  function resetExpiredOAuthSession() {
    clearSavedLastAccount();
    state.authMode = '';
    state.sessionExpiresAt = 0;
    state.sessionExpiryWarned = false;
    cancelReconnectTimer();
    state.reconnectInGrace = false;
    state.reconnectAttempts = 0;
    state.pausedBotsForReconnect = [];
    state.reconnectContractMeta.clear();
    state.accounts = [];
    state.lastAccount = null;
    els.accountSelect.replaceChildren();
    els.accountPick.hidden = true;
    els.connectionForm.hidden = false;
    if (els.oauthLogout) els.oauthLogout.hidden = true;
    resetOAuthLoginButton();
  }

  async function syncOAuthSessionMeta() {
    try {
      const response = await fetch('/api/oauth/session', { credentials: 'same-origin' });
      if (!response.ok) return;
      const payload = await readJsonResponse(response, 'The OAuth service returned an unexpected response.');
      if (payload && payload.authenticated && Number.isFinite(Number(payload.expiresAt))) {
        state.sessionExpiresAt = Number(payload.expiresAt);
        state.sessionExpiryWarned = false;
      }
    } catch {
      // Ignore transient session metadata errors
    }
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
      const payload = await apiRequest('/trading/v1/options/accounts');
      const accounts = getAccountsFromResponse(payload)
        .filter((account) => getAccountId(account))
        .sort((a, b) => getAccountType(a) === getAccountType(b) ? 0 : getAccountType(a) === 'demo' ? -1 : 1);
      if (!accounts.length) {
        throw new Error('No Options accounts were returned. Confirm that your Deriv authorization includes trade access.');
      }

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
    state.oauthInitInFlight = true;
    try {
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
          if (els.oauthHint) els.oauthHint.textContent = `Deriv OAuth is waiting on Vercel setting: ${diagDetail}.`;
          if (els.oauthLogin) els.oauthLogin.hidden = true;
          showToast('Deriv OAuth sign-in is not configured on this server.', 'error');
        } else {
          showToast('Deriv OAuth sign-in could not be started. Please try again.', 'error');
        }
        return;
      }

      if (errorParam) {
        state.oauthCallbackAttempted = true;
        stripQuery();
        const message = errorDescription
          ? `Deriv authorization failed: ${errorDescription}`
          : 'Deriv authorization was cancelled or denied.';
        showToast(message, 'error');
        logActivity('Authorization cancelled', message, 'error');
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
            throw new Error((payload && payload.error) || 'Could not complete Deriv OAuth authorization.');
          }
          const accounts = await loadOAuthAccounts();
          syncOAuthSessionMeta().catch(() => {});
          const saved = loadSavedLastAccount();
          const matchedSaved = saved && accounts.find((account) => getAccountId(account) === saved.accountId);
          if (matchedSaved) {
            els.accountSelect.value = saved.accountId;
            state.lastAccount = matchedSaved;
            showToast('Authorized via Deriv OAuth. Reconnecting your account…', 'success');
            logActivity('Authorized', 'Deriv OAuth authorization completed.');
            await autoReconnectSavedAccount(accounts);
          } else {
            showToast('Authorized via Deriv OAuth. Choose an account to connect.', 'success');
            logActivity('Authorized', 'Deriv OAuth authorization completed.');
          }
        } catch (error) {
          const message = error.message || 'Could not complete Deriv OAuth authorization.';
          showToast(message, 'error');
          logActivity('Authorization failed', message, 'error');
        }
        return;
      }

      if (returnedState) {
        state.oauthCallbackAttempted = true;
        stripQuery();
        showToast('Deriv OAuth did not return an authorization code. Please try again.', 'error');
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
          if (els.oauthHint) els.oauthHint.textContent = `Deriv OAuth is waiting on Vercel setting: ${detail}.`;
          if (els.oauthLogin) els.oauthLogin.hidden = true;
          return;
        }
        if (!configResponse.ok || !config || !config.enabled) {
          if (els.oauthHint) els.oauthHint.textContent = 'Deriv OAuth requires the hosted Vercel deployment.';
          if (els.oauthLogin) els.oauthLogin.hidden = true;
          return;
        }
        if (els.oauthLogin) {
          els.oauthLogin.hidden = false;
          els.oauthLogin.href = config.startUrl || '/api/oauth/start';
          resetOAuthLoginButton();
        }
        if (els.oauthHint) {
          els.oauthHint.textContent = 'You will be redirected to Deriv’s official OAuth server (auth.deriv.com) to grant trade scope. You can revoke access anytime.';
        }
      } catch {
        if (els.oauthHint) els.oauthHint.textContent = 'Deriv OAuth requires the hosted Vercel deployment.';
        if (els.oauthLogin) els.oauthLogin.hidden = true;
        return;
      }

      state.sessionRestoreInFlight = true;
      try {
        const restored = await restoreOAuthSessionWithRetry(3);
        if (restored.authenticated && restored.accounts && restored.accounts.length) {
          await autoReconnectSavedAccount(restored.accounts);
        }
      } finally {
        state.sessionRestoreInFlight = false;
      }
    } finally {
      state.oauthInitInFlight = false;
    }
  }

  async function restoreOAuthSessionWithRetry(maxAttempts = 3) {
    if (sessionRestorePromise) return sessionRestorePromise;
    const retryDelaysMs = [800, 1600];
    sessionRestorePromise = (async () => {
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const sessionResponse = await fetch('/api/oauth/session', { credentials: 'same-origin' });
          if (sessionResponse.status >= 500) {
            throw new Error(`OAuth session check failed (${sessionResponse.status}).`);
          }
          if (!sessionResponse.ok) {
            return { authenticated: false };
          }
          const payload = await readJsonResponse(sessionResponse, 'The OAuth service returned an unexpected response.');
          if (!payload || !payload.authenticated) {
            return { authenticated: false };
          }
          state.sessionExpiresAt = Number(payload.expiresAt) || 0;
          state.sessionExpiryWarned = false;
          const accounts = await loadOAuthAccounts();
          return { authenticated: true, accounts };
        } catch (error) {
          if (error && error.status === 401) {
            resetExpiredOAuthSession();
            return { authenticated: false };
          }
          if (error && error.status && error.status < 500) {
            return { authenticated: false };
          }
          if (attempt >= maxAttempts - 1) {
            return { authenticated: false };
          }
          const delayMs = retryDelaysMs[attempt] || retryDelaysMs[retryDelaysMs.length - 1];
          await new Promise((resolve) => window.setTimeout(resolve, delayMs));
        }
      }
      return { authenticated: false };
    })();
    try {
      return await sessionRestorePromise;
    } finally {
      sessionRestorePromise = null;
    }
  }

  async function autoReconnectSavedAccount(accounts) {
    const saved = loadSavedLastAccount();
    if (!saved || !saved.accountId || !Array.isArray(accounts) || !accounts.length) {
      return false;
    }
    const matchedAccount = accounts.find((account) => getAccountId(account) === saved.accountId);
    if (!matchedAccount) return false;
    els.accountSelect.value = saved.accountId;
    state.lastAccount = matchedAccount;
    await connectAccount({ skipRealConfirm: true, autoResume: true });
    return true;
  }

  async function signOutOAuth() {
    try {
      const response = await fetch('/api/oauth/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
      const payload = await readJsonResponse(response, 'The OAuth service returned an unexpected response.');
      if (!response.ok) throw new Error((payload && payload.error) || 'Could not sign out.');
      clearSavedLastAccount();
      state.authMode = '';
      state.sessionExpiresAt = 0;
      state.sessionExpiryWarned = false;
      cancelReconnectTimer();
      state.reconnectInGrace = false;
      state.reconnectAttempts = 0;
      state.pausedBotsForReconnect = [];
      state.reconnectContractMeta.clear();
      state.accounts = [];
      state.lastAccount = null;
      els.accountSelect.replaceChildren();
      els.accountPick.hidden = true;
      els.connectionForm.hidden = false;
      if (els.oauthLogout) els.oauthLogout.hidden = true;
      setConnectionState('idle', 'Not connected');
      showToast('Signed out of Deriv OAuth session.', 'success');
      logActivity('Signed out', 'Deriv OAuth session ended.');
    } catch (error) {
      showToast(error.message || 'Could not sign out.', 'error');
    }
  }

  function selectedAccount() {
    return state.accounts.find((account) => getAccountId(account) === els.accountSelect.value) || null;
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
    if (state.pingWorker) {
      try {
        state.pingWorker.postMessage({ type: 'stop' });
        state.pingWorker.terminate();
      } catch {
        // Ignore worker cleanup errors
      }
      state.pingWorker = null;
    }
  }

  function startPingTimer(socket) {
    stopPingTimer();
    state.pingFailureCount = 0;
    state.lastSocketActivityAt = Date.now();

    const sendHeartbeat = () => {
      if (state.socket !== socket || socket.readyState !== WebSocket.OPEN) {
        stopPingTimer();
        return;
      }
      if (state.sessionExpiresAt > 0 && !state.sessionExpiryWarned) {
        const remainingMs = state.sessionExpiresAt - Date.now();
        if (remainingMs > 0 && remainingMs <= 10 * 60 * 1000) {
          state.sessionExpiryWarned = true;
          showToast('Your Deriv authorization expires in under 10 minutes. Finish active bots and sign in again soon.', '');
          logActivity('Session expiring soon', 'Deriv OAuth authorization expires in under 10 minutes. Finish active bots and sign in again soon.', 'error');
        }
      }
      if (state.lastSocketActivityAt > 0 && (Date.now() - state.lastSocketActivityAt) > 65000) {
        logActivity('Connection went silent', 'Connection went silent — reconnecting…', 'error');
        try { socket.close(4000, 'Heartbeat stale'); } catch {}
        return;
      }
      socketRequest({ ping: 1 }, 8000)
        .then(() => {
          if (state.socket === socket) {
            state.pingFailureCount = 0;
            state.lastSocketActivityAt = Date.now();
          }
        })
        .catch(() => {
          if (state.socket !== socket || socket.readyState !== WebSocket.OPEN) return;
          state.pingFailureCount += 1;
          if (state.pingFailureCount >= 2) {
            logActivity('Connection unresponsive', 'Heartbeat timed out — reconnecting automatically…', 'error');
            try { socket.close(4000, 'Heartbeat timeout'); } catch {}
          }
        });
    };

    const startFallbackInterval = () => {
      if (state.socket !== socket || socket.readyState !== WebSocket.OPEN) return;
      if (!state.pingTimer) {
        state.pingTimer = window.setInterval(sendHeartbeat, 20000);
      }
    };

    if (typeof Worker !== 'undefined') {
      try {
        const worker = new Worker('./heartbeat-worker.js');
        state.pingWorker = worker;
        worker.onmessage = (event) => {
          if (state.pingWorker !== worker) return;
          if (event.data && event.data.type === 'tick') sendHeartbeat();
        };
        worker.onerror = () => {
          if (state.pingWorker === worker) {
            try { worker.terminate(); } catch {}
            state.pingWorker = null;
          }
          startFallbackInterval();
        };
        worker.postMessage({ type: 'start', intervalMs: 20000 });
        return;
      } catch {
        state.pingWorker = null;
      }
    }
    startFallbackInterval();
  }

  function clearPending(error) {
    for (const pending of state.pending.values()) pending.reject(error);
    state.pending.clear();
  }

  function isRateLimitError(error) {
    return Boolean(error && (error.code === 'RateLimit' || /rate\s*limit/i.test(String(error.message || ''))));
  }

  function parseSocketMessage(event) {
    state.lastSocketActivityAt = Date.now();
    state.pingFailureCount = 0;
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      logActivity('Invalid response', 'Deriv sent a response that could not be read.', 'error');
      return;
    }

    if (message.error) {
      if (isRateLimitError(message.error)) {
        state.consecutiveRateLimits = (state.consecutiveRateLimits || 0) + 1;
        state.rateLimitUntil = Math.max(
          state.rateLimitUntil || 0,
          Date.now() + Math.min(25000, 6000 * state.consecutiveRateLimits)
        );
      }
    } else if (message.msg_type === 'proposal' || message.msg_type === 'buy') {
      state.consecutiveRateLimits = 0;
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
    if ((message.msg_type === 'tick' && message.tick) || (message.msg_type === 'ohlc' && message.ohlc)) {
      handleDTraderFeedMessage(message);
    }
    if (message.msg_type === 'tick' && message.tick) {
      handlePriceTick(message.tick);
      handleBotLiveChartTick(message.tick);
    }
  }

  function getSymbolTicks(symbol) {
    if (state.dt.symbol === symbol && state.dt.ticks.length) {
      return state.dt.ticks;
    }
    const stream = state.botTickStreams.get(symbol);
    return stream ? stream.ticks : [];
  }

  function getLatestChartTick(symbol) {
    const ticks = getSymbolTicks(symbol);
    return ticks.length ? ticks[ticks.length - 1] : null;
  }

  function toFiniteNum(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    if (val === null || val === undefined || val === '' || typeof val === 'boolean') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  function toBoolFlag(val) {
    return val === 1 || val === true || val === '1';
  }

  function isAllowEqualsType(contractType) {
    const ct = String(contractType || '').toUpperCase();
    return ct === 'CALLE' || ct === 'PUTE';
  }

  function getContractShade(contractType, entryPrice, barrierVal, highBarrierVal, lowBarrierVal) {
    const ct = String(contractType || '').toUpperCase();
    if (ct === 'CALL' || ct === 'CALLE' || ct === 'HIGHER') return 'ABOVE';
    if (ct === 'PUT' || ct === 'PUTE' || ct === 'LOWER') return 'BELOW';
    if (ct === 'ONETOUCH') {
      const b = toFiniteNum(barrierVal);
      const e = toFiniteNum(entryPrice);
      if (b !== null && e !== null) {
        if (b > e) return 'ABOVE';
        if (b < e) return 'BELOW';
      }
      return 'NONE';
    }
    if (ct === 'EXPIRYRANGE' || ct === 'EXPIRYRANGEE' || ct === 'RANGE') return 'BETWEEN';
    if (ct === 'EXPIRYMISS' || ct === 'EXPIRYMISSE' || ct === 'UPORDOWN') return 'OUTSIDE';
    if (/^DIGIT/.test(ct) || ct === 'NOTOUCH') return 'NONE';
    return 'NONE';
  }

  function formatCountdownClock(seconds) {
    const total = Math.max(0, Math.ceil(Number(seconds) || 0));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function normalizeContractStatus(record) {
    const raw = String((record && record.status) || 'open').toLowerCase();
    if (raw === 'won' || raw === 'lost' || raw === 'sold') return raw;
    if (record && record.settled) {
      const p = toFiniteNum(record.profit);
      if (p !== null) return p >= 0 ? 'won' : 'lost';
      return 'sold';
    }
    return 'open';
  }

  function getContractProgress(record, nowEpoch = Math.floor(Date.now() / 1000)) {
    const tickCount = toFiniteNum(record && record.tickCount);
    if (tickCount !== null && tickCount > 0) {
      const totalTicks = Math.max(1, Math.round(tickCount));
      const streamLen = Array.isArray(record.tickStream) ? record.tickStream.length : 0;
      const elapsed = record.settled
        ? totalTicks
        : Math.min(totalTicks, streamLen > 0 ? Math.max(0, streamLen - 1) : 0);
      return {
        pct: Math.max(0, Math.min(100, (elapsed / totalTicks) * 100)),
        text: `${elapsed} / ${totalTicks} ticks`
      };
    }
    const dateExpiry = toFiniteNum(record && (record.dateExpiry ?? record.expiry));
    if (dateExpiry !== null && dateExpiry > 0) {
      if (record && record.settled) {
        return { pct: 100, text: 'Settled' };
      }
      const dateStart = toFiniteNum(record && record.dateStart);
      const entryEpoch = toFiniteNum(record && record.entryEpoch);
      const startSec = (dateStart !== null && dateStart > 0)
        ? dateStart
        : ((entryEpoch !== null && entryEpoch > 0) ? entryEpoch : nowEpoch);
      const totalSec = Math.max(1, dateExpiry - startSec);
      const remainingSec = Math.max(0, Math.ceil(dateExpiry - nowEpoch));
      const pct = Math.max(0, Math.min(100, ((nowEpoch - startSec) / totalSec) * 100));
      return { pct, text: formatCountdownClock(remainingSec) };
    }
    return {
      pct: record && record.settled ? 100 : 0,
      text: record && record.settled ? 'Settled' : 'Open'
    };
  }

  function pruneRecentSettledContracts(now = Date.now()) {
    if (!state.recentSettledContracts.length) return false;
    const prevLen = state.recentSettledContracts.length;
    state.recentSettledContracts = state.recentSettledContracts.filter(
      (item) => item && Number.isFinite(item.expiresAt) && item.expiresAt > now
    );
    return state.recentSettledContracts.length !== prevLen;
  }

  function hasActiveDtContract(symbol = state.dt.symbol) {
    for (const [, record] of state.contracts) {
      if (!record.settled && record.symbol === symbol) return true;
    }
    return false;
  }

  function chartBarrierPrice(entryPrice, barrier) {
    const valueText = String(barrier ?? '').trim();
    const value = Number(valueText);
    if (!valueText || !Number.isFinite(value)) return null;
    if (/^[+-]/.test(valueText)) {
      return Number.isFinite(entryPrice) ? entryPrice + value : null;
    }
    return value;
  }

  function handlePriceTick(tick) {
    const symbol = tick.symbol || state.dt.symbol;
    const quote = Number(tick.quote);
    if (!symbol || !Number.isFinite(quote)) return;
    const tickItem = {
      quote,
      displayQuote: String(tick.quote),
      epoch: Number.isFinite(Number(tick.epoch)) ? Number(tick.epoch) : Date.now() / 1000
    };
    const pipSize = Number(tick.pip_size);

    const stream = state.botTickStreams.get(symbol);
    if (stream) {
      if (Number.isFinite(pipSize) && pipSize > 0) stream.pipSize = pipSize;
      stream.ticks.push(tickItem);
      if (stream.ticks.length > 100) stream.ticks.shift();
    } else if (symbol === state.dt.symbol && Number.isFinite(pipSize) && pipSize > 0) {
      state.botTickStreams.set(symbol, {
        ticks: [tickItem],
        subscriptionId: '',
        pipSize,
        subscribing: false
      });
    }

    onSymbolTickForBots(symbol, tickItem);
  }

  function formatDtPrice(value, pipSize = state.dt.pipSize) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    const decimals = Number.isInteger(pipSize) && pipSize >= 0 ? Math.min(8, pipSize) : 2;
    return num.toFixed(decimals);
  }

  function detectDtPipSize(samples, explicitPip = null) {
    const rawPip = Number(explicitPip);
    if (Number.isInteger(rawPip) && rawPip >= 0 && rawPip <= 8) return rawPip;
    if (Number.isFinite(rawPip) && rawPip > 0 && rawPip < 1) {
      return Math.min(8, Math.max(0, Math.round(-Math.log10(rawPip))));
    }
    let maxDecimals = 0;
    const list = Array.isArray(samples) ? samples : [];
    const start = Math.max(0, list.length - 60);
    for (let i = start; i < list.length; i += 1) {
      const s = String(list[i] ?? '');
      const dotIdx = s.indexOf('.');
      if (dotIdx !== -1 && s.indexOf('e') === -1 && s.indexOf('E') === -1) {
        const dec = s.length - dotIdx - 1;
        if (dec > maxDecimals) maxDecimals = dec;
      }
    }
    return maxDecimals > 0 ? Math.min(8, maxDecimals) : 1;
  }

  function normalizeSymbolItem(item) {
    return {
      symbol: item.underlying_symbol || item.symbol,
      name: item.underlying_symbol_name || item.display_name || item.underlying_symbol || item.symbol,
      market: item.market_display_name || item.market || 'Other markets',
      submarket: item.submarket_display_name || item.submarket || '',
      exchangeOpen: !(item.exchange_is_open === false || item.exchange_is_open === 0 || item.exchange_is_open === '0' || item.exchange_is_open === 'false' || item.exchange_is_open === 'closed'),
      suspended: item.is_trading_suspended === true || item.is_trading_suspended === 1 || item.is_trading_suspended === '1' || item.is_trading_suspended === 'true'
    };
  }

  function getDtMarketBadge(symbol, name = '') {
    const sym = String(symbol || '');
    const nm = String(name || '');
    if (/^stpRNG/i.test(sym) || /step/i.test(nm)) {
      const m = sym.match(/\d+/) || nm.match(/\d+/);
      return m ? m[0] : 'STP';
    }
    if (/^(R_|1HZ)/i.test(sym)) {
      const m = sym.match(/\d+(?!HZ)/);
      return m ? `V${m[0]}` : 'VOL';
    }
    if (/^(BOOM|CRASH)/i.test(sym)) {
      const prefix = sym.startsWith('BOOM') ? 'B' : 'C';
      const m = sym.match(/\d+/);
      return m ? `${prefix}${m[0]}` : prefix;
    }
    if (/^JD/i.test(sym)) return sym.slice(0, 4).toUpperCase();
    return sym.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'MKT';
  }

  function getDtMarketGroup(item) {
    const sym = String(item.symbol || '');
    const nm = String(item.name || '');
    const mkt = String(item.market || '');
    const sub = String(item.submarket || '');
    if (/^stpRNG/i.test(sym) || /step/i.test(nm) || /step/i.test(sub)) return 'Step Indices';
    if (/^(R_|1HZ)/i.test(sym) || /volatility/i.test(nm) || /random_index/i.test(sub)) return 'Volatility Indices';
    if (/^(BOOM|CRASH)/i.test(sym) || /crash|boom/i.test(nm) || /crash|boom/i.test(sub)) return 'Crash / Boom';
    if (/synthetic|derived|indices/i.test(mkt) || /jump|range|bear|bull|dex|drift|basket/i.test(nm + ' ' + sub)) {
      return 'Other Synthetic';
    }
    return 'Forex & Markets';
  }

  const dtraderChart = els.dtChartCanvas && window.OrbitDTraderChart
    ? new window.OrbitDTraderChart(els.dtChartCanvas, {
        theme: state.dt.theme,
        chartType: state.dt.chartType,
        granularity: state.dt.granularity,
        pipSize: state.dt.pipSize,
        indicators: state.dt.indicators,
        onCrosshair: renderDtCrosshairHud,
        onBarrierDrag: (newAbsPrice) => {
          if (!Number.isFinite(newAbsPrice) || !Number.isFinite(state.dt.lastPrice)) return;
          if (state.dt.tradeType !== 'higher_lower' && state.dt.tradeType !== 'touch_no_touch') return;
          const pip = Number.isInteger(state.dt.pipSize) ? state.dt.pipSize : 2;
          const offset = newAbsPrice - state.dt.lastPrice;
          const formatted = `${offset >= 0 ? '+' : ''}${offset.toFixed(pip)}`;
          state.dt.barrier = formatted;
          if (els.dtBarrierInput) els.dtBarrierInput.value = formatted;
          syncDTraderChartOverlays();
          scheduleDTraderQuote();
        }
      })
    : null;

  const botLiveChart = els.blmPriceCanvas && window.OrbitDTraderChart
    ? new window.OrbitDTraderChart(els.blmPriceCanvas, {
        theme: 'dark',
        chartType: 'area',
        granularity: 0,
        pipSize: 1
      })
    : null;

  function updateDTraderClock() {
    const now = new Date();
    if (els.dtGmtClock || els.dtGmtDate) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const dd = String(now.getUTCDate()).padStart(2, '0');
      const mon = months[now.getUTCMonth()];
      const yyyy = now.getUTCFullYear();
      const hh = String(now.getUTCHours()).padStart(2, '0');
      const mm = String(now.getUTCMinutes()).padStart(2, '0');
      const ss = String(now.getUTCSeconds()).padStart(2, '0');
      if (els.dtGmtDate) els.dtGmtDate.textContent = `${dd} ${mon} ${yyyy}`;
      if (els.dtGmtClock) els.dtGmtClock.textContent = `${hh}:${mm}:${ss} GMT`;
    }
    const pruned = pruneRecentSettledContracts(now.getTime());
    const hasActiveForSymbol = hasActiveDtContract(state.dt.symbol);
    const hasAnyOpen = state.contracts.size > 0;
    if (pruned || hasActiveForSymbol || hasAnyOpen) {
      if (pruned || hasActiveForSymbol) syncDTraderChartOverlays();
      renderDTraderContractCard();
      renderDTraderPositions();
    }
    if (hasAnyOpen || state.activePage === 'history' || state.liveMonitorBotId) {
      refreshLiveTelemetryViews();
    }
  }
  updateDTraderClock();
  window.setInterval(updateDTraderClock, 1000);

  let lastDtHudKey = '';
  let lastDtPriceText = '';
  let lastDtChangeText = '';
  let lastDtChangeDir = 0;

  function renderDtCrosshairHud(crosshairData) {
    if (!els.dtCrosshairHud) return;
    if (!crosshairData) {
      if (lastDtHudKey !== '') {
        lastDtHudKey = '';
        els.dtCrosshairHud.hidden = true;
        els.dtCrosshairHud.replaceChildren();
      } else if (!els.dtCrosshairHud.hidden) {
        els.dtCrosshairHud.hidden = true;
      }
      return;
    }

    const pip = state.dt.pipSize;
    const spotText = formatDtPrice(crosshairData.close, pip);
    let hudKey = 'S:' + spotText;
    const pairs = [];

    if (state.dt.granularity > 0) {
      const o = formatDtPrice(crosshairData.open, pip);
      const h = formatDtPrice(crosshairData.high, pip);
      const l = formatDtPrice(crosshairData.low, pip);
      const c = formatDtPrice(crosshairData.close, pip);
      pairs.push(['O', o], ['H', h], ['L', l], ['C', c]);
      hudKey += `|OHLC:${o},${h},${l},${c}`;
    } else {
      pairs.push(['Spot', spotText]);
    }
    if (Number.isFinite(crosshairData.epoch)) {
      const dt = new Date(crosshairData.epoch * 1000);
      const ts = `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}:${String(dt.getUTCSeconds()).padStart(2, '0')} GMT`;
      pairs.push(['', ts]);
      hudKey += `|T:${ts}`;
    }
    if (Number.isFinite(crosshairData.sma)) {
      const v = formatDtPrice(crosshairData.sma, pip);
      pairs.push(['SMA', v]);
      hudKey += `|SMA:${v}`;
    }
    if (Number.isFinite(crosshairData.ema)) {
      const v = formatDtPrice(crosshairData.ema, pip);
      pairs.push(['EMA', v]);
      hudKey += `|EMA:${v}`;
    }
    if (crosshairData.bb && Number.isFinite(crosshairData.bb.mid)) {
      const v = `${formatDtPrice(crosshairData.bb.upper, pip)} / ${formatDtPrice(crosshairData.bb.lower, pip)}`;
      pairs.push(['BB', v]);
      hudKey += `|BB:${v}`;
    }
    if (Number.isFinite(crosshairData.rsi)) {
      const v = crosshairData.rsi.toFixed(1);
      pairs.push(['RSI', v]);
      hudKey += `|RSI:${v}`;
    }

    els.dtCrosshairHud.hidden = false;
    if (hudKey === lastDtHudKey) return;
    lastDtHudKey = hudKey;

    const makeItem = (label, value) => {
      const span = document.createElement('span');
      span.className = 'dt-hud-item';
      if (label) span.append(document.createTextNode(`${label} `));
      const strong = document.createElement('strong');
      strong.textContent = value;
      span.append(strong);
      return span;
    };
    const makeSep = () => {
      const sep = document.createElement('span');
      sep.className = 'dt-hud-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      return sep;
    };

    const items = [];
    for (let i = 0; i < pairs.length; i += 1) {
      if (i > 0) items.push(makeSep());
      items.push(makeItem(pairs[i][0], pairs[i][1]));
    }
    els.dtCrosshairHud.replaceChildren(...items);
  }

  function updateDTraderPriceDisplay() {
    if (els.dtMarketPrice) {
      const priceText = formatDtPrice(state.dt.lastPrice, state.dt.pipSize);
      if (priceText !== lastDtPriceText) {
        lastDtPriceText = priceText;
        els.dtMarketPrice.textContent = priceText;
      }
    }
    if (els.dtMarketChange) {
      let changeText = '';
      let changeDir = 0;
      if (Number.isFinite(state.dt.lastPrice) && Number.isFinite(state.dt.prevPrice)) {
        const diff = state.dt.lastPrice - state.dt.prevPrice;
        const sign = diff > 0 ? '+' : '';
        changeText = `${sign}${diff.toFixed(Math.min(4, state.dt.pipSize))}`;
        changeDir = diff > 0 ? 1 : (diff < 0 ? -1 : 0);
      }
      if (changeText !== lastDtChangeText) {
        lastDtChangeText = changeText;
        els.dtMarketChange.textContent = changeText;
      }
      if (changeDir !== lastDtChangeDir) {
        lastDtChangeDir = changeDir;
        els.dtMarketChange.classList.toggle('is-up', changeDir > 0);
        els.dtMarketChange.classList.toggle('is-down', changeDir < 0);
      }
    }
  }

  function updateDTraderTopbar() {
    const symList = state.dt.symbols.length ? state.dt.symbols : state.symbols;
    const info = symList.find((item) => item.symbol === state.dt.symbol);
    const displayName = info
      ? info.name
      : (state.dt.symbol === '1HZ100V'
          ? 'Volatility 100 (1s) Index'
          : (state.dt.symbol === 'stpRNG' ? 'Step 100 Index' : (state.dt.symbol || 'Select Market')));
    if (els.dtMarketBadge) els.dtMarketBadge.textContent = getDtMarketBadge(state.dt.symbol, displayName);
    if (els.dtMarketName) els.dtMarketName.textContent = displayName;
    updateDTraderPriceDisplay();
    if (els.dtFeedDot) {
      els.dtFeedDot.classList.remove('is-demo', 'is-real', 'is-error');
      if (state.connected && state.account) {
        const acctType = getAccountType(state.account);
        els.dtFeedDot.classList.add(acctType === 'real' ? 'is-real' : 'is-demo');
      }
    }
    if (els.dtBalanceMode) {
      els.dtBalanceMode.classList.remove('is-demo', 'is-real');
      if (state.connected && state.account) {
        const acctType = getAccountType(state.account);
        els.dtBalanceMode.textContent = acctType === 'demo' ? 'Demo account' : 'Real account';
        els.dtBalanceMode.classList.add(acctType === 'demo' ? 'is-demo' : 'is-real');
      } else {
        els.dtBalanceMode.textContent = 'Not connected';
      }
    }
    if (els.dtAccountBalance) {
      if (state.connected && state.account) {
        if (state.balance !== null) {
          const curr = state.currency || 'USD';
          const dec = getCurrencyDecimals(curr);
          const formatted = Number(state.balance).toLocaleString(undefined, {
            minimumFractionDigits: dec,
            maximumFractionDigits: dec
          });
          els.dtAccountBalance.textContent = `${formatted} ${curr}`;
        } else {
          els.dtAccountBalance.textContent = 'Syncing…';
        }
      } else {
        els.dtAccountBalance.textContent = '—';
      }
    }
    if (els.dtSessionPnl) {
      els.dtSessionPnl.classList.remove('is-profit', 'is-loss');
      if (state.connected) {
        els.dtSessionPnl.textContent = `Session P&L: ${formatMoney(state.sessionPnl, state.currency, true)}`;
        if (state.sessionPnl > 0) els.dtSessionPnl.classList.add('is-profit');
        else if (state.sessionPnl < 0) els.dtSessionPnl.classList.add('is-loss');
      } else {
        els.dtSessionPnl.textContent = '$0.00';
      }
    }
    if (els.dtCurrencyCode) {
      els.dtCurrencyCode.textContent = state.currency || 'USD';
    }
  }

  function renderDTraderMarketList(filterText = '') {
    if (!els.dtMarketList) return;
    const query = String(filterText || (els.dtMarketSearch && els.dtMarketSearch.value) || '').trim().toLowerCase();
    const list = (state.dt.symbols.length ? state.dt.symbols : state.symbols).filter((item) => {
      if (!item.exchangeOpen) return false;
      if (!query) return true;
      return item.name.toLowerCase().includes(query) || item.symbol.toLowerCase().includes(query);
    });

    els.dtMarketList.replaceChildren();
    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'dt-market-empty';
      empty.textContent = state.dt.symbols.length || state.symbols.length
        ? 'No open markets match that search.'
        : 'Loading Deriv markets…';
      els.dtMarketList.append(empty);
      return;
    }

    const groupOrder = ['Step Indices', 'Volatility Indices', 'Crash / Boom', 'Other Synthetic', 'Forex & Markets'];
    const grouped = new Map();
    for (const g of groupOrder) grouped.set(g, []);
    for (const item of list) {
      const g = getDtMarketGroup(item);
      if (!grouped.has(g)) grouped.set(g, []);
      grouped.get(g).push(item);
    }

    for (const [groupName, items] of grouped) {
      if (!items.length) continue;
      const heading = document.createElement('div');
      heading.className = 'dt-market-group-title';
      heading.textContent = groupName;
      els.dtMarketList.append(heading);

      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'option';
        const isActive = item.symbol === state.dt.symbol;
        btn.className = `dt-market-item${isActive ? ' is-active' : ''}`;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.dataset.symbol = item.symbol;

        const nameSpan = document.createElement('span');
        nameSpan.textContent = item.name;
        const codeSpan = document.createElement('span');
        codeSpan.className = 'dt-market-item-meta';
        codeSpan.textContent = item.symbol;
        btn.append(nameSpan, codeSpan);

        btn.addEventListener('click', () => {
          closeAllDTraderPopovers();
          selectDTraderMarket(item.symbol);
        });
        els.dtMarketList.append(btn);
      }
    }
  }

  function syncDTraderChartOverlays() {
    if (!dtraderChart) return;
    pruneRecentSettledContracts();
    const symbol = state.dt.symbol;
    const spot = state.dt.lastPrice;
    const barriers = [];

    const activeRecords = [];
    for (const [id, record] of state.contracts) {
      if (!record.settled && record.symbol === symbol) {
        activeRecords.push({ id: String(id), record });
      }
    }

    const settledRecords = state.recentSettledContracts
      .filter((item) => item && item.symbol === symbol)
      .map((item) => ({ id: String(item.contractId), record: item }));

    if (activeRecords.length === 0 && Number.isFinite(spot) &&
        (state.dt.tradeType === 'higher_lower' || state.dt.tradeType === 'touch_no_touch')) {
      const barrierPrice = chartBarrierPrice(spot, state.dt.barrier);
      if (barrierPrice !== null) {
        const pip = Number.isInteger(state.dt.pipSize) ? state.dt.pipSize : 2;
        const previewShade = state.dt.tradeType === 'higher_lower'
          ? (state.dt.activeSide === 'A' ? 'ABOVE' : 'BELOW')
          : (state.dt.activeSide === 'A'
              ? (barrierPrice > spot ? 'ABOVE' : (barrierPrice < spot ? 'BELOW' : 'NONE'))
              : 'NONE');
        barriers.push({
          value: barrierPrice,
          label: barrierPrice.toFixed(pip),
          kind: 'configured',
          shade: previewShade
        });
      }
    }

    const computeItm = window.OrbitDTraderChart && typeof window.OrbitDTraderChart.computeContractITM === 'function'
      ? window.OrbitDTraderChart.computeContractITM
      : null;

    const contracts = [
      ...settledRecords.map((item) => buildChartOverlayContract(item, spot, computeItm)),
      ...activeRecords.map((item) => buildChartOverlayContract(item, spot, computeItm))
    ];

    dtraderChart.setOverlays({ barriers: barriers.slice(0, 10), contracts });
  }

  function buildChartOverlayContract({ id, record }, spot, computeItm) {
    const ct = String(record.contractType || '').toUpperCase();
    const direction = /CALL|HIGHER|ONETOUCH|OVER|EVEN|MATCH|UP/i.test(ct) ? 'CALL' : 'PUT';
    const entryPrice = toFiniteNum(record.entryPrice);
    const refPrice = entryPrice !== null ? entryPrice : (Number.isFinite(spot) ? spot : null);
    const isDigit = /^DIGIT/.test(ct);
    const barrierVal = !isDigit ? chartBarrierPrice(refPrice, record.barrier) : null;
    let highBarrierVal = !isDigit ? chartBarrierPrice(refPrice, record.highBarrier) : null;
    let lowBarrierVal = !isDigit ? chartBarrierPrice(refPrice, record.lowBarrier ?? record.barrierTwo) : null;
    if (highBarrierVal === null && barrierVal !== null && lowBarrierVal !== null &&
        (ct === 'EXPIRYRANGE' || ct === 'EXPIRYRANGEE' || ct === 'RANGE' ||
         ct === 'EXPIRYMISS' || ct === 'EXPIRYMISSE' || ct === 'UPORDOWN')) {
      highBarrierVal = Math.max(barrierVal, lowBarrierVal);
      lowBarrierVal = Math.min(barrierVal, lowBarrierVal);
    }
    const shade = getContractShade(ct, refPrice, barrierVal, highBarrierVal, lowBarrierVal);
    const status = normalizeContractStatus(record);
    const settled = Boolean(record.settled || status === 'won' || status === 'lost' || status === 'sold');
    const currentSpot = toFiniteNum(record.currentSpot) ?? (!settled && Number.isFinite(spot) ? spot : null);
    const liveSpot = settled
      ? (toFiniteNum(record.exitPrice) ?? currentSpot)
      : (Number.isFinite(spot) ? spot : currentSpot);

    const overlayContract = {
      contractId: id,
      contractType: ct,
      label: `${record.label || CONTRACT_NAMES[ct] || ct || 'Trade'} #${id}`,
      direction,
      shade,
      allowEquals: isAllowEqualsType(ct),
      dateStart: toFiniteNum(record.dateStart),
      dateExpiry: toFiniteNum(record.dateExpiry ?? record.expiry),
      entryEpoch: toFiniteNum(record.entryEpoch),
      entryPrice,
      exitEpoch: toFiniteNum(record.exitEpoch),
      exitPrice: toFiniteNum(record.exitPrice),
      barrier: barrierVal,
      highBarrier: highBarrierVal,
      lowBarrier: lowBarrierVal,
      tickCount: toFiniteNum(record.tickCount),
      tickStream: Array.isArray(record.tickStream) ? record.tickStream : [],
      currentSpot,
      profit: toFiniteNum(record.profit),
      payout: toFiniteNum(record.payout),
      buyPrice: toFiniteNum(record.buyPrice ?? record.stake),
      status,
      settled,
      isWinning: null
    };
    overlayContract.isWinning = computeItm ? computeItm(overlayContract, liveSpot) : null;
    return overlayContract;
  }

  function syncBotLiveChartOverlays(bot) {
    if (!botLiveChart || !bot) return;
    pruneRecentSettledContracts();
    const symbol = bot.symbol || state.blmFeedSymbol;
    const spot = Number.isFinite(state.blmLastPrice)
      ? state.blmLastPrice
      : (symbol === state.dt.symbol ? state.dt.lastPrice : null);
    const computeItm = window.OrbitDTraderChart && typeof window.OrbitDTraderChart.computeContractITM === 'function'
      ? window.OrbitDTraderChart.computeContractITM
      : null;

    const activeRecords = [];
    for (const [id, record] of state.contracts) {
      if (!record || record.settled || record.botId !== bot.id) continue;
      if (symbol && record.symbol && record.symbol !== symbol) continue;
      activeRecords.push({ id: String(id), record });
    }
    const settledRecords = state.recentSettledContracts
      .filter((item) => item && item.botId === bot.id && (!symbol || !item.symbol || item.symbol === symbol))
      .map((item) => ({ id: String(item.contractId), record: item }));

    const contracts = [
      ...settledRecords.map((item) => buildChartOverlayContract(item, spot, computeItm)),
      ...activeRecords.map((item) => buildChartOverlayContract(item, spot, computeItm))
    ];
    botLiveChart.setOverlays({ barriers: [], contracts });
  }

  function handleBotLiveChartTick(tick) {
    if (!tick || !state.liveMonitorBotId || !els.botLiveModal || els.botLiveModal.hidden) return;
    if (!state.blmFeedSymbol || (tick.symbol && tick.symbol !== state.blmFeedSymbol)) return;
    const quote = Number(tick.quote);
    const epoch = Number.isFinite(Number(tick.epoch)) ? Number(tick.epoch) : Math.floor(Date.now() / 1000);
    if (!Number.isFinite(quote)) return;
    const detectedPip = detectDtPipSize([String(tick.quote)], tick.pip_size);
    if (detectedPip > state.blmPipSize) {
      state.blmPipSize = detectedPip;
      if (botLiveChart) botLiveChart.setPipSize(detectedPip);
    }
    state.blmLastPrice = quote;
    if (botLiveChart) botLiveChart.pushTick({ epoch, quote });
    if (els.blmPriceOverlay && !els.blmPriceOverlay.hidden) els.blmPriceOverlay.hidden = true;
    if (els.blmLivePrice) els.blmLivePrice.textContent = formatDtPrice(quote, state.blmPipSize);
    const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
    if (bot) syncBotLiveChartOverlays(bot);
  }

  function forgetBotLiveChartFeed() {
    const subId = state.blmFeedSubId;
    const sock = state.blmFeedSocket;
    state.blmFeedSubId = '';
    state.blmFeedSocket = null;
    if (!subId || !sock || sock.readyState !== WebSocket.OPEN) return;
    if (subId === state.dt.subscriptionId && sock === state.dt.subscriptionSocket) return;
    for (const entry of state.botTickStreams.values()) {
      if (entry && entry.subscriptionId === subId && sock === state.socket) return;
    }
    try {
      if (sock === state.socket && state.connected) {
        socketRequest({ forget: subId }).catch(() => {});
      } else {
        sock.send(JSON.stringify({ forget: subId, req_id: ++state.requestSequence }));
      }
    } catch {
      // Ignore forget errors on stale socket
    }
  }

  async function subscribeBotLiveChartFeed(symbol) {
    const seq = ++state.blmFeedSeq;
    forgetBotLiveChartFeed();
    state.blmFeedSymbol = symbol || '';
    state.blmLastPrice = null;

    if (!symbol || !botLiveChart) {
      if (els.blmLivePrice) els.blmLivePrice.textContent = '—';
      if (els.blmPriceOverlay) {
        els.blmPriceOverlay.hidden = false;
        els.blmPriceOverlay.textContent = 'No market selected for this bot.';
      }
      return;
    }

    let seeded = false;
    if (state.dt.symbol === symbol && state.dt.granularity === 0 && dtraderChart &&
        Array.isArray(dtraderChart.data) && dtraderChart.data.length > 0) {
      const seedData = dtraderChart.data
        .filter((pt) => pt && Number.isFinite(Number(pt.epoch)) && Number.isFinite(Number(pt.quote)))
        .map((pt) => ({ epoch: Number(pt.epoch), quote: Number(pt.quote) }));
      if (seedData.length > 0) {
        seeded = true;
        state.blmPipSize = state.dt.pipSize || 2;
        state.blmLastPrice = seedData[seedData.length - 1].quote;
        botLiveChart.setPipSize(state.blmPipSize);
        botLiveChart.setSeries({ mode: 'ticks', data: seedData, granularity: 0 });
        if (els.blmPriceOverlay) els.blmPriceOverlay.hidden = true;
        if (els.blmLivePrice) els.blmLivePrice.textContent = formatDtPrice(state.blmLastPrice, state.blmPipSize);
        const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
        if (bot) syncBotLiveChartOverlays(bot);
      }
    }

    if (!seeded) {
      if (els.blmLivePrice) els.blmLivePrice.textContent = '—';
      if (els.blmPriceOverlay) {
        els.blmPriceOverlay.hidden = false;
        els.blmPriceOverlay.textContent = `Loading live market chart for ${symbol}…`;
      }
    }

    try {
      const usePrivate = state.connected && state.socket && state.socket.readyState === WebSocket.OPEN;
      const activeSocket = usePrivate ? state.socket : await ensurePublicSocket();
      if (seq !== state.blmFeedSeq || state.blmFeedSymbol !== symbol) return;

      const dtAlreadyOnSocket = state.dt.symbol === symbol && state.dt.granularity === 0 &&
        Boolean(state.dt.subscriptionId) && state.dt.subscriptionSocket === activeSocket;
      const botStream = usePrivate ? state.botTickStreams.get(symbol) : null;
      const botAlreadyOnSocket = Boolean(botStream && botStream.subscriptionId && activeSocket === state.socket);

      if (seeded && dtAlreadyOnSocket) {
        return;
      }

      const wantSubscribe = !dtAlreadyOnSocket && !botAlreadyOnSocket;
      const basePayload = { ticks_history: symbol, count: 150, end: 'latest', style: 'ticks' };
      const sendReq = (p) => (usePrivate ? socketRequest(p) : publicRequest(p));

      let response;
      try {
        response = await sendReq(wantSubscribe ? { ...basePayload, subscribe: 1 } : basePayload);
      } catch (err) {
        if (wantSubscribe && /already\s*subscribed/i.test(String((err && (err.code || err.message)) || ''))) {
          response = await sendReq(basePayload);
        } else {
          throw err;
        }
      }

      if (seq !== state.blmFeedSeq || state.blmFeedSymbol !== symbol || !state.liveMonitorBotId) {
        const staleSub = response && response.subscription && response.subscription.id;
        if (staleSub && activeSocket && activeSocket.readyState === WebSocket.OPEN) {
          try {
            activeSocket.send(JSON.stringify({ forget: staleSub, req_id: ++state.requestSequence }));
          } catch { /* ignore */ }
        }
        return;
      }

      const subId = response && response.subscription && response.subscription.id;
      if (subId) {
        state.blmFeedSubId = subId;
        state.blmFeedSocket = activeSocket;
      }

      const history = response && response.history;
      const times = Array.isArray(history && history.times) ? history.times : [];
      const prices = Array.isArray(history && history.prices) ? history.prices : [];
      const data = [];
      for (let i = 0; i < Math.min(times.length, prices.length); i += 1) {
        const epoch = Number(times[i]);
        const quote = Number(prices[i]);
        if (Number.isFinite(epoch) && Number.isFinite(quote)) {
          data.push({ epoch, quote });
        }
      }
      state.blmPipSize = detectDtPipSize(prices, response && response.pip_size);
      if (data.length > 0) {
        state.blmLastPrice = data[data.length - 1].quote;
        botLiveChart.setPipSize(state.blmPipSize);
        botLiveChart.setSeries({ mode: 'ticks', data, granularity: 0 });
        if (els.blmLivePrice) els.blmLivePrice.textContent = formatDtPrice(state.blmLastPrice, state.blmPipSize);
      }
      if (els.blmPriceOverlay) {
        els.blmPriceOverlay.hidden = data.length > 0;
        if (!els.blmPriceOverlay.hidden) {
          els.blmPriceOverlay.textContent = `Waiting for live ticks on ${symbol}…`;
        }
      }
      const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
      if (bot) syncBotLiveChartOverlays(bot);
    } catch (error) {
      if (seq !== state.blmFeedSeq) return;
      if (!seeded && els.blmPriceOverlay) {
        els.blmPriceOverlay.hidden = false;
        els.blmPriceOverlay.textContent = `Live chart unavailable: ${error.message}`;
      }
    }
  }

  function shouldSyncOverlaysOnTick() {
    if ((state.dt.tradeType === 'higher_lower' || state.dt.tradeType === 'touch_no_touch') &&
        /^[+-]/.test(String(state.dt.barrier || '').trim())) {
      return true;
    }
    const symbol = state.dt.symbol;
    if (hasActiveDtContract(symbol)) return true;
    pruneRecentSettledContracts();
    return state.recentSettledContracts.some((item) => item && item.symbol === symbol);
  }

  function handleDTraderFeedMessage(message) {
    if (!message) return;
    if (message.msg_type === 'tick' && message.tick) {
      const tick = message.tick;
      if (tick.symbol && tick.symbol !== state.dt.symbol) return;
      if (els.dtFeedDot && els.dtFeedDot.classList.contains('is-error')) {
        updateDTraderTopbar();
      }
      if (state.dt.granularity !== 0) {
        // Also aggregate live tick if stream sends tick in candle mode
        const epoch = Number(tick.epoch);
        const quote = Number(tick.quote);
        if (Number.isFinite(epoch) && Number.isFinite(quote) && dtraderChart) {
          state.dt.prevPrice = state.dt.lastPrice;
          state.dt.lastPrice = quote;
          dtraderChart.pushTick({ epoch, quote });
          updateDTraderPriceDisplay();
          if (!dtraderChart._hoverPos) renderDtCrosshairHud(null);
          if (shouldSyncOverlaysOnTick()) {
            syncDTraderChartOverlays();
            if (hasActiveDtContract(state.dt.symbol)) {
              renderDTraderContractCard();
              renderDTraderPositions();
            }
          }
        }
        return;
      }
      const quote = Number(tick.quote);
      const epoch = Number.isFinite(Number(tick.epoch)) ? Number(tick.epoch) : Math.floor(Date.now() / 1000);
      if (!Number.isFinite(quote)) return;
      const detectedPip = detectDtPipSize([String(tick.quote)], tick.pip_size);
      if (detectedPip > state.dt.pipSize) {
        state.dt.pipSize = detectedPip;
        if (dtraderChart) dtraderChart.setPipSize(detectedPip);
      }
      state.dt.prevPrice = state.dt.lastPrice;
      state.dt.lastPrice = quote;
      state.dt.ticks.push({ quote, displayQuote: String(tick.quote), epoch });
      if (state.dt.ticks.length > 300) state.dt.ticks.shift();
      if (dtraderChart) dtraderChart.pushTick({ epoch, quote });
      if (els.dtChartOverlay && !els.dtChartOverlay.hidden) els.dtChartOverlay.hidden = true;
      updateDTraderPriceDisplay();
      if (!dtraderChart || !dtraderChart._hoverPos) renderDtCrosshairHud(null);
      if (shouldSyncOverlaysOnTick()) {
        syncDTraderChartOverlays();
        if (hasActiveDtContract(state.dt.symbol)) {
          renderDTraderContractCard();
          renderDTraderPositions();
        }
      }
    } else if (message.msg_type === 'ohlc' && message.ohlc) {
      const ohlc = message.ohlc;
      if (ohlc.symbol && ohlc.symbol !== state.dt.symbol) return;
      if (Number.isFinite(Number(ohlc.granularity)) && state.dt.granularity > 0 && Number(ohlc.granularity) !== state.dt.granularity) {
        return;
      }
      if (els.dtFeedDot && els.dtFeedDot.classList.contains('is-error')) {
        updateDTraderTopbar();
      }
      const epoch = Number(ohlc.open_time ?? ohlc.epoch);
      const open = Number(ohlc.open);
      const high = Number(ohlc.high);
      const low = Number(ohlc.low);
      const close = Number(ohlc.close);
      if (!Number.isFinite(epoch) || !Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) {
        return;
      }
      const detectedPip = detectDtPipSize([String(ohlc.close)], ohlc.pip_size);
      if (detectedPip > state.dt.pipSize) {
        state.dt.pipSize = detectedPip;
        if (dtraderChart) dtraderChart.setPipSize(detectedPip);
      }
      state.dt.prevPrice = state.dt.lastPrice;
      state.dt.lastPrice = close;
      if (dtraderChart) dtraderChart.pushOhlc({ epoch, open, high, low, close });
      if (els.dtChartOverlay && !els.dtChartOverlay.hidden) els.dtChartOverlay.hidden = true;
      updateDTraderPriceDisplay();
      if (!dtraderChart || !dtraderChart._hoverPos) renderDtCrosshairHud(null);
      if (shouldSyncOverlaysOnTick()) {
        syncDTraderChartOverlays();
        if (hasActiveDtContract(state.dt.symbol)) {
          renderDTraderContractCard();
          renderDTraderPositions();
        }
      }
    }
  }

  async function forgetDTraderSubscription(overrideSymbol = '') {
    const prevId = state.dt.subscriptionId;
    const prevSock = state.dt.subscriptionSocket;
    const prevSymbol = overrideSymbol || state.dt.subscribedSymbol || state.dt.symbol;
    state.dt.subscriptionId = '';
    state.dt.subscriptionSocket = null;
    state.dt.subscribedSymbol = '';
    if (!prevId || !prevSock || prevSock.readyState !== WebSocket.OPEN) return;
    const payload = { forget: prevId, req_id: ++state.requestSequence };
    try {
      if (prevSock === state.socket && state.connected) {
        await socketRequest({ forget: prevId });
      } else {
        prevSock.send(JSON.stringify(payload));
      }
    } catch {
      // Ignore forget errors on stale socket
    }
    if (prevSock === state.socket && state.connected && prevSymbol) {
      const botNeedsTicks = state.bots.some(
        (b) => b.status === 'running' && b.symbol === prevSymbol && (b.entryTrigger !== 'immediate' || b.hedgeCycle === 'gap_lock')
      );
      if (botNeedsTicks) ensureBotTickStream(prevSymbol);
    }
  }

  async function subscribeDTraderFeed() {
    const seq = ++state.dt.feedSeq;
    const symbol = state.dt.symbol;
    const granularity = state.dt.granularity;

    await forgetDTraderSubscription();
    if (seq !== state.dt.feedSeq) return;

    if (!symbol) {
      if (els.dtChartOverlay) {
        els.dtChartOverlay.hidden = false;
        els.dtChartOverlay.textContent = 'Choose a market to load the live DTrader chart.';
      }
      return;
    }

    state.dt.lastPrice = null;
    state.dt.prevPrice = null;
    state.dt.ticks = [];
    updateDTraderTopbar();
    renderDtCrosshairHud(null);

    if (els.dtChartOverlay) {
      els.dtChartOverlay.hidden = false;
      els.dtChartOverlay.textContent = `Loading live ${granularity > 0 ? state.dt.interval : 'tick'} feed for ${symbol}…`;
    }

    try {
      const usePrivate = state.connected && state.socket && state.socket.readyState === WebSocket.OPEN;
      const activeSocket = usePrivate ? state.socket : await ensurePublicSocket();
      if (seq !== state.dt.feedSeq) return;

      // Avoid AlreadySubscribed if botTickStreams or live monitor already subscribed on private socket
      if (usePrivate && granularity === 0) {
        const botStream = state.botTickStreams.get(symbol);
        if (botStream && botStream.subscriptionId) {
          const botSubId = botStream.subscriptionId;
          botStream.subscriptionId = '';
          await socketRequest({ forget: botSubId }).catch(() => {});
          if (seq !== state.dt.feedSeq) return;
        }
        if (state.blmFeedSubId && state.blmFeedSymbol === symbol && state.blmFeedSocket === state.socket) {
          const blmSubId = state.blmFeedSubId;
          state.blmFeedSubId = '';
          state.blmFeedSocket = null;
          await socketRequest({ forget: blmSubId }).catch(() => {});
          if (seq !== state.dt.feedSeq) return;
        }
      }

      const basePayload = granularity === 0
        ? { ticks_history: symbol, count: 200, end: 'latest', style: 'ticks' }
        : { ticks_history: symbol, count: 150, end: 'latest', style: 'candles', granularity };
      const payload = { ...basePayload, subscribe: 1 };

      let response;
      try {
        response = usePrivate
          ? await socketRequest(payload)
          : await publicRequest(payload);
      } catch (subErr) {
        const isAlreadySub = Boolean(
          subErr && (subErr.code === 'AlreadySubscribed' || /already\s*subscribed/i.test(subErr.message || ''))
        );
        if (!isAlreadySub) throw subErr;
        response = usePrivate
          ? await socketRequest(basePayload)
          : await publicRequest(basePayload);
      }

      if (seq !== state.dt.feedSeq) {
        const staleSub = response && response.subscription && response.subscription.id;
        if (staleSub && activeSocket && activeSocket.readyState === WebSocket.OPEN) {
          try {
            activeSocket.send(JSON.stringify({ forget: staleSub, req_id: ++state.requestSequence }));
          } catch { /* ignore */ }
        }
        return;
      }

      const subId = response && response.subscription && response.subscription.id;
      state.dt.subscriptionId = subId || '';
      state.dt.subscriptionSocket = activeSocket;
      state.dt.subscribedSymbol = subId ? symbol : '';

      if (granularity === 0) {
        const history = response && response.history;
        const times = Array.isArray(history && history.times) ? history.times : [];
        const prices = Array.isArray(history && history.prices) ? history.prices : [];
        const data = [];
        for (let i = 0; i < Math.min(times.length, prices.length); i += 1) {
          const epoch = Number(times[i]);
          const quote = Number(prices[i]);
          if (Number.isFinite(epoch) && Number.isFinite(quote)) {
            data.push({ epoch, quote });
          }
        }
        state.dt.pipSize = detectDtPipSize(prices, response && response.pip_size);
        state.dt.ticks = data.map((d, idx) => ({
          quote: d.quote,
          displayQuote: String(prices[idx] ?? d.quote),
          epoch: d.epoch
        }));
        if (data.length >= 2) {
          state.dt.prevPrice = data[data.length - 2].quote;
          state.dt.lastPrice = data[data.length - 1].quote;
        } else if (data.length === 1) {
          state.dt.lastPrice = data[0].quote;
        }
        if (dtraderChart) {
          dtraderChart.setPipSize(state.dt.pipSize);
          dtraderChart.setSeries({ mode: 'ticks', data, granularity: 0 });
        }
      } else {
        const rawCandles = Array.isArray(response && response.candles) ? response.candles : [];
        const data = [];
        const closeSamples = [];
        for (const c of rawCandles) {
          const epoch = Number(c.epoch);
          const open = Number(c.open);
          const high = Number(c.high);
          const low = Number(c.low);
          const close = Number(c.close);
          if (Number.isFinite(epoch) && Number.isFinite(open) && Number.isFinite(high) && Number.isFinite(low) && Number.isFinite(close)) {
            data.push({ epoch, open, high, low, close });
            closeSamples.push(String(c.close));
          }
        }
        state.dt.pipSize = detectDtPipSize(closeSamples, response && response.pip_size);
        if (data.length >= 2) {
          state.dt.prevPrice = data[data.length - 2].close;
          state.dt.lastPrice = data[data.length - 1].close;
        } else if (data.length === 1) {
          state.dt.lastPrice = data[0].close;
        }
        if (dtraderChart) {
          dtraderChart.setPipSize(state.dt.pipSize);
          dtraderChart.setSeries({ mode: 'candles', data, granularity });
        }
      }

      if (els.dtChartOverlay) {
        els.dtChartOverlay.hidden = Boolean(dtraderChart && dtraderChart.data && dtraderChart.data.length > 0);
        if (!els.dtChartOverlay.hidden) {
          els.dtChartOverlay.textContent = `Waiting for live ticks on ${symbol}…`;
        }
      }
      updateDTraderTopbar();
      renderDtCrosshairHud(null);
      syncDTraderChartOverlays();
    } catch (error) {
      if (seq !== state.dt.feedSeq) return;
      if (els.dtFeedDot) {
        els.dtFeedDot.classList.remove('is-demo', 'is-real');
        els.dtFeedDot.classList.add('is-error');
      }
      if (els.dtChartOverlay) {
        els.dtChartOverlay.hidden = false;
        els.dtChartOverlay.textContent = `Live chart unavailable: ${error.message}`;
      }
    }
  }

  async function selectDTraderMarket(symbol) {
    if (!symbol) return;
    state.dt.symbol = symbol;
    state.dt.focusedContractId = null;
    renderDTraderMarketList();
    updateDTraderTopbar();
    syncDTraderChartOverlays();
    renderDTraderContractCard();
    renderDTraderPositions();
    await Promise.all([
      loadDTraderContracts(symbol),
      subscribeDTraderFeed()
    ]);
  }

  async function bootstrapDTrader() {
    updateDTraderTopbar();
    if (!state.dt.initialized) {
      state.dt.initialized = true;
      try {
        if (state.symbols.length) {
          state.dt.symbols = state.symbols.slice();
        } else {
          const rawSymbols = await fetchPublicActiveSymbols();
          state.dt.symbols = rawSymbols
            .map(normalizeSymbolItem)
            .filter((item) => item.symbol && item.name && !item.suspended)
            .map(({ symbol, name, market, submarket, exchangeOpen }) => ({ symbol, name, market, submarket, exchangeOpen }))
            .sort((a, b) => Number(b.exchangeOpen) - Number(a.exchangeOpen) || a.name.localeCompare(b.name));
        }
        const preferred = state.dt.symbols.find((s) => s.symbol === '1HZ100V' && s.exchangeOpen)
          || state.dt.symbols.find((s) => s.symbol === 'R_100' && s.exchangeOpen)
          || state.dt.symbols.find((s) => s.symbol === 'stpRNG' && s.exchangeOpen)
          || state.dt.symbols.find((s) => s.exchangeOpen);
        if (preferred) state.dt.symbol = preferred.symbol;
        renderDTraderMarketList();
        updateDTraderTopbar();
      } catch (error) {
        if (els.dtChartOverlay) {
          els.dtChartOverlay.hidden = false;
          els.dtChartOverlay.textContent = `Could not load markets: ${error.message}`;
        }
      }
      await Promise.all([
        loadDTraderContracts(state.dt.symbol),
        subscribeDTraderFeed()
      ]);
    } else {
      if (state.symbols.length && !state.dt.symbols.length) {
        state.dt.symbols = state.symbols.slice();
        renderDTraderMarketList();
      }
      if (!state.dt.subscriptionId) {
        subscribeDTraderFeed();
      }
      if (!state.dt.contracts.length && state.dt.symbol) {
        loadDTraderContracts(state.dt.symbol);
      }
    }
    scheduleDTraderQuote();
    renderDTraderPositions();
    renderDTraderContractCard();
  }

  function accountCurrency(account) {
    return account && (account.currency || account.account_currency) || '';
  }

  async function connectAccount(options = {}) {
    const preserveSessionRisk = Boolean(options && options.preserveSessionRisk === true);
    const skipRealConfirm = Boolean(options && options.skipRealConfirm === true);
    const autoResume = Boolean(options && options.autoResume === true);
    const silentErrors = Boolean(options && options.silentErrors === true);
    if (state.connecting || state.connected || connectPromptOpen) return;
    const account = selectedAccount();
    if (!account) {
      showToast('Choose a Deriv account first.', 'error');
      return;
    }
    const type = getAccountType(account);
    if (type === 'real' && !skipRealConfirm) {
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
    if (state.authMode !== 'oauth') {
      showToast('Authorize via official Deriv OAuth before connecting an account.', 'error');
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
      const result = await apiRequest(`/trading/v1/options/accounts/${accountId}/otp`);
      const url = result && result.data && result.data.url;
      if (!url || !url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
        throw new Error('Deriv returned an unexpected WebSocket URL. No connection was opened.');
      }
      await openSocket(url, type, { preserveSessionRisk });
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv connection request timed out. Try again.' : error.message;
      const isUnauthorized = Boolean(state.authMode === 'oauth' && error && error.status === 401);
      if (isUnauthorized) {
        resetExpiredOAuthSession();
      }
      if (!silentErrors || isUnauthorized) {
        showToast(message, 'error');
      }
      logActivity('Connection failed', message, 'error');
      state.connecting = false;
      state.account = null;
      if (autoResume && state.authMode === 'oauth' && !state.manualDisconnect && !isUnauthorized) {
        state.reconnectInGrace = true;
        scheduleAutoReconnect(false);
      } else {
        setConnectionState('error', state.authMode ? 'Connection failed' : 'Not connected');
      }
    } finally {
      els.connect.disabled = false;
      els.connect.innerHTML = 'Connect account <span aria-hidden="true">→</span>';
    }
  }

  function scheduleAutoReconnect(resetAttempts = false) {
    if (state.manualDisconnect || state.authMode !== 'oauth' || !(state.account || state.lastAccount)) {
      return;
    }
    if (resetAttempts) {
      state.reconnectAttempts = 0;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      cancelReconnectTimer();
      setConnectionState('connecting', 'Offline · waiting for network…');
      return;
    }
    if (state.reconnectAttempts >= RECONNECT_DELAYS_MS.length) {
      cancelReconnectTimer();
      state.reconnectInGrace = false;
      state.pausedBotsForReconnect = [];
      state.reconnectContractMeta.clear();
      handleDisconnect('Could not reconnect to Deriv after multiple attempts. Bots were stopped.');
      showToast('Connection to Deriv was lost. Click Connect account to resume.', 'error');
      return;
    }
    const baseDelay = RECONNECT_DELAYS_MS[state.reconnectAttempts];
    const jitter = Math.floor(Math.random() * 350);
    setConnectionState('connecting', `Reconnecting… (${state.reconnectAttempts + 1}/${RECONNECT_DELAYS_MS.length})`);
    cancelReconnectTimer();
    state.reconnectTimer = window.setTimeout(() => {
      state.reconnectTimer = null;
      maybeAutoReconnect();
    }, baseDelay + jitter);
  }

  function beginGracefulReconnect(closeCode = 0, closeReason = '') {
    stopPingTimer();
    state.lastAccount = state.account || state.lastAccount;
    for (const bot of state.bots) {
      if (bot.status === 'running') {
        if (!state.pausedBotsForReconnect.includes(bot.id)) {
          state.pausedBotsForReconnect.push(bot.id);
        }
        bot.runId = (bot.runId || 0) + 1;
        clearBotRuntimeState(bot);
        bot.status = 'reconnecting';
        bot.liveStatusText = 'Reconnecting…';
        bot.pendingOrders = 0;
        bot.pendingLegs = { A: 0, B: 0 };
        bot.pairOpening = false;
        bot.starting = false;
      }
    }
    for (const [id, rec] of state.contracts.entries()) {
      if (rec && !rec.settled) {
        state.reconnectContractMeta.set(String(id), {
          botId: rec.botId || null,
          leg: rec.leg || null,
          legLabel: rec.legLabel || '',
          stake: rec.stake,
          contractType: rec.contractType || '',
          symbol: rec.symbol || '',
          trackPnl: Boolean(rec.trackPnl),
          cycleId: rec.cycleId || null,
          runNumber: rec.runNumber ?? null
        });
      }
    }
    const wasInGrace = state.reconnectInGrace;
    state.connected = false;
    state.connecting = false;
    state.sessionReady = false;
    state.socket = null;
    state.reconnectInGrace = true;
    state.pendingPurchases = 0;
    state.botTickStreams.clear();
    state.scanCache.clear();
    state.dt.subscribedSymbol = '';
    state.dt.subscriptionId = '';
    state.dt.subscriptionSocket = null;
    state.blmFeedSubId = '';
    state.blmFeedSocket = null;
    els.connectedSummary.hidden = false;
    els.accountPick.hidden = true;
    els.connectionForm.hidden = true;
    const detail = closeCode ? ` (code ${closeCode}${closeReason ? `: ${closeReason}` : ''})` : '';
    logActivity('Connection interrupted', `Deriv WebSocket dropped${detail}. Reconnecting automatically…`, 'error');
    setConnectionState('connecting', 'Reconnecting…');
    if (els.disconnect) els.disconnect.hidden = false;
    renderBots();
    updateSummary();
    scheduleAutoReconnect(!wasInGrace);
  }

  function resumePausedBotsAfterReconnect() {
    const idsToResume = state.pausedBotsForReconnect.slice();
    state.pausedBotsForReconnect = [];
    if (!idsToResume.length) return 0;

    if (state.riskLocked || !state.connected || !state.sessionReady) {
      for (const id of idsToResume) {
        const bot = state.bots.find((b) => b.id === id);
        if (!bot || bot.status !== 'reconnecting') continue;
        bot.status = 'stopped';
        if (bot.runStartedAt && !bot.runEndedAt) bot.runEndedAt = Date.now();
        bot.stopReason = state.riskLocked ? 'Paused by safety lock' : 'Connection closed';
        bot.stopDetail = state.riskLocked
          ? 'Bot was not auto-resumed because an order was unconfirmed during disconnect. Verify positions and unlock first.'
          : 'Could not resume bot after reconnect.';
        bot.stopSeverity = 'warning';
        bot.liveStatusText = bot.stopReason;
      }
      renderBots();
      updateSummary();
      return 0;
    }

    let resumed = 0;
    const riskBlocked = checkSessionRiskGuard(false);
    for (const id of idsToResume) {
      const bot = state.bots.find((b) => b.id === id);
      if (!bot || bot.status !== 'reconnecting') continue;

      const marketInfo = state.symbols.find((s) => s.symbol === bot.symbol);
      const marketClosed = marketInfo && marketInfo.exchangeOpen === false;
      const maxTradesReached = Boolean(bot.maxTrades && (bot.runTrades || 0) >= bot.maxTrades);

      if (riskBlocked || state.riskLocked || marketClosed || maxTradesReached) {
        bot.status = 'stopped';
        if (bot.runStartedAt && !bot.runEndedAt) bot.runEndedAt = Date.now();
        if (riskBlocked || state.riskLocked) {
          bot.stopReason = bot.stopReason || 'Risk limit reached';
          bot.stopDetail = bot.stopDetail || 'Bot was not auto-resumed because a session risk guard was triggered.';
          bot.stopSeverity = bot.stopSeverity || 'warning';
        } else if (marketClosed) {
          bot.stopReason = 'Market closed';
          bot.stopDetail = `Bot was not auto-resumed because ${bot.symbolName || bot.symbol} is currently closed.`;
          bot.stopSeverity = 'warning';
        } else {
          const doneCount = bot.runTrades || 0;
          bot.stopReason = `Completed ${doneCount} / ${bot.maxTrades} trades`;
          bot.stopDetail = `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`;
          bot.stopSeverity = 'success';
        }
        bot.liveStatusText = bot.stopReason;
        continue;
      }

      bot.status = 'running';
      bot.stopReason = '';
      bot.stopDetail = '';
      bot.stopSeverity = 'neutral';
      bot.liveStatusText = 'Running';
      bot.runId = (bot.runId || 0) + 1;
      if (bot.entryTrigger !== 'immediate' || bot.hedgeCycle === 'gap_lock') {
        ensureBotTickStream(bot.symbol);
      }
      if (bot.openPositions === 0 && bot.pendingOrders === 0) {
        launchBotCycle(bot, bot.runId);
      } else if (bot.tradeMode === 'hedge' && bot.hedgeCycle === 'rolling') {
        const batchCount = bot.batchCount || 1;
        if ((bot.legsOpen.A || 0) < batchCount) maintainRollingDualLeg(bot, 'A', bot.runId);
        if ((bot.legsOpen.B || 0) < batchCount) maintainRollingDualLeg(bot, 'B', bot.runId);
      }
      resumed += 1;
    }
    renderBots();
    updateSummary();
    return resumed;
  }

  async function maybeAutoReconnect() {
    if (state.reconnecting || state.connecting || state.manualDisconnect || connectPromptOpen) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    let targetAccount = state.account || state.lastAccount;
    if (!targetAccount && state.authMode === 'oauth' && state.accounts.length) {
      const saved = loadSavedLastAccount();
      if (saved && saved.accountId) {
        targetAccount = state.accounts.find((account) => getAccountId(account) === saved.accountId) || null;
        if (targetAccount) {
          state.lastAccount = targetAccount;
          els.accountSelect.value = saved.accountId;
        }
      }
    }
    if (!targetAccount) return;
    if (state.authMode !== 'oauth') return;

    const sock = state.socket;
    if (sock && sock.readyState === WebSocket.OPEN && state.connected) {
      socketRequest({ ping: 1 }, 6000).catch(() => {
        if (state.socket === sock && state.connected) {
          try { sock.close(4000, 'Resume check failed'); } catch {}
        }
      });
      return;
    }

    if (state.connected) {
      beginGracefulReconnect(1006, 'Connection interrupted while inactive');
      return;
    }

    cancelReconnectTimer();
    const targetAccountId = getAccountId(targetAccount);
    const preserveSessionRisk = Boolean(state.connectedAccountId && targetAccountId === state.connectedAccountId);

    state.reconnectAttempts += 1;
    const statusLabel = state.reconnectInGrace
      ? `Reconnecting… (${Math.min(state.reconnectAttempts, RECONNECT_DELAYS_MS.length)}/${RECONNECT_DELAYS_MS.length})`
      : 'Reconnecting…';

    state.reconnecting = true;
    state.account = targetAccount;
    state.connecting = true;
    setConnectionState('connecting', statusLabel);
    try {
      const accountId = encodeURIComponent(targetAccountId);
      const result = await apiRequest(`/trading/v1/options/accounts/${accountId}/otp`);
      const url = result && result.data && result.data.url;
      if (!url || !url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
        throw new Error('Deriv returned an unexpected WebSocket URL while reconnecting.');
      }
      if (state.manualDisconnect) {
        state.connecting = false;
        return;
      }
      await openSocket(url, getAccountType(targetAccount), { preserveSessionRisk });
      if (state.manualDisconnect) {
        if (state.socket) {
          try { state.socket.close(); } catch {}
        }
        handleDisconnect('Disconnected by user.');
        return;
      }
      if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
        return;
      }
      cancelReconnectTimer();
      state.reconnectAttempts = 0;
      state.reconnectInGrace = false;
      const resumed = resumePausedBotsAfterReconnect();
      state.reconnectContractMeta.clear();
      if (state.sessionReady) {
        logActivity('Reconnected', `Restored connection for ${targetAccountId}.${resumed > 0 ? ` Resumed ${resumed} bot${resumed === 1 ? '' : 's'}.` : ''}`);
        showToast(
          resumed > 0
            ? `Deriv connection restored. Resumed ${resumed} bot${resumed === 1 ? '' : 's'}.`
            : 'Deriv connection restored.',
          'success'
        );
      }
    } catch (error) {
      const message = error.name === 'AbortError' ? 'Deriv reconnection timed out.' : error.message;
      state.connecting = false;
      if (state.authMode === 'oauth' && error && error.status === 401) {
        cancelReconnectTimer();
        state.reconnectInGrace = false;
        state.pausedBotsForReconnect = [];
        state.reconnectContractMeta.clear();
        handleDisconnect('Your Deriv authorization expired. Please sign in again.');
        resetExpiredOAuthSession();
        showToast('Your Deriv authorization expired. Please sign in again on auth.deriv.com.', 'error');
      } else {
        logActivity('Reconnect attempt failed', message, 'error');
        if (state.reconnectInGrace) {
          state.account = targetAccount;
          scheduleAutoReconnect(false);
        } else {
          state.account = null;
          setConnectionState('error', state.authMode ? 'Reconnect failed' : 'Not connected');
        }
      }
    } finally {
      state.reconnecting = false;
    }
  }

  async function handleBrowserWake({ throttleMs = 0 } = {}) {
    if (state.manualDisconnect) return;
    const now = Date.now();
    if (throttleMs > 0 && now - state.lastWakeCheckAt < throttleMs) return;
    state.lastWakeCheckAt = now;

    if (state.connected || state.reconnectInGrace || state.lastAccount) {
      await maybeAutoReconnect();
      return;
    }

    if (state.oauthInitInFlight || state.sessionRestoreInFlight || connectPromptOpen) return;

    if (!state.connecting && !state.reconnecting && !state.authMode && loadSavedLastAccount()) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      state.sessionRestoreInFlight = true;
      try {
        const restored = await restoreOAuthSessionWithRetry(2);
        if (restored.authenticated && restored.accounts && restored.accounts.length) {
          await autoReconnectSavedAccount(restored.accounts);
        }
      } finally {
        state.sessionRestoreInFlight = false;
      }
      return;
    }

    if (state.authMode === 'oauth' && !state.connected && !state.connecting && !state.reconnecting && !state.manualDisconnect && loadSavedLastAccount()) {
      await autoReconnectSavedAccount(state.accounts);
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
        updateDTraderTopbar();
        updateDTraderActionButtons();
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
        if (state.authMode === 'oauth' && state.account && !state.manualDisconnect) {
          saveLastConnectedAccount(state.account);
        }
        renderRiskLockBanner();
        state.openPositions = 0;
        state.currency = accountCurrency(state.account);
        els.connectionForm.hidden = true;
        els.accountPick.hidden = true;
        els.connectedSummary.hidden = false;
        $('#connected-account-name').textContent = `${accountType === 'demo' ? 'Demo' : 'Real'} account connected`;
        $('#connected-account-detail').textContent = `${accountId}${state.currency ? ` · ${state.currency}` : ''}`;
        els.accountLabel.textContent = `${accountType === 'demo' ? 'Demo' : 'Real'} account · ${accountId}`;
        syncRiskControlInputsFromState();
        updateCurrencyLabels();
        setConnectionState(accountType, 'Connected');
        logActivity('Connected', `${accountType === 'demo' ? 'Demo' : 'Real'} account ${accountId}.`);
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
      socket.onclose = (event) => {
        window.clearTimeout(timeout);
        if (state.socket !== socket) return;
        stopPingTimer();
        clearPending(new Error('Deriv connection closed.'));
        const closeCode = event && typeof event.code === 'number' ? event.code : 0;
        const closeReason = event && event.reason ? String(event.reason) : '';
        if (state.connecting && !state.connected) {
          if (!settled) {
            settled = true;
            reject(new Error('Deriv closed the connection before it was ready. The one-time password may have expired; try again.'));
          }
          return;
        }
        if (state.connected) {
          if (state.manualDisconnect) {
            handleDisconnect('Disconnected by user.');
          } else if (state.authMode === 'oauth' && (state.account || state.lastAccount)) {
            beginGracefulReconnect(closeCode, closeReason);
          } else {
            handleDisconnect('Connection closed. Bots were stopped.');
          }
        }
      };
    });
  }

  function renderMarketsSelect(symbols, preferredSymbol = '') {
    const previousSymbol = preferredSymbol || els.market.value;
    state.symbols = symbols
      .map(normalizeSymbolItem)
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
      const portfolioIds = new Set(
        contracts.filter((c) => c && c.contract_id).map((c) => String(c.contract_id))
      );
      for (const [existingId, existingRec] of state.contracts.entries()) {
        if (existingRec && !existingRec.settled && !portfolioIds.has(existingId)) {
          state.contracts.delete(existingId);
        }
      }
      for (const bot of state.bots) {
        bot.openPositions = 0;
        bot.legsOpen = { A: 0, B: 0 };
      }
      state.openPositions = 0;
      const watchTargets = [];
      for (const contract of contracts) {
        if (!contract.contract_id) continue;
        const id = String(contract.contract_id);
        const meta = state.reconnectContractMeta.get(id);
        const existing = state.contracts.get(id);
        if (meta) {
          state.contracts.set(id, {
            ...(existing || {}),
            botId: meta.botId,
            leg: meta.leg,
            legLabel: meta.legLabel,
            trackPnl: meta.trackPnl,
            cycleId: meta.cycleId,
            runNumber: meta.runNumber ?? (existing && existing.runNumber) ?? null,
            settled: false,
            contractType: contract.contract_type || (existing && existing.contractType) || meta.contractType || 'Contract',
            symbol: contract.underlying || contract.underlying_symbol || (existing && existing.symbol) || meta.symbol || '',
            symbolName: contract.underlying || contract.underlying_symbol || (existing && existing.symbolName) || meta.symbol || 'Existing position',
            stake: Number(contract.buy_price) || (existing && existing.stake) || meta.stake || 0,
            profit: Number(contract.profit) || (existing && existing.profit) || 0,
            status: contract.status || (existing && existing.status) || 'Open',
            existing: !meta.trackPnl,
            subscriptionId: ''
          });
          state.openPositions += 1;
          if (meta.botId) {
            const ownerBot = state.bots.find((b) => b.id === meta.botId);
            if (ownerBot) {
              ownerBot.openPositions += 1;
              if (meta.leg === 'A' || meta.leg === 'B') {
                ownerBot.legsOpen[meta.leg] = (ownerBot.legsOpen[meta.leg] || 0) + 1;
              }
            }
          }
          watchTargets.push({ contractId: contract.contract_id, botId: meta.botId });
        } else if (!existing || !existing.settled) {
          if (!existing) {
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
              existing: true,
              subscriptionId: ''
            });
          } else {
            existing.subscriptionId = '';
          }
          state.openPositions += 1;
          watchTargets.push({ contractId: contract.contract_id, botId: existing && existing.botId ? existing.botId : null });
        }
      }
      for (const target of watchTargets) {
        if (state.socket !== connection || !state.connected) return;
        try {
          await watchContract(target.contractId, target.botId);
        } catch (error) {
          if (state.socket !== connection || !state.connected) return;
          logActivity('Position sync warning', `Contract #${target.contractId}: ${error.message}`, 'error');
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
      updateDTraderTopbar();
      updateDTraderActionButtons();
      return;
    }
    try {
      await refreshActiveSymbols();
      if (state.socket !== connection || !state.connected) return;
      state.dt.symbols = state.symbols.slice();
      renderDTraderMarketList();
      updateDTraderTopbar();
      logActivity('Markets ready', `${state.symbols.length} active markets loaded.`);
    } catch (error) {
      if (state.socket !== connection || !state.connected) return;
      state.sessionIssue = 'Markets unavailable';
      logActivity('Markets unavailable', error.message, 'error');
      showToast(error.message, 'error');
      setConnectionState(getAccountType(state.account), 'Connected · markets unavailable');
      updateDTraderTopbar();
      updateDTraderActionButtons();
      return;
    }
    if (!await loadMarketContracts(true)) return;
    if (state.socket !== connection || !state.connected) return;
    state.sessionIssue = '';
    state.sessionReady = true;
    setConnectionState(getAccountType(state.account), state.riskLocked ? 'Connected · risk guard active' : 'Connected');
    renderBots();
    updateSummary();
    renderDTraderPositions();
    if (state.dt.initialized) {
      subscribeDTraderFeed();
      loadDTraderContracts(state.dt.symbol);
    }
    if (state.liveMonitorBotId) {
      const blmBot = state.bots.find((b) => b.id === state.liveMonitorBotId);
      if (blmBot) subscribeBotLiveChartFeed(blmBot.symbol);
    }
    scheduleDTraderQuote();
    syncDerivProfitTable(true).catch(() => {});
  }

  function friendlyLabel(value) {
    return String(value || '').replace(/_/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  }

  function fetchPublicActiveSymbols() {
    return requestPublicData({ active_symbols: 'brief' }, 'active_symbols');
  }

  function stopPublicPingTimer() {
    if (state.publicPingTimer) {
      window.clearInterval(state.publicPingTimer);
      state.publicPingTimer = null;
    }
  }

  function startPublicPingTimer(sock) {
    stopPublicPingTimer();
    state.publicPingTimer = window.setInterval(() => {
      if (state.publicSocket !== sock || sock.readyState !== WebSocket.OPEN) {
        stopPublicPingTimer();
        return;
      }
      publicRequest({ ping: 1 }, 8000).catch(() => {});
    }, 45000);
  }

  function closePublicSocket(reason = 'Public market-data connection closed.') {
    stopPublicPingTimer();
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
          startPublicPingTimer(socket);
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
        if (response.req_id && state.publicPending.has(response.req_id)) {
          const pending = state.publicPending.get(response.req_id);
          state.publicPending.delete(response.req_id);
          if (response.error) {
            const err = new Error(response.error.message || 'Deriv public data request failed.');
            err.isApiError = true;
            err.code = response.error.code || '';
            pending.reject(err);
            return;
          }
          if (pending.resultField) {
            if (response[pending.resultField] === undefined) {
              pending.reject(new Error(`Deriv returned an unexpected ${pending.resultField} response.`));
              return;
            }
            pending.resolve(response[pending.resultField]);
          } else {
            pending.resolve(response);
          }
          return;
        }
        if ((response.msg_type === 'tick' && response.tick) || (response.msg_type === 'ohlc' && response.ohlc)) {
          handleDTraderFeedMessage(response);
        }
        if (response.msg_type === 'tick' && response.tick) {
          handleBotLiveChartTick(response.tick);
        }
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
          stopPublicPingTimer();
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

  async function requestPublicData(payload, resultField = null, timeoutMs = 12000) {
    const socket = await ensurePublicSocket();
    const reqId = ++state.requestSequence;
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        state.publicPending.delete(reqId);
        reject(new Error('Deriv public market request timed out.'));
      }, timeoutMs);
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

  function publicRequest(payload, timeoutMs = 12000) {
    return requestPublicData(payload, null, timeoutMs);
  }

  async function loadMarketContracts(notify = true) {
    const requestId = ++state.marketRequestSequence;
    const symbol = els.market.value;
    state.sessionReady = false;
    state.sessionIssue = '';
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
      if (notify) logActivity('Contract types ready', `${state.marketContracts.length} contract choices loaded for ${symbol}.`);
      return true;
    } catch (error) {
      if (requestId !== state.marketRequestSequence) return false;
      state.sessionIssue = 'Contract types unavailable';
      state.sessionReady = false;
      setConnectionState(getAccountType(state.account), 'Connected · contract types unavailable');
      renderContractChoices();
      renderBots();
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

  function isRiseFallContract(metadata, targetType) {
    if (!metadata || metadata.contract_type !== targetType) return false;
    if (metadata.contract_category === 'higherlower' || metadata.barrier_category === 'euro_non_atm') return false;
    if (metadata.contract_category === 'callput') return true;
    return !(Number(metadata.barriers) > 0) || String(metadata.barrier || '') === '+0.0' || Number(metadata.barrier) === 0;
  }

  function isHigherLowerContract(metadata, targetType) {
    if (!metadata || metadata.contract_type !== targetType) return false;
    if (metadata.contract_category === 'higherlower' || metadata.barrier_category === 'euro_non_atm') return true;
    return metadata.contract_category !== 'callput' && Number(metadata.barriers) > 0 && String(metadata.barrier || '') !== '+0.0';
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
      for (const legA of supportedOptions.filter((m) => isRiseFallContract(m, 'CALL'))) {
        const legB = supportedOptions.find((m) => isRiseFallContract(m, 'PUT') && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Rise', 'Fall');
      }
    } else if (normalized === 'rise_fall_equal') {
      for (const legA of supportedOptions.filter((m) => m.contract_type === 'CALLE')) {
        const legB = supportedOptions.find((m) => m.contract_type === 'PUTE' && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Rise · Equal', 'Fall · Equal');
      }
    } else if (normalized === 'higher_lower') {
      for (const legA of supportedOptions.filter((m) => m.contract_type === 'HIGHER')) {
        const legB = supportedOptions.find((m) => m.contract_type === 'LOWER' && m.expiry_type === legA.expiry_type);
        addPair(legA, legB, 'Higher', 'Lower');
      }
      for (const legA of supportedOptions.filter((m) => isHigherLowerContract(m, 'CALL'))) {
        const legB = supportedOptions.find((m) => isHigherLowerContract(m, 'PUT') && m.expiry_type === legA.expiry_type);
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
    const cType = metadata.contract_type;
    if (['callput', 'callputequal', 'updown', 'asian', 'reset', 'run', 'turbos'].includes(category)) return 0;
    if (cType === 'CALLE' || cType === 'PUTE' || cType === 'DIGITEVEN' || cType === 'DIGITODD') return 0;
    if (category === 'higherlower' || metadata.barrier_category === 'euro_non_atm') {
      return Math.max(1, Number(metadata.barriers) || 1);
    }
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

  function proposalRequest(plan) {
    const request = {
      proposal: 1,
      amount: plan.stake,
      basis: plan.basis || 'stake',
      contract_type: plan.contractType,
      currency: state.currency,
      duration: plan.duration,
      duration_unit: plan.durationUnit,
      underlying_symbol: plan.symbol
    };
    if (plan.barrier !== undefined && plan.barrier !== null && plan.barrier !== '') {
      request.barrier = String(plan.barrier);
    }
    if (plan.barrierTwo !== undefined && plan.barrierTwo !== null && plan.barrierTwo !== '') {
      request.barrier2 = String(plan.barrierTwo);
    }
    if (plan.contractType === 'TICKHIGH' || plan.contractType === 'TICKLOW') {
      request.selected_tick = plan.duration;
    }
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

  const PROPOSAL_PACE_MS = 650;
  const PROPOSAL_WINDOW_MS = 60000;
  const PROPOSAL_WINDOW_MAX = 22;
  let proposalQueueChain = Promise.resolve();
  let lastProposalSentAt = 0;
  const proposalSendTimestamps = [];

  async function requestProposalWithRetry(plan, retries = 2) {
    const req = proposalRequest(plan);
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
        throw new Error('Deriv connection is not open.');
      }
      let release;
      const prev = proposalQueueChain;
      proposalQueueChain = new Promise((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
          throw new Error('Deriv connection is not open.');
        }
        const now = Date.now();
        while (proposalSendTimestamps.length && proposalSendTimestamps[0] <= now - PROPOSAL_WINDOW_MS) {
          proposalSendTimestamps.shift();
        }
        let waitUntil = Math.max(lastProposalSentAt + PROPOSAL_PACE_MS, state.rateLimitUntil || 0);
        if (proposalSendTimestamps.length >= PROPOSAL_WINDOW_MAX) {
          waitUntil = Math.max(waitUntil, proposalSendTimestamps[0] + PROPOSAL_WINDOW_MS + 150);
        }
        const waitMs = waitUntil - now;
        if (waitMs > 0) {
          await sleep(waitMs);
        }
        if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
          throw new Error('Deriv connection is not open.');
        }
        const sentAt = Date.now();
        while (proposalSendTimestamps.length && proposalSendTimestamps[0] <= sentAt - PROPOSAL_WINDOW_MS) {
          proposalSendTimestamps.shift();
        }
        proposalSendTimestamps.push(sentAt);
        lastProposalSentAt = sentAt;
      } finally {
        release();
      }
      try {
        return await socketRequest(req);
      } catch (error) {
        if (isRateLimitError(error)) {
          state.rateLimitUntil = Math.max(state.rateLimitUntil || 0, Date.now() + 6000 * (attempt + 1));
          if (attempt < retries) {
            await sleep(4000 * (attempt + 1));
            if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
              throw new Error('Deriv connection is not open.');
            }
            continue;
          }
        }
        throw error;
      }
    }
    throw new Error('Deriv proposal request failed after retry.');
  }

  async function fetchBotProposal(plan) {
    const response = await requestProposalWithRetry(plan, 2);
    return parseProposalQuote(response, plan);
  }

  const DTRADER_TRADE_SPECS = {
    higher_lower: { label: 'Higher / Lower', legALabel: 'Higher', legBLabel: 'Lower' },
    rise_fall: { label: 'Rise / Fall', legALabel: 'Rise', legBLabel: 'Fall' },
    even_odd: { label: 'Even / Odd', legALabel: 'Even', legBLabel: 'Odd' },
    over_under: { label: 'Over / Under', legALabel: 'Over', legBLabel: 'Under' },
    touch_no_touch: { label: 'Touch / No Touch', legALabel: 'Touch', legBLabel: 'No Touch' },
    matches_differs: { label: 'Matches / Differs', legALabel: 'Matches', legBLabel: 'Differs' }
  };

  function getDTraderPairsForType(contracts, tradeType, allowEquals = false) {
    const list = (Array.isArray(contracts) ? contracts : []).filter((item) => item.supported);
    const pairs = [];
    const seen = new Set();

    const pushPair = (legA, legB, legALabel, legBLabel) => {
      if (!legA || !legB || seen.has(legA.expiry_type)) return;
      seen.add(legA.expiry_type);
      pairs.push({ expiryType: legA.expiry_type, legA, legB, legALabel, legBLabel });
    };

    if (tradeType === 'rise_fall') {
      if (allowEquals) {
        for (const a of list.filter((m) => m.contract_type === 'CALLE')) {
          const b = list.find((m) => m.contract_type === 'PUTE' && m.expiry_type === a.expiry_type);
          pushPair(a, b, 'Rise', 'Fall');
        }
      }
      if (!pairs.length) {
        for (const a of list.filter((m) => isRiseFallContract(m, 'CALL'))) {
          const b = list.find((m) => isRiseFallContract(m, 'PUT') && m.expiry_type === a.expiry_type);
          pushPair(a, b, 'Rise', 'Fall');
        }
      }
    } else if (tradeType === 'higher_lower') {
      for (const a of list.filter((m) => m.contract_type === 'HIGHER')) {
        const b = list.find((m) => m.contract_type === 'LOWER' && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Higher', 'Lower');
      }
      for (const a of list.filter((m) => isHigherLowerContract(m, 'CALL'))) {
        const b = list.find((m) => isHigherLowerContract(m, 'PUT') && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Higher', 'Lower');
      }
    } else if (tradeType === 'even_odd') {
      for (const a of list.filter((m) => m.contract_type === 'DIGITEVEN')) {
        const b = list.find((m) => m.contract_type === 'DIGITODD' && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Even', 'Odd');
      }
    } else if (tradeType === 'over_under') {
      for (const a of list.filter((m) => m.contract_type === 'DIGITOVER')) {
        const b = list.find((m) => m.contract_type === 'DIGITUNDER' && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Over', 'Under');
      }
    } else if (tradeType === 'touch_no_touch') {
      for (const a of list.filter((m) => m.contract_type === 'ONETOUCH')) {
        const b = list.find((m) => m.contract_type === 'NOTOUCH' && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Touch', 'No Touch');
      }
    } else if (tradeType === 'matches_differs') {
      for (const a of list.filter((m) => m.contract_type === 'DIGITMATCH')) {
        const b = list.find((m) => m.contract_type === 'DIGITDIFF' && m.expiry_type === a.expiry_type);
        pushPair(a, b, 'Matches', 'Differs');
      }
    }

    return pairs;
  }

  function getDTraderSupportedTradeTypes(contracts) {
    return Object.keys(DTRADER_TRADE_SPECS).filter(
      (type) => getDTraderPairsForType(contracts, type, false).length > 0
    );
  }

  function getDTraderUnitBounds(pairs, unit) {
    const expiryTarget = unit === 't' ? 'tick' : 'intraday';
    const pair = pairs.find((p) => p.expiryType === expiryTarget);
    if (!pair) return null;
    const rA = durationRange(pair.legA);
    const rB = durationRange(pair.legB);
    const bA = rA ? unitDurationBounds(rA, unit) : (unit === 't' ? { min: 1, max: 10, valid: true } : { min: 15, max: 3600, valid: true });
    const bB = rB ? unitDurationBounds(rB, unit) : (unit === 't' ? { min: 1, max: 10, valid: true } : { min: 15, max: 3600, valid: true });
    if (!bA.valid || !bB.valid) return null;
    const min = Math.max(1, bA.min, bB.min);
    const max = Math.min(unit === 't' ? 10 : 86400, bA.max, bB.max);
    if (max < min) return null;
    return { min, max, pair };
  }

  function getDTraderActivePair() {
    const pairs = getDTraderPairsForType(state.dt.contracts, state.dt.tradeType, state.dt.allowEquals);
    const bounds = getDTraderUnitBounds(pairs, state.dt.durationUnit);
    return bounds ? bounds.pair : (pairs[0] || null);
  }

  function getDefaultDtDuration(tradeType) {
    if (tradeType === 'higher_lower') return 10;
    if (tradeType === 'rise_fall' || tradeType === 'touch_no_touch') return 5;
    return 1;
  }

  function formatSignedDtBarrier(rawBarrier, targetSide = null) {
    const trimmed = String(rawBarrier ?? '').trim();
    if (!/^[+-]/.test(trimmed)) return '';
    const magnitude = trimmed.slice(1);
    if (magnitude === '' || /^[+-]/.test(magnitude) || !Number.isFinite(Number(magnitude))) {
      return '';
    }
    if (targetSide === 'A') return `+${magnitude}`;
    if (targetSide === 'B') return `-${magnitude}`;
    if (targetSide === null) return `${trimmed.startsWith('+') ? '-' : '+'}${magnitude}`;
    return '';
  }

  function getDefaultDtBarrier(pair, tradeType, side) {
    if (tradeType !== 'higher_lower' && tradeType !== 'touch_no_touch') return '';
    const leg = side === 'B' ? (pair && pair.legB) : (pair && pair.legA);
    const raw = leg && (leg.barrier ?? (side === 'B' ? leg.low_barrier : leg.high_barrier));
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
      const trimmedRaw = String(raw).trim();
      if (tradeType === 'higher_lower' && /^[+-]/.test(trimmedRaw)) {
        return formatSignedDtBarrier(trimmedRaw, side) || trimmedRaw;
      }
      return trimmedRaw;
    }
    if (tradeType === 'higher_lower') return side === 'B' ? '-0.78' : '+0.78';
    return '+0.78';
  }

  function resolveHigherLowerHedgeBarriers(rawBarrier, pair) {
    const trimmed = String(rawBarrier ?? '').trim();
    let higherBarrier = '';
    let lowerBarrier = '';
    if (!trimmed) {
      higherBarrier = getDefaultDtBarrier(pair, 'higher_lower', 'A');
      lowerBarrier = getDefaultDtBarrier(pair, 'higher_lower', 'B');
    } else if (/^[+-]/.test(trimmed)) {
      higherBarrier = formatSignedDtBarrier(trimmed, 'A');
      lowerBarrier = formatSignedDtBarrier(trimmed, 'B');
    } else {
      const num = Number(trimmed);
      if (Number.isFinite(num)) {
        if (
          Number.isFinite(state.dt.lastPrice) &&
          state.dt.lastPrice > 0 &&
          Math.abs(num - state.dt.lastPrice) < Math.abs(state.dt.lastPrice) * 0.25
        ) {
          const diff = Math.abs(num - state.dt.lastPrice);
          const pip = Number.isInteger(state.dt.pipSize) ? state.dt.pipSize : 2;
          higherBarrier = (state.dt.lastPrice + diff).toFixed(pip);
          lowerBarrier = (state.dt.lastPrice - diff).toFixed(pip);
        } else {
          higherBarrier = `+${trimmed}`;
          lowerBarrier = `-${trimmed}`;
        }
      }
    }
    if (
      !higherBarrier ||
      !lowerBarrier ||
      !Number.isFinite(Number(higherBarrier)) ||
      !Number.isFinite(Number(lowerBarrier))
    ) {
      return { higherBarrier: '', lowerBarrier: '', error: 'Enter a numeric barrier.' };
    }
    return { higherBarrier, lowerBarrier, error: '' };
  }

  async function loadDTraderContracts(symbol) {
    const seq = ++state.dt.contractsSeq;
    if (!symbol) {
      state.dt.contracts = [];
      syncDTraderOrderTicket(false);
      return;
    }
    try {
      const response = await requestPublicData({ contracts_for: symbol }, 'contracts_for');
      if (seq !== state.dt.contractsSeq || state.dt.symbol !== symbol) return;
      const available = response && response.available;
      if (!Array.isArray(available)) throw new Error('Contract availability missing.');
      state.dt.contracts = available.map((item, idx) => ({
        ...item,
        supported: item.expiry_type !== 'no_expiry' && SUPPORTED_CONTRACT_TYPES.has(item.contract_type),
        optionKey: `${item.contract_type}:${item.expiry_type}:${idx}`
      }));
      syncDTraderOrderTicket(true);
      scheduleDTraderQuote();
    } catch (error) {
      if (seq !== state.dt.contractsSeq) return;
      state.dt.contracts = [];
      syncDTraderOrderTicket(false);
      setDtQuoteStatus(`Contracts unavailable: ${error.message}`, 'is-error');
    }
  }

  function syncDTraderOrderTicket(resetDefaults = false) {
    const supportedTypes = getDTraderSupportedTradeTypes(state.dt.contracts);
    if (els.dtTradeTypeSelect) {
      for (const option of els.dtTradeTypeSelect.options) {
        const ok = supportedTypes.includes(option.value);
        option.disabled = supportedTypes.length > 0 && !ok;
      }
      if (supportedTypes.length && !supportedTypes.includes(state.dt.tradeType)) {
        state.dt.tradeType = supportedTypes.includes('higher_lower')
          ? 'higher_lower'
          : (supportedTypes.includes('rise_fall') ? 'rise_fall' : supportedTypes[0]);
      }
      els.dtTradeTypeSelect.value = state.dt.tradeType;
    }

    const equalPairs = state.dt.tradeType === 'rise_fall'
      ? getDTraderPairsForType(state.dt.contracts, 'rise_fall', true)
      : [];
    const supportsEquals = state.dt.tradeType === 'rise_fall' && equalPairs.some((p) => p.legA.contract_type === 'CALLE');
    if (!supportsEquals) state.dt.allowEquals = false;
    if (els.dtEqualsRow) els.dtEqualsRow.hidden = !supportsEquals;
    if (els.dtAllowEquals) els.dtAllowEquals.checked = Boolean(state.dt.allowEquals);

    const pairs = getDTraderPairsForType(state.dt.contracts, state.dt.tradeType, state.dt.allowEquals);
    const unitBounds = {
      t: getDTraderUnitBounds(pairs, 't'),
      s: getDTraderUnitBounds(pairs, 's'),
      m: getDTraderUnitBounds(pairs, 'm')
    };

    const availableUnits = ['t', 's', 'm'].filter((u) => Boolean(unitBounds[u]));
    if (resetDefaults) {
      state.dt.durationUnit = availableUnits.includes('t') ? 't' : (availableUnits[0] || 't');
    } else if (availableUnits.length && !availableUnits.includes(state.dt.durationUnit)) {
      state.dt.durationUnit = availableUnits[0];
    }

    if (els.dtDurationUnit) {
      for (const option of els.dtDurationUnit.options) {
        const u = option.value;
        const available = availableUnits.length === 0 ? u === 't' : Boolean(unitBounds[u]);
        option.disabled = !available;
      }
      els.dtDurationUnit.value = state.dt.durationUnit;
    }

    const activeBounds = unitBounds[state.dt.durationUnit] || { min: 1, max: 10, pair: pairs[0] || null };
    const safeMin = Math.max(1, activeBounds.min);
    const safeMax = Math.max(safeMin, activeBounds.max);
    let dur = resetDefaults && state.dt.durationUnit === 't'
      ? getDefaultDtDuration(state.dt.tradeType)
      : (resetDefaults ? safeMin : Math.floor(Number(state.dt.duration) || safeMin));
    if (dur < safeMin) dur = safeMin;
    if (dur > safeMax) dur = safeMax;
    state.dt.duration = dur;

    if (els.dtDurationInput) {
      els.dtDurationInput.min = String(safeMin);
      els.dtDurationInput.max = String(safeMax);
      if (document.activeElement !== els.dtDurationInput) {
        els.dtDurationInput.value = String(dur);
      }
    }

    if (els.dtStakeInput && document.activeElement !== els.dtStakeInput) {
      els.dtStakeInput.value = String(state.dt.stake);
    }

    const tt = state.dt.tradeType;
    const spec = DTRADER_TRADE_SPECS[tt] || DTRADER_TRADE_SPECS.higher_lower;
    const isSideB = state.dt.activeSide === 'B';
    if (els.dtSideA) {
      els.dtSideA.textContent = spec.legALabel;
      els.dtSideA.classList.toggle('is-active', !isSideB);
      els.dtSideA.setAttribute('aria-selected', !isSideB ? 'true' : 'false');
    }
    if (els.dtSideB) {
      els.dtSideB.textContent = spec.legBLabel;
      els.dtSideB.classList.toggle('is-active', isSideB);
      els.dtSideB.setAttribute('aria-selected', isSideB ? 'true' : 'false');
    }

    const showBarriers = tt === 'higher_lower' || tt === 'touch_no_touch';
    const showDigits = tt === 'over_under' || tt === 'matches_differs';
    if (els.dtBarrierCard) els.dtBarrierCard.hidden = !showBarriers;
    if (els.dtBarrierLabel) {
      els.dtBarrierLabel.textContent = tt === 'higher_lower'
        ? (isSideB ? 'Lower barrier' : 'Higher barrier')
        : 'Barrier';
    }
    if (resetDefaults) {
      state.dt.barrier = showBarriers ? getDefaultDtBarrier(activeBounds.pair, tt, state.dt.activeSide) : '';
    }
    if (els.dtBarrierInput && document.activeElement !== els.dtBarrierInput) {
      els.dtBarrierInput.value = state.dt.barrier;
    }

    if (els.dtDigitCard) els.dtDigitCard.hidden = !showDigits;
    if (els.dtDigitGrid) {
      for (const btn of els.dtDigitGrid.querySelectorAll('[data-dt-digit]')) {
        btn.classList.toggle('is-active', Number(btn.dataset.dtDigit) === Number(state.dt.digit));
      }
    }

    const activeLabel = isSideB ? spec.legBLabel : spec.legALabel;
    if (els.dtBuyButton) {
      els.dtBuyButton.classList.toggle('is-side-a', !isSideB);
      els.dtBuyButton.classList.toggle('is-side-b', isSideB);
    }
    if (els.dtBuyTitle) {
      els.dtBuyTitle.textContent = `Buy ${activeLabel}`;
    }

    syncDTraderChartOverlays();
    updateDTraderActionButtons();
  }

  function buildDTraderProposalPlan(side = state.dt.activeSide, options = {}) {
    const symbol = state.dt.symbol;
    const symList = state.dt.symbols.length ? state.dt.symbols : state.symbols;
    const symbolInfo = symList.find((item) => item.symbol === symbol);
    if (!symbol) return { plan: null, error: 'Choose a Deriv market.' };
    if (symbolInfo && !symbolInfo.exchangeOpen) return { plan: null, error: 'This market is currently closed.' };

    const pair = getDTraderActivePair();
    if (!pair) return { plan: null, error: 'Selected trade type is unavailable on this market.' };

    const duration = Math.floor(Number(state.dt.duration));
    const durationUnit = state.dt.durationUnit;
    if (!Number.isInteger(duration) || duration < 1 || !['t', 's', 'm'].includes(durationUnit)) {
      return { plan: null, error: 'Enter a valid duration.' };
    }

    const amount = Number(state.dt.stake);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { plan: null, error: 'Enter a valid stake amount.' };
    }

    let barrier = '';
    if (state.dt.tradeType === 'higher_lower' || state.dt.tradeType === 'touch_no_touch') {
      const override = options && options.barrierOverride !== undefined && options.barrierOverride !== null
        ? String(options.barrierOverride).trim()
        : '';
      barrier = override !== ''
        ? override
        : (side === state.dt.activeSide
          ? String(state.dt.barrier || '').trim()
          : getDefaultDtBarrier(pair, state.dt.tradeType, side));
      if (!barrier || !Number.isFinite(Number(barrier))) {
        return { plan: null, error: 'Enter a numeric barrier.' };
      }
    } else if (state.dt.tradeType === 'over_under' || state.dt.tradeType === 'matches_differs') {
      barrier = String(Math.max(0, Math.min(9, Math.floor(Number(state.dt.digit) || 0))));
    }

    const isSideB = side === 'B';
    const leg = isSideB ? pair.legB : pair.legA;
    const label = isSideB ? pair.legBLabel : pair.legALabel;
    const symbolName = symbolInfo ? symbolInfo.name : symbol;

    return {
      plan: {
        legKey: isSideB ? 'B' : 'A',
        contractType: leg.contract_type,
        label,
        stake: amount,
        basis: 'stake',
        symbol,
        symbolName,
        duration,
        durationUnit,
        barrier,
        barrierTwo: ''
      },
      error: ''
    };
  }

  function setDtQuoteStatus(message = '', toneClass = '') {
    if (!els.dtQuoteStatus) return;
    els.dtQuoteStatus.textContent = message;
    els.dtQuoteStatus.className = `dt-ticket-status${toneClass ? ` ${toneClass}` : ''}`;
    els.dtQuoteStatus.hidden = !message;
  }

  function renderDTraderQuote() {
    const curr = state.currency || 'USD';
    const spec = DTRADER_TRADE_SPECS[state.dt.tradeType] || DTRADER_TRADE_SPECS.higher_lower;
    const isSideB = state.dt.activeSide === 'B';
    const fallbackLabel = isSideB ? spec.legBLabel : spec.legALabel;
    const q = state.dt.quote;

    if (els.dtBuyTitle) {
      els.dtBuyTitle.textContent = `Buy ${q ? q.label : fallbackLabel}`;
    }

    if (els.dtBuyPayout) {
      if (!state.connected || !state.sessionReady) {
        els.dtBuyPayout.textContent = 'Connect account to trade';
      } else if (q) {
        els.dtBuyPayout.textContent = `Payout ${formatMoney(q.payout, curr)}`;
      } else {
        els.dtBuyPayout.textContent = 'Payout —';
      }
    }

    updateDTraderActionButtons();
  }

  function updateDTraderActionButtons() {
    const readyBase = state.connected && state.sessionReady && !state.riskLocked && !state.dt.busy && !state.dt.auto.running;
    const freeSlots = state.maxPositions - state.openPositions - state.pendingPurchases;
    if (els.dtBuyButton) {
      els.dtBuyButton.disabled = !(readyBase && state.dt.quote && freeSlots >= 1);
    }
    if (els.dtHedgeButton) {
      const hedgePlanReady = !buildDTraderHedgePlans().error;
      els.dtHedgeButton.disabled = !(readyBase && freeSlots >= 2 && getDTraderActivePair() && hedgePlanReady);
    }
  }

  async function refreshDTraderQuote(seq) {
    if (!state.connected || !state.sessionReady) {
      state.dt.quote = null;
      state.dt.quoteTimestamp = 0;
      renderDTraderQuote();
      setDtQuoteStatus('');
      return;
    }

    const { plan, error } = buildDTraderProposalPlan();
    if (error || !plan) {
      state.dt.quote = null;
      state.dt.quoteTimestamp = 0;
      renderDTraderQuote();
      setDtQuoteStatus(error || 'Proposal unavailable.', 'is-error');
      return;
    }

    setDtQuoteStatus('');
    try {
      const response = await requestProposalWithRetry(plan, 1);
      if (seq !== state.dt.quoteSeq || !state.connected) return;
      const quote = parseProposalQuote(response, plan);
      state.dt.quote = quote;
      state.dt.quoteTimestamp = Date.now();
      renderDTraderQuote();
      setDtQuoteStatus('');
    } catch (err) {
      if (seq !== state.dt.quoteSeq) return;
      state.dt.quote = null;
      state.dt.quoteTimestamp = 0;
      renderDTraderQuote();
      setDtQuoteStatus(err.message || 'Live quote unavailable.', 'is-error');
    }
  }

  function scheduleDTraderQuote() {
    const seq = ++state.dt.quoteSeq;
    if (state.dt.quoteTimer) {
      window.clearTimeout(state.dt.quoteTimer);
      state.dt.quoteTimer = null;
    }
    if (!state.connected || !state.sessionReady) {
      state.dt.quote = null;
      state.dt.quoteTimestamp = 0;
      renderDTraderQuote();
      setDtQuoteStatus('');
      return;
    }
    state.dt.quoteTimer = window.setTimeout(() => {
      state.dt.quoteTimer = null;
      refreshDTraderQuote(seq);
    }, 220);
  }

  function quoteMatchesPlan(quote, plan) {
    return Boolean(
      quote && plan &&
      quote.symbol === plan.symbol &&
      quote.contractType === plan.contractType &&
      quote.duration === plan.duration &&
      quote.durationUnit === plan.durationUnit &&
      quote.stake === plan.stake &&
      String(quote.barrier || '') === String(plan.barrier || '')
    );
  }

  function buildDTraderHedgePlans() {
    if (state.dt.tradeType === 'higher_lower') {
      const pair = getDTraderActivePair();
      if (!pair) {
        const missing = buildDTraderProposalPlan('A');
        return { plans: null, error: missing.error || 'Selected trade type is unavailable on this market.' };
      }
      const resolved = resolveHigherLowerHedgeBarriers(state.dt.barrier, pair);
      if (resolved.error) return { plans: null, error: resolved.error };
      const resA = buildDTraderProposalPlan('A', { barrierOverride: resolved.higherBarrier });
      if (resA.error || !resA.plan) return { plans: null, error: resA.error || 'Check trade parameters.' };
      const resB = buildDTraderProposalPlan('B', { barrierOverride: resolved.lowerBarrier });
      if (resB.error || !resB.plan) return { plans: null, error: resB.error || 'Check trade parameters.' };
      return { plans: [resA.plan, resB.plan], error: '' };
    }
    const plans = [];
    for (const side of ['A', 'B']) {
      const result = buildDTraderProposalPlan(side);
      if (result.error || !result.plan) return result;
      plans.push(result.plan);
    }
    return { plans, error: '' };
  }

  function recordManualDTraderPurchase(quote, bought) {
    const contractId = String(bought.contract_id);
    const nowEpoch = Math.floor(Date.now() / 1000);
    const durSec = quote.durationUnit === 's'
      ? quote.duration
      : (quote.durationUnit === 'm' ? quote.duration * 60 : null);
    const estimatedExpiry = durSec ? nowEpoch + durSec : null;
    const buyCost = Number.isFinite(Number(bought.buy_price)) ? Number(bought.buy_price) : quote.askPrice;
    const payoutVal = toFiniteNum(bought.payout) ?? toFiniteNum(quote.payout);

    state.recentSettledContracts = state.recentSettledContracts.filter(
      (item) => item && item.symbol !== quote.symbol
    );

    state.contracts.set(contractId, {
      contractId,
      botId: null,
      settled: false,
      trackPnl: true,
      manual: true,
      isManual: true,
      label: quote.label,
      contractType: quote.contractType,
      symbol: quote.symbol,
      symbolName: quote.symbolName,
      stake: buyCost,
      buyPrice: buyCost,
      payout: payoutVal,
      barrier: quote.barrier,
      barrierTwo: quote.barrierTwo,
      highBarrier: null,
      lowBarrier: null,
      dateStart: nowEpoch,
      dateExpiry: estimatedExpiry,
      expiry: estimatedExpiry,
      entryPrice: null,
      entryEpoch: null,
      exitPrice: null,
      exitEpoch: null,
      tickCount: quote.durationUnit === 't' ? quote.duration : null,
      duration: quote.duration ?? null,
      durationUnit: quote.durationUnit || '',
      longcode: bought.longcode ? String(bought.longcode) : '',
      tickStream: [],
      profit: 0,
      status: 'open',
      isSold: false,
      isExpired: false,
      leg: quote.legKey || null,
      existing: false,
      isValidToSell: false,
      bidPrice: null,
      currentSpot: null,
      currentSpotTime: null,
      pipSize: state.dt.pipSize,
      subscriptionId: ''
    });

    logActivity('Manual contract purchased', `${quote.label} · ${quote.symbolName} · ${formatMoney(buyCost, state.currency)} · #${contractId}`, 'trade');
    watchContractWithRetry(contractId, null).catch((watchError) => {
      logActivity('Position update unavailable', `Contract #${contractId}: ${watchError.message}. Check it in Deriv.`, 'error');
    });
    return contractId;
  }

  async function executeDTraderOrders(plans, isHedge = false, options = {}) {
    if (state.dt.busy) return;
    if (!state.connected || !state.sessionReady) {
      return showToast('Connect a Deriv account in Overview before placing trades.', 'error');
    }
    if (state.riskLocked) {
      return showToast('The session risk guard has stopped new trades.', 'error');
    }
    if (state.dt.busy) {
      return showToast('Wait for the current manual trade to finish.', 'error');
    }
    if (checkSessionRiskGuard(true)) return;
    if (!Array.isArray(plans) || !plans.length) {
      return showToast('Check trade parameters.', 'error');
    }

    const requiredSlots = plans.length;
    if (state.openPositions + state.pendingPurchases + requiredSlots > state.maxPositions) {
      return showToast(`Position limit reached (${state.maxPositions}).`, 'error');
    }

    const stakeRange = getEffectiveStakeRange(null);
    if (stakeRange.conflict) {
      return showToast('Stake range conflict in Risk Controls: minimum stake exceeds maximum stake.', 'error');
    }
    if (stakeRange.hasCustomMin && plans.some((plan) => plan.stake < stakeRange.minStake - 1e-9)) {
      return showToast(`Stake is below your Risk Controls minimum (${formatMoney(stakeRange.minStake, stakeRange.currency)}).`, 'error');
    }
    if (stakeRange.hasMax && plans.some((plan) => plan.stake > stakeRange.maxStake + 1e-9)) {
      return showToast(`Stake exceeds your Risk Controls maximum (${formatMoney(stakeRange.maxStake, stakeRange.currency)}).`, 'error');
    }

    const connection = state.socket;
    const accountType = getAccountType(state.account);
    const previewQuotes = plans.map((plan) => (
      !isHedge && plan.legKey === state.dt.activeSide && quoteMatchesPlan(state.dt.quote, plan) ? state.dt.quote : null
    ));

    state.dt.busy = true;
    let reservedSlots = 0;
    let driftAborted = false;
    updateSummary();
    updateDTraderActionButtons();

    try {
      if (accountType === 'real' && options.confirmReal !== false) {
        const orderSummary = plans.map((plan, index) => {
          const quote = previewQuotes[index];
          return quote
            ? `${plan.label}: ${formatMoney(quote.askPrice, state.currency)} stake → ${formatMoney(quote.payout, state.currency)} payout`
            : `${plan.label}: ${formatMoney(plan.stake, state.currency)} stake · ${plan.duration}${plan.durationUnit}`;
        }).join('\n');
        const accepted = await showConfirmModal({
          title: isHedge ? 'Place real manual hedge?' : 'Place real DTrader order?',
          message: `Execute ${isHedge ? 'a two-contract manual hedge' : 'a manual order'} on ${plans[0].symbolName} (REAL)?\n\n${orderSummary}\n\nContracts can lose the full stake.`,
          confirmLabel: isHedge ? 'Place real hedge' : 'Place real order',
          danger: true
        });
        if (!accepted) return;
      }

      if (!state.connected || state.socket !== connection || !state.sessionReady) {
        throw new Error('The Deriv connection changed before the order could be placed.');
      }
      if (state.riskLocked) throw new Error('The session risk guard stopped new trades.');
      if (options.cancelIf && options.cancelIf()) return null;
      if (state.openPositions + state.pendingPurchases + requiredSlots > state.maxPositions) {
        throw new Error('Global open-position limit reached.');
      }

      reservedSlots = requiredSlots;
      state.pendingPurchases += requiredSlots;
      updateSummary();
      updateDTraderActionButtons();

      const quoteAgeMs = Date.now() - (state.dt.quoteTimestamp || 0);
      const activeQuotes = await Promise.all(plans.map(async (plan, index) => {
        const previewQuote = previewQuotes[index];
        if (previewQuote && quoteAgeMs < 4000) return previewQuote;
        const freshQuote = parseProposalQuote(await requestProposalWithRetry(plan, 1), plan);
        if (!state.connected || state.socket !== connection) {
          throw new Error('The Deriv connection changed before the order could be placed.');
        }
        if (state.riskLocked) throw new Error('The session risk guard stopped new trades.');

        const stakeExceeded = freshQuote.askPrice > freshQuote.stake + 1e-9;
        const payoutDropped = previewQuote && Number.isFinite(previewQuote.payout) && previewQuote.payout > 0 &&
          freshQuote.payout < previewQuote.payout * 0.97;
        if (stakeExceeded || payoutDropped) {
          driftAborted = true;
          if (!isHedge && plan.legKey === state.dt.activeSide) {
            state.dt.quote = freshQuote;
            state.dt.quoteTimestamp = Date.now();
            renderDTraderQuote();
          }
          throw new Error(`Live quote drifted for ${freshQuote.label} (>3%). Order cancelled and quote refreshed.`);
        }
        return freshQuote;
      }));

      if (options.cancelIf && options.cancelIf()) return null;
      state.dt.quote = null;
      state.dt.quoteTimestamp = 0;
      const buyResults = await Promise.allSettled(activeQuotes.map((quote) => (
        socketRequest({ buy: quote.proposalId, price: quote.askPrice })
      )));
      const contractIds = [];
      let uncertainBuy = false;
      let apiErrorMessage = '';

      for (let index = 0; index < buyResults.length; index += 1) {
        const result = buyResults[index];
        const quote = activeQuotes[index];
        if (result.status === 'fulfilled') {
          const bought = result.value && result.value.buy;
          if (!bought || !bought.contract_id) {
            uncertainBuy = true;
            continue;
          }
          contractIds.push(recordManualDTraderPurchase(quote, bought));
          state.openPositions += 1;
          continue;
        }
        const buyError = result.reason;
        if (buyError && buyError.isApiError) {
          if (buyError.code === 'MarketIsClosed') handleMarketClosedError(quote.symbol);
          if (!apiErrorMessage) apiErrorMessage = buyError.message;
        } else {
          uncertainBuy = true;
          if (!apiErrorMessage) apiErrorMessage = (buyError && buyError.message) || 'Purchase could not be confirmed.';
        }
      }

      reservedSlots = 0;
      state.pendingPurchases = Math.max(0, state.pendingPurchases - requiredSlots);
      if (uncertainBuy) {
        triggerUncertainBuyLock('A manual purchase could not be confirmed. Verify open positions in Deriv before resuming.');
        throw new Error(`Manual purchase outcome is uncertain; check your Deriv positions before resuming. ${apiErrorMessage}`);
      }
      if (apiErrorMessage) throw new Error(apiErrorMessage);

      if (contractIds.length) {
        state.dt.focusedContractId = contractIds[0];
      }
      renderOpenContracts();
      renderDTraderPositions();
      syncDTraderChartOverlays();
      renderDTraderContractCard();
      updateSummary();
      refreshLiveTelemetryViews();
      showToast(isHedge
        ? `Manual hedge opened: ${contractIds.map((id) => `#${id}`).join(' + ')}.`
        : `${activeQuotes[0].label} contract #${contractIds[0]} opened.`,
        'success');
      return contractIds;
    } catch (err) {
      showToast(err.message, 'error');
      logActivity('Manual trade failed', err.message, 'error');
      return null;
    } finally {
      if (state.socket === connection) {
        if (reservedSlots > 0) {
          state.pendingPurchases = Math.max(0, state.pendingPurchases - reservedSlots);
        }
        state.dt.busy = false;
        updateSummary();
        renderOpenContracts();
        renderDTraderPositions();
        renderDTraderContractCard();
        updateDTraderActionButtons();
        refreshLiveTelemetryViews();
        if (!driftAborted && !state.dt.auto.running) scheduleDTraderQuote();
      }
    }
  }

  async function executeDTraderBuy() {
    const { plan, error } = buildDTraderProposalPlan();
    if (error || !plan) return showToast(error || 'Check trade parameters.', 'error');
    await executeDTraderOrders([plan], false);
  }

  async function executeDTraderHedge() {
    const result = buildDTraderHedgePlans();
    if (result.error || !result.plans) return showToast(result.error || 'Check trade parameters.', 'error');
    await executeDTraderOrders(result.plans, true);
  }

  function updateManualAutoUi() {
    const auto = state.dt.auto;
    if (els.dtAutoButton) {
      const label = els.dtAutoButton.querySelector('span');
      if (label) label.textContent = auto.running ? 'Stop auto trade' : 'Start auto trade';
      els.dtAutoButton.classList.toggle('is-running', auto.running);
    }
    if (els.dtAutoStatus) {
      els.dtAutoStatus.textContent = auto.running
        ? `${auto.status} · ${auto.completedRuns}/${auto.totalRuns} runs`
        : auto.status;
    }
    for (const control of [els.dtAutoMode, els.dtAutoRuns, els.dtAutoTakeProfit, els.dtAutoStopLoss]) {
      if (control) control.disabled = auto.running;
    }
  }

  function stopManualAuto(reason = 'Stopped by user.', severity = 'neutral') {
    const auto = state.dt.auto;
    if (!auto.running) return;
    auto.running = false;
    auto.status = reason;
    updateManualAutoUi();
    logActivity('Manual auto trade stopped', reason, severity === 'error' ? 'error' : 'info');
    showToast(reason, severity === 'error' ? 'error' : 'success');
  }

  async function waitForManualContracts(contractIds, durationUnit, duration) {
    const timeoutMs = ['h', 'd'].includes(durationUnit)
      ? (durationUnit === 'd' ? 26 * 60 * 60 * 1000 : 6 * 60 * 60 * 1000)
      : 30 * 60 * 1000;
    const startedAt = Date.now();
    while (state.dt.auto.running && Date.now() - startedAt < timeoutMs) {
      if (!state.connected || state.socket.readyState !== WebSocket.OPEN) {
        throw new Error('Deriv connection closed during auto trade.');
      }
      const settled = contractIds.every((id) => (
        !state.contracts.has(id) ||
        state.recentSettledContracts.some((item) => item && String(item.contractId) === String(id))
      ));
      if (settled) return;
      await sleep(500);
    }
    if (!state.dt.auto.running) return;
    throw new Error('A manual auto-trade contract did not settle in time.');
  }

  function manualAutoLimitMessage() {
    const auto = state.dt.auto;
    const pnl = Strategy.roundCurrency(state.sessionPnl - auto.initialPnl, state.currency || 'USD');
    const takeProfit = Math.max(0, Number(els.dtAutoTakeProfit && els.dtAutoTakeProfit.value) || 0);
    const stopLoss = Math.max(0, Number(els.dtAutoStopLoss && els.dtAutoStopLoss.value) || 0);
    if (takeProfit > 0 && pnl >= takeProfit) {
      return `Take-profit reached (${formatMoney(pnl, state.currency, true)}).`;
    }
    if (stopLoss > 0 && pnl <= -stopLoss) {
      return `Stop-loss reached (${formatMoney(pnl, state.currency, true)}).`;
    }
    return '';
  }

  async function runManualAutoTrade() {
    if (state.dt.auto.running) {
      stopManualAuto('Manual auto trade stopped by user.');
      return;
    }
    if (!state.connected || !state.sessionReady) {
      return showToast('Connect a Deriv account before starting auto trade.', 'error');
    }
    if (state.riskLocked) {
      return showToast('The session risk guard has stopped new trades.', 'error');
    }

    const runs = Math.floor(Number(els.dtAutoRuns && els.dtAutoRuns.value));
    const takeProfit = Math.max(0, Number(els.dtAutoTakeProfit && els.dtAutoTakeProfit.value) || 0);
    const stopLoss = Math.max(0, Number(els.dtAutoStopLoss && els.dtAutoStopLoss.value) || 0);
    const mode = els.dtAutoMode ? els.dtAutoMode.value : 'single';
    if (!Number.isInteger(runs) || runs < 1 || runs > 100) {
      return showToast('Runs must be a whole number from 1 to 100.', 'error');
    }
    if (!['single', 'hedge'].includes(mode)) {
      return showToast('Choose a valid auto-trade mode.', 'error');
    }

    const accountType = getAccountType(state.account);
    if (accountType === 'real') {
      const accepted = await showConfirmModal({
        title: 'Start real manual auto trade?',
        message: `Run ${runs} ${mode === 'hedge' ? 'hedge' : 'single-contract'} trade${runs === 1 ? '' : 's'} on ${state.dt.symbol} (REAL)?\n\nTake profit: ${takeProfit > 0 ? formatMoney(takeProfit, state.currency) : 'Off'} · Stop loss: ${stopLoss > 0 ? formatMoney(stopLoss, state.currency) : 'Off'}\n\nContracts can lose the full stake.`,
        confirmLabel: 'Start real auto trade',
        danger: true
      });
      if (!accepted) return;
    }

    const auto = state.dt.auto;
    auto.running = true;
    auto.completedRuns = 0;
    auto.totalRuns = runs;
    auto.initialPnl = state.sessionPnl;
    auto.status = 'Starting';
    updateManualAutoUi();
    logActivity('Manual auto trade started', `${runs} ${mode} run${runs === 1 ? '' : 's'} · TP ${takeProfit || 'off'} · SL ${stopLoss || 'off'}.`);

    try {
      for (let run = 1; run <= runs && auto.running; run += 1) {
        auto.status = `Run ${run} of ${runs}`;
        updateManualAutoUi();
        const result = mode === 'hedge'
          ? buildDTraderHedgePlans()
          : buildDTraderProposalPlan();
        if (result.error || !(mode === 'hedge' ? result.plans : result.plan)) {
          throw new Error(result.error || 'Check trade parameters.');
        }
        const plans = mode === 'hedge' ? result.plans : [result.plan];
        const contractIds = await executeDTraderOrders(plans, mode === 'hedge', {
          confirmReal: false,
          cancelIf: () => !auto.running
        });
        if (!contractIds || !contractIds.length) throw new Error('The current run could not be confirmed.');
        await waitForManualContracts(contractIds, plans[0].durationUnit, plans[0].duration);
        if (!auto.running) return;
        auto.completedRuns = run;
        updateManualAutoUi();

        const limitMessage = manualAutoLimitMessage();
        if (limitMessage) {
          stopManualAuto(limitMessage, 'success');
          return;
        }
      }
      if (auto.running) {
        auto.running = false;
        auto.status = `Completed ${runs} run${runs === 1 ? '' : 's'}`;
        updateManualAutoUi();
        showToast(auto.status, 'success');
        logActivity('Manual auto trade completed', auto.status);
      }
    } catch (error) {
      if (auto.running) {
        stopManualAuto(error.message || 'Manual auto trade stopped.', 'error');
      }
    } finally {
      updateDTraderActionButtons();
      scheduleDTraderQuote();
    }
  }

  async function sellContractEarly(contractId, buttonEl = null) {
    if (!state.connected || !state.socket) {
      return showToast('Connect your Deriv account before selling a contract.', 'error');
    }
    const id = String(contractId);
    const record = state.contracts.get(id);
    if (!record || record.settled) return;
    if (record.selling) return;
    record.selling = true;
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = 'Selling…';
    }
    try {
      const response = await socketRequest({ sell: Number(id), price: 0 });
      const sold = response && response.sell;
      const soldFor = sold && Number.isFinite(Number(sold.sold_for))
        ? formatMoney(Number(sold.sold_for), state.currency)
        : 'market price';
      logActivity('Contract sold early', `#${id} · Sold at ${soldFor}`, 'trade');
      showToast(`Sold contract #${id} at ${soldFor}.`, 'success');
    } catch (error) {
      record.selling = false;
      showToast(`Early sell failed: ${error.message}`, 'error');
      logActivity('Early sell failed', `#${id}: ${error.message}`, 'error');
      if (buttonEl && !record.settled) {
        buttonEl.disabled = false;
        buttonEl.textContent = record.bidPrice != null
          ? `Sell ${formatMoney(record.bidPrice, state.currency)}`
          : 'Sell';
      }
    }
  }

  function renderDTraderContractCard() {
    if (!els.dtContractCard) return;
    pruneRecentSettledContracts();
    const symbol = state.dt.symbol;

    const openForSymbol = [];
    for (const [id, record] of state.contracts) {
      if (!record.settled && record.symbol === symbol && !record.cardDismissed) {
        openForSymbol.push({ id: String(id), record });
      }
    }
    const settledForSymbol = state.recentSettledContracts
      .filter((item) => item && item.symbol === symbol)
      .map((item) => ({ id: String(item.contractId), record: item }));

    let target = null;
    const focusedId = state.dt.focusedContractId ? String(state.dt.focusedContractId) : '';
    if (openForSymbol.length) {
      target = (focusedId && openForSymbol.find((c) => c.id === focusedId))
        || openForSymbol[openForSymbol.length - 1];
    } else if (settledForSymbol.length) {
      target = (focusedId && settledForSymbol.find((c) => c.id === focusedId))
        || settledForSymbol[0];
    }

    if (!target) {
      els.dtContractCard.hidden = true;
      els.dtContractCard.classList.remove('is-winning', 'is-losing', 'is-won', 'is-lost');
      delete els.dtContractCard.dataset.contractId;
      delete els.dtContractCard.dataset.settled;
      return;
    }

    const { id, record } = target;
    const ct = String(record.contractType || '').toUpperCase();
    const status = normalizeContractStatus(record);
    const settled = Boolean(record.settled || status === 'won' || status === 'lost' || status === 'sold');
    const pip = Number.isInteger(record.pipSize) ? record.pipSize : state.dt.pipSize;
    const entryPrice = toFiniteNum(record.entryPrice);
    const refPrice = entryPrice !== null ? entryPrice : toFiniteNum(state.dt.lastPrice);
    const isDigit = /^DIGIT/.test(ct);
    const barrierVal = !isDigit ? chartBarrierPrice(refPrice, record.barrier) : null;
    let highBarrierVal = !isDigit ? chartBarrierPrice(refPrice, record.highBarrier) : null;
    let lowBarrierVal = !isDigit ? chartBarrierPrice(refPrice, record.lowBarrier ?? record.barrierTwo) : null;
    if (highBarrierVal === null && barrierVal !== null && lowBarrierVal !== null &&
        (ct === 'EXPIRYRANGE' || ct === 'EXPIRYRANGEE' || ct === 'RANGE' ||
         ct === 'EXPIRYMISS' || ct === 'EXPIRYMISSE' || ct === 'UPORDOWN')) {
      highBarrierVal = Math.max(barrierVal, lowBarrierVal);
      lowBarrierVal = Math.min(barrierVal, lowBarrierVal);
    }
    const shade = getContractShade(ct, refPrice, barrierVal, highBarrierVal, lowBarrierVal);
    const liveSpot = settled
      ? (toFiniteNum(record.exitPrice) ?? toFiniteNum(record.currentSpot))
      : (toFiniteNum(state.dt.lastPrice) ?? toFiniteNum(record.currentSpot));
    const computeItm = window.OrbitDTraderChart && typeof window.OrbitDTraderChart.computeContractITM === 'function'
      ? window.OrbitDTraderChart.computeContractITM
      : null;
    const profitNum = toFiniteNum(record.profit);
    const isWinning = computeItm
      ? computeItm({
          contractType: ct,
          shade,
          allowEquals: isAllowEqualsType(ct),
          barrier: barrierVal,
          highBarrier: highBarrierVal,
          lowBarrier: lowBarrierVal,
          entryPrice,
          currentSpot: liveSpot,
          profit: profitNum,
          status,
          settled
        }, liveSpot)
      : (profitNum !== null ? profitNum >= 0 : null);

    els.dtContractCard.hidden = false;
    els.dtContractCard.dataset.contractId = id;
    els.dtContractCard.dataset.settled = settled ? '1' : '0';
    els.dtContractCard.classList.remove('is-winning', 'is-losing', 'is-won', 'is-lost');

    if (settled) {
      const won = status === 'won' || (status !== 'lost' && (isWinning === true || (profitNum !== null && profitNum >= 0)));
      els.dtContractCard.classList.add(won ? 'is-won' : 'is-lost');
      if (els.dtCcStatus) {
        els.dtCcStatus.textContent = status === 'sold' ? 'Sold' : (won ? 'Won' : 'Lost');
      }
    } else {
      if (isWinning === true) els.dtContractCard.classList.add('is-winning');
      else if (isWinning === false) els.dtContractCard.classList.add('is-losing');
      if (els.dtCcStatus) {
        els.dtCcStatus.textContent = isWinning === true ? 'Winning' : (isWinning === false ? 'Losing' : 'Open');
      }
    }

    if (els.dtCcTitle) {
      els.dtCcTitle.textContent = record.label || CONTRACT_NAMES[ct] || ct || 'Contract';
    }

    const progress = getContractProgress(record);
    if (els.dtCcProgressText) els.dtCcProgressText.textContent = progress.text;
    if (els.dtCcProgress) {
      els.dtCcProgress.max = 100;
      els.dtCcProgress.value = progress.pct;
    }

    const curr = state.currency || 'USD';
    const stakeVal = toFiniteNum(record.buyPrice ?? record.stake);
    const payoutVal = toFiniteNum(record.payout);
    if (els.dtCcStake) els.dtCcStake.textContent = stakeVal !== null ? formatMoney(stakeVal, curr) : '—';
    if (els.dtCcPayout) els.dtCcPayout.textContent = payoutVal !== null ? formatMoney(payoutVal, curr) : '—';
    if (els.dtCcEntry) els.dtCcEntry.textContent = entryPrice !== null ? formatDtPrice(entryPrice, pip) : '—';
    if (els.dtCcBarrier) {
      if (highBarrierVal !== null && lowBarrierVal !== null) {
        els.dtCcBarrier.textContent = `${formatDtPrice(lowBarrierVal, pip)}–${formatDtPrice(highBarrierVal, pip)}`;
      } else if (barrierVal !== null) {
        els.dtCcBarrier.textContent = formatDtPrice(barrierVal, pip);
      } else if (isDigit && record.barrier !== undefined && record.barrier !== null && record.barrier !== '') {
        els.dtCcBarrier.textContent = `Digit ${record.barrier}`;
      } else if (entryPrice !== null) {
        els.dtCcBarrier.textContent = formatDtPrice(entryPrice, pip);
      } else {
        els.dtCcBarrier.textContent = '—';
      }
    }

    if (els.dtCcPnlLabel) {
      els.dtCcPnlLabel.textContent = settled ? 'Final P&L' : 'Indicative P&L';
    }
    if (els.dtCcPnl) {
      els.dtCcPnl.classList.remove('positive', 'negative');
      if (profitNum !== null) {
        els.dtCcPnl.textContent = formatMoney(profitNum, curr, true);
        els.dtCcPnl.classList.add(profitNum >= 0 ? 'positive' : 'negative');
      } else {
        els.dtCcPnl.textContent = '—';
      }
    }

    if (els.dtCcSellBtn) {
      const canSell = !settled && Boolean(record.isValidToSell);
      els.dtCcSellBtn.hidden = !canSell;
      if (canSell) {
        if (record.selling) {
          els.dtCcSellBtn.disabled = true;
          els.dtCcSellBtn.textContent = 'Selling…';
        } else {
          els.dtCcSellBtn.disabled = false;
          const bid = toFiniteNum(record.bidPrice);
          els.dtCcSellBtn.textContent = bid !== null ? `Sell ${formatMoney(bid, curr)}` : 'Sell';
        }
      }
    }
  }

  function renderDTraderPositions() {
    if (!els.dtPositionsList || !els.dtPositionsCount) return;
    pruneRecentSettledContracts();
    const openRecords = [...state.contracts.entries()]
      .filter(([, record]) => !record.settled)
      .map(([id, record]) => ({ id: String(id), record }));
    const settledRecords = state.recentSettledContracts
      .map((record) => ({ id: String(record.contractId), record }));
    const records = [...openRecords, ...settledRecords];

    if (els.dtPositionsStrip) {
      els.dtPositionsStrip.hidden = records.length === 0;
    }
    els.dtPositionsCount.textContent = String(openRecords.length);
    if (els.dtSessionPnl) {
      els.dtSessionPnl.classList.remove('is-profit', 'is-loss');
      if (state.connected) {
        els.dtSessionPnl.textContent = `Session P&L: ${formatMoney(state.sessionPnl, state.currency, true)}`;
        if (state.sessionPnl > 0) els.dtSessionPnl.classList.add('is-profit');
        else if (state.sessionPnl < 0) els.dtSessionPnl.classList.add('is-loss');
      } else {
        els.dtSessionPnl.textContent = '$0.00';
      }
    }

    els.dtPositionsList.replaceChildren();
    if (!records.length) return;

    const nowEpoch = Math.floor(Date.now() / 1000);
    for (const { id, record } of records) {
      const card = document.createElement('article');
      card.className = 'dt-position-card';

      const status = normalizeContractStatus(record);
      const settled = Boolean(record.settled || status === 'won' || status === 'lost' || status === 'sold');
      const profitNum = toFiniteNum(record.profit);
      const isProfit = profitNum === null ? true : profitNum >= 0;

      const head = document.createElement('div');
      head.className = 'dt-position-head';
      const titleWrap = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `${record.label || CONTRACT_NAMES[record.contractType] || record.contractType || 'Contract'} · ${record.symbolName || record.symbol || 'Market'}`;
      const statusBadge = document.createElement('span');
      if (settled) {
        const won = status === 'won' || (status !== 'lost' && isProfit);
        statusBadge.className = `dt-pos-status ${won ? 'is-won' : 'is-lost'}`;
        statusBadge.textContent = status === 'sold' ? 'Sold' : (won ? 'Won' : 'Lost');
      } else {
        statusBadge.className = 'dt-pos-status is-open';
        statusBadge.textContent = 'Open';
      }
      titleWrap.append(title, document.createTextNode(' '), statusBadge);

      const pnl = document.createElement('span');
      pnl.className = `dt-position-pnl ${isProfit ? 'is-profit' : 'is-loss'}`;
      pnl.textContent = formatMoney(profitNum ?? 0, state.currency, true);
      head.append(titleWrap, pnl);

      const progress = getContractProgress(record, nowEpoch);
      const progressBar = document.createElement('progress');
      progressBar.className = `dt-pos-progress${!isProfit ? ' is-loss' : ''}`;
      progressBar.max = 100;
      progressBar.value = progress.pct;

      const pip = Number.isInteger(record.pipSize) ? record.pipSize : state.dt.pipSize;
      const meta = document.createElement('div');
      meta.className = 'dt-position-meta';
      const entryStr = Number.isFinite(record.entryPrice) ? formatDtPrice(record.entryPrice, pip) : '—';
      const spotVal = settled
        ? (toFiniteNum(record.exitPrice) ?? toFiniteNum(record.currentSpot))
        : (toFiniteNum(record.currentSpot) ?? (record.symbol === state.dt.symbol ? toFiniteNum(state.dt.lastPrice) : null));
      const spotStr = spotVal !== null ? formatDtPrice(spotVal, pip) : '—';
      const spotLabel = settled && toFiniteNum(record.exitPrice) !== null ? 'Exit' : 'Spot';
      meta.textContent = `#${id} · ${progress.text} · Stake ${formatMoney(record.buyPrice ?? record.stake, state.currency)} · Entry ${entryStr} · ${spotLabel} ${spotStr}`;

      card.append(head, progressBar, meta);

      if (!settled && record.isValidToSell) {
        const sellBtn = document.createElement('button');
        sellBtn.type = 'button';
        sellBtn.className = 'dt-sell-early-btn';
        if (record.selling) {
          sellBtn.disabled = true;
          sellBtn.textContent = 'Selling…';
        } else {
          sellBtn.textContent = record.bidPrice != null
            ? `Sell at ${formatMoney(record.bidPrice, state.currency)}`
            : 'Sell';
        }
        sellBtn.addEventListener('click', () => sellContractEarly(id, sellBtn));
        card.append(sellBtn);
      }

      els.dtPositionsList.append(card);
    }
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

  async function scanCandidatePairQuotes(config = {}, options = {}) {
    const {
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
    } = config;
    const {
      skipDuration = config.skipDuration ?? null,
      maxCandidates = config.maxCandidates ?? 0,
      stopOnFirstPassing = Boolean(config.stopOnFirstPassing)
    } = options || {};

    let targetDurations = Array.isArray(durations) ? durations.slice() : [];
    if (skipDuration !== null && skipDuration !== undefined) {
      targetDurations = targetDurations.filter((dur) => dur !== skipDuration);
      if (maxCandidates > 0) {
        targetDurations.sort((a, b) => Math.abs(a - skipDuration) - Math.abs(b - skipDuration));
      }
    }
    if (maxCandidates > 0 && targetDurations.length > maxCandidates) {
      targetDurations = targetDurations.slice(0, maxCandidates);
    }

    const candidates = [];
    for (const dur of targetDurations) {
      if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) break;
      if (typeof shouldAbort === 'function' && shouldAbort()) return null;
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
        const legA = await fetchBotProposal(planA);
        if (typeof shouldAbort === 'function' && shouldAbort()) return null;
        const legB = await fetchBotProposal(planB);
        candidates.push({
          duration: dur,
          durationUnit: 't',
          pairType: pair.pairType,
          currency: state.currency || 'USD',
          legA,
          legB
        });
        if (stopOnFirstPassing) {
          const payoff = Strategy.evaluateDualLegPayoff({
            legA,
            legB,
            pairType: pair.pairType,
            minNetProfitPct,
            currency: state.currency || 'USD'
          });
          if (payoff && payoff.passesProfitGate) {
            break;
          }
        }
      } catch (err) {
        if (
          isRateLimitError(err) ||
          (err && /connection is not open|connection closed/i.test(err.message || ''))
        ) {
          break;
        }
        // Skip durations that fail or are unavailable on this market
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
        updateBatchRiskHint();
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

  async function handleMarketClosedError(symbol) {
    if (!symbol) return;
    const previousMarket = els.market.value;
    const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
    if (symbolInfo) symbolInfo.exchangeOpen = false;
    const dtSymbolInfo = state.dt.symbols.find((item) => item.symbol === symbol);
    if (dtSymbolInfo) dtSymbolInfo.exchangeOpen = false;
    const option = els.market.querySelector(`option[value="${CSS.escape(symbol)}"]`);
    if (option) {
      option.disabled = true;
      if (!option.textContent.includes('Market closed')) {
        option.textContent = `${option.textContent} · Market closed`;
      }
    }
    for (const item of state.bots) {
      if (item.symbol === symbol && item.status === 'running') {
        stopBot(
          item,
          'Market closed',
          `Stopped: ${item.symbolName || symbol} market is currently closed.`,
          'error'
        );
      }
    }
    updateDTraderActionButtons();
    scheduleDTraderQuote();
    try {
      await refreshActiveSymbols(previousMarket);
      if (els.market.value && els.market.value !== previousMarket) {
        await loadMarketContracts(true);
      }
    } catch {
      // Ignore transient active symbol refresh errors
    }
  }

  function triggerUncertainBuyLock(reason) {
    state.riskLocked = true;
    state.riskLockReason = 'buy_uncertain';
    stopAllBots(
      'Paused for safety (unconfirmed order)',
      reason || 'Paused for safety after an unconfirmed order timeout. Verify open positions and click Acknowledge & unlock.',
      'error'
    );
    if (state.connected && state.account) {
      setConnectionState(getAccountType(state.account), 'Connected · verify positions');
    } else {
      renderRiskLockBanner();
    }
    if (state.dt.auto.running) stopManualAuto('Auto trade stopped because the Deriv connection closed.', 'error');
    updateDTraderActionButtons();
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
    } else if (trigger === 'ema_trend') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'Fast EMA ticks (Slow = 3x)';
      els.triggerParamInput.min = '2';
      els.triggerParamInput.max = '20';
      els.triggerParamInput.step = '1';
      if (resetDefaults) els.triggerParamInput.value = '5';
    } else if (trigger === 'rsi_reversion') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'RSI period (ticks, <=25 / >=75)';
      els.triggerParamInput.min = '3';
      els.triggerParamInput.max = '25';
      els.triggerParamInput.step = '1';
      if (resetDefaults) els.triggerParamInput.value = '7';
    } else if (trigger === 'momentum_breakout') {
      els.triggerParamWrap.hidden = false;
      els.triggerParamLabel.textContent = 'Breakout lookback (ticks)';
      els.triggerParamInput.min = '3';
      els.triggerParamInput.max = '30';
      els.triggerParamInput.step = '1';
      if (resetDefaults) els.triggerParamInput.value = '8';
    }

    els.stakeStrategy.value = 'fixed';
    if (els.stakeStepsWrap) els.stakeStepsWrap.hidden = true;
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
  }

  function updateBalance(balance) {
    const amount = Number(balance.balance);
    if (Number.isFinite(amount)) {
      state.balance = amount;
      const currency = balance.currency || state.currency;
      if (currency) state.currency = currency;
      els.balance.textContent = formatMoney(amount, currency);
      updateCurrencyLabels();
      if (state.activePage === 'history') renderTradeHistory();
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
    if (els.minStakeLimitInput) els.minStakeLimitInput.step = step;
    if (els.maxStakeLimitInput) els.maxStakeLimitInput.step = step;
    if (els.botMinStakeInput) els.botMinStakeInput.step = step;
    if (els.botMaxStakeInput) els.botMaxStakeInput.step = step;
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
    updateDTraderTopbar();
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

  function getEffectiveStakeRange(bot = null) {
    const curr = state.currency || 'USD';
    const decimals = getCurrencyDecimals(curr);
    const brokerMin = decimals <= 2 ? 0.35 : Number(Math.pow(10, -decimals).toFixed(decimals));
    const globalMin = Number(state.minStakeLimit) > 0 ? Number(state.minStakeLimit) : 0;
    const globalMax = Number(state.maxStakeLimit) > 0 ? Number(state.maxStakeLimit) : Infinity;
    const botMin = bot && Number(bot.minStakeLimit) > 0 ? Number(bot.minStakeLimit) : 0;
    const botMax = bot && Number(bot.maxStakeLimit) > 0 ? Number(bot.maxStakeLimit) : Infinity;
    const minStake = Math.max(brokerMin, globalMin, botMin);
    const maxStake = Math.min(globalMax, botMax);
    const conflict = Number.isFinite(maxStake) && minStake > maxStake;
    return {
      brokerMin,
      minStake,
      maxStake,
      hasCustomMin: globalMin > 0 || botMin > 0,
      hasMax: Number.isFinite(maxStake),
      conflict,
      currency: curr
    };
  }

  function formatStakeRangeLabel(minVal, maxVal, currency = state.currency || 'USD') {
    const minNum = Number(minVal) > 0 ? Number(minVal) : 0;
    const maxNum = Number(maxVal) > 0 && Number.isFinite(Number(maxVal)) ? Number(maxVal) : 0;
    if (minNum > 0 && maxNum > 0) {
      return `${formatMoney(minNum, currency)} – ${formatMoney(maxNum, currency)}`;
    }
    if (minNum > 0) {
      return `Min ${formatMoney(minNum, currency)}`;
    }
    if (maxNum > 0) {
      return `Max ${formatMoney(maxNum, currency)}`;
    }
    return '';
  }

  function updateSummary() {
    const running = state.bots.filter((bot) => bot.status === 'running').length;
    const reconnecting = state.bots.filter((bot) => bot.status === 'reconnecting').length;
    els.activeBots.textContent = String(running);
    els.botSummary.textContent = running
      ? `${running} bot${running === 1 ? '' : 's'} running${reconnecting ? ` · ${reconnecting} reconnecting` : ''}`
      : reconnecting
        ? `${reconnecting} bot${reconnecting === 1 ? '' : 's'} reconnecting`
        : 'No bots running';
    els.positions.innerHTML = `${state.openPositions} <span class="metric-unit">/ ${state.maxPositions}</span>`;
    els.positionLimit.textContent = String(state.maxPositions);
    if (els.maxPositionsInput && document.activeElement !== els.maxPositionsInput) {
      els.maxPositionsInput.value = String(state.maxPositions);
    }
    els.pnl.textContent = state.connected ? formatMoney(state.sessionPnl, state.currency) : '—';
    els.pnl.classList.toggle('negative', state.sessionPnl < 0);
    els.botCount.textContent = String(state.bots.length);
    els.botsHeadingCount.textContent = String(state.bots.length);
    updateBatchRiskHint();
    updateDTraderTopbar();
    updateDTraderActionButtons();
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
      } else if (bot.status === 'reconnecting') {
        badge.textContent = 'Reconnecting…';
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
      const singleSummary = bot.signalFollow
        ? (bot.pairType === 'higher_lower' ? 'Higher/Lower (Signal)' : 'Rise/Fall (Signal)')
        : (CONTRACT_NAMES[bot.contractType] || friendlyLabel(bot.contractType));
      const contractSummary = bot.tradeMode === 'hedge'
        ? `${bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg'}${batchTag}${cycleTag}`
        : `${singleSummary}${batchTag}`;
      const stakeLabel = bot.tradeMode === 'hedge' ? (bot.asymmetricStake ? 'ASYM STAKE' : 'PAIR STAKE') : 'FIXED STAKE';
      const stakeText = bot.asymmetricStake && bot.tradeMode === 'hedge'
        ? `${formatMoney(bot.legAStake, state.currency)} / ${formatMoney(bot.legBStake, state.currency)} · Fixed`
        : `${formatMoney(bot.stake, state.currency)} · Fixed`;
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
      const isActiveOrReconnecting = bot.status === 'running' || bot.status === 'reconnecting';
      toggle.className = `bot-action ${isActiveOrReconnecting ? 'stop' : 'start'}`;
      const settling = !isActiveOrReconnecting && (bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0);
      if (settling) {
        toggle.textContent = 'Settling…';
        toggle.disabled = true;
      } else if (!isActiveOrReconnecting && bot.starting) {
        toggle.textContent = 'Starting…';
        toggle.disabled = true;
      } else {
        toggle.textContent = isActiveOrReconnecting ? 'Stop bot' : 'Start bot';
        toggle.disabled = !isActiveOrReconnecting && (!state.connected || !state.sessionReady || state.riskLocked || !state.currency);
      }
      toggle.addEventListener('click', () => (
        isActiveOrReconnecting
          ? stopBot(bot, 'Stopped manually', 'Stopped manually.', 'neutral')
          : startBot(bot)
      ));
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'button button-outline bot-edit-btn';
      edit.textContent = 'Edit';
      edit.disabled = isActiveOrReconnecting || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting;
      edit.addEventListener('click', () => beginEditBot(bot));
      const viewLive = document.createElement('button');
      viewLive.type = 'button';
      viewLive.className = `button button-outline bot-view-live-btn${isActiveOrReconnecting ? ' is-live' : ''}`;
      viewLive.textContent = 'View Live';
      viewLive.addEventListener('click', () => openBotLiveMonitor(bot.id));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'bot-action';
      remove.textContent = 'Remove';
      remove.disabled = isActiveOrReconnecting || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting;
      remove.addEventListener('click', () => removeBot(bot.id));
      const count = document.createElement('span');
      count.className = 'trade-count';
      const runTrades = bot.runTrades || 0;
      const pairNote = bot.tradeMode === 'hedge' && runTrades > 0 ? ` (${Math.floor(runTrades / 2)} pairs)` : '';
      const lifetimeNote = (bot.trades || 0) > runTrades ? ` · ${bot.trades} total` : '';
      count.textContent = `Run: ${runTrades} / ${bot.maxTrades}${pairNote}${lifetimeNote}`;
      if (bot.trades > 0 || bot.runCount > 0) {
        const saveLogBtn = document.createElement('button');
        saveLogBtn.type = 'button';
        saveLogBtn.className = 'button button-quiet button-small bot-save-log-btn';
        saveLogBtn.textContent = state.blmSavingLog ? 'Saving…' : 'Save log';
        saveLogBtn.disabled = !LogSaver || state.blmSavingLog;
        saveLogBtn.addEventListener('click', () => handleSaveBotRunLog(bot));
        actions.append(toggle, viewLive, saveLogBtn, edit, remove, count);
      } else {
        actions.append(toggle, viewLive, edit, remove, count);
      }
      const hasBotRange = Number(bot.minStakeLimit) > 0 || Number(bot.maxStakeLimit) > 0;
      const hasGlobalRange = Number(state.minStakeLimit) > 0 || Number(state.maxStakeLimit) > 0;
      let stakeRangeBadge = null;
      if (hasBotRange || hasGlobalRange) {
        const range = getEffectiveStakeRange(bot);
        const labelText = range.conflict
          ? 'Stake range: Conflict'
          : formatStakeRangeLabel(
              range.hasCustomMin ? range.minStake : 0,
              range.hasMax ? range.maxStake : 0,
              range.currency
            );
        if (labelText) {
          stakeRangeBadge = document.createElement('div');
          stakeRangeBadge.className = 'bot-card-stake-range';
          stakeRangeBadge.textContent = range.conflict ? labelText : `Stake range: ${labelText}`;
        }
      }
      if (stakeRangeBadge) {
        card.append(top, stakeRangeBadge, details, actions);
      } else {
        card.append(top, details, actions);
      }
      if (!isActiveOrReconnecting && bot.stopDetail) {
        const stopNote = document.createElement('p');
        const sev = ['error', 'warning', 'success', 'neutral'].includes(bot.stopSeverity) ? bot.stopSeverity : 'neutral';
        stopNote.className = `bot-stop-note is-${sev}`;
        stopNote.textContent = bot.stopDetail;
        card.append(stopNote);
      }
      els.botList.append(card);
    }
    updateSummary();
    if (state.liveMonitorBotId) renderBotLiveMonitor();
  }

  function addBot(event) {
    event.preventDefault();
    const editingBot = state.editingBotId
      ? state.bots.find((item) => item.id === state.editingBotId)
      : null;
    if (state.editingBotId && !editingBot) {
      cancelEditBot();
    }
    if (editingBot && (editingBot.status === 'running' || editingBot.status === 'reconnecting' || editingBot.openPositions > 0 || editingBot.pendingOrders > 0 || editingBot.pairOpening || editingBot.starting)) {
      cancelEditBot();
      return showToast('Stop the bot and wait for open positions to settle before saving changes.', 'error');
    }

    const name = els.botName.value.trim();
    const duration = Number(els.duration.value);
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
    const defaultTriggerParam = entryTrigger === 'ema_trend'
      ? 5
      : (entryTrigger === 'rsi_reversion' ? 7 : (entryTrigger === 'momentum_breakout' ? 8 : 3));
    const triggerParam = Number(els.triggerParamInput && els.triggerParamInput.value) || defaultTriggerParam;
    const stakeStrategy = 'fixed';
    const stakeSteps = Math.max(1, Math.floor(Number(els.stakeStepsInput && els.stakeStepsInput.value) || 2));
    const botMinStake = Math.max(0, Number(els.botMinStakeInput && els.botMinStakeInput.value) || 0);
    const botMaxStake = Math.max(0, Number(els.botMaxStakeInput && els.botMaxStakeInput.value) || 0);
    if (botMinStake > 0 && botMaxStake > 0 && botMinStake > botMaxStake) {
      return showToast('Bot minimum stake cannot be greater than its maximum stake.', 'error');
    }

    const maxTrades = Number(els.tradeLimit.value);
    const lossLimit = Number(els.lossLimit.value);
    const barrier = els.barrier.value.trim();
    const barrierTwo = els.barrierTwo.value.trim();
    const higherBarrier = els.higherBarrier.value.trim();
    const higherBarrierTwo = els.higherBarrierTwo.value.trim();
    const lowerBarrier = els.lowerBarrier.value.trim();
    const lowerBarrierTwo = els.lowerBarrierTwo.value.trim();

    const offlineEdit = Boolean(editingBot && (!state.connected || !state.sessionReady));
    let symbol = els.market.value;
    let symbolName = '';
    let durationUnit = els.durationUnit.value || (editingBot ? editingBot.durationUnit : 't');
    let metadata = selectedContractMetadata();

    if (!offlineEdit) {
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
      const symbolInfo = state.symbols.find((item) => item.symbol === symbol);
      if (!symbolInfo.exchangeOpen) return showToast('This market is currently closed. Choose an open market before creating a bot.', 'error');
      symbolName = symbolInfo.name;
    } else {
      if (!name) return showToast('Enter a bot name before saving changes.', 'error');
      if (!Number.isInteger(duration) || duration < 1) return showToast('Duration must be a valid positive whole number.', 'error');
      symbol = editingBot.symbol;
      symbolName = editingBot.symbolName;
      durationUnit = editingBot.durationUnit || 't';
    }

    const barrierCount = offlineEdit ? (editingBot.barrier ? 1 : 0) : contractBarrierCount(metadata);
    let effectiveStake = Number(els.stake.value);
    let legAStake = 0;
    let legBStake = 0;
    let pair = null;
    let needsBarriers = false;

    if (tradeMode === 'hedge') {
      if (offlineEdit) {
        const spec = PAIR_TYPE_SPECS[pairType] || PAIR_TYPE_SPECS.rise_fall;
        const defaultMeta = buildDefaultPairMeta(pairType, spec.contractTypeA, spec.contractTypeB);
        pair = {
          expiryType: editingBot.expiryType || 'tick',
          pairType,
          legA: defaultMeta.A,
          legB: defaultMeta.B,
          legALabel: spec.labelA,
          legBLabel: spec.labelB
        };
      } else {
        pair = selectedHedgePair();
        if (!pair) return showToast('Dual-leg contracts are not available for this market and pair type.', 'error');
        const durationInBaseUnits = duration * DURATION_FACTORS[durationUnit];
        const rangeB = durationRange(pair.legB);
        if (rangeB && (durationInBaseUnits < rangeB.minimum.base || durationInBaseUnits > rangeB.maximum.base)) {
          return showToast('The selected duration is not available for both legs of this dual-leg pair.', 'error');
        }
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
      if (!offlineEdit && !validateBarrierSet('selected', metadata, barrier, barrierTwo)) {
        return;
      }
    }

    const minBotMaxTrades = tradeMode === 'hedge' ? batchCount * 2 : batchCount;
    if (!Number.isInteger(maxTrades) || maxTrades < minBotMaxTrades || maxTrades > 500) {
      return showToast(`Trades per run must be from ${minBotMaxTrades} to 500 for this batch size.`, 'error');
    }
    if (!Number.isFinite(lossLimit) || lossLimit <= 0) return showToast('Set a session loss limit greater than zero before adding a bot.', 'error');
    readRiskControlsFromInputs();

    const singleContractType = metadata ? metadata.contract_type : (editingBot ? editingBot.contractType : '');
    const isDirectionalTrigger = ['ema_trend', 'rsi_reversion', 'momentum_breakout'].includes(entryTrigger);
    const isDirectionalContract = ['CALL', 'PUT', 'CALLE', 'PUTE', 'HIGHER', 'LOWER'].includes(singleContractType);
    const signalFollow = tradeMode === 'single' && (
      (editingBot && editingBot.signalFollow && isDirectionalContract) ||
      (isDirectionalTrigger && isDirectionalContract)
    );
    const singleIsHigherLower = tradeMode === 'single' && signalFollow && (
      singleContractType === 'HIGHER' ||
      singleContractType === 'LOWER' ||
      (metadata && isHigherLowerContract(metadata, singleContractType)) ||
      (editingBot && editingBot.pairType === 'higher_lower')
    );

    const nextConfig = {
      name,
      symbol,
      symbolName,
      market: symbol,
      marketName: symbolName,
      tradeMode,
      signalFollow,
      lastSignalDirection: null,
      pairType: tradeMode === 'hedge'
        ? pair.pairType
        : (singleIsHigherLower ? 'higher_lower' : (signalFollow ? 'rise_fall' : 'single')),
      pairContracts: tradeMode === 'hedge' ? { A: pair.legA.contract_type, B: pair.legB.contract_type } : null,
      contractTypeA: tradeMode === 'hedge' ? pair.legA.contract_type : singleContractType,
      contractTypeB: tradeMode === 'hedge' ? pair.legB.contract_type : '',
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
      contractType: tradeMode === 'hedge'
        ? `${pair.legA.contract_type}+${pair.legB.contract_type}`
        : singleContractType,
      expiryType: metadata ? metadata.expiry_type : (editingBot ? editingBot.expiryType : 'tick'),
      duration,
      durationUnit,
      barrier: tradeMode === 'single' && barrierCount > 0 ? barrier : '',
      barrierTwo: tradeMode === 'single' && barrierCount > 1 ? barrierTwo : '',
      higherBarrier: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legA) > 0
        ? higherBarrier
        : (singleIsHigherLower ? ((editingBot && editingBot.higherBarrier) || (barrier && !barrier.startsWith('-') ? barrier : '+0.30')) : ''),
      higherBarrierTwo: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legA) > 1 ? higherBarrierTwo : '',
      lowerBarrier: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legB) > 0
        ? lowerBarrier
        : (singleIsHigherLower ? ((editingBot && editingBot.lowerBarrier) || (barrier && barrier.startsWith('-') ? barrier : '-0.30')) : ''),
      lowerBarrierTwo: tradeMode === 'hedge' && needsBarriers && contractBarrierCount(pair.legB) > 1 ? lowerBarrierTwo : '',
      entryTrigger,
      triggerParam,
      stakeStrategy,
      stakeSteps,
      minStakeLimit: botMinStake,
      maxStakeLimit: botMaxStake,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      cumulativeLoss: 0,
      recoveryStep: 0,
      paroliStep: 0,
      lastPayoutRatio: 1.9,
      cycleNetPnl: 0,
      cycleStakeTotal: 0,
      cyclePayoutTotal: 0,
      maxTrades
    };

    if (editingBot) {
      Object.assign(editingBot, nextConfig);
      const savedName = editingBot.name;
      cancelEditBot();
      els.botName.value = 'Trend scout';
      renderBots();
      logActivity('Bot updated', `${savedName} · ${editingBot.symbolName} · ${formatMoney(effectiveStake, state.currency)}.`);
      showToast(`Saved changes to ${savedName}.`, 'success');
      return;
    }

    const bot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...nextConfig,
      trades: 0,
      runTrades: 0,
      runCount: 0,
      activeRunNumber: 0,
      runStartedAt: 0,
      runEndedAt: 0,
      runStartingStake: effectiveStake,
      openPositions: 0,
      status: 'stopped',
      runId: 0,
      starting: false,
      pendingOrders: 0,
      pendingLegs: { A: 0, B: 0 },
      legsOpen: { A: 0, B: 0 },
      pairOpening: false,
      rollingScanning: false,
      rollingRetryTimers: {},
      profitGateSkipCount: 0,
      rateLimitHits: 0,
      waitingTrigger: false,
      gapLockState: null,
      retryTimer: null,
      wins: 0,
      losses: 0,
      realizedPnl: 0,
      peakPnl: 0,
      equityHistory: [{ time: Date.now(), pnl: 0 }],
      liveStatusText: 'Stopped',
      stopReason: '',
      stopDetail: '',
      stopSeverity: 'neutral'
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
    if (bot.rollingRetryTimers && typeof bot.rollingRetryTimers === 'object') {
      for (const key of Object.keys(bot.rollingRetryTimers)) {
        if (bot.rollingRetryTimers[key]) {
          window.clearTimeout(bot.rollingRetryTimers[key]);
        }
      }
      bot.rollingRetryTimers = {};
    }
    bot.rollingScanning = false;
    bot.rateLimitHits = 0;
    bot.waitingTrigger = false;
    bot.gapLockState = null;
  }

  function ensureBotTickStream(symbol) {
    if (!state.connected || !state.socket || !symbol) return;
    const dtSharingSocketTick = symbol === state.dt.symbol && state.dt.granularity === 0 &&
      state.dt.subscriptionId && state.dt.subscriptionSocket === state.socket;
    const existing = state.botTickStreams.get(symbol);
    if (dtSharingSocketTick) {
      if (!existing) {
        state.botTickStreams.set(symbol, {
          ticks: state.dt.ticks.slice(-100),
          subscriptionId: '',
          pipSize: state.dt.pipSize || 0.1,
          subscribing: false
        });
      }
      return;
    }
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
      if (!stillNeeded) {
        if (entry.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
          socketRequest({ forget: entry.subscriptionId }).catch(() => {});
        }
        state.botTickStreams.delete(symbol);
      }
    }
  }

  function evaluateBotTriggerNow(bot) {
    if (!bot.entryTrigger || bot.entryTrigger === 'immediate') {
      bot.lastSignalDirection = null;
      return { triggered: true, direction: 'both', reason: 'Immediate entry' };
    }
    const ticks = getSymbolTicks(bot.symbol);
    const stream = state.botTickStreams.get(bot.symbol);
    const pipSize = (stream && stream.pipSize) || 0.1;
    const result = Strategy.evaluateEntryTrigger({
      triggerType: bot.entryTrigger,
      ticks,
      streakLength: bot.triggerParam,
      squeezeWindow: 10,
      squeezeMaxRange: bot.triggerParam,
      digitStreakLength: bot.triggerParam,
      emaFastPeriod: bot.triggerParam,
      rsiPeriod: bot.triggerParam,
      momentumWindow: bot.triggerParam,
      pipSize
    });
    bot.lastSignalDirection = result && result.triggered ? (result.direction || null) : null;
    return result;
  }

  function getBotLegStakes(bot) {
    const range = getEffectiveStakeRange(bot);
    if (bot.tradeMode !== 'hedge') {
      const singleStake = (!range.conflict && (range.hasCustomMin || range.hasMax))
        ? Strategy.clampStakeToRange(bot.stake, { minStake: range.minStake, maxStake: range.maxStake, currency: range.currency })
        : bot.stake;
      return { legA: singleStake, legB: 0, total: singleStake };
    }
    const split = bot.asymmetricStake
      ? Strategy.splitPairStake(bot.stake, range.currency, bot.legAStake, bot.legBStake)
      : Strategy.splitPairStake(bot.stake, range.currency);
    let legA = split.valid ? split.legA : roundCurrency(bot.stake / 2, range.currency);
    let legB = split.valid ? split.legB : roundCurrency(bot.stake / 2, range.currency);
    if (!range.conflict && (range.hasCustomMin || range.hasMax)) {
      legA = Strategy.clampStakeToRange(legA, { minStake: range.minStake, maxStake: range.maxStake, currency: range.currency });
      legB = Strategy.clampStakeToRange(legB, { minStake: range.minStake, maxStake: range.maxStake, currency: range.currency });
    }
    return { legA, legB, total: Strategy.roundCurrency(legA + legB, range.currency) };
  }

  function applyBotCycleStakeUpdate(bot, cycleNetPnl, cycleStakeTotal, cyclePayoutTotal) {
    const curr = state.currency || 'USD';
    const range = getEffectiveStakeRange(bot);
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

    const isHedge = bot.tradeMode === 'hedge';
    const next = Strategy.computeNextStake({
      strategy: 'fixed',
      baseStake: bot.baseStake,
      currentStake: bot.stake,
      lastOutcome: outcome,
      consecutiveWins: bot.consecutiveWins,
      consecutiveLosses: bot.consecutiveLosses,
      cumulativeLoss: bot.cumulativeLoss,
      lastPayoutRatio: bot.lastPayoutRatio,
      maxRecoverySteps: bot.stakeSteps || 2,
      recoveryStep: 0,
      paroliSteps: bot.stakeSteps || 3,
      minStake: isHedge ? range.minStake * 2 : range.minStake,
      maxStake: isHedge ? (Number.isFinite(range.maxStake) ? range.maxStake * 2 : Infinity) : range.maxStake,
      currency: curr
    });
    bot.stakeStrategy = 'fixed';
    bot.stake = next.stake;
    bot.recoveryStep = 0;
    bot.paroliStep = 0;
    if (bot.asymmetricStake && isHedge) {
      bot.legAStake = Strategy.clampStakeToRange(bot.baseLegAStake, {
        minStake: range.minStake,
        maxStake: range.maxStake,
        currency: curr
      });
      bot.legBStake = Strategy.clampStakeToRange(bot.baseLegBStake, {
        minStake: range.minStake,
        maxStake: range.maxStake,
        currency: curr
      });
      bot.stake = Strategy.roundCurrency(bot.legAStake + bot.legBStake, curr);
    }
  }

  async function startBot(bot) {
    if (bot.status === 'running' || bot.status === 'reconnecting' || bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0 || bot.starting) return;
    if (!state.connected) return showToast('Connect a Deriv account before starting a bot.', 'error');
    if (!state.sessionReady) return showToast('Your account is connected, but setup is incomplete. Check Recent activity before starting a bot.', 'error');
    if (state.riskLocked) return showToast('The session risk guard has stopped bot trading.', 'error');
    const market = state.symbols.find((item) => item.symbol === bot.symbol);
    if (market && !market.exchangeOpen) return showToast('This market is currently closed. Choose an open market and create a new bot.', 'error');
    const limit = Number(els.lossLimit.value);
    if (!Number.isFinite(limit) || limit <= 0) return showToast('Set a session loss limit greater than zero before starting a bot.', 'error');
    readRiskControlsFromInputs();
    const stakeRange = getEffectiveStakeRange(bot);
    if (stakeRange.conflict) {
      return showToast('Stake range conflict: minimum stake exceeds maximum stake. Check Risk Controls or Edit Bot.', 'error');
    }
    if (bot.tradeMode !== 'hedge') {
      bot.stake = Strategy.clampStakeToRange(bot.stake, {
        minStake: stakeRange.minStake,
        maxStake: stakeRange.maxStake,
        currency: stakeRange.currency
      });
    } else {
      const clampedLegs = getBotLegStakes(bot);
      bot.legAStake = clampedLegs.legA;
      bot.legBStake = clampedLegs.legB;
      bot.stake = clampedLegs.total;
    }
    if (checkSessionRiskGuard(true)) {
      renderBots();
      return;
    }

    const batchCount = bot.batchCount || 1;
    const initialOrders = bot.tradeMode === 'hedge' ? batchCount * 2 : batchCount;
    if ((bot.runTrades || 0) >= bot.maxTrades || ((bot.runTrades || 0) > 0 && (bot.runTrades || 0) + initialOrders > bot.maxTrades)) {
      bot.runTrades = 0;
    }
    if ((bot.runTrades || 0) + bot.pendingOrders + initialOrders > bot.maxTrades) {
      return showToast(`The per-run trade limit needs at least ${initialOrders} remaining contract${initialOrders === 1 ? '' : 's'} for one batch.`, 'error');
    }
    if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
      return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
    }

    const connection = state.socket;
    const accountType = getAccountType(state.account);
    if (accountType === 'real' || (!state.liveConfirmed && accountType === 'demo')) {
      bot.starting = true;
      bot.liveStatusText = 'Starting…';
      renderBots();
      let accepted = false;
      try {
        const batchLabel = batchCount > 1 ? ` (${batchCount}x simultaneous batch)` : '';
        const pairTitle = bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg';
        const singleTitle = bot.signalFollow
          ? (bot.pairType === 'higher_lower' ? 'Higher/Lower (Signal)' : 'Rise/Fall (Signal)')
          : bot.contractType;
        if (accountType === 'real') {
          const orders = bot.tradeMode === 'hedge'
            ? `Open ${pairTitle} contracts${batchLabel} for ${bot.symbolName} at ${formatMoney(bot.stake, state.currency)} per pair.`
            : `Open ${singleTitle} contracts${batchLabel} for ${bot.symbolName} at ${formatMoney(bot.stake, state.currency)} per contract.`;
          accepted = await showConfirmModal({
            title: `Start "${bot.name}" on real account?`,
            message: `Start "${bot.name}" on a REAL account?\n\n${orders}\nIt will repeat/replenish contracts until stopped or a limit is reached (up to ${bot.maxTrades} trades per run). The session loss limit is ${formatMoney(limit, state.currency)}. Contracts can lose the full stake.`,
            confirmLabel: 'Start real bot',
            danger: true
          });
        } else {
          const orders = bot.tradeMode === 'hedge'
            ? `Open ${pairTitle} contracts${batchLabel} at ${formatMoney(bot.stake, state.currency)} per pair.`
            : `Open ${singleTitle} contracts${batchLabel} at ${formatMoney(bot.stake, state.currency)} per contract.`;
          accepted = await showConfirmModal({
            title: `Start "${bot.name}" on demo account?`,
            message: `Start "${bot.name}" on a DEMO account?\n\n${orders}\nIt will repeat/replenish contracts until stopped or a limit is reached (up to ${bot.maxTrades} trades per run).`,
            confirmLabel: 'Start bot',
            danger: false
          });
        }
      } finally {
        bot.starting = false;
      }
      if (!accepted) {
        bot.liveStatusText = 'Stopped';
        renderBots();
        return;
      }
      if (!state.connected || state.socket !== connection || !state.sessionReady || state.riskLocked ||
          bot.status === 'running' || bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0) {
        bot.liveStatusText = 'Stopped';
        renderBots();
        return;
      }
      if (state.openPositions + state.pendingPurchases + initialOrders > state.maxPositions) {
        bot.liveStatusText = 'Stopped';
        renderBots();
        return showToast(`This bot needs ${initialOrders} free position slot${initialOrders === 1 ? '' : 's'} before it can start.`, 'error');
      }
      if (checkSessionRiskGuard(true)) {
        bot.liveStatusText = 'Stopped';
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
    bot.runCount = (bot.runCount || 0) + 1;
    bot.activeRunNumber = bot.runCount;
    bot.runStartedAt = Date.now();
    bot.runEndedAt = 0;
    bot.runStartingStake = bot.stake;
    bot.status = 'running';
    bot.stopReason = '';
    bot.stopDetail = '';
    bot.stopSeverity = 'neutral';
    bot.liveStatusText = 'Starting…';
    if (bot.entryTrigger !== 'immediate' || bot.hedgeCycle === 'gap_lock') {
      ensureBotTickStream(bot.symbol);
    }
    renderBots();
    const startLabel = bot.tradeMode === 'hedge'
      ? `${bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg'}`
      : (bot.signalFollow
        ? (bot.pairType === 'higher_lower' ? 'Higher/Lower (Signal)' : 'Rise/Fall (Signal)')
        : bot.contractType);
    logActivity('Bot started', `${bot.name} · ${startLabel}${batchCount > 1 ? ` (${batchCount}x)` : ''}.`);
    showToast(`${bot.name} started.`, 'success');
    await launchBotCycle(bot, runId);
  }

  async function launchBotCycle(bot, runId) {
    if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return;
    const triggerCheck = evaluateBotTriggerNow(bot);
    if (!triggerCheck.triggered) {
      bot.waitingTrigger = true;
      bot.liveStatusText = 'Waiting for trigger…';
      ensureBotTickStream(bot.symbol);
      renderBots();
      return;
    }
    bot.waitingTrigger = false;
    bot.liveStatusText = bot.tradeMode === 'hedge' && bot.autoOptimizeTicks
      ? 'Scanning profitable ticks…'
      : 'Placing simultaneous orders…';
    if (state.liveMonitorBotId === bot.id) renderBotLiveMonitor();
    try {
      if (bot.tradeMode === 'hedge') {
        if (bot.hedgeCycle === 'gap_lock') await openGapLockCycle(bot, runId);
        else await openDualLegBatch(bot, runId);
      } else {
        await openSingleBatch(bot, runId);
      }
    } catch (error) {
      if (isRateLimitError(error) && bot.status === 'running' && bot.runId === runId) {
        bot.rateLimitHits = (bot.rateLimitHits || 0) + 1;
        const cooldownMs = Math.min(45000, 15000 * bot.rateLimitHits);
        const secs = Math.round(cooldownMs / 1000);
        bot.liveStatusText = `Rate limit cooldown · retrying in ${secs}s…`;
        logActivity('Rate limit cooldown', `${bot.name} paused ${secs}s for Deriv proposal limit and will resume automatically.`);
        scheduleBotRetry(bot, runId, cooldownMs);
        renderBots();
        return;
      }
      const msg = (error && error.message) || 'Contract purchase failed.';
      if (bot.status === 'running' && bot.runId === runId) {
        stopBot(bot, `Stopped: ${msg}`, `Stopped: ${msg}`, 'error');
      }
      showToast(msg, 'error');
      logActivity('Trade request failed', `${bot.name}: ${msg}`, 'error');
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

  async function fireParallelBotOrders(bot, runId, plans, options = {}) {
    const count = plans.length;
    if (!count) return { confirmed: 0, firstEntrySpot: null };
    if (!state.connected || !state.socket || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return { confirmed: 0, firstEntrySpot: null };
    }
    if ((bot.runTrades || 0) + bot.pendingOrders + count > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
        'success'
      );
      return { confirmed: 0, firstEntrySpot: null };
    }
    if (state.openPositions + state.pendingPurchases + count > state.maxPositions) {
      throw new Error(`Global open-position limit requires ${count} free slot${count === 1 ? '' : 's'}.`);
    }

    const range = getEffectiveStakeRange(bot);
    if (range.conflict) {
      throw new Error('Stake range conflict: minimum stake exceeds maximum stake.');
    }
    const clampedPlans = plans.map((plan) => ({
      ...plan,
      stake: Strategy.clampStakeToRange(plan.stake, {
        minStake: range.minStake,
        maxStake: range.maxStake,
        currency: range.currency
      })
    }));

    let reservedGlobal = count;
    let reservedBot = count;
    state.pendingPurchases += reservedGlobal;
    bot.pendingOrders += reservedBot;
    if (bot.tradeMode === 'hedge') bot.pairOpening = true;
    bot.liveStatusText = 'Placing simultaneous orders…';
    renderBots();

    let confirmed = 0;
    let firstEntrySpot = null;

    try {
      const prefetchedQuotes = options && options.prefetchedQuotes;
      const canReuse = Boolean(prefetchedQuotes && (Date.now() - (prefetchedQuotes.fetchedAt || 0)) < 4000);
      const usedPrefetch = { A: false, B: false };
      const quotes = await Promise.all(clampedPlans.map((plan) => {
        const legKey = plan.legKey || plan.leg;
        const cached = (canReuse && (legKey === 'A' || legKey === 'B') && !usedPrefetch[legKey])
          ? prefetchedQuotes[legKey]
          : null;
        if (
          cached &&
          cached.proposalId &&
          cached.symbol === plan.symbol &&
          cached.contractType === plan.contractType &&
          Number(cached.duration) === Number(plan.duration) &&
          cached.durationUnit === plan.durationUnit &&
          Number(cached.stake) === Number(plan.stake) &&
          (cached.barrier || '') === (plan.barrier || '') &&
          (cached.barrierTwo || '') === (plan.barrierTwo || '')
        ) {
          usedPrefetch[legKey] = true;
          return Promise.resolve(cached);
        }
        return fetchBotProposal(plan);
      }));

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

      let buyResults;
      if (quotes.length <= 2) {
        buyResults = await Promise.allSettled(
          quotes.map((quote) => socketRequest({ buy: quote.proposalId, price: quote.askPrice }))
        );
      } else {
        buyResults = [];
        for (let i = 0; i < quotes.length; i += 2) {
          if (!state.connected || !state.socket || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
            break;
          }
          const chunk = quotes.slice(i, i + 2);
          const chunkResults = await Promise.allSettled(
            chunk.map((quote) => socketRequest({ buy: quote.proposalId, price: quote.askPrice }))
          );
          buyResults.push(...chunkResults);
          if (i + 2 < quotes.length) {
            await sleep(150);
          }
        }
      }

      let apiErrorMessage = '';
      let apiErrorCode = '';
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
          bot.runTrades = (bot.runTrades || 0) + 1;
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
          const nowEpoch = Math.floor(Date.now() / 1000);
          const durSec = quote.durationUnit === 's'
            ? quote.duration
            : (quote.durationUnit === 'm' ? quote.duration * 60 : null);
          const estimatedExpiry = durSec ? nowEpoch + durSec : null;
          const buyCost = toFiniteNum(bought.buy_price) ?? quote.stake;
          const payoutVal = toFiniteNum(bought.payout) ?? toFiniteNum(quote.payout);
          const botStream = state.botTickStreams.get(bot.symbol);
          const inferredPip = (botStream && Number.isInteger(botStream.pipSize))
            ? botStream.pipSize
            : (bot.symbol === state.dt.symbol && Number.isInteger(state.dt.pipSize) ? state.dt.pipSize : null);
          state.contracts.set(contractId, {
            contractId,
            botId: bot.id,
            runNumber: bot.activeRunNumber || bot.runCount || 1,
            settled: false,
            trackPnl: true,
            manual: false,
            isManual: false,
            label: quote.label || CONTRACT_NAMES[quote.contractType] || quote.contractType,
            contractType: quote.contractType,
            symbol: bot.symbol,
            symbolName: bot.symbolName,
            stake: buyCost,
            buyPrice: buyCost,
            payout: payoutVal,
            barrier: quote.barrier,
            barrierTwo: quote.barrierTwo,
            highBarrier: null,
            lowBarrier: null,
            dateStart: nowEpoch,
            dateExpiry: estimatedExpiry,
            expiry: estimatedExpiry,
            entryPrice: null,
            entryEpoch: null,
            exitPrice: null,
            exitEpoch: null,
            tickCount: quote.durationUnit === 't' ? quote.duration : null,
            duration: quote.duration ?? null,
            durationUnit: quote.durationUnit || '',
            longcode: bought.longcode ? String(bought.longcode) : '',
            pipSize: inferredPip,
            tickStream: [],
            profit: 0,
            status: 'open',
            isSold: false,
            isExpired: false,
            isValidToSell: false,
            bidPrice: null,
            currentSpot: null,
            currentSpotTime: null,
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
            if (!apiErrorMessage) {
              apiErrorMessage = buyError.message;
              apiErrorCode = buyError.code || '';
            }
          } else {
            uncertainBuy = true;
            if (!apiErrorMessage) apiErrorMessage = (buyError && buyError.message) || 'Purchase could not be confirmed.';
          }
        }
      }

      renderOpenContracts();
      renderDTraderPositions();
      syncDTraderChartOverlays();
      renderDTraderContractCard();
      refreshLiveTelemetryViews();

      if (marketClosedSymbol) handleMarketClosedError(marketClosedSymbol);
      if (uncertainBuy) {
        triggerUncertainBuyLock('Paused for safety after an unconfirmed order timeout. Verify open positions and click Acknowledge & unlock.');
        throw new Error(`Purchase outcome is uncertain; check your Deriv positions before resuming. ${apiErrorMessage}`);
      }
      if (apiErrorMessage) {
        const err = new Error(apiErrorMessage);
        if (apiErrorCode) err.code = apiErrorCode;
        throw err;
      }

      if (confirmed > 0) bot.rateLimitHits = 0;

      if ((bot.runTrades || 0) >= bot.maxTrades && bot.status === 'running') {
        const doneCount = bot.runTrades || 0;
        stopBot(
          bot,
          `Completed ${doneCount} / ${bot.maxTrades} trades`,
          `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
          'success'
        );
      } else if (bot.status === 'running' && bot.openPositions > 0) {
        bot.liveStatusText = 'Running — monitoring open positions';
      }
      return { confirmed, firstEntrySpot };
    } finally {
      if (reservedGlobal > 0) state.pendingPurchases = Math.max(0, state.pendingPurchases - reservedGlobal);
      if (reservedBot > 0) bot.pendingOrders = Math.max(0, bot.pendingOrders - reservedBot);
      bot.pairOpening = false;
      renderBots();
      updateSummary();
      refreshLiveTelemetryViews();
    }
  }

  const SCAN_CACHE_TTL_MS = 120000;

  async function ensureProfitableDualLegDuration(bot, stakeA, stakeB, runId, options = {}) {
    let pair = bot.pairMeta
      ? {
          pairType: bot.pairType,
          legA: bot.pairMeta.A,
          legB: bot.pairMeta.B,
          legALabel: (bot.pairLabels && bot.pairLabels.A) || 'Leg A',
          legBLabel: (bot.pairLabels && bot.pairLabels.B) || 'Leg B'
        }
      : null;
    if (!pair && bot.tradeMode === 'hedge') {
      const spec = PAIR_TYPE_SPECS[bot.pairType];
      if (spec) {
        const defaultMeta = buildDefaultPairMeta(
          bot.pairType,
          bot.contractTypeA || (bot.pairContracts && bot.pairContracts.A) || spec.contractTypeA,
          bot.contractTypeB || (bot.pairContracts && bot.pairContracts.B) || spec.contractTypeB
        );
        pair = {
          pairType: bot.pairType,
          legA: defaultMeta.A,
          legB: defaultMeta.B,
          legALabel: (bot.pairLabels && bot.pairLabels.A) || spec.labelA,
          legBLabel: (bot.pairLabels && bot.pairLabels.B) || spec.labelB
        };
      }
    }
    const minNetProfitPct = bot.minProfitPct || 0;
    const scanKey = `${bot.symbol}|${bot.contractType}|${bot.contractTypeB || ''}|${stakeA}|${stakeB}|${bot.durationUnit}|${bot.barrier || bot.higherBarrier || ''}|${bot.higherBarrierTwo || ''}|${bot.lowerBarrier || ''}|${bot.lowerBarrierTwo || ''}|${minNetProfitPct}`;

    const qA = await fetchBotProposal(buildBotLegPlan(bot, 'A', stakeA));
    if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return { ok: false };
    const qB = await fetchBotProposal(buildBotLegPlan(bot, 'B', stakeB));
    if (!state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) return { ok: false };
    const initialFetchedAt = Date.now();
    const payoff = Strategy.evaluateDualLegPayoff({
      legA: qA,
      legB: qB,
      pairType: bot.pairType,
      minNetProfitPct,
      currency: state.currency || 'USD'
    });
    const currentPassed = Boolean(payoff && payoff.passesProfitGate);
    const cachedScanAt = state.scanCache.get(scanKey) || 0;
    const scanIsFresh = cachedScanAt > 0 && (Date.now() - cachedScanAt) < SCAN_CACHE_TTL_MS;

    if (currentPassed && (!bot.autoOptimizeTicks || bot.durationUnit !== 't' || scanIsFresh)) {
      bot.profitGateSkipCount = 0;
      return { ok: true, prefetchedQuotes: { A: qA, B: qB, fetchedAt: initialFetchedAt } };
    }

    if (bot.durationUnit === 't' && pair && (!currentPassed || (bot.autoOptimizeTicks && !scanIsFresh))) {
      bot.liveStatusText = 'Scanning profitable ticks…';
      if (state.liveMonitorBotId === bot.id) renderBotLiveMonitor();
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
      }, {
        skipDuration: bot.duration,
        maxCandidates: 5,
        stopOnFirstPassing: true
      });
      if (!ranked) return { ok: false };
      if (state.scanCache.has(scanKey)) state.scanCache.delete(scanKey);
      state.scanCache.set(scanKey, Date.now());
      while (state.scanCache.size > 40) {
        const oldestKey = state.scanCache.keys().next().value;
        state.scanCache.delete(oldestKey);
      }
      if (ranked.best) {
        bot.profitGateSkipCount = 0;
        if (bot.duration !== ranked.best.duration) {
          bot.duration = ranked.best.duration;
          logActivity('Tick duration optimized', `${bot.name} · switched to ${bot.duration}t (+${ranked.best.payoff.minSingleLegRoiPct.toFixed(1)}% ROI).`);
          renderBots();
        }
        return { ok: true, prefetchedQuotes: { A: ranked.best.legA, B: ranked.best.legB, fetchedAt: Date.now() } };
      }
      if (currentPassed) {
        bot.profitGateSkipCount = 0;
        return { ok: true, prefetchedQuotes: { A: qA, B: qB, fetchedAt: initialFetchedAt } };
      }
    }

    bot.profitGateSkipCount = (bot.profitGateSkipCount || 0) + 1;
    const retryDelay = Math.min(20000, 5000 * bot.profitGateSkipCount);
    logActivity('Profit gate hold', `${bot.name} · no duration clears +${minNetProfitPct}% profit gate; retrying in ${Math.round(retryDelay / 1000)}s.`);
    bot.liveStatusText = `Waiting — profit gate (+${minNetProfitPct}%)`;
    if (state.liveMonitorBotId === bot.id) renderBotLiveMonitor();
    if (!options.skipAutoRetry) {
      scheduleBotRetry(bot, runId, retryDelay);
    }
    return { ok: false };
  }

  async function openSingleBatch(bot, runId = bot.runId) {
    const batchCount = bot.batchCount || 1;
    if ((bot.runTrades || 0) + bot.pendingOrders + batchCount > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
        'success'
      );
      return;
    }
    if (state.openPositions + state.pendingPurchases + batchCount > state.maxPositions) {
      throw new Error(`Global position limit requires ${batchCount} free slot${batchCount === 1 ? '' : 's'}.`);
    }
    const range = getEffectiveStakeRange(bot);
    if (range.conflict) {
      throw new Error('Stake range conflict: minimum stake exceeds maximum stake.');
    }
    const clampedStake = Strategy.clampStakeToRange(bot.stake, {
      minStake: range.minStake,
      maxStake: range.maxStake,
      currency: range.currency
    });
    const plans = [];
    if (bot.signalFollow) {
      const dir = bot.lastSignalDirection;
      if (dir !== 'up' && dir !== 'down') {
        bot.waitingTrigger = true;
        bot.liveStatusText = 'Waiting for directional signal…';
        ensureBotTickStream(bot.symbol);
        renderBots();
        return;
      }
      const isHigherLower = bot.pairType === 'higher_lower' || bot.contractType === 'HIGHER' || bot.contractType === 'LOWER';
      const dynContractType = isHigherLower
        ? (dir === 'up' ? 'HIGHER' : 'LOWER')
        : (dir === 'up' ? 'CALL' : 'PUT');
      const dynLabel = isHigherLower
        ? (dir === 'up' ? 'Higher' : 'Lower')
        : (dir === 'up' ? 'Rise' : 'Fall');
      const dynBarrier = isHigherLower
        ? (dir === 'up' ? (bot.higherBarrier || '+0.30') : (bot.lowerBarrier || '-0.30'))
        : '';
      for (let i = 0; i < batchCount; i += 1) {
        plans.push({
          legKey: null,
          contractType: dynContractType,
          label: dynLabel,
          stake: clampedStake,
          symbol: bot.symbol,
          symbolName: bot.symbolName,
          duration: bot.duration,
          durationUnit: bot.durationUnit,
          barrier: dynBarrier,
          barrierTwo: ''
        });
      }
    } else {
      for (let i = 0; i < batchCount; i += 1) {
        plans.push(buildBotLegPlan(bot, null, clampedStake));
      }
    }
    await fireParallelBotOrders(bot, runId, plans);
  }

  async function openDualLegBatch(bot, runId = bot.runId) {
    if (bot.pairOpening) return;
    const batchCount = bot.batchCount || 1;
    const totalNeeded = batchCount * 2;
    if ((bot.runTrades || 0) + bot.pendingOrders + totalNeeded > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
        'success'
      );
      return;
    }
    if (state.openPositions + state.pendingPurchases + totalNeeded > state.maxPositions) {
      throw new Error(`Global position limit requires ${totalNeeded} free slots for ${batchCount}x dual-leg batch.`);
    }
    const stakes = getBotLegStakes(bot);
    bot.pairOpening = true;
    let gate = null;
    try {
      gate = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId);
    } finally {
      bot.pairOpening = false;
      if (bot.status !== 'running') renderBots();
    }
    if (!gate || !gate.ok || !state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return;
    }
    const plans = [];
    for (let i = 0; i < batchCount; i += 1) {
      plans.push(buildBotLegPlan(bot, 'A', stakes.legA));
      plans.push(buildBotLegPlan(bot, 'B', stakes.legB));
    }
    await fireParallelBotOrders(bot, runId, plans, { prefetchedQuotes: gate.prefetchedQuotes });
  }

  async function openGapLockCycle(bot, runId = bot.runId) {
    if (bot.pairOpening) return;
    const batchCount = bot.batchCount || 1;
    const totalNeeded = batchCount * 2;
    if ((bot.runTrades || 0) + bot.pendingOrders + totalNeeded > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
        'success'
      );
      return;
    }
    if (state.openPositions + state.pendingPurchases + totalNeeded > state.maxPositions) {
      throw new Error(`Gap-Lock needs ${totalNeeded} free slots (${batchCount}x pair).`);
    }
    const stakes = getBotLegStakes(bot);
    bot.pairOpening = true;
    let gate = null;
    try {
      gate = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId);
    } finally {
      bot.pairOpening = false;
      if (bot.status !== 'running') renderBots();
    }
    if (!gate || !gate.ok || !state.connected || state.riskLocked || bot.status !== 'running' || bot.runId !== runId) {
      return;
    }
    ensureBotTickStream(bot.symbol);
    const legAPlans = [];
    for (let i = 0; i < batchCount; i += 1) {
      legAPlans.push(buildBotLegPlan(bot, 'A', stakes.legA));
    }
    const { confirmed, firstEntrySpot } = await fireParallelBotOrders(bot, runId, legAPlans, { prefetchedQuotes: gate.prefetchedQuotes });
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
    bot.liveStatusText = 'Running — monitoring open positions';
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
      const targetCount = Math.min(gl.targetBatches, bot.maxTrades - ((bot.runTrades || 0) + bot.pendingOrders));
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

  function stopBot(bot, reason, detail = '', severity = 'neutral') {
    if (!bot || (bot.status !== 'running' && bot.status !== 'reconnecting')) return;
    state.pausedBotsForReconnect = state.pausedBotsForReconnect.filter((id) => id !== bot.id);
    const reasonText = String(reason || 'Stopped manually');
    const detailText = String(detail || reasonText);
    const sev = ['error', 'warning', 'success', 'neutral'].includes(severity) ? severity : 'neutral';
    bot.runId = (bot.runId || 0) + 1;
    bot.status = 'stopped';
    if (bot.runStartedAt && !bot.runEndedAt) bot.runEndedAt = Date.now();
    bot.stopReason = reasonText;
    bot.stopDetail = detailText;
    bot.stopSeverity = sev;
    bot.liveStatusText = reasonText;
    clearBotRuntimeState(bot);
    cleanupUnusedBotTickStreams();
    renderBots();
    logActivity('Bot stopped', `${bot.name} · ${detailText}`, sev === 'error' ? 'error' : 'info');
  }

  function stopAllBots(reason, detail = '', severity = 'warning') {
    const reasonText = String(reason || 'All bots stopped');
    const detailText = String(detail || reasonText);
    const sev = ['error', 'warning', 'success', 'neutral'].includes(severity) ? severity : 'warning';
    let stopped = 0;
    state.pausedBotsForReconnect = [];
    for (const bot of state.bots) {
      if (bot.status === 'running' || bot.status === 'reconnecting') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        if (bot.runStartedAt && !bot.runEndedAt) bot.runEndedAt = Date.now();
        bot.stopReason = reasonText;
        bot.stopDetail = detailText;
        bot.stopSeverity = sev;
        bot.liveStatusText = reasonText;
        clearBotRuntimeState(bot);
        stopped += 1;
      }
    }
    cleanupUnusedBotTickStreams();
    if (stopped) {
      logActivity('All bots stopped', detailText, sev === 'error' ? 'error' : 'info');
      renderBots();
    }
  }

  function removeBot(id) {
    const bot = state.bots.find((item) => item.id === id);
    if (!bot || bot.status === 'running' || bot.status === 'reconnecting' || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting) return;
    state.pausedBotsForReconnect = state.pausedBotsForReconnect.filter((botId) => botId !== id);
    if (state.editingBotId === id) cancelEditBot();
    if (state.liveMonitorBotId === id) closeBotLiveMonitor();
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
    if (!record) {
      if (subscriptionId && state.connected && state.socket && state.socket.readyState === WebSocket.OPEN) {
        socketRequest({ forget: subscriptionId }).catch(() => {});
      }
      return;
    }
    record.contractId = id;
    if (subscriptionId && record.subscriptionId !== subscriptionId) {
      if (record.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
        socketRequest({ forget: record.subscriptionId }).catch(() => {});
      }
      record.subscriptionId = subscriptionId;
    }

    if (contract.contract_type) record.contractType = contract.contract_type;
    if (contract.status) record.status = String(contract.status).toLowerCase();
    if (contract.longcode) record.longcode = String(contract.longcode);
    if (contract.underlying) {
      record.symbol = contract.underlying;
      const symbolInfo = state.symbols.find((item) => item.symbol === contract.underlying);
      record.symbolName = symbolInfo ? symbolInfo.name : contract.underlying;
    }

    if (contract.barrier !== undefined && contract.barrier !== null && contract.barrier !== '') {
      record.barrier = String(contract.barrier);
    }
    if (contract.high_barrier !== undefined && contract.high_barrier !== null && contract.high_barrier !== '') {
      record.highBarrier = String(contract.high_barrier);
    }
    if (contract.low_barrier !== undefined && contract.low_barrier !== null && contract.low_barrier !== '') {
      record.lowBarrier = String(contract.low_barrier);
    }
    if (contract.barrier2 !== undefined && contract.barrier2 !== null && contract.barrier2 !== '') {
      record.barrierTwo = String(contract.barrier2);
    }

    const dateStart = toFiniteNum(contract.date_start);
    if (dateStart !== null && dateStart > 0) record.dateStart = dateStart;

    const dateExpiry = toFiniteNum(contract.date_expiry ?? contract.expiry_time);
    if (dateExpiry !== null && dateExpiry > 0) {
      record.dateExpiry = dateExpiry;
      record.expiry = dateExpiry;
    }

    const entryPrice = toFiniteNum(contract.entry_tick ?? contract.entry_spot);
    if (entryPrice !== null) {
      record.entryPrice = entryPrice;
      const owningBot = state.bots.find((item) => item.id === record.botId);
      if (owningBot && owningBot.gapLockState && owningBot.gapLockState.active && record.leg === 'A') {
        owningBot.gapLockState.entrySpot = entryPrice;
      }
    }

    const entryEpoch = toFiniteNum(contract.entry_tick_time ?? contract.entry_spot_time);
    if (entryEpoch !== null && entryEpoch > 0) record.entryEpoch = entryEpoch;

    const exitPrice = toFiniteNum(contract.exit_tick ?? contract.exit_spot);
    if (exitPrice !== null) record.exitPrice = exitPrice;

    const exitEpoch = toFiniteNum(contract.exit_tick_time ?? contract.exit_spot_time);
    if (exitEpoch !== null && exitEpoch > 0) record.exitEpoch = exitEpoch;

    const currentSpot = toFiniteNum(contract.current_spot);
    if (currentSpot !== null) record.currentSpot = currentSpot;

    const currentSpotTime = toFiniteNum(contract.current_spot_time);
    if (currentSpotTime !== null && currentSpotTime > 0) record.currentSpotTime = currentSpotTime;

    const tickCount = toFiniteNum(contract.tick_count);
    if (tickCount !== null) record.tickCount = tickCount;

    if (Array.isArray(contract.tick_stream)) {
      record.tickStream = contract.tick_stream
        .map((t) => ({
          epoch: toFiniteNum(t && t.epoch),
          quote: toFiniteNum(t && (t.tick ?? t.quote))
        }))
        .filter((t) => t.epoch !== null && t.quote !== null);
    }

    const payout = toFiniteNum(contract.payout);
    if (payout !== null) record.payout = payout;

    const buyPrice = toFiniteNum(contract.buy_price);
    if (buyPrice !== null) {
      record.buyPrice = buyPrice;
      record.stake = buyPrice;
    }

    const bidPrice = toFiniteNum(contract.bid_price);
    record.bidPrice = bidPrice;

    const profit = toFiniteNum(contract.profit);
    if (profit !== null) record.profit = profit;

    record.isSold = toBoolFlag(contract.is_sold);
    record.isExpired = toBoolFlag(contract.is_expired);
    record.isValidToSell = toBoolFlag(contract.is_valid_to_sell);

    if (record.symbol === state.dt.symbol && dtraderChart && state.dt.granularity === 0) {
      const chartData = Array.isArray(dtraderChart.data) ? dtraderChart.data : [];
      const lastBarEpoch = chartData.length ? chartData[chartData.length - 1].epoch : -Infinity;
      if (record.tickStream && record.tickStream.length > 0) {
        const newest = record.tickStream[record.tickStream.length - 1];
        if (newest && newest.epoch >= lastBarEpoch) {
          dtraderChart.pushTick({ epoch: newest.epoch, quote: newest.quote });
        }
      } else if (record.exitEpoch !== null && record.exitPrice !== null && record.exitEpoch >= lastBarEpoch) {
        dtraderChart.pushTick({ epoch: record.exitEpoch, quote: record.exitPrice });
      }
    }
    if (record.symbol === state.blmFeedSymbol && botLiveChart && state.liveMonitorBotId &&
        record.botId === state.liveMonitorBotId) {
      const blmData = Array.isArray(botLiveChart.data) ? botLiveChart.data : [];
      const lastBlmEpoch = blmData.length ? blmData[blmData.length - 1].epoch : -Infinity;
      if (record.tickStream && record.tickStream.length > 0) {
        const newest = record.tickStream[record.tickStream.length - 1];
        if (newest && newest.epoch >= lastBlmEpoch) {
          botLiveChart.pushTick({ epoch: newest.epoch, quote: newest.quote });
          state.blmLastPrice = newest.quote;
          if (els.blmLivePrice) els.blmLivePrice.textContent = formatDtPrice(newest.quote, state.blmPipSize);
        }
      } else if (record.exitEpoch !== null && record.exitPrice !== null && record.exitEpoch >= lastBlmEpoch) {
        botLiveChart.pushTick({ epoch: record.exitEpoch, quote: record.exitPrice });
        state.blmLastPrice = record.exitPrice;
        if (els.blmLivePrice) els.blmLivePrice.textContent = formatDtPrice(record.exitPrice, state.blmPipSize);
      }
    }

    renderOpenContracts();
    renderDTraderPositions();
    syncDTraderChartOverlays();
    renderDTraderContractCard();
    refreshLiveTelemetryViews();

    const isSettledNow = record.isSold ||
      record.status === 'won' ||
      record.status === 'lost' ||
      record.status === 'sold';
    if (!isSettledNow || record.settled) {
      if (state.detailTradeId === id && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
        const liveTrade = getLedgerTradeById(id);
        if (liveTrade) renderTradeDetailModal(liveTrade, { skipHydrate: true });
      }
      return;
    }

    record.settled = true;
    record.selling = false;
    if (record.subscriptionId && state.socket && state.socket.readyState === WebSocket.OPEN) {
      socketRequest({ forget: record.subscriptionId }).catch(() => {});
    }
    if (record.trackPnl && profit !== null) {
      state.sessionPnl = Strategy.roundCurrency(state.sessionPnl + profit, state.currency || 'USD');
    }
    state.openPositions = Math.max(0, state.openPositions - 1);
    const bot = state.bots.find((item) => item.id === record.botId);
    const tradeProfit = profit !== null ? profit : (toFiniteNum(record.profit) ?? 0);
    const settledStatus = (record.status === 'won' || record.status === 'lost' || record.status === 'sold')
      ? record.status
      : (tradeProfit > 0 ? 'won' : (tradeProfit < 0 ? 'lost' : 'sold'));
    const curr = state.currency || 'USD';
    const buyPriceVal = record.buyPrice ?? record.stake ?? 0;
    const sellPriceVal = record.bidPrice ?? (settledStatus === 'won'
      ? (record.payout ?? 0)
      : Math.max(0, buyPriceVal + tradeProfit));
    const finalExitSpot = record.exitPrice ?? record.currentSpot ?? null;

    state.closedTradeHistory.set(id, {
      contractId: id,
      source: record.botId ? 'bot' : 'manual',
      sourceLabel: record.botId ? (bot ? bot.name : 'Bot') : 'Manual',
      botId: record.botId || null,
      botName: bot ? bot.name : '',
      runNumber: record.runNumber ?? null,
      leg: record.leg ?? null,
      symbol: record.symbol || '',
      symbolName: record.symbolName || getSymbolLabel(record.symbol),
      contractType: record.contractType || 'Contract',
      entryPrice: record.entryPrice ?? null,
      entrySpot: record.entryPrice ?? null,
      exitPrice: finalExitSpot,
      exitSpot: finalExitSpot,
      currentSpot: record.currentSpot ?? null,
      barrier: record.barrier || '',
      highBarrier: record.highBarrier || '',
      lowBarrier: record.lowBarrier || record.barrierTwo || '',
      dateStart: record.dateStart ?? null,
      dateExpiry: record.dateExpiry ?? record.expiry ?? null,
      entryEpoch: record.entryEpoch ?? record.dateStart ?? null,
      exitEpoch: record.exitEpoch ?? null,
      tickCount: record.tickCount ?? null,
      tickStream: Array.isArray(record.tickStream)
        ? record.tickStream.map((pt) => ({ ...pt }))
        : [],
      duration: record.duration ?? null,
      durationUnit: record.durationUnit || '',
      longcode: record.longcode || '',
      buyPrice: buyPriceVal,
      stake: buyPriceVal,
      sellPrice: sellPriceVal,
      payout: record.payout ?? 0,
      profit: tradeProfit,
      purchaseTime: record.dateStart || record.entryEpoch || Math.floor(Date.now() / 1000),
      sellTime: record.exitEpoch || Math.floor(Date.now() / 1000),
      status: settledStatus,
      settled: true,
      fromSession: true,
      currency: curr,
      pipSize: record.pipSize
    });

    if (bot) {
      bot.openPositions = Math.max(0, bot.openPositions - 1);
      if (record.leg) bot.legsOpen[record.leg] = Math.max(0, (bot.legsOpen[record.leg] || 0) - 1);
      if (record.trackPnl && profit !== null) {
        bot.cycleNetPnl = Strategy.roundCurrency((bot.cycleNetPnl || 0) + profit, curr);
        const payoutEarned = Math.max(0, (record.stake || 0) + profit);
        bot.cyclePayoutTotal = Strategy.roundCurrency((bot.cyclePayoutTotal || 0) + payoutEarned, curr);
      }
      bot.realizedPnl = Strategy.roundCurrency((bot.realizedPnl || 0) + tradeProfit, curr);
      bot.peakPnl = Math.max(bot.peakPnl || 0, bot.realizedPnl);
      if (settledStatus === 'won' || (settledStatus !== 'lost' && tradeProfit > 0)) {
        bot.wins = (bot.wins || 0) + 1;
      } else if (settledStatus === 'lost' || tradeProfit < 0) {
        bot.losses = (bot.losses || 0) + 1;
      }
      if (!Array.isArray(bot.equityHistory) || !bot.equityHistory.length) {
        bot.equityHistory = [{ time: Date.now(), pnl: 0 }];
      }
      bot.equityHistory.push({ time: Date.now(), pnl: bot.realizedPnl });
      if (bot.equityHistory.length > 200) {
        bot.equityHistory = bot.equityHistory.slice(-200);
      }
    }

    const settledAt = Date.now();
    const settledSnapshot = {
      ...record,
      contractId: id,
      settled: true,
      settledAt,
      expiresAt: settledAt + 15000,
      tickStream: Array.isArray(record.tickStream)
        ? record.tickStream.map((pt) => ({ ...pt }))
        : []
    };
    state.recentSettledContracts = [
      settledSnapshot,
      ...state.recentSettledContracts.filter((item) => item && item.contractId !== id)
    ].slice(0, 6);

    state.contracts.delete(id);
    updateSummary();
    renderBots();
    renderOpenContracts();
    renderDTraderPositions();
    syncDTraderChartOverlays();
    renderDTraderContractCard();
    refreshLiveTelemetryViews();
    if (state.detailTradeId === id && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
      const settledTrade = state.closedTradeHistory.get(id);
      if (settledTrade) renderTradeDetailModal(settledTrade, { skipHydrate: true });
    }
    logActivity('Contract settled', `#${id} · P&L ${record.trackPnl && profit !== null ? formatMoney(profit, state.currency, true) : 'not included in this session'}`, record.trackPnl && profit !== null && profit < 0 ? 'error' : 'trade');

    if (record.trackPnl && profit !== null) {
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
    if ((bot.runTrades || 0) + bot.pendingOrders + needed > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run. Click Start bot to begin a new run.`,
        'success'
      );
      return;
    }
    await launchBotCycle(bot, runId);
  }

  async function maintainRollingDualLeg(bot, legKey, runId) {
    if (bot.status !== 'running' || bot.runId !== runId || !legKey) return;
    const batchCount = bot.batchCount || 1;
    const pendingForLeg = bot.pendingLegs[legKey] || 0;
    if ((bot.legsOpen[legKey] || 0) + pendingForLeg >= batchCount) return;

    const scheduleRollingLegRetry = (delayMs) => {
      if (bot.status !== 'running' || bot.runId !== runId || state.riskLocked) return;
      if (!bot.rollingRetryTimers || typeof bot.rollingRetryTimers !== 'object') {
        bot.rollingRetryTimers = {};
      }
      if (bot.rollingRetryTimers[legKey]) {
        window.clearTimeout(bot.rollingRetryTimers[legKey]);
      }
      bot.rollingRetryTimers[legKey] = window.setTimeout(() => {
        if (bot.rollingRetryTimers) delete bot.rollingRetryTimers[legKey];
        if (bot.status === 'running' && bot.runId === runId && !state.riskLocked && state.connected) {
          maintainRollingDualLeg(bot, legKey, runId);
        }
      }, delayMs);
    };

    if (bot.rollingRetryTimers && bot.rollingRetryTimers[legKey]) {
      window.clearTimeout(bot.rollingRetryTimers[legKey]);
      delete bot.rollingRetryTimers[legKey];
    }

    if (bot.pairOpening || bot.rollingScanning) {
      scheduleRollingLegRetry(600);
      return;
    }

    if ((bot.runTrades || 0) + bot.pendingOrders + 1 > bot.maxTrades) {
      const doneCount = bot.runTrades || 0;
      stopBot(
        bot,
        `Completed ${doneCount} / ${bot.maxTrades} trades`,
        `Completed all ${doneCount} / ${bot.maxTrades} trades for this run (remaining open legs will settle normally). Click Start bot to begin a new run.`,
        'success'
      );
      return;
    }
    if (state.openPositions + state.pendingPurchases + 1 > state.maxPositions) {
      stopBot(
        bot,
        'Global position limit reached',
        'Global position limit prevented restoring rolling dual-leg. Wait for open positions to settle or raise Max open positions.',
        'warning'
      );
      logActivity('Rolling replenishment stopped', `${bot.name} · no free position slot for Leg ${legKey}.`, 'error');
      return;
    }

    const stakes = getBotLegStakes(bot);
    const targetStake = legKey === 'A' ? stakes.legA : stakes.legB;
    bot.pendingLegs[legKey] = pendingForLeg + 1;

    try {
      bot.rollingScanning = true;
      let gate = null;
      try {
        gate = await ensureProfitableDualLegDuration(bot, stakes.legA, stakes.legB, runId, { skipAutoRetry: true });
      } finally {
        bot.rollingScanning = false;
      }
      if (bot.status !== 'running' || bot.runId !== runId || state.riskLocked) return;
      if (!gate || !gate.ok) {
        const retryDelay = Math.min(20000, 5000 * (bot.profitGateSkipCount || 1));
        scheduleRollingLegRetry(retryDelay);
        return;
      }
      const plan = buildBotLegPlan(bot, legKey, targetStake);
      await fireParallelBotOrders(bot, runId, [plan], { prefetchedQuotes: gate.prefetchedQuotes });
    } catch (error) {
      if (isRateLimitError(error) && bot.status === 'running' && bot.runId === runId) {
        bot.rateLimitHits = (bot.rateLimitHits || 0) + 1;
        const cooldownMs = Math.min(45000, 15000 * bot.rateLimitHits);
        const secs = Math.round(cooldownMs / 1000);
        bot.liveStatusText = `Rate limit cooldown · retrying in ${secs}s…`;
        logActivity('Rate limit cooldown', `${bot.name} paused Leg ${legKey} ${secs}s for Deriv rate limit and will resume automatically.`);
        scheduleRollingLegRetry(cooldownMs);
        renderBots();
        return;
      }
      const msg = (error && error.message) || `Rolling Leg ${legKey} could not be replenished.`;
      stopBot(bot, `Stopped: ${msg}`, `Stopped: ${msg}`, 'error');
      logActivity('Rolling replenishment failed', `${bot.name}: ${msg}`, 'error');
      showToast(`${bot.name}: ${msg}`, 'error');
    } finally {
      bot.pendingLegs[legKey] = Math.max(0, (bot.pendingLegs[legKey] || 1) - 1);
      renderBots();
    }
  }

  function handleDisconnect(reason) {
    const openAtDisconnect = state.openPositions;
    if (typeof activeModalClose === 'function') activeModalClose(false);
    cancelReconnectTimer();
    state.reconnectInGrace = false;
    state.reconnectAttempts = 0;
    state.pausedBotsForReconnect = [];
    state.reconnectContractMeta.clear();
    stopPingTimer();
    closePublicSocket();
    state.connected = false;
    state.connecting = false;
    state.sessionReady = false;
    state.sessionIssue = '';
    state.socket = null;
    state.dt.busy = false;
    state.dt.quote = null;
    state.dt.quoteTimestamp = 0;
    if (state.dt.quoteTimer) {
      window.clearTimeout(state.dt.quoteTimer);
      state.dt.quoteTimer = null;
    }
    state.dt.quoteSeq += 1;
    state.dt.subscribedSymbol = '';
    state.dt.subscriptionId = '';
    state.dt.subscriptionSocket = null;
    state.scanCache.clear();
    if (state.manualDisconnect) {
      state.riskLocked = false;
      state.riskLockReason = '';
      state.sessionPnl = 0;
      state.peakSessionPnl = 0;
      state.consecutiveLosses = 0;
      state.connectedAccountId = '';
      state.lastAccount = null;
    }
    state.botTickStreams.clear();
    state.recentSettledContracts = [];
    state.closedTradeHistory.clear();
    state.historySynced = false;
    state.historyLoading = false;
    closeBotLiveMonitor();
    closeTradeDetailModal();
    state.dt.focusedContractId = null;
    state.marketRequestSequence += 1;
    state.symbols = [];
    state.marketContracts = [];
    state.hedgeOptions = [];
    state.contracts.clear();
    state.openPositions = 0;
    state.pendingPurchases = 0;
    for (const bot of state.bots) {
      if (bot.status === 'running' || bot.status === 'reconnecting') {
        bot.runId = (bot.runId || 0) + 1;
        bot.status = 'stopped';
        if (bot.runStartedAt && !bot.runEndedAt) bot.runEndedAt = Date.now();
        if (state.manualDisconnect) {
          bot.stopReason = 'Disconnected manually';
          bot.stopDetail = 'Stopped manually when disconnecting from Deriv.';
          bot.stopSeverity = 'neutral';
        } else {
          bot.stopReason = 'Connection closed';
          bot.stopDetail = 'Stopped: Deriv connection closed.';
          bot.stopSeverity = 'warning';
        }
        bot.liveStatusText = bot.stopReason;
      } else if (!bot.stopReason) {
        bot.liveStatusText = 'Stopped';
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

    const canShowAccountPick = state.authMode === 'oauth' && state.accounts.length > 0;
    els.accountPick.hidden = !canShowAccountPick;
    els.connectionForm.hidden = canShowAccountPick;
    if (els.oauthLogout) els.oauthLogout.hidden = !canShowAccountPick;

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
    renderDTraderPositions();
    syncDTraderChartOverlays();
    renderDTraderContractCard();
    updateDTraderTopbar();
    scheduleDTraderQuote();
    setConnectionState('idle', 'Not connected');
    renderBots();
    updateSummary();
    updateActiveNavigation();
    renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
    if (state.dt.initialized && els.manualTradesSection && !els.manualTradesSection.hidden) {
      subscribeDTraderFeed();
    }
    if (reason) {
      const openNote = openAtDisconnect ? ` Check ${openAtDisconnect} open position${openAtDisconnect === 1 ? '' : 's'} in Deriv; existing contracts are not closed by disconnecting.` : '';
      logActivity('Disconnected', `${reason}${openNote}`, 'error');
    }
  }

  function disconnect() {
    state.manualDisconnect = true;
    state.lastAccount = null;
    clearSavedLastAccount();
    cancelReconnectTimer();
    state.reconnectInGrace = false;
    state.reconnectAttempts = 0;
    state.pausedBotsForReconnect = [];
    state.reconnectContractMeta.clear();
    stopAllBots('Disconnected manually', 'Stopped manually when disconnecting from Deriv.', 'neutral');
    if (state.socket) state.socket.close();
    else handleDisconnect('Disconnected by user.');
  }

  function syncRiskControlInputsFromState() {
    if (els.lossLimit) els.lossLimit.value = String(state.lossLimit);
    if (els.takeProfitInput) els.takeProfitInput.value = String(state.takeProfit);
    if (els.trailingStopInput) els.trailingStopInput.value = String(state.trailingStop);
    if (els.maxConsecLossesInput) els.maxConsecLossesInput.value = String(state.maxConsecutiveLosses);
    if (els.minStakeLimitInput) els.minStakeLimitInput.value = String(state.minStakeLimit || 0);
    if (els.maxStakeLimitInput) els.maxStakeLimitInput.value = String(state.maxStakeLimit || 0);
    if (els.maxPositionsInput) els.maxPositionsInput.value = String(state.maxPositions);
    if (els.positionLimit) els.positionLimit.textContent = String(state.maxPositions);
  }

  function renderRiskSaveStatus(isDirty, savedAt = riskControlsSavedAt) {
    if (!els.riskSaveStatus) return;
    if (isDirty) {
      els.riskSaveStatus.classList.remove('is-saved');
      els.riskSaveStatus.classList.add('is-dirty');
      els.riskSaveStatus.textContent = 'Unsaved changes';
      return;
    }
    els.riskSaveStatus.classList.remove('is-dirty');
    els.riskSaveStatus.classList.add('is-saved');
    if (Number.isFinite(savedAt) && savedAt > 0) {
      const timeStr = new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      els.riskSaveStatus.textContent = `Saved · ${timeStr}`;
    } else {
      els.riskSaveStatus.textContent = 'Saved';
    }
  }

  function markRiskControlsDirty() {
    renderRiskSaveStatus(true);
  }

  function loadSavedRiskControls() {
    try {
      const raw = window.localStorage.getItem(RISK_CONTROLS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const lossLimit = Number(parsed.lossLimit);
          if (Number.isFinite(lossLimit) && lossLimit > 0) {
            state.lossLimit = lossLimit;
          }
          const maxPositions = Number(parsed.maxPositions);
          if (Number.isFinite(maxPositions)) {
            state.maxPositions = Math.max(1, Math.min(20, Math.floor(maxPositions)));
          }
          const takeProfit = Number(parsed.takeProfit);
          if (Number.isFinite(takeProfit) && takeProfit >= 0) {
            state.takeProfit = takeProfit;
          }
          const trailingStop = Number(parsed.trailingStop);
          if (Number.isFinite(trailingStop) && trailingStop >= 0) {
            state.trailingStop = trailingStop;
          }
          const maxConsecutiveLosses = Number(parsed.maxConsecutiveLosses);
          if (Number.isFinite(maxConsecutiveLosses) && maxConsecutiveLosses >= 0) {
            state.maxConsecutiveLosses = Math.max(0, Math.min(50, Math.floor(maxConsecutiveLosses)));
          }
          const minStakeLimit = Number(parsed.minStakeLimit);
          if (Number.isFinite(minStakeLimit) && minStakeLimit >= 0) {
            state.minStakeLimit = minStakeLimit;
          }
          const maxStakeLimit = Number(parsed.maxStakeLimit);
          if (Number.isFinite(maxStakeLimit) && maxStakeLimit >= 0) {
            state.maxStakeLimit = maxStakeLimit;
          }
          if (state.minStakeLimit > 0 && state.maxStakeLimit > 0 && state.minStakeLimit > state.maxStakeLimit) {
            state.maxStakeLimit = 0;
          }
          const savedAt = Number(parsed.savedAt);
          if (Number.isFinite(savedAt) && savedAt > 0) {
            riskControlsSavedAt = savedAt;
          }
        }
      }
    } catch {
      // Ignore storage access errors or corrupted JSON and keep defaults.
    }
    syncRiskControlInputsFromState();
    renderRiskSaveStatus(false, riskControlsSavedAt);
  }

  function saveRiskControls({ showFeedback = true } = {}) {
    const lossVal = Number(els.lossLimit && els.lossLimit.value);
    if (!Number.isFinite(lossVal) || lossVal <= 0) {
      if (els.lossLimit) els.lossLimit.value = String(state.lossLimit);
      showToast('Enter a session loss limit greater than 0 before saving.', 'error');
      return false;
    }

    const rawPosText = els.maxPositionsInput ? els.maxPositionsInput.value.trim() : '';
    const rawPositions = rawPosText !== '' ? Number(rawPosText) : NaN;
    const clampedPositions = Number.isFinite(rawPositions)
      ? Math.max(1, Math.min(20, Math.floor(rawPositions)))
      : state.maxPositions;

    const minStakeVal = Math.max(0, Number(els.minStakeLimitInput && els.minStakeLimitInput.value) || 0);
    const maxStakeVal = Math.max(0, Number(els.maxStakeLimitInput && els.maxStakeLimitInput.value) || 0);
    if (minStakeVal > 0 && maxStakeVal > 0 && minStakeVal > maxStakeVal) {
      showToast('Minimum stake limit cannot be greater than maximum stake limit.', 'error');
      if (els.minStakeLimitInput) els.minStakeLimitInput.focus();
      return false;
    }

    readRiskControlsFromInputs();
    state.lossLimit = lossVal;
    state.maxPositions = clampedPositions;
    syncRiskControlInputsFromState();
    updateSummary();
    renderOpenContracts();
    renderBots();

    const savedAt = Date.now();
    const payload = {
      lossLimit: state.lossLimit,
      maxPositions: state.maxPositions,
      takeProfit: state.takeProfit,
      trailingStop: state.trailingStop,
      maxConsecutiveLosses: state.maxConsecutiveLosses,
      minStakeLimit: state.minStakeLimit,
      maxStakeLimit: state.maxStakeLimit,
      savedAt
    };

    try {
      window.localStorage.setItem(RISK_CONTROLS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      showToast('Could not save risk controls to browser storage.', 'error');
      return false;
    }

    riskControlsSavedAt = savedAt;
    renderRiskSaveStatus(false, savedAt);

    if (showFeedback) {
      if (els.saveRiskControlsBtn) {
        if (riskSaveBtnTimer) window.clearTimeout(riskSaveBtnTimer);
        els.saveRiskControlsBtn.textContent = 'Saved ✓';
        riskSaveBtnTimer = window.setTimeout(() => {
          riskSaveBtnTimer = null;
          if (els.saveRiskControlsBtn) {
            els.saveRiskControlsBtn.textContent = 'Save risk controls';
          }
        }, 1800);
      }
      const stakeRangeNote = formatStakeRangeLabel(state.minStakeLimit, state.maxStakeLimit);
      showToast('Risk controls saved.', 'success');
      logActivity(
        'Risk controls saved',
        `Loss limit ${state.lossLimit}, max positions ${state.maxPositions}${state.takeProfit ? ', take profit ' + state.takeProfit : ''}${state.trailingStop ? ', trailing lock ' + state.trailingStop : ''}${state.maxConsecutiveLosses ? ', max streak ' + state.maxConsecutiveLosses : ''}${stakeRangeNote ? ', stake range ' + stakeRangeNote : ''}.`
      );
    }

    if (state.connected) checkSessionRiskGuard(true);
    return true;
  }

  function readRiskControlsFromInputs() {
    const lossVal = Number(els.lossLimit.value);
    if (Number.isFinite(lossVal) && lossVal > 0) state.lossLimit = lossVal;
    state.takeProfit = Math.max(0, Number(els.takeProfitInput && els.takeProfitInput.value) || 0);
    state.trailingStop = Math.max(0, Number(els.trailingStopInput && els.trailingStopInput.value) || 0);
    state.maxConsecutiveLosses = Math.max(0, Math.floor(Number(els.maxConsecLossesInput && els.maxConsecLossesInput.value) || 0));
    state.minStakeLimit = Math.max(0, Number(els.minStakeLimitInput && els.minStakeLimitInput.value) || 0);
    state.maxStakeLimit = Math.max(0, Number(els.maxStakeLimitInput && els.maxStakeLimitInput.value) || 0);
  }

  function checkSessionRiskGuard(triggerToast = true) {
    const curr = state.currency || 'USD';
    const guard = Strategy.evaluateSessionGuard({
      sessionPnl: state.sessionPnl,
      peakSessionPnl: state.peakSessionPnl,
      lossLimit: state.lossLimit,
      takeProfit: state.takeProfit,
      trailingStop: state.trailingStop,
      consecutiveLosses: state.consecutiveLosses,
      maxConsecutiveLosses: state.maxConsecutiveLosses,
      currency: curr
    });
    state.peakSessionPnl = guard.peakSessionPnl;
    if (!guard.blocked) return false;
    state.riskLocked = true;
    state.riskLockReason = guard.reason || 'loss_limit';
    let stopTitle = 'Risk limit reached';
    let stopDetail = guard.message;
    let stopSev = 'error';
    if (state.riskLockReason === 'loss_limit') {
      stopTitle = 'Session loss limit reached';
      stopDetail = `Session loss limit reached (${formatMoney(state.sessionPnl, curr)} / -${formatMoney(Math.abs(state.lossLimit), curr)}). Raise your Loss Limit in Risk Controls or unlock to resume.`;
      stopSev = 'error';
    } else if (state.riskLockReason === 'take_profit') {
      stopTitle = 'Take-profit target hit';
      stopDetail = `Session take-profit target hit (${formatMoney(state.sessionPnl, curr, true)}). Profits locked!`;
      stopSev = 'success';
    } else if (state.riskLockReason === 'trailing_stop') {
      stopTitle = 'Trailing profit lock triggered';
      stopDetail = `Trailing profit lock triggered from peak ${formatMoney(state.peakSessionPnl, curr, true)}.`;
      stopSev = 'success';
    } else if (state.riskLockReason === 'consecutive_losses') {
      stopTitle = 'Max consecutive losses reached';
      stopDetail = `Reached max consecutive losses (${state.consecutiveLosses} in a row).`;
      stopSev = 'warning';
    }
    stopAllBots(stopTitle, stopDetail, stopSev);
    if (state.connected && state.account) {
      setConnectionState(getAccountType(state.account), `Connected · ${state.riskLockReason.replace(/_/g, ' ')}`);
    } else {
      renderRiskLockBanner();
    }
    updateDTraderActionButtons();
    if (triggerToast) {
      const isProfitLock = guard.reason === 'take_profit' || guard.reason === 'trailing_stop';
      showToast(stopDetail, isProfitLock ? 'success' : 'error');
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
    const raw = typeof next === 'string' ? next.trim() : next;
    if (raw === '' || raw === null || raw === undefined) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const value = Math.floor(parsed);
    state.maxPositions = Math.max(1, Math.min(20, value));
    updateSummary();
    renderOpenContracts();
  }

  const PAIR_TYPE_SPECS = {
    rise_fall: { contractTypeA: 'CALL', contractTypeB: 'PUT', labelA: 'Rise', labelB: 'Fall' },
    rise_fall_equal: { contractTypeA: 'CALLE', contractTypeB: 'PUTE', labelA: 'Rise · Equal', labelB: 'Fall · Equal' },
    higher_lower: { contractTypeA: 'HIGHER', contractTypeB: 'LOWER', labelA: 'Higher', labelB: 'Lower' },
    over_under: { contractTypeA: 'DIGITOVER', contractTypeB: 'DIGITUNDER', labelA: 'Over', labelB: 'Under' },
    even_odd: { contractTypeA: 'DIGITEVEN', contractTypeB: 'DIGITODD', labelA: 'Even', labelB: 'Odd' }
  };

  const BOT_LIBRARY_CATEGORY_LABELS = {
    rise_fall: 'Rise / Fall',
    rise_fall_equal: 'Rise/Eq · Ties',
    higher_lower: 'Higher / Lower',
    over_under: 'Over / Under',
    even_odd: 'Even / Odd',
    trend_signal: 'Trend / Signal'
  };

  const CATEGORY_BOT_TEMPLATES = [
    {
      id: 'lib-rf-step100-10t',
      category: 'rise_fall',
      name: 'Step 100 · 10t Rise/Fall (Fixed)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'hedge',
      pairType: 'rise_fall',
      hedgeCycle: 'synchronized',
      duration: 10,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: true,
      entryTrigger: 'tick_streak',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '10t CALL+PUT · $4 ($2+$2) · Tick Streak 3 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$1.14/win' },
        { label: '5k Win Rate', value: '77.0% win' },
        { label: '5k Net', value: '+$88.40 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-rf-step100-4t',
      category: 'rise_fall',
      name: 'Step 100 · 4t Squeeze Rise/Fall (Fixed)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'hedge',
      pairType: 'rise_fall',
      hedgeCycle: 'synchronized',
      duration: 4,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: true,
      entryTrigger: 'volatility_squeeze',
      triggerParam: 0.30,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '4t CALL+PUT · $4 ($2+$2) · Squeeze 0.30 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$2.16/win' },
        { label: 'Session TP', value: '69.2% TP' },
        { label: '5k Net', value: '+$48.72 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-rf-step100-2t',
      category: 'rise_fall',
      name: 'Step 100 · 2t Turbo Rise/Fall (381%)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'hedge',
      pairType: 'rise_fall',
      hedgeCycle: 'synchronized',
      duration: 2,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: true,
      entryTrigger: 'tick_streak',
      triggerParam: 4,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 20,
      setup: '2t CALL+PUT · $4 ($2+$2) · Tick Streak 4 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$3.63/win' },
        { label: '5k Win Rate', value: '51.7% win' },
        { label: 'Efficiency', value: '95.4% eff', isPos: false }
      ]
    },
    {
      id: 'lib-rfe-step100-6t',
      category: 'rise_fall_equal',
      name: 'Step 100 · 6t Tie Win-Both (Fixed)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'hedge',
      pairType: 'rise_fall_equal',
      hedgeCycle: 'synchronized',
      duration: 6,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'tick_streak',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '6t CALLE+PUTE · $4 ($2+$2) · Tick Streak 3 · Fixed Stake',
      stats: [
        { label: 'Tie Bonus', value: '+$1.98 tie' },
        { label: 'Session TP', value: '80.0% TP' },
        { label: '5k Net', value: '+$37.46 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-rfe-step100-4t',
      category: 'rise_fall_equal',
      name: 'Step 100 · 4t Lowest-Edge Tie Win-Both',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'hedge',
      pairType: 'rise_fall_equal',
      hedgeCycle: 'synchronized',
      duration: 4,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'immediate',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '4t CALLE+PUTE · $4 ($2+$2) · Immediate · Fixed Stake',
      stats: [
        { label: 'Tie Bonus', value: '+$1.72 tie' },
        { label: 'Tie Rate', value: '37.5% tie' },
        { label: 'Efficiency', value: '98.3% eff', isPos: false }
      ]
    },
    {
      id: 'lib-hl-v100-strangle',
      category: 'higher_lower',
      name: 'V100 · Breakout Strangle (Fixed +0.30/-0.30)',
      market: 'R_100',
      marketName: 'Volatility 100 Index',
      marketTag: 'V100',
      tradeMode: 'hedge',
      pairType: 'higher_lower',
      hedgeCycle: 'synchronized',
      duration: 10,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '+0.30',
      lowerBarrier: '-0.30',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'tick_streak',
      triggerParam: 4,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '10t HIGHER(+0.30)/LOWER(-0.30) · $4 · Streak 4 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$4.18/win' },
        { label: 'Session TP', value: '66.7% TP' },
        { label: '5k Net', value: '+$82.78 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-hl-v1001s-strangle',
      category: 'higher_lower',
      name: 'V100 (1s) · High-Win Strangle (+0.30/-0.30)',
      market: '1HZ100V',
      marketName: 'Volatility 100 (1s) Index',
      marketTag: 'V100 (1s)',
      tradeMode: 'hedge',
      pairType: 'higher_lower',
      hedgeCycle: 'synchronized',
      duration: 10,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '+0.30',
      lowerBarrier: '-0.30',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'immediate',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '10t HIGHER(+0.30)/LOWER(-0.30) · $4 · Immediate · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$0.52/win' },
        { label: '5k Win Rate', value: '84.8% win' },
        { label: 'Efficiency', value: '95.8% eff', isPos: false }
      ]
    },
    {
      id: 'lib-hl-v100-overlap',
      category: 'higher_lower',
      name: 'V100 · Range Win-Both Overlap (-0.20/+0.20)',
      market: 'R_100',
      marketName: 'Volatility 100 Index',
      marketTag: 'V100',
      tradeMode: 'hedge',
      pairType: 'higher_lower',
      hedgeCycle: 'synchronized',
      duration: 5,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '-0.20',
      lowerBarrier: '+0.20',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'volatility_squeeze',
      triggerParam: 0.33,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '5t HIGHER(-0.20)/LOWER(+0.20) · $4 · Squeeze 0.33 · Fixed Stake',
      stats: [
        { label: 'Both Win', value: '+$1.08 both' },
        { label: 'Both Rate', value: '54.9% both' },
        { label: 'Efficiency', value: '97.2% eff', isPos: false }
      ]
    },
    {
      id: 'lib-ou-v100-5-4',
      category: 'over_under',
      name: 'V100 · Over 5 / Under 4 Scalper (Fixed · 80% Win)',
      market: 'R_100',
      marketName: 'Volatility 100 Index',
      marketTag: 'V100',
      tradeMode: 'hedge',
      pairType: 'over_under',
      hedgeCycle: 'synchronized',
      duration: 1,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '5',
      lowerBarrier: '4',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'tick_streak',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '1t OVER 5 / UNDER 4 · $4 ($2+$2) · Streak 3 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$0.76/win' },
        { label: '5k Win Rate', value: '80.0% win' },
        { label: 'Efficiency', value: '95.2% eff', isPos: false }
      ]
    },
    {
      id: 'lib-ou-v100-6-3',
      category: 'over_under',
      name: 'V100 · Over 6 / Under 3 High-Payout (Fixed)',
      market: 'R_100',
      marketName: 'Volatility 100 Index',
      marketTag: 'V100',
      tradeMode: 'hedge',
      pairType: 'over_under',
      hedgeCycle: 'synchronized',
      duration: 1,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 2,
      stakeLegB: 2,
      asymmetricStake: false,
      higherBarrier: '6',
      lowerBarrier: '3',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'immediate',
      triggerParam: 3,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '1t OVER 6 / UNDER 3 · $4 ($2+$2) · Immediate · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$2.25/win' },
        { label: '5k Win Rate', value: '60.0% win' },
        { label: 'Session TP', value: '56.8% TP', isPos: false }
      ]
    },
    {
      id: 'lib-eo-v100-asym',
      category: 'even_odd',
      name: 'V100 · Even/Odd Streak Asymmetric ($3/$1)',
      market: 'R_100',
      marketName: 'Volatility 100 Index',
      marketTag: 'V100',
      tradeMode: 'hedge',
      pairType: 'even_odd',
      hedgeCycle: 'synchronized',
      duration: 1,
      durationUnit: 't',
      stake: 4,
      stakeLegA: 3,
      stakeLegB: 1,
      asymmetricStake: true,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'digit_streak',
      triggerParam: 4,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '1t EVEN/ODD · $3 / $1 Asym · Digit Streak 4 · Fixed Stake',
      stats: [
        { label: 'Win Pay', value: '+$1.77/win' },
        { label: '5k Win Rate', value: '54.1% win' },
        { label: '5k Net', value: '+$0.80 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-trend-step100-6t-ema',
      category: 'trend_signal',
      categoryLabel: 'Trend / Signal',
      name: 'Step 100 · 6t EMA Trend (Fixed)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'single',
      signalFollow: true,
      pairType: 'rise_fall',
      contractType: 'CALL',
      duration: 6,
      durationUnit: 't',
      stake: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'ema_trend',
      triggerParam: 5,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '6t Rise/Fall (Signal) · $2 Fixed Stake · EMA(5/15) · Demo test first (Step Index is RNG)',
      stats: [
        { label: '5k Trades', value: '676 trades' },
        { label: '5k Win Rate', value: '37.1% @ 2.81x' },
        { label: '5k Sample', value: '+$58.62 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-trend-step100-10t-rsi',
      category: 'trend_signal',
      categoryLabel: 'Trend / Signal',
      name: 'Step 100 · 10t RSI Pullback (Fixed)',
      market: 'stpRNG',
      marketName: 'Step 100 Index',
      marketTag: 'Step 100',
      tradeMode: 'single',
      signalFollow: true,
      pairType: 'rise_fall',
      contractType: 'CALL',
      duration: 10,
      durationUnit: 't',
      stake: 2,
      asymmetricStake: false,
      higherBarrier: '',
      lowerBarrier: '',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'rsi_reversion',
      triggerParam: 7,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '10t Rise/Fall (Signal) · $2 Fixed Stake · RSI(7) <=25/>=75 · Demo test first (RNG)',
      stats: [
        { label: '5k Trades', value: '198 trades' },
        { label: '5k Win Rate', value: '42.4% @ 2.57x' },
        { label: '5k Sample', value: '+$35.76 (5k)', isPos: true }
      ]
    },
    {
      id: 'lib-trend-v1001s-10t-mom-hl',
      category: 'trend_signal',
      categoryLabel: 'Trend / Signal',
      name: 'V100 (1s) · 10t Momentum H/L (Fixed)',
      market: '1HZ100V',
      marketName: 'Volatility 100 (1s) Index',
      marketTag: 'V100 (1s)',
      tradeMode: 'single',
      signalFollow: true,
      pairType: 'higher_lower',
      contractType: 'HIGHER',
      duration: 10,
      durationUnit: 't',
      stake: 2,
      asymmetricStake: false,
      higherBarrier: '+0.30',
      lowerBarrier: '-0.30',
      batchCount: 1,
      minProfitPct: 0.1,
      autoOptimizeTicks: false,
      entryTrigger: 'momentum_breakout',
      triggerParam: 8,
      stakeStrategy: 'fixed',
      stakeSteps: 2,
      maxTrades: 30,
      setup: '10t Higher/Lower (+0.30/-0.30 Signal) · $2 Fixed Stake · 8t Breakout · High-variance test',
      stats: [
        { label: '5k Trades', value: '431 trades' },
        { label: '5k Win Rate', value: '41.8% @ 2.30x' },
        { label: '5k Sample', value: '-$32.20 (5k)', isPos: false }
      ]
    }
  ];

  function buildDefaultPairMeta(pairType, contractTypeA, contractTypeB) {
    const category = pairType === 'rise_fall'
      ? 'callput'
      : (pairType === 'rise_fall_equal'
        ? 'callputequal'
        : (pairType === 'higher_lower' ? 'higherlower' : 'digits'));
    const barriers = (pairType === 'higher_lower' || pairType === 'over_under') ? 1 : 0;
    return {
      A: {
        contract_type: contractTypeA,
        contract_category: category,
        expiry_type: 'tick',
        min_contract_duration: '1t',
        max_contract_duration: '10t',
        barriers,
        supported: true
      },
      B: {
        contract_type: contractTypeB,
        contract_category: category,
        expiry_type: 'tick',
        min_contract_duration: '1t',
        max_contract_duration: '10t',
        barriers,
        supported: true
      }
    };
  }

  function resolveLibraryMarket(preferredSymbol, fallbackName = '') {
    if (state.symbols.length) {
      let match = state.symbols.find((s) => s.symbol === preferredSymbol && s.exchangeOpen)
        || state.symbols.find((s) => s.symbol === preferredSymbol);
      if (!match && preferredSymbol === 'stpRNG') {
        match = state.symbols.find((s) => /step index/i.test(s.name) && s.exchangeOpen)
          || state.symbols.find((s) => /step index/i.test(s.name));
      }
      if (match) return { symbol: match.symbol, symbolName: match.name };
    }
    return { symbol: preferredSymbol, symbolName: fallbackName || preferredSymbol };
  }

  function renderBotLibrary() {
    if (!els.botLibraryGrid) return;
    const category = state.botLibraryCategory || 'all';
    const items = category === 'all'
      ? CATEGORY_BOT_TEMPLATES
      : CATEGORY_BOT_TEMPLATES.filter((tpl) => tpl.category === category);

    els.botLibraryGrid.replaceChildren();
    for (const tpl of items) {
      const card = document.createElement('article');
      card.className = 'lib-bot-card';
      card.dataset.templateId = tpl.id;

      const top = document.createElement('div');
      top.className = 'lib-bot-top';
      const pill = document.createElement('span');
      pill.className = 'lib-cat-pill';
      pill.textContent = tpl.categoryLabel || BOT_LIBRARY_CATEGORY_LABELS[tpl.category] || tpl.category;
      const marketTag = document.createElement('span');
      marketTag.className = 'lib-market-tag';
      marketTag.textContent = tpl.marketTag || tpl.market;
      top.append(pill, marketTag);

      const title = document.createElement('h4');
      title.className = 'lib-bot-title';
      title.textContent = tpl.name;

      const desc = document.createElement('p');
      desc.className = 'lib-bot-desc';
      desc.textContent = tpl.setup;

      const statsWrap = document.createElement('div');
      statsWrap.className = 'lib-stats';
      for (const stat of tpl.stats) {
        const cell = document.createElement('div');
        const lbl = document.createElement('span');
        lbl.textContent = stat.label;
        const val = document.createElement('strong');
        val.textContent = stat.value;
        if (stat.isPos) val.className = 'is-pos';
        else val.className = 'is-info';
        cell.append(lbl, val);
        statsWrap.append(cell);
      }

      const actions = document.createElement('div');
      actions.className = 'lib-actions';
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'lib-add-btn';
      addBtn.textContent = 'Add Bot';
      addBtn.addEventListener('click', () => addBotFromTemplate(tpl));

      const customizeBtn = document.createElement('button');
      customizeBtn.type = 'button';
      customizeBtn.className = 'lib-customize-btn';
      customizeBtn.textContent = 'Customize';
      customizeBtn.addEventListener('click', () => customizeLibraryBot(tpl));

      actions.append(addBtn, customizeBtn);
      card.append(top, title, desc, statsWrap, actions);
      els.botLibraryGrid.append(card);
    }
  }

  function addBotFromTemplate(tpl) {
    if (!tpl) return;
    const isSingle = tpl.tradeMode === 'single';
    const resolved = resolveLibraryMarket(tpl.market, tpl.marketName);
    const spec = PAIR_TYPE_SPECS[tpl.pairType] || PAIR_TYPE_SPECS.rise_fall;
    const pairMeta = isSingle ? null : buildDefaultPairMeta(tpl.pairType, spec.contractTypeA, spec.contractTypeB);
    const legAStake = isSingle
      ? 0
      : (tpl.asymmetricStake ? Number(tpl.stakeLegA) : Number((tpl.stake / 2).toFixed(2)));
    const legBStake = isSingle
      ? 0
      : (tpl.asymmetricStake ? Number(tpl.stakeLegB) : Number((tpl.stake / 2).toFixed(2)));
    const totalStake = Number(tpl.stake) || (isSingle ? 2 : Strategy.roundCurrency(legAStake + legBStake, state.currency || 'USD'));
    const singleContractType = tpl.contractType || 'CALL';

    const bot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: tpl.name,
      symbol: resolved.symbol,
      symbolName: resolved.symbolName,
      market: resolved.symbol,
      marketName: resolved.symbolName,
      tradeMode: isSingle ? 'single' : 'hedge',
      signalFollow: isSingle ? Boolean(tpl.signalFollow) : false,
      lastSignalDirection: null,
      pairType: isSingle ? (tpl.pairType || 'single') : tpl.pairType,
      pairContracts: isSingle ? null : { A: spec.contractTypeA, B: spec.contractTypeB },
      contractTypeA: isSingle ? singleContractType : spec.contractTypeA,
      contractTypeB: isSingle ? '' : spec.contractTypeB,
      pairLabels: isSingle ? null : { A: spec.labelA, B: spec.labelB },
      pairMeta,
      hedgeCycle: isSingle ? 'synchronized' : (tpl.hedgeCycle || 'synchronized'),
      gapLockOffset: 0.2,
      gapLockMaxTicks: 4,
      asymmetricStake: isSingle ? false : Boolean(tpl.asymmetricStake),
      baseStake: totalStake,
      stake: totalStake,
      baseLegAStake: legAStake,
      baseLegBStake: legBStake,
      legAStake,
      legBStake,
      minProfitPct: tpl.minProfitPct ?? 0.1,
      autoOptimizeTicks: isSingle ? false : Boolean(tpl.autoOptimizeTicks),
      batchCount: tpl.batchCount || 1,
      contractType: isSingle ? singleContractType : `${spec.contractTypeA}+${spec.contractTypeB}`,
      expiryType: 'tick',
      duration: tpl.duration,
      durationUnit: tpl.durationUnit || 't',
      barrier: isSingle ? (tpl.barrier || '') : '',
      barrierTwo: '',
      higherBarrier: tpl.higherBarrier || '',
      higherBarrierTwo: '',
      lowerBarrier: tpl.lowerBarrier || '',
      lowerBarrierTwo: '',
      entryTrigger: tpl.entryTrigger || 'immediate',
      triggerParam: tpl.triggerParam ?? 3,
      stakeStrategy: 'fixed',
      stakeSteps: tpl.stakeSteps ?? 2,
      minStakeLimit: Number(tpl.minStakeLimit) > 0 ? Number(tpl.minStakeLimit) : 0,
      maxStakeLimit: Number(tpl.maxStakeLimit) > 0 ? Number(tpl.maxStakeLimit) : 0,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      cumulativeLoss: 0,
      recoveryStep: 0,
      paroliStep: 0,
      lastPayoutRatio: 1.9,
      cycleNetPnl: 0,
      cycleStakeTotal: 0,
      cyclePayoutTotal: 0,
      maxTrades: tpl.maxTrades || 30,
      trades: 0,
      runTrades: 0,
      runCount: 0,
      activeRunNumber: 0,
      runStartedAt: 0,
      runEndedAt: 0,
      runStartingStake: totalStake,
      openPositions: 0,
      status: 'stopped',
      runId: 0,
      starting: false,
      pendingOrders: 0,
      pendingLegs: { A: 0, B: 0 },
      legsOpen: { A: 0, B: 0 },
      pairOpening: false,
      rollingScanning: false,
      rollingRetryTimers: {},
      profitGateSkipCount: 0,
      rateLimitHits: 0,
      waitingTrigger: false,
      gapLockState: null,
      retryTimer: null,
      wins: 0,
      losses: 0,
      realizedPnl: 0,
      peakPnl: 0,
      equityHistory: [{ time: Date.now(), pnl: 0 }],
      liveStatusText: 'Stopped',
      stopReason: '',
      stopDetail: '',
      stopSeverity: 'neutral'
    };

    state.bots.push(bot);
    renderBots();
    const summaryLabel = isSingle
      ? (bot.signalFollow
        ? (bot.pairType === 'higher_lower' ? 'Higher/Lower (Signal)' : 'Rise/Fall (Signal)')
        : (CONTRACT_NAMES[bot.contractType] || bot.contractType))
      : `${spec.labelA} + ${spec.labelB}`;
    logActivity('Bot added from library', `${bot.name} · ${bot.symbolName} · ${summaryLabel} · ${formatMoney(totalStake, state.currency)}.`);
    showToast(`Added ${bot.name} — click Start or Edit anytime.`, 'success');
  }

  async function populateBuilderForm(config, { openAdvancedIfNonDefault = true } = {}) {
    if (!config) return;
    const targetMarketCode = config.market || config.symbol || '';
    if (targetMarketCode && state.symbols.length) {
      let targetMarket = state.symbols.find((s) => s.symbol === targetMarketCode && s.exchangeOpen)
        || state.symbols.find((s) => s.symbol === targetMarketCode);
      if (!targetMarket && targetMarketCode === 'stpRNG') {
        targetMarket = state.symbols.find((s) => /step index/i.test(s.name) && s.exchangeOpen)
          || state.symbols.find((s) => /step index/i.test(s.name));
      }
      if (targetMarket && els.market.value !== targetMarket.symbol) {
        els.market.value = targetMarket.symbol;
        await loadMarketContracts(false);
      }
    }

    const tradeMode = config.tradeMode || 'hedge';
    const pairType = config.pairType || config.hedgePair || 'rise_fall';
    const entryTrigger = config.entryTrigger || 'immediate';
    const stakeStrategy = 'fixed';

    els.botName.value = config.name || config.botName || 'Trend scout';
    els.tradeMode.value = tradeMode;
    if (els.hedgePair) els.hedgePair.value = pairType;
    if (els.hedgeCycle) els.hedgeCycle.value = config.hedgeCycle || 'synchronized';
    if (els.gapLockOffset) els.gapLockOffset.value = String(config.gapLockOffset ?? 0.2);
    if (els.gapLockMaxTicks) els.gapLockMaxTicks.value = String(config.gapLockMaxTicks ?? 4);
    if (els.asymmetricStakeToggle) els.asymmetricStakeToggle.checked = Boolean(config.asymmetricStake);
    els.stake.value = String(config.baseStake ?? config.stake ?? 4);
    els.stake.dataset.userEdited = 'true';
    if (els.stakeLegA) els.stakeLegA.value = String(config.stakeLegA ?? config.baseLegAStake ?? config.legAStake ?? 2);
    if (els.stakeLegB) els.stakeLegB.value = String(config.stakeLegB ?? config.baseLegBStake ?? config.legBStake ?? 2);
    if (els.minProfitPct) els.minProfitPct.value = String(config.minProfitPct ?? 0.1);
    if (els.autoOptimizeTicks) els.autoOptimizeTicks.checked = config.autoOptimizeTicks !== false;
    if (els.batchCount) els.batchCount.value = String(config.batchCount ?? 1);
    els.tradeLimit.value = String(config.maxTrades ?? 30);

    if (tradeMode === 'single' && config.contractType && state.marketContracts.length) {
      const match = state.marketContracts.find(
        (m) => m.supported && m.contract_type === config.contractType && (!config.expiryType || m.expiry_type === config.expiryType)
      ) || state.marketContracts.find((m) => m.supported && m.contract_type === config.contractType)
        || ((config.contractType === 'HIGHER' || config.contractType === 'LOWER')
          ? state.marketContracts.find((m) => isHigherLowerContract(m, config.contractType === 'HIGHER' ? 'CALL' : 'PUT'))
          : null);
      if (match) els.contractType.value = match.optionKey;
    }

    if (els.entryTrigger) els.entryTrigger.value = entryTrigger;
    if (els.stakeStrategy) els.stakeStrategy.value = stakeStrategy;
    updateAdvancedOptionsUI(false);
    if (els.triggerParamInput && config.triggerParam != null) els.triggerParamInput.value = String(config.triggerParam);
    if (els.stakeStepsInput && config.stakeSteps != null) els.stakeStepsInput.value = String(config.stakeSteps);
    if (els.botMinStakeInput) els.botMinStakeInput.value = Number(config.minStakeLimit) > 0 ? String(config.minStakeLimit) : '';
    if (els.botMaxStakeInput) els.botMaxStakeInput.value = Number(config.maxStakeLimit) > 0 ? String(config.maxStakeLimit) : '';
    if (openAdvancedIfNonDefault && els.advancedBotOptions) {
      if (entryTrigger !== 'immediate' || stakeStrategy !== 'fixed' || Number(config.minStakeLimit) > 0 || Number(config.maxStakeLimit) > 0) {
        els.advancedBotOptions.open = true;
      }
    }

    renderHedgeExpiryChoices();
    updateTradeTypeFields(true);

    if (config.durationUnit && [...els.durationUnit.options].some((o) => o.value === config.durationUnit && !o.disabled)) {
      els.durationUnit.value = config.durationUnit;
      updateDurationConstraints(selectedContractMetadata());
    }
    if (config.duration != null) els.duration.value = String(config.duration);

    if (tradeMode === 'hedge' && (pairType === 'higher_lower' || pairType === 'over_under')) {
      updateHedgeBarrierLabels(pairType);
      els.hedgeBarrierFields.hidden = false;
      els.higherBarrierField.hidden = false;
      els.lowerBarrierField.hidden = false;
    }
    if (config.higherBarrier != null && config.higherBarrier !== '') els.higherBarrier.value = String(config.higherBarrier);
    if (config.higherBarrierTwo != null && config.higherBarrierTwo !== '') els.higherBarrierTwo.value = String(config.higherBarrierTwo);
    if (config.lowerBarrier != null && config.lowerBarrier !== '') els.lowerBarrier.value = String(config.lowerBarrier);
    if (config.lowerBarrierTwo != null && config.lowerBarrierTwo !== '') els.lowerBarrierTwo.value = String(config.lowerBarrierTwo);
    if (config.barrier != null && config.barrier !== '') {
      els.barrier.value = String(config.barrier);
    } else if (tradeMode === 'single' && config.signalFollow && pairType === 'higher_lower' && config.higherBarrier) {
      els.barrier.value = String(config.higherBarrier);
    }
    if (config.barrierTwo != null && config.barrierTwo !== '') els.barrierTwo.value = String(config.barrierTwo);

    updateBatchRiskHint();
  }

  async function customizeLibraryBot(tpl) {
    if (!tpl) return;
    cancelEditBot();
    await populateBuilderForm(tpl, { openAdvancedIfNonDefault: true });
    if (els.botBuilder) {
      els.botBuilder.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    showToast(`Loaded ${tpl.name} into Bot Builder.`, 'success');
  }

  async function beginEditBot(bot) {
    if (!bot || bot.status === 'running' || bot.status === 'reconnecting' || bot.openPositions > 0 || bot.pendingOrders > 0 || bot.pairOpening || bot.starting) {
      return;
    }
    state.editingBotId = bot.id;
    await populateBuilderForm({ ...bot, market: bot.symbol }, { openAdvancedIfNonDefault: true });
    if (els.botEditLabel) els.botEditLabel.textContent = `Editing: ${bot.name}`;
    if (els.botEditBanner) els.botEditBanner.hidden = false;
    if (els.createBotButton) els.createBotButton.textContent = 'Save bot changes';
    if (els.botBuilder) {
      els.botBuilder.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function cancelEditBot() {
    state.editingBotId = null;
    if (els.botEditBanner) els.botEditBanner.hidden = true;
    if (els.botEditLabel) els.botEditLabel.textContent = 'Editing bot';
    if (els.createBotButton) els.createBotButton.textContent = 'Add bot';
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
        hedgePair: ['rise_fall', 'rise_fall_equal', 'higher_lower', 'even_odd', 'over_under'].includes(cfg.hedgePair) ? cfg.hedgePair : 'rise_fall',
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
        entryTrigger: [
          'immediate',
          'tick_streak',
          'volatility_squeeze',
          'digit_streak',
          'ema_trend',
          'rsi_reversion',
          'momentum_breakout'
        ].includes(cfg.entryTrigger) ? cfg.entryTrigger : 'immediate',
        triggerParam: Number.isFinite(Number(cfg.triggerParam)) ? Number(cfg.triggerParam) : 3,
        stakeStrategy: 'fixed',
        stakeSteps: Math.max(1, Math.min(10, Math.floor(Number(cfg.stakeSteps) || 2))),
        minStakeLimit: Math.max(0, Number(cfg.minStakeLimit) || 0),
        maxStakeLimit: Math.max(0, Number(cfg.maxStakeLimit) || 0),
        maxTrades: Math.max(1, Math.min(500, Math.floor(Number(cfg.maxTrades) || 20)))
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
      stakeStrategy: 'fixed',
      stakeSteps: Number(els.stakeStepsInput && els.stakeStepsInput.value) || 2,
      minStakeLimit: Math.max(0, Number(els.botMinStakeInput && els.botMinStakeInput.value) || 0),
      maxStakeLimit: Math.max(0, Number(els.botMaxStakeInput && els.botMaxStakeInput.value) || 0),
      maxTrades: Number(els.tradeLimit.value) || 10
    };
  }

  async function applyPreset(preset) {
    if (!preset || !preset.config) return;
    cancelEditBot();
    await populateBuilderForm(
      { ...preset.config, botName: preset.config.botName || preset.name },
      { openAdvancedIfNonDefault: true }
    );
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

  function closeAllDTraderPopovers(except = null) {
    const groups = [
      { popover: els.dtMarketPopover, trigger: els.dtMarketTrigger },
      { popover: els.dtChartTypeMenu, trigger: els.dtChartTypeBtn },
      { popover: els.dtIndicatorsMenu, trigger: els.dtIndicatorsBtn }
    ];
    for (const { popover, trigger } of groups) {
      if (!popover || popover === except) continue;
      popover.hidden = true;
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }
  }

  function getSymbolLabel(symbol) {
    if (!symbol) return 'Market';
    const info = state.symbols.find((item) => item.symbol === symbol)
      || (state.dt && Array.isArray(state.dt.symbols) ? state.dt.symbols.find((item) => item.symbol === symbol) : null);
    return (info && info.name) ? info.name : String(symbol);
  }

  function formatTradeTimestamp(ts) {
    const num = Number(ts);
    if (!Number.isFinite(num) || num <= 0) return '—';
    const ms = num > 1e12 ? num : num * 1000;
    try {
      return new Date(ms).toLocaleString(undefined, {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
    } catch {
      return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
    }
  }

  function formatTradeSpot(value, symbol, pipHint = null) {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    const stream = symbol ? state.botTickStreams.get(symbol) : null;
    const pip = Number.isInteger(pipHint)
      ? pipHint
      : (stream && Number.isInteger(stream.pipSize)
        ? stream.pipSize
        : (symbol && symbol === state.dt.symbol && Number.isInteger(state.dt.pipSize) ? state.dt.pipSize : null));
    if (pip !== null && pip >= 0 && pip <= 6) {
      return num.toFixed(pip);
    }
    return String(num);
  }

  function refreshLiveTelemetryViews() {
    if (state.activePage === 'history') renderTradeHistory();
    if (state.liveMonitorBotId) renderBotLiveMonitor();
  }

  async function syncDerivProfitTable(silent = false) {
    if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) {
      if (!silent) showToast('Connect a Deriv account before syncing trade history.', 'error');
      return;
    }
    if (state.historyLoading) return;
    state.historyLoading = true;
    const connection = state.socket;
    if (els.histRefreshButton) {
      els.histRefreshButton.disabled = true;
      els.histRefreshButton.textContent = 'Syncing…';
    }
    try {
      const response = await socketRequest({ profit_table: 1, description: 1, limit: 100 });
      if (state.socket !== connection || !state.connected) return;
      const transactions = (response && response.profit_table && Array.isArray(response.profit_table.transactions))
        ? response.profit_table.transactions
        : [];
      const curr = state.currency || 'USD';
      for (const tx of transactions) {
        const normalized = Strategy.normalizeDerivProfitTableRow(tx);
        if (!normalized.contractId) continue;
        normalized.currency = curr;
        normalized.symbolName = getSymbolLabel(normalized.symbol);
        const existing = state.closedTradeHistory.get(normalized.contractId);
        if (existing && existing.fromSession) continue;
        state.closedTradeHistory.set(normalized.contractId, normalized);
      }
      state.historySynced = true;
      if (!silent) {
        showToast(`Synced ${transactions.length} closed Deriv trade${transactions.length === 1 ? '' : 's'}.`, 'success');
      }
    } catch (error) {
      if (!silent) showToast(`Could not sync Deriv history: ${error.message}`, 'error');
      logActivity('History sync warning', error.message, 'error');
    } finally {
      state.historyLoading = false;
      if (els.histRefreshButton) {
        els.histRefreshButton.disabled = false;
        els.histRefreshButton.textContent = 'Sync Deriv history';
      }
      renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
    }
  }

  function buildLedgerTradeFromRecord(id, record, curr = state.currency || 'USD') {
    const bot = record.botId ? state.bots.find((item) => item.id === record.botId) : null;
    const progress = getContractProgress(record);
    const currentSpot = toFiniteNum(record.currentSpot) ?? (record.symbol === state.dt.symbol ? toFiniteNum(state.dt.lastPrice) : null);
    return {
      contractId: String(id),
      source: record.botId ? 'bot' : 'manual',
      sourceLabel: record.botId ? (bot ? bot.name : 'Bot') : (record.existing ? 'Deriv Open' : 'Manual'),
      botId: record.botId || null,
      botName: bot ? bot.name : '',
      symbol: record.symbol || '',
      symbolName: record.symbolName || getSymbolLabel(record.symbol),
      contractType: record.contractType || 'Contract',
      entryPrice: record.entryPrice ?? null,
      entrySpot: record.entryPrice ?? null,
      exitPrice: record.exitPrice ?? null,
      exitSpot: record.exitPrice ?? null,
      currentSpot,
      barrier: record.barrier || '',
      highBarrier: record.highBarrier || '',
      lowBarrier: record.lowBarrier || record.barrierTwo || '',
      dateStart: record.dateStart ?? null,
      dateExpiry: record.dateExpiry ?? record.expiry ?? null,
      entryEpoch: record.entryEpoch ?? record.dateStart ?? null,
      exitEpoch: record.exitEpoch ?? null,
      tickCount: record.tickCount ?? null,
      tickStream: Array.isArray(record.tickStream)
        ? record.tickStream.map((pt) => ({ ...pt }))
        : [],
      duration: record.duration ?? null,
      durationUnit: record.durationUnit || '',
      longcode: record.longcode || '',
      buyPrice: record.buyPrice ?? record.stake ?? 0,
      stake: record.buyPrice ?? record.stake ?? 0,
      sellPrice: record.bidPrice ?? null,
      payout: record.payout ?? 0,
      profit: record.profit ?? 0,
      purchaseTime: record.dateStart || record.entryEpoch || Math.floor(Date.now() / 1000),
      sellTime: record.exitEpoch || 0,
      status: record.settled ? normalizeContractStatus(record) : 'open',
      settled: Boolean(record.settled),
      fromSession: true,
      progressText: progress.text,
      progressPct: progress.pct,
      isValidToSell: Boolean(record.isValidToSell),
      selling: Boolean(record.selling),
      bidPrice: record.bidPrice ?? null,
      currency: curr,
      pipSize: record.pipSize
    };
  }

  function getLedgerTradeById(contractId) {
    const id = String(contractId || '');
    if (!id) return null;
    const live = state.contracts.get(id);
    if (live && !live.settled) return buildLedgerTradeFromRecord(id, live);
    return state.closedTradeHistory.get(id) || null;
  }

  function getAllLedgerTrades() {
    const curr = state.currency || 'USD';
    const liveTrades = [];
    for (const [id, record] of state.contracts.entries()) {
      if (!record || record.settled) continue;
      liveTrades.push(buildLedgerTradeFromRecord(id, record, curr));
    }
    return [...liveTrades, ...state.closedTradeHistory.values()];
  }

  function renderTradeHistory() {
    if (!els.historySection) return;
    const allTrades = getAllLedgerTrades();
    const liveCount = allTrades.filter((t) => !t.settled).length;
    const closedCount = allTrades.length - liveCount;

    if (els.histAllCount) els.histAllCount.textContent = String(allTrades.length);
    if (els.histLiveCount) els.histLiveCount.textContent = String(liveCount);
    if (els.histClosedCount) els.histClosedCount.textContent = String(closedCount);

    if (els.histSubtabs) {
      for (const btn of els.histSubtabs.querySelectorAll('[data-hist-tab]')) {
        const active = (btn.dataset.histTab || 'all') === state.historyFilters.tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    }

    if (els.histSourceFilter) {
      const currentSource = state.historyFilters.source || 'all';
      const botOptions = new Map();
      for (const bot of state.bots) {
        if (bot && bot.id) botOptions.set(bot.id, bot.name || 'Bot');
      }
      for (const trade of allTrades) {
        if (trade && trade.botId && !botOptions.has(trade.botId)) {
          botOptions.set(trade.botId, trade.botName || trade.sourceLabel || 'Bot');
        }
      }
      const nextOptions = [
        new Option('All sources', 'all'),
        new Option('Manual only', 'manual'),
        new Option('All bots', 'bots')
      ];
      for (const [botId, botName] of botOptions.entries()) {
        nextOptions.push(new Option(`Bot: ${botName}`, `bot:${botId}`));
      }
      els.histSourceFilter.replaceChildren(...nextOptions);
      const hasCurrent = nextOptions.some((opt) => opt.value === currentSource);
      state.historyFilters.source = hasCurrent ? currentSource : 'all';
      els.histSourceFilter.value = state.historyFilters.source;
    }

    const curr = state.currency || 'USD';
    const filtered = Strategy.filterTradeHistory(allTrades, state.historyFilters);
    const stats = Strategy.computeTradeHistoryStats(filtered, curr);

    if (els.histBalance) {
      els.histBalance.textContent = state.connected && state.balance !== null ? formatMoney(state.balance, curr) : '—';
    }
    if (els.histFloatingPnl) {
      els.histFloatingPnl.textContent = stats.openCount > 0 ? formatMoney(stats.floatingPnl, curr, true) : formatMoney(0, curr);
      els.histFloatingPnl.classList.toggle('positive', stats.openCount > 0 && stats.floatingPnl > 0);
      els.histFloatingPnl.classList.toggle('negative', stats.openCount > 0 && stats.floatingPnl < 0);
    }
    if (els.histRealizedPnl) {
      els.histRealizedPnl.textContent = stats.closedCount > 0 ? formatMoney(stats.realizedPnl, curr, true) : formatMoney(0, curr);
      els.histRealizedPnl.classList.toggle('positive', stats.closedCount > 0 && stats.realizedPnl > 0);
      els.histRealizedPnl.classList.toggle('negative', stats.closedCount > 0 && stats.realizedPnl < 0);
    }
    if (els.histWinRate) {
      els.histWinRate.textContent = stats.closedCount > 0 ? `${stats.winRatePct.toFixed(1)}%` : '—';
    }
    if (els.histWlSub) {
      els.histWlSub.textContent = `${stats.wins}W · ${stats.losses}L${stats.breakeven ? ` · ${stats.breakeven}BE` : ''}`;
    }
    if (els.histProfitFactor) {
      els.histProfitFactor.textContent = stats.closedCount === 0
        ? '—'
        : (stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2));
      els.histProfitFactor.classList.toggle('positive', stats.closedCount > 0 && (stats.profitFactor === Infinity || stats.profitFactor >= 1));
      els.histProfitFactor.classList.toggle('negative', stats.closedCount > 0 && stats.profitFactor < 1 && stats.grossLoss > 0);
    }
    if (els.histVolumeSub) {
      els.histVolumeSub.textContent = `${formatMoney(stats.totalStake, curr)} staked`;
    }

    if (els.histTableBody && els.histTable && els.histEmpty) {
      els.histTableBody.replaceChildren();
      if (!filtered.length) {
        els.histTable.hidden = true;
        els.histEmpty.hidden = false;
        els.histEmpty.textContent = allTrades.length > 0
          ? 'No trades match the selected filters.'
          : 'No trades recorded yet. Connect your Deriv account to load history or start trading.';
      } else {
        els.histTable.hidden = false;
        els.histEmpty.hidden = true;
        for (const t of filtered) {
          const tr = document.createElement('tr');
          tr.className = !t.settled ? 'is-live is-clickable' : 'is-clickable';
          tr.addEventListener('click', (event) => {
            if (event.target && event.target.closest('button')) return;
            openTradeDetailModal(t);
          });

          const tdTime = document.createElement('td');
          const timeWrap = document.createElement('div');
          timeWrap.className = 'hist-time-cell';
          const timeMain = document.createElement('span');
          timeMain.className = 'hist-time-main';
          timeMain.textContent = formatTradeTimestamp(t.settled ? (t.sellTime || t.purchaseTime) : t.purchaseTime);
          const idSub = document.createElement('span');
          idSub.className = 'hist-id-sub';
          idSub.textContent = `#${t.contractId || '—'}`;
          timeWrap.append(timeMain, idSub);
          tdTime.append(timeWrap);

          const tdSource = document.createElement('td');
          const matchingBot = t.botId ? state.bots.find((b) => b.id === t.botId) : null;
          if (matchingBot) {
            const srcBtn = document.createElement('button');
            srcBtn.type = 'button';
            srcBtn.className = 'hist-source-btn';
            srcBtn.textContent = matchingBot.name || t.sourceLabel || 'Bot';
            srcBtn.addEventListener('click', () => openBotLiveMonitor(matchingBot.id));
            tdSource.append(srcBtn);
          } else {
            const srcPill = document.createElement('span');
            srcPill.className = 'hist-source-pill';
            srcPill.textContent = t.sourceLabel || (t.source === 'manual' ? 'Manual' : 'Deriv Account');
            tdSource.append(srcPill);
          }

          const tdSymbol = document.createElement('td');
          tdSymbol.textContent = t.symbolName || getSymbolLabel(t.symbol) || t.symbol || '—';

          const tdType = document.createElement('td');
          const typePill = document.createElement('span');
          typePill.className = 'hist-source-pill';
          typePill.textContent = CONTRACT_NAMES[t.contractType] || t.contractType || '—';
          tdType.append(typePill);

          const tdSpots = document.createElement('td');
          const entryStr = formatTradeSpot(t.entryPrice ?? t.entrySpot, t.symbol, t.pipSize);
          const exitOrSpot = t.settled ? (t.exitPrice ?? t.exitSpot ?? t.currentSpot) : (t.currentSpot ?? t.exitPrice);
          const exitStr = formatTradeSpot(exitOrSpot, t.symbol, t.pipSize);
          const barrierNote = t.barrier ? ` (${t.barrier})` : '';
          tdSpots.textContent = (entryStr === '—' && exitStr === '—')
            ? (t.barrier ? `Barrier ${t.barrier}` : '—')
            : `${entryStr} → ${exitStr}${barrierNote}`;

          const tdStake = document.createElement('td');
          tdStake.textContent = formatMoney(t.buyPrice ?? t.stake ?? 0, curr);

          const tdPayout = document.createElement('td');
          const payoutVal = toFiniteNum(t.payout);
          const sellVal = toFiniteNum(t.sellPrice);
          tdPayout.textContent = payoutVal !== null && payoutVal > 0
            ? formatMoney(payoutVal, curr)
            : (sellVal !== null && sellVal > 0 ? formatMoney(sellVal, curr) : '—');

          const tdStatus = document.createElement('td');
          const statusPill = document.createElement('span');
          if (!t.settled) {
            statusPill.className = 'hist-status-pill is-open';
            statusPill.textContent = t.progressText || 'Open';
            tdStatus.append(statusPill);
            if (t.isValidToSell) {
              const sellBtn = document.createElement('button');
              sellBtn.type = 'button';
              sellBtn.className = 'dt-sell-early-btn';
              if (t.selling) {
                sellBtn.disabled = true;
                sellBtn.textContent = 'Selling…';
              } else {
                sellBtn.textContent = t.bidPrice != null ? `Sell ${formatMoney(t.bidPrice, curr)}` : 'Sell';
              }
              sellBtn.addEventListener('click', () => sellContractEarly(t.contractId, sellBtn));
              tdStatus.append(document.createTextNode(' '), sellBtn);
            }
          } else {
            const st = t.status === 'won' ? 'won' : (t.status === 'lost' ? 'lost' : 'sold');
            statusPill.className = `hist-status-pill is-${st}`;
            statusPill.textContent = st === 'won' ? 'Won' : (st === 'lost' ? 'Lost' : 'Sold');
            tdStatus.append(statusPill);
          }

          const tdProfit = document.createElement('td');
          const profitVal = toFiniteNum(t.profit) ?? 0;
          if (profitVal > 0) tdProfit.className = 'positive';
          else if (profitVal < 0) tdProfit.className = 'negative';
          tdProfit.textContent = formatMoney(profitVal, curr, true);

          tr.append(tdTime, tdSource, tdSymbol, tdType, tdSpots, tdStake, tdPayout, tdStatus, tdProfit);
          els.histTableBody.append(tr);
        }
      }
    }

    if (els.histFootSummary) {
      els.histFootSummary.textContent = `Showing ${filtered.length} trade${filtered.length === 1 ? '' : 's'} (${stats.openCount} open · ${stats.closedCount} closed)`;
    }
    if (els.histFootStake) els.histFootStake.textContent = formatMoney(stats.totalStake, curr);
    if (els.histFootPayout) els.histFootPayout.textContent = formatMoney(stats.totalPayout, curr);
    if (els.histFootGross) {
      els.histFootGross.textContent = `${formatMoney(stats.grossProfit, curr, true)} / -${formatMoney(stats.grossLoss, curr)}`;
    }
    if (els.histFootNet) {
      els.histFootNet.textContent = formatMoney(stats.netPnl, curr, true);
      els.histFootNet.classList.toggle('positive', stats.netPnl > 0);
      els.histFootNet.classList.toggle('negative', stats.netPnl < 0);
    }
  }

  function exportTradeHistoryCsv() {
    const filtered = Strategy.filterTradeHistory(getAllLedgerTrades(), state.historyFilters);
    if (!filtered.length) {
      showToast('No trades to export for the current filters.', 'error');
      return;
    }
    const csvText = Strategy.formatTradesCsv(filtered);
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `orbit-trades-history-${dateStamp}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${filtered.length} trade${filtered.length === 1 ? '' : 's'} to CSV.`, 'success');
  }

  function renderBotEquitySparkline(canvas, points) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || canvas.clientWidth || 640));
    const cssH = Math.max(120, Math.round(rect.height || canvas.clientHeight || 150));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const series = Array.isArray(points) && points.length
      ? points.map((pt) => Number(pt && pt.pnl) || 0)
      : [0];
    if (series.length === 1) series.push(series[0]);

    const minVal = Math.min(0, ...series);
    const maxVal = Math.max(0, ...series);
    const span = Math.max(0.5, maxVal - minVal);
    const padX = 14;
    const padY = 16;
    const plotW = Math.max(20, cssW - padX * 2);
    const plotH = Math.max(20, cssH - padY * 2);

    const yFor = (val) => padY + ((maxVal - val) / span) * plotH;
    const xFor = (idx) => padX + (idx / Math.max(1, series.length - 1)) * plotW;

    const zeroY = yFor(0);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#cbd5d5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, zeroY);
    ctx.lineTo(cssW - padX, zeroY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#7c878c';
    ctx.font = '600 10px "DM Mono", monospace';
    ctx.fillText('$0', padX + 2, Math.max(11, zeroY - 4));
    ctx.restore();

    const latest = series[series.length - 1];
    const strokeColor = latest >= 0 ? '#0a7c5f' : '#d83f48';
    const coords = series.map((val, idx) => ({ x: xFor(idx), y: yFor(val) }));

    const grad = ctx.createLinearGradient(0, padY, 0, cssH - padY);
    if (latest >= 0) {
      grad.addColorStop(0, 'rgba(10, 124, 95, 0.24)');
      grad.addColorStop(1, 'rgba(10, 124, 95, 0.02)');
    } else {
      grad.addColorStop(0, 'rgba(216, 63, 72, 0.04)');
      grad.addColorStop(1, 'rgba(216, 63, 72, 0.24)');
    }

    ctx.beginPath();
    ctx.moveTo(coords[0].x, zeroY);
    for (let i = 0; i < coords.length; i += 1) {
      ctx.lineTo(coords[i].x, coords[i].y);
    }
    ctx.lineTo(coords[coords.length - 1].x, zeroY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(coords[0].x, coords[0].y);
    for (let i = 1; i < coords.length; i += 1) {
      ctx.lineTo(coords[i].x, coords[i].y);
    }
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    const lastPt = coords[coords.length - 1];
    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = latest >= 0 ? 'rgba(10, 124, 95, 0.22)' : 'rgba(216, 63, 72, 0.22)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = strokeColor;
    ctx.fill();
  }

  const hydratingTradeIds = new Set();

  function setBotLiveChartTab(tab) {
    state.blmChartTab = tab === 'equity' ? 'equity' : 'price';
    const isPrice = state.blmChartTab === 'price';
    if (els.blmTabPrice) {
      els.blmTabPrice.classList.toggle('is-active', isPrice);
      els.blmTabPrice.setAttribute('aria-selected', isPrice ? 'true' : 'false');
    }
    if (els.blmTabEquity) {
      els.blmTabEquity.classList.toggle('is-active', !isPrice);
      els.blmTabEquity.setAttribute('aria-selected', !isPrice ? 'true' : 'false');
    }
    if (els.blmPriceStage) els.blmPriceStage.hidden = !isPrice;
    if (els.blmEquityStage) els.blmEquityStage.hidden = isPrice;
    window.requestAnimationFrame(() => {
      if (isPrice && botLiveChart) {
        botLiveChart.resize();
        const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
        if (bot) syncBotLiveChartOverlays(bot);
      } else if (!isPrice) {
        renderBotLiveMonitor();
      }
    });
  }

  function buildBotRunLogPayload(bot) {
    const curr = state.currency || 'USD';
    const allBotTrades = [...state.closedTradeHistory.values()]
      .filter((t) => t && t.botId === bot.id)
      .sort((a, b) => (Number(a.purchaseTime || a.sellTime || 0) - Number(b.purchaseTime || b.sellTime || 0)));

    const runNumber = bot.activeRunNumber || bot.runCount || 1;
    let runTrades = bot.activeRunNumber > 0
      ? allBotTrades.filter((t) => t.runNumber === bot.activeRunNumber)
      : allBotTrades;
    if (runTrades.length === 0 && allBotTrades.length > 0) {
      runTrades = allBotTrades;
    }

    let wins = 0;
    let losses = 0;
    let netPnl = 0;
    let peakPnl = 0;
    for (const t of runTrades) {
      const profit = toFiniteNum(t.profit) ?? 0;
      netPnl = Strategy.roundCurrency(netPnl + profit, curr);
      peakPnl = Math.max(peakPnl, netPnl);
      if (t.status === 'won' || (t.status !== 'lost' && profit > 0)) {
        wins += 1;
      } else if (t.status === 'lost' || profit < 0) {
        losses += 1;
      }
    }
    const tradesCount = runTrades.length;
    const totalDecided = wins + losses;
    const winRatePct = totalDecided > 0 ? (wins / totalDecided) * 100 : 0;

    return {
      exportedAt: new Date().toISOString(),
      account: {
        id: state.connectedAccountId || (state.account && getAccountId(state.account)) || '',
        type: state.account ? getAccountType(state.account) : '',
        currency: curr
      },
      bot: {
        id: bot.id,
        name: bot.name,
        symbol: bot.symbol,
        symbolName: bot.symbolName,
        tradeMode: bot.tradeMode,
        pairType: bot.pairType,
        contractType: bot.contractType,
        hedgeContractType: bot.hedgeContractType || (bot.tradeMode === 'hedge' && !String(bot.contractType || '').includes('+') ? (bot.contractTypeB || (bot.pairContracts && bot.pairContracts.B) || '') : ''),
        duration: bot.duration,
        durationUnit: bot.durationUnit,
        barrier: bot.barrier || '',
        higherBarrier: bot.higherBarrier || '',
        lowerBarrier: bot.lowerBarrier || '',
        higherBarrierTwo: bot.higherBarrierTwo || '',
        lowerBarrierTwo: bot.lowerBarrierTwo || '',
        batchCount: bot.batchCount || 1,
        autoOptimizeTicks: Boolean(bot.autoOptimizeTicks),
        entryTrigger: bot.entryTrigger || 'immediate',
        triggerParam: bot.triggerParam,
        hedgeCycle: bot.hedgeCycle || 'synchronized',
        stakeStrategy: bot.stakeStrategy || 'fixed',
        stakeSteps: bot.stakeSteps,
        baseStake: bot.baseStake,
        activeStake: bot.stake,
        minStakeLimit: bot.minStakeLimit || 0,
        maxStakeLimit: bot.maxStakeLimit || 0,
        maxTrades: bot.maxTrades || 0,
        status: bot.status,
        stopReason: bot.stopReason || '',
        stopDetail: bot.stopDetail || ''
      },
      run: {
        runNumber,
        totalRuns: bot.runCount || 1,
        startedAt: bot.runStartedAt || null,
        endedAt: bot.runEndedAt || (bot.status === 'stopped' ? Date.now() : null),
        tradesCount,
        wins,
        losses,
        winRatePct,
        netPnl,
        peakPnl,
        startingStake: bot.runStartingStake || bot.baseStake || bot.stake,
        finalStake: bot.stake,
        lifetimeTrades: bot.trades || allBotTrades.length,
        lifetimeWins: bot.wins || 0,
        lifetimeLosses: bot.losses || 0,
        lifetimePnl: bot.realizedPnl || 0
      },
      riskControls: {
        lossLimit: state.lossLimit,
        maxPositions: state.maxPositions,
        minStakeLimit: state.minStakeLimit || 0,
        maxStakeLimit: state.maxStakeLimit || 0,
        takeProfit: state.takeProfit || 0,
        trailingStop: state.trailingStop || 0,
        maxConsecutiveLosses: state.maxConsecutiveLosses || 0
      },
      trades: runTrades.map((t, idx) => ({
        index: idx + 1,
        contractId: t.contractId || '',
        leg: t.leg ?? null,
        contractType: t.contractType || '',
        symbol: t.symbol || bot.symbol || '',
        duration: t.duration ?? null,
        durationUnit: t.durationUnit || '',
        stake: t.stake ?? t.buyPrice ?? 0,
        payout: t.payout ?? 0,
        profit: t.profit ?? 0,
        status: t.status || '',
        entrySpot: t.entrySpot ?? t.entryPrice ?? null,
        exitSpot: t.exitSpot ?? t.exitPrice ?? t.currentSpot ?? null,
        purchaseTime: t.purchaseTime ?? t.dateStart ?? null,
        sellTime: t.sellTime ?? t.exitEpoch ?? null,
        longcode: t.longcode || ''
      }))
    };
  }

  async function refreshLogFolderLabel() {
    if (!els.blmFolderLabel) return;
    if (!LogSaver || !LogSaver.supportsDirectoryPicker()) {
      els.blmFolderLabel.textContent = 'Saves to device Downloads';
      if (els.blmFolderBtn) els.blmFolderBtn.hidden = true;
      return;
    }
    if (els.blmFolderBtn) els.blmFolderBtn.hidden = false;
    try {
      const folderName = await LogSaver.getSavedFolderName();
      els.blmFolderLabel.textContent = folderName
        ? `Default folder: ${folderName}`
        : 'Default folder: Pick on first save';
    } catch {
      els.blmFolderLabel.textContent = 'Default folder: Pick on first save';
    }
  }

  async function handleChangeLogFolder() {
    if (!LogSaver || !LogSaver.supportsDirectoryPicker()) return;
    try {
      const picked = await LogSaver.pickDefaultFolder();
      await refreshLogFolderLabel();
      showToast(`Default log folder set to "${picked.folderName}".`, 'success');
      logActivity('Log folder updated', `Bot run logs will save to "${picked.folderName}".`);
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      showToast((error && error.message) || 'Could not select folder.', 'error');
    }
  }

  async function handleSaveBotRunLog(bot, { formatOverride } = {}) {
    if (!bot || !LogSaver || state.blmSavingLog) return;
    state.blmSavingLog = true;
    const syncSaveLogButtons = (saving) => {
      if (els.blmSaveLogBtn) {
        els.blmSaveLogBtn.disabled = saving || !LogSaver;
        els.blmSaveLogBtn.textContent = saving ? 'Saving…' : 'Save run log';
      }
      if (els.botList) {
        for (const btn of els.botList.querySelectorAll('.bot-save-log-btn')) {
          btn.disabled = saving || !LogSaver;
          btn.textContent = saving ? 'Saving…' : 'Save log';
        }
      }
    };
    syncSaveLogButtons(true);
    try {
      const format = formatOverride || (els.blmLogFormat && els.blmLogFormat.value) || 'txt';
      const payload = buildBotRunLogPayload(bot);
      const result = await LogSaver.saveBotRunLog(payload, { format });
      if (result && result.cancelled) return;
      if (result && result.saved) {
        await refreshLogFolderLabel();
        const msg = result.mode === 'folder'
          ? `Saved ${result.filename} to "${result.folderName}".`
          : `Downloaded ${result.filename} to Downloads.`;
        showToast(msg, 'success');
        logActivity('Run log saved', msg);
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      showToast((error && error.message) || 'Could not save bot run log.', 'error');
    } finally {
      state.blmSavingLog = false;
      syncSaveLogButtons(false);
    }
  }

  function setBotLiveFullscreen(nextFullscreen) {
    state.blmFullscreen = Boolean(nextFullscreen);
    if (els.botLiveModal) {
      els.botLiveModal.classList.toggle('is-fullscreen', state.blmFullscreen);
    }
    if (els.blmFullscreenBtn) {
      els.blmFullscreenBtn.setAttribute('aria-pressed', String(state.blmFullscreen));
      els.blmFullscreenBtn.textContent = state.blmFullscreen ? '⤡ Exit fullscreen' : '⤢ Fullscreen';
    }
    window.requestAnimationFrame(() => {
      if (botLiveChart && state.blmChartTab === 'price' && !state.blmCollapsed && els.botLiveModal && !els.botLiveModal.hidden) {
        botLiveChart.resize();
      }
      renderBotLiveMonitor();
    });
  }

  function setBotLiveCollapsed(nextCollapsed) {
    state.blmCollapsed = Boolean(nextCollapsed);
    if (state.blmCollapsed) {
      if (state.blmFullscreen) {
        state.blmFullscreen = false;
        if (els.botLiveModal) els.botLiveModal.classList.remove('is-fullscreen');
        if (els.blmFullscreenBtn) {
          els.blmFullscreenBtn.setAttribute('aria-pressed', 'false');
          els.blmFullscreenBtn.textContent = '⤢ Fullscreen';
        }
      }
      if (els.botLiveModal) els.botLiveModal.hidden = true;
      if (els.blmCollapsedBar) els.blmCollapsedBar.hidden = !state.liveMonitorBotId;
      renderBotLiveMonitor();
    } else {
      if (els.blmCollapsedBar) els.blmCollapsedBar.hidden = true;
      if (state.liveMonitorBotId && els.botLiveModal) {
        els.botLiveModal.hidden = false;
        renderBotLiveMonitor();
        window.requestAnimationFrame(() => {
          if (botLiveChart && state.blmChartTab === 'price') botLiveChart.resize();
          renderBotLiveMonitor();
        });
      }
    }
  }

  function openBotLiveMonitor(botId) {
    const bot = state.bots.find((item) => item.id === botId);
    if (!bot || !els.botLiveModal) return;
    state.liveMonitorBotId = bot.id;
    state.blmCollapsed = false;
    if (els.blmCollapsedBar) els.blmCollapsedBar.hidden = true;
    els.botLiveModal.hidden = false;
    setBotLiveChartTab(state.blmChartTab || 'price');
    renderBotLiveMonitor();
    subscribeBotLiveChartFeed(bot.symbol);
    refreshLogFolderLabel().catch(() => {});
    window.requestAnimationFrame(() => {
      if (botLiveChart && state.blmChartTab === 'price') botLiveChart.resize();
      if (els.blmCloseBtn) els.blmCloseBtn.focus();
    });
  }

  function closeBotLiveMonitor() {
    state.blmFeedSeq += 1;
    forgetBotLiveChartFeed();
    state.blmFeedSymbol = '';
    state.blmLastPrice = null;
    state.liveMonitorBotId = null;
    state.blmFullscreen = false;
    state.blmCollapsed = false;
    if (els.botLiveModal) {
      els.botLiveModal.classList.remove('is-fullscreen');
      els.botLiveModal.hidden = true;
    }
    if (els.blmFullscreenBtn) {
      els.blmFullscreenBtn.setAttribute('aria-pressed', 'false');
      els.blmFullscreenBtn.textContent = '⤢ Fullscreen';
    }
    if (els.blmCollapsedBar) els.blmCollapsedBar.hidden = true;
  }

  function renderBotLiveMonitor() {
    if (!state.liveMonitorBotId) return;
    if ((!els.botLiveModal || els.botLiveModal.hidden) && !state.blmCollapsed) return;
    const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
    if (!bot) {
      closeBotLiveMonitor();
      return;
    }

    const curr = state.currency || 'USD';
    const openContracts = [];
    let floatingPnl = 0;
    for (const [id, record] of state.contracts.entries()) {
      if (!record || record.settled || record.botId !== bot.id) continue;
      openContracts.push({ id: String(id), record });
      floatingPnl += Number(record.profit) || 0;
    }
    floatingPnl = Strategy.roundCurrency(floatingPnl, curr);
    const realizedPnl = Strategy.roundCurrency(bot.realizedPnl || 0, curr);
    const netPnl = Strategy.roundCurrency(realizedPnl + floatingPnl, curr);

    const closedTrades = [...state.closedTradeHistory.values()]
      .filter((t) => t && t.botId === bot.id)
      .sort((a, b) => (Number(b.sellTime || b.purchaseTime || 0) - Number(a.sellTime || a.purchaseTime || 0)));

    const totalClosed = (bot.wins || 0) + (bot.losses || 0);
    const winRatePct = totalClosed > 0 ? ((bot.wins || 0) / totalClosed) * 100 : 0;

    const isActiveOrReconnecting = bot.status === 'running' || bot.status === 'reconnecting';
    const statusLabel = bot.status === 'running'
      ? 'Running'
      : bot.status === 'reconnecting'
        ? 'Reconnecting…'
        : (bot.status === 'paused' ? 'Paused' : 'Stopped');
    const settling = !isActiveOrReconnecting && (bot.pendingOrders > 0 || bot.pairOpening || bot.openPositions > 0);
    const runTrades = bot.runTrades || 0;

    if (els.blmMiniStatusPill) {
      els.blmMiniStatusPill.className = `blm-status-pill ${isActiveOrReconnecting ? 'is-running' : 'is-stopped'}`;
      els.blmMiniStatusPill.textContent = statusLabel;
    }
    if (els.blmMiniTitle) els.blmMiniTitle.textContent = bot.name;
    if (els.blmMiniPnl) {
      els.blmMiniPnl.textContent = formatMoney(netPnl, curr, true);
      els.blmMiniPnl.classList.toggle('is-pos', netPnl > 0);
      els.blmMiniPnl.classList.toggle('is-neg', netPnl < 0);
    }
    if (els.blmMiniTrades) {
      els.blmMiniTrades.textContent = `${runTrades} / ${bot.maxTrades || 0} trades`;
    }
    if (els.blmMiniToggleBtn) {
      if (settling) {
        els.blmMiniToggleBtn.textContent = 'Settling…';
        els.blmMiniToggleBtn.disabled = true;
      } else if (!isActiveOrReconnecting && bot.starting) {
        els.blmMiniToggleBtn.textContent = 'Starting…';
        els.blmMiniToggleBtn.disabled = true;
      } else if (isActiveOrReconnecting) {
        els.blmMiniToggleBtn.textContent = 'Stop';
        els.blmMiniToggleBtn.disabled = false;
      } else {
        els.blmMiniToggleBtn.textContent = 'Start';
        els.blmMiniToggleBtn.disabled = !state.connected || !state.sessionReady || state.riskLocked || !state.currency;
      }
    }

    if (state.blmCollapsed || !els.botLiveModal || els.botLiveModal.hidden) return;

    if (els.blmStatusPill) {
      els.blmStatusPill.className = `blm-status-pill ${isActiveOrReconnecting ? 'is-running' : 'is-stopped'}`;
      els.blmStatusPill.textContent = statusLabel;
    }
    if (els.blmTitle) els.blmTitle.textContent = bot.name;
    if (els.blmSubtitle) {
      const modeLabel = bot.tradeMode === 'hedge'
        ? (bot.pairLabels ? `${bot.pairLabels.A} + ${bot.pairLabels.B}` : 'Dual-Leg')
        : (bot.signalFollow
          ? (bot.pairType === 'higher_lower' ? 'Higher/Lower (Signal)' : 'Rise/Fall (Signal)')
          : (CONTRACT_NAMES[bot.contractType] || bot.contractType));
      els.blmSubtitle.textContent = `${bot.symbolName || bot.symbol} · ${modeLabel} · ${bot.duration}${bot.durationUnit}`;
    }

    if (els.blmToggleBtn) {
      if (settling) {
        els.blmToggleBtn.textContent = 'Settling…';
        els.blmToggleBtn.disabled = true;
      } else if (!isActiveOrReconnecting && bot.starting) {
        els.blmToggleBtn.textContent = 'Starting…';
        els.blmToggleBtn.disabled = true;
      } else if (isActiveOrReconnecting) {
        els.blmToggleBtn.textContent = 'Stop bot';
        els.blmToggleBtn.disabled = false;
      } else {
        els.blmToggleBtn.textContent = 'Start bot';
        els.blmToggleBtn.disabled = !state.connected || !state.sessionReady || state.riskLocked || !state.currency;
      }
      els.blmToggleBtn.classList.toggle('button-danger', isActiveOrReconnecting);
      els.blmToggleBtn.classList.toggle('button-dark', !isActiveOrReconnecting);
    }

    if (els.blmSaveLogBtn) {
      const highlightSave = bot.status === 'stopped' && (bot.trades > 0 || bot.runCount > 0);
      els.blmSaveLogBtn.classList.toggle('blm-save-log-highlight', highlightSave);
      if (!state.blmSavingLog) {
        els.blmSaveLogBtn.disabled = !LogSaver;
      }
    }

    if (isActiveOrReconnecting) {
      if (els.blmLiveBanner) els.blmLiveBanner.className = 'blm-live-banner is-running';
      if (els.blmLiveDot) els.blmLiveDot.className = 'blm-live-dot is-running';
      if (els.blmLiveStatus) {
        els.blmLiveStatus.textContent = bot.liveStatusText || (bot.status === 'reconnecting' ? 'Reconnecting…' : 'Running — monitoring open positions');
      }
      if (els.blmStopDetail) {
        els.blmStopDetail.hidden = true;
        els.blmStopDetail.textContent = '';
      }
      if (els.blmUnlockBtn) els.blmUnlockBtn.hidden = true;
    } else {
      const sev = ['error', 'warning', 'success'].includes(bot.stopSeverity)
        ? bot.stopSeverity
        : (state.riskLocked ? 'error' : '');
      if (els.blmLiveBanner) {
        els.blmLiveBanner.className = sev ? `blm-live-banner is-${sev}` : 'blm-live-banner';
      }
      if (els.blmLiveDot) els.blmLiveDot.className = 'blm-live-dot';
      if (els.blmLiveStatus) {
        els.blmLiveStatus.textContent = bot.stopReason || bot.liveStatusText || 'Stopped';
      }
      const detailText = bot.stopDetail || (state.riskLocked ? getSessionRiskLockDetail() : '');
      if (els.blmStopDetail) {
        els.blmStopDetail.hidden = !detailText;
        els.blmStopDetail.textContent = detailText;
      }
      if (els.blmUnlockBtn) {
        els.blmUnlockBtn.hidden = !state.riskLocked;
        if (state.riskLocked) {
          els.blmUnlockBtn.textContent = state.riskLockReason === 'loss_limit'
            ? 'Raise Loss Limit'
            : 'Go to Risk Controls';
        }
      }
    }

    if (els.blmNetPnl) {
      els.blmNetPnl.textContent = formatMoney(netPnl, curr, true);
      els.blmNetPnl.classList.toggle('positive', netPnl > 0);
      els.blmNetPnl.classList.toggle('negative', netPnl < 0);
    }
    if (els.blmFloatingPnl) {
      els.blmFloatingPnl.textContent = formatMoney(floatingPnl, curr, true);
      els.blmFloatingPnl.classList.toggle('positive', floatingPnl > 0);
      els.blmFloatingPnl.classList.toggle('negative', floatingPnl < 0);
    }
    const pairNote = bot.tradeMode === 'hedge' && runTrades > 0 ? ` (${Math.floor(runTrades / 2)} pairs)` : '';
    if (els.blmTradesText) els.blmTradesText.textContent = `Run: ${runTrades} / ${bot.maxTrades || 0}${pairNote}`;
    if (els.blmTradesProgress) {
      const pct = Math.min(100, Math.round((runTrades / Math.max(1, bot.maxTrades)) * 100));
      els.blmTradesProgress.value = pct;
    }
    if (els.blmWinRate) {
      els.blmWinRate.textContent = totalClosed > 0
        ? `${winRatePct.toFixed(1)}% (${bot.wins || 0}W/${bot.losses || 0}L)`
        : '—';
    }
    if (els.blmStakeInfo) {
      els.blmStakeInfo.textContent = bot.asymmetricStake && bot.tradeMode === 'hedge'
        ? `${formatMoney(bot.legAStake, curr)} / ${formatMoney(bot.legBStake, curr)}`
        : formatMoney(bot.stake, curr);
    }
    if (els.blmPeakInfo) {
      els.blmPeakInfo.textContent = `Peak: ${formatMoney(bot.peakPnl || 0, curr, true)}`;
    }
    if (els.blmLivePrice && Number.isFinite(state.blmLastPrice)) {
      els.blmLivePrice.textContent = formatDtPrice(state.blmLastPrice, state.blmPipSize);
    }

    if (state.blmChartTab === 'price') {
      syncBotLiveChartOverlays(bot);
    } else {
      const baseHistory = Array.isArray(bot.equityHistory) && bot.equityHistory.length
        ? bot.equityHistory
        : [{ time: Date.now(), pnl: 0 }];
      const livePoints = openContracts.length
        ? [...baseHistory, { time: Date.now(), pnl: netPnl }]
        : baseHistory;
      renderBotEquitySparkline(els.blmEquityCanvas, livePoints);
    }

    if (els.blmOpenCount) els.blmOpenCount.textContent = `${openContracts.length} active`;
    if (els.blmOpenList) {
      els.blmOpenList.replaceChildren();
      if (!openContracts.length) {
        const empty = document.createElement('p');
        empty.className = 'blm-empty';
        empty.textContent = 'No open positions for this bot.';
        els.blmOpenList.append(empty);
      } else {
        for (const { id, record } of openContracts) {
          const item = document.createElement('div');
          item.className = 'blm-open-item is-clickable';
          item.addEventListener('click', (event) => {
            if (event.target && event.target.closest('button')) return;
            openTradeDetailModal(getLedgerTradeById(id) || buildLedgerTradeFromRecord(id, record, curr));
          });

          const top = document.createElement('div');
          top.className = 'blm-open-top';
          const title = document.createElement('strong');
          const legPrefix = record.leg ? `Leg ${record.leg} · ` : '';
          title.textContent = `${legPrefix}${CONTRACT_NAMES[record.contractType] || record.contractType || 'Contract'}`;
          const pnlSpan = document.createElement('span');
          const pVal = toFiniteNum(record.profit) ?? 0;
          pnlSpan.className = `blm-open-pnl ${pVal >= 0 ? 'positive' : 'negative'}`;
          pnlSpan.textContent = formatMoney(pVal, curr, true);
          top.append(title, pnlSpan);

          const meta = document.createElement('div');
          meta.className = 'blm-open-meta';
          const entryStr = formatTradeSpot(record.entryPrice, record.symbol, record.pipSize);
          const spotVal = toFiniteNum(record.currentSpot) ?? (record.symbol === state.dt.symbol ? toFiniteNum(state.dt.lastPrice) : null);
          const spotStr = formatTradeSpot(spotVal, record.symbol, record.pipSize);
          const progress = getContractProgress(record);
          const infoSpan = document.createElement('span');
          infoSpan.textContent = `Entry ${entryStr} · Spot ${spotStr} · ${progress.text}`;
          meta.append(infoSpan);

          if (record.isValidToSell) {
            const sellBtn = document.createElement('button');
            sellBtn.type = 'button';
            sellBtn.className = 'dt-sell-early-btn';
            if (record.selling) {
              sellBtn.disabled = true;
              sellBtn.textContent = 'Selling…';
            } else {
              sellBtn.textContent = record.bidPrice != null ? `Sell ${formatMoney(record.bidPrice, curr)}` : 'Sell';
            }
            sellBtn.addEventListener('click', () => sellContractEarly(id, sellBtn));
            meta.append(sellBtn);
          }

          item.append(top, meta);
          els.blmOpenList.append(item);
        }
      }
    }

    if (els.blmClosedCount) els.blmClosedCount.textContent = `${closedTrades.length} closed`;
    if (els.blmClosedBody && els.blmClosedEmpty) {
      els.blmClosedBody.replaceChildren();
      els.blmClosedEmpty.hidden = closedTrades.length > 0;
      for (const trade of closedTrades.slice(0, 50)) {
        const tr = document.createElement('tr');
        tr.className = 'is-clickable';
        tr.addEventListener('click', (event) => {
          if (event.target && event.target.closest('button')) return;
          openTradeDetailModal(trade);
        });
        const tdTime = document.createElement('td');
        tdTime.textContent = formatTradeTimestamp(trade.sellTime || trade.purchaseTime);
        const tdLeg = document.createElement('td');
        tdLeg.textContent = trade.contractType || '—';
        const tdSpots = document.createElement('td');
        const eStr = formatTradeSpot(trade.entryPrice ?? trade.entrySpot, trade.symbol, trade.pipSize);
        const xStr = formatTradeSpot(trade.exitPrice ?? trade.exitSpot ?? trade.currentSpot, trade.symbol, trade.pipSize);
        tdSpots.textContent = `${eStr} → ${xStr}`;
        const tdStatus = document.createElement('td');
        const pill = document.createElement('span');
        const st = trade.status === 'won' ? 'won' : (trade.status === 'lost' ? 'lost' : 'sold');
        pill.className = `hist-status-pill is-${st}`;
        pill.textContent = st === 'won' ? 'Won' : (st === 'lost' ? 'Lost' : 'Sold');
        tdStatus.append(pill);
        const tdProfit = document.createElement('td');
        const pNum = toFiniteNum(trade.profit) ?? 0;
        if (pNum > 0) tdProfit.className = 'positive';
        else if (pNum < 0) tdProfit.className = 'negative';
        tdProfit.textContent = formatMoney(pNum, curr, true);

        tr.append(tdTime, tdLeg, tdSpots, tdStatus, tdProfit);
        els.blmClosedBody.append(tr);
      }
    }
  }

  function resolveTradePipDecimals(trade) {
    if (trade && Number.isInteger(trade.pipSize) && trade.pipSize >= 0 && trade.pipSize <= 6) {
      return trade.pipSize;
    }
    const stream = trade && trade.symbol ? state.botTickStreams.get(trade.symbol) : null;
    if (stream && Number.isInteger(stream.pipSize)) return stream.pipSize;
    if (trade && trade.symbol === state.dt.symbol && Number.isInteger(state.dt.pipSize)) return state.dt.pipSize;
    const sample = toFiniteNum(trade && (trade.entryPrice ?? trade.entrySpot ?? trade.exitPrice ?? trade.currentSpot));
    if (sample !== null) {
      return detectDtPipSize([String(sample)], null);
    }
    return 2;
  }

  function renderTradeDetailTickCanvas(canvas, trade, isHydrating = false) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || canvas.clientWidth || 640));
    const cssH = Math.max(120, Math.round(rect.height || canvas.clientHeight || 140));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#121417';
    ctx.fillRect(0, 0, cssW, cssH);

    const pip = resolveTradePipDecimals(trade);
    const entrySpot = toFiniteNum(trade && (trade.entryPrice ?? trade.entrySpot));
    const exitOrSpot = trade && trade.settled
      ? toFiniteNum(trade.exitPrice ?? trade.exitSpot ?? trade.currentSpot)
      : toFiniteNum(trade && (trade.currentSpot ?? trade.exitPrice));

    let points = Array.isArray(trade && trade.tickStream)
      ? trade.tickStream
          .map((t, idx) => ({
            epoch: toFiniteNum(t && t.epoch) ?? idx,
            quote: toFiniteNum(t && (t.quote ?? t.tick))
          }))
          .filter((t) => t.quote !== null)
      : [];

    if (!points.length && entrySpot !== null) {
      points.push({ epoch: toFiniteNum(trade.entryEpoch ?? trade.purchaseTime) ?? 0, quote: entrySpot });
      if (exitOrSpot !== null) {
        points.push({ epoch: toFiniteNum(trade.exitEpoch ?? trade.sellTime) ?? 1, quote: exitOrSpot });
      }
    }

    const padL = 16;
    const padR = 76;
    const padT = 18;
    const padB = 20;
    const plotW = Math.max(40, cssW - padL - padR);
    const plotH = Math.max(30, cssH - padT - padB);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i += 1) {
      const y = padT + (i / 3) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
    }
    ctx.restore();

    if (!points.length) {
      ctx.save();
      ctx.fillStyle = '#9eaab4';
      ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isHydrating ? 'Fetching tick path from Deriv…' : 'No tick stream recorded for this contract.',
        cssW / 2,
        cssH / 2
      );
      ctx.restore();
      return;
    }

    const refPrice = entrySpot !== null ? entrySpot : points[0].quote;
    const barrierVals = [];
    const mainBarrier = chartBarrierPrice(refPrice, trade && trade.barrier);
    const highBarrier = chartBarrierPrice(refPrice, trade && trade.highBarrier);
    const lowBarrier = chartBarrierPrice(refPrice, trade && trade.lowBarrier);
    if (mainBarrier !== null) barrierVals.push(mainBarrier);
    if (highBarrier !== null && highBarrier !== mainBarrier) barrierVals.push(highBarrier);
    if (lowBarrier !== null && lowBarrier !== mainBarrier && lowBarrier !== highBarrier) barrierVals.push(lowBarrier);

    const allVals = [...points.map((p) => p.quote), ...barrierVals];
    let minVal = Math.min(...allVals);
    let maxVal = Math.max(...allVals);
    if (Math.abs(maxVal - minVal) < 1e-6) {
      const pad = Math.max(0.1, Math.abs(minVal) * 0.0005);
      minVal -= pad;
      maxVal += pad;
    } else {
      const margin = (maxVal - minVal) * 0.16;
      minVal -= margin;
      maxVal += margin;
    }
    const span = Math.max(1e-6, maxVal - minVal);
    const yFor = (val) => padT + ((maxVal - val) / span) * plotH;
    const xFor = (idx) => points.length === 1
      ? padL + plotW * 0.5
      : padL + (idx / (points.length - 1)) * plotW;

    for (const bVal of barrierVals) {
      const by = yFor(bVal);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, by);
      ctx.lineTo(cssW - padR, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(cssW - padR + 4, by - 9, padR - 8, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bVal.toFixed(pip), cssW - padR + 4 + (padR - 8) / 2, by);
      ctx.restore();
    }

    const profitNum = toFiniteNum(trade && trade.profit) ?? 0;
    const status = String((trade && trade.status) || 'open').toLowerCase();
    const isWin = status === 'won' || (status !== 'lost' && profitNum > 0);
    const isLoss = status === 'lost' || profitNum < 0;
    const lineColor = isWin ? '#10b981' : (isLoss ? '#f43f5e' : '#38bdf8');

    const coords = points.map((pt, idx) => ({ x: xFor(idx), y: yFor(pt.quote), quote: pt.quote }));

    if (coords.length > 1) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      if (isWin) {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.02)');
      } else if (isLoss) {
        grad.addColorStop(0, 'rgba(244, 63, 94, 0.28)');
        grad.addColorStop(1, 'rgba(244, 63, 94, 0.02)');
      } else {
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
      }
      ctx.beginPath();
      ctx.moveTo(coords[0].x, padT + plotH);
      for (let i = 0; i < coords.length; i += 1) ctx.lineTo(coords[i].x, coords[i].y);
      ctx.lineTo(coords[coords.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 1; i < coords.length; i += 1) ctx.lineTo(coords[i].x, coords[i].y);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2.25;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    for (let i = 0; i < coords.length; i += 1) {
      const c = coords[i];
      const isFirst = i === 0;
      const isLast = i === coords.length - 1;
      if (isLast && coords.length > 1) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = isWin ? 'rgba(16, 185, 129, 0.25)' : (isLoss ? 'rgba(244, 63, 94, 0.25)' : 'rgba(56, 189, 248, 0.25)');
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(c.x, c.y, (isFirst || isLast) ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = isFirst ? '#60a5fa' : (isLast ? lineColor : '#cbd5e1');
      ctx.fill();
    }

    const lastPt = coords[coords.length - 1];
    ctx.save();
    ctx.fillStyle = lineColor;
    ctx.fillRect(cssW - padR + 4, Math.max(4, Math.min(cssH - 22, lastPt.y - 9)), padR - 8, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 9px "DM Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lastPt.quote.toFixed(pip), cssW - padR + 4 + (padR - 8) / 2, Math.max(13, Math.min(cssH - 13, lastPt.y)));
    ctx.restore();
  }

  async function hydrateTradeDetailFromDeriv(contractId) {
    const id = String(contractId || '');
    if (!id || hydratingTradeIds.has(id)) return;
    if (!state.connected || !state.socket || state.socket.readyState !== WebSocket.OPEN) return;
    if (!/^\d+$/.test(id)) return;

    hydratingTradeIds.add(id);
    if (state.detailTradeId === id && els.tdmTicksMeta) {
      els.tdmTicksMeta.textContent = 'Fetching tick path from Deriv…';
    }
    try {
      const resp = await socketRequest({ proposal_open_contract: 1, contract_id: Number(id) });
      const c = resp && resp.proposal_open_contract;
      if (!c) return;
      const tickStream = Array.isArray(c.tick_stream)
        ? c.tick_stream
            .map((t) => ({
              epoch: toFiniteNum(t && t.epoch),
              quote: toFiniteNum(t && (t.tick ?? t.quote))
            }))
            .filter((t) => t.epoch !== null && t.quote !== null)
        : [];
      const patch = {
        entryPrice: toFiniteNum(c.entry_tick ?? c.entry_spot),
        entrySpot: toFiniteNum(c.entry_tick ?? c.entry_spot),
        exitPrice: toFiniteNum(c.exit_tick ?? c.exit_spot ?? c.current_spot),
        exitSpot: toFiniteNum(c.exit_tick ?? c.exit_spot ?? c.current_spot),
        entryEpoch: toFiniteNum(c.entry_tick_time ?? c.entry_spot_time),
        exitEpoch: toFiniteNum(c.exit_tick_time ?? c.exit_spot_time),
        dateStart: toFiniteNum(c.date_start),
        dateExpiry: toFiniteNum(c.date_expiry ?? c.expiry_time),
        tickCount: toFiniteNum(c.tick_count),
        tickStream,
        barrier: c.barrier != null && c.barrier !== '' ? String(c.barrier) : '',
        highBarrier: c.high_barrier != null && c.high_barrier !== '' ? String(c.high_barrier) : '',
        lowBarrier: c.low_barrier != null && c.low_barrier !== '' ? String(c.low_barrier) : '',
        longcode: c.longcode ? String(c.longcode) : '',
        payout: toFiniteNum(c.payout)
      };

      const existingClosed = state.closedTradeHistory.get(id);
      if (existingClosed) {
        if (patch.entryPrice !== null) existingClosed.entryPrice = existingClosed.entrySpot = patch.entryPrice;
        if (patch.exitPrice !== null) existingClosed.exitPrice = existingClosed.exitSpot = patch.exitPrice;
        if (patch.entryEpoch !== null) existingClosed.entryEpoch = patch.entryEpoch;
        if (patch.exitEpoch !== null) existingClosed.exitEpoch = patch.exitEpoch;
        if (patch.dateStart !== null) existingClosed.dateStart = patch.dateStart;
        if (patch.dateExpiry !== null) existingClosed.dateExpiry = patch.dateExpiry;
        if (patch.tickCount !== null) existingClosed.tickCount = patch.tickCount;
        if (patch.tickStream.length) existingClosed.tickStream = patch.tickStream;
        if (patch.barrier) existingClosed.barrier = patch.barrier;
        if (patch.highBarrier) existingClosed.highBarrier = patch.highBarrier;
        if (patch.lowBarrier) existingClosed.lowBarrier = patch.lowBarrier;
        if (patch.longcode) existingClosed.longcode = patch.longcode;
        if (patch.payout !== null && patch.payout > 0) existingClosed.payout = patch.payout;
      }

      if (state.detailTradeId === id && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
        const refreshed = getLedgerTradeById(id);
        if (refreshed) renderTradeDetailModal(refreshed, { skipHydrate: true });
      }
      if (state.activePage === 'history') renderTradeHistory();
      if (state.liveMonitorBotId) renderBotLiveMonitor();
    } catch {
      if (state.detailTradeId === id && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
        const current = getLedgerTradeById(id);
        if (current) renderTradeDetailModal(current, { skipHydrate: true });
      }
    } finally {
      hydratingTradeIds.delete(id);
    }
  }

  function renderTradeDetailModal(trade, { skipHydrate = false } = {}) {
    if (!trade || !els.tradeDetailModal) return;
    const curr = trade.currency || state.currency || 'USD';
    const contractId = String(trade.contractId || '');
    const settled = Boolean(trade.settled);
    const profitVal = toFiniteNum(trade.profit) ?? 0;
    const status = !settled
      ? 'open'
      : (trade.status === 'won' ? 'won' : (trade.status === 'lost' ? 'lost' : 'sold'));
    const statusLabel = status === 'open' ? 'Open' : (status === 'won' ? 'Won' : (status === 'lost' ? 'Lost' : 'Sold'));

    if (els.tdmStatusPill) {
      els.tdmStatusPill.className = `tdm-status-pill is-${status}`;
      els.tdmStatusPill.textContent = statusLabel;
    }
    const typeName = CONTRACT_NAMES[trade.contractType] || trade.contractType || 'Trade';
    const symName = trade.symbolName || getSymbolLabel(trade.symbol) || trade.symbol || 'Market';
    if (els.tdmTitle) els.tdmTitle.textContent = `${typeName} · ${symName}`;
    if (els.tdmSubtitle) {
      els.tdmSubtitle.textContent = `${trade.symbol || '—'} · Contract #${contractId || '—'}`;
    }

    if (els.tdmProfitStrip) {
      els.tdmProfitStrip.className = settled && (status === 'won' || profitVal > 0)
        ? 'tdm-profit-strip is-won'
        : (settled && (status === 'lost' || profitVal < 0)
            ? 'tdm-profit-strip is-lost'
            : 'tdm-profit-strip');
    }
    if (els.tdmProfit) {
      els.tdmProfit.textContent = formatMoney(profitVal, curr, true);
      els.tdmProfit.className = profitVal > 0
        ? 'tdm-profit-val positive'
        : (profitVal < 0 ? 'tdm-profit-val negative' : 'tdm-profit-val');
    }

    const stakeVal = toFiniteNum(trade.buyPrice ?? trade.stake) ?? 0;
    if (els.tdmRoiText) {
      if (stakeVal > 0) {
        const roi = (profitVal / stakeVal) * 100;
        els.tdmRoiText.textContent = `ROI ${roi >= 0 ? '+' : ''}${roi.toFixed(1)}%`;
      } else {
        els.tdmRoiText.textContent = '—';
      }
    }
    if (els.tdmSourceBadge) {
      els.tdmSourceBadge.textContent = trade.sourceLabel || trade.botName || (trade.source === 'manual' ? 'Manual' : 'Deriv Account');
    }
    if (els.tdmId) els.tdmId.textContent = contractId ? `#${contractId}` : '—';

    if (els.tdmDuration) {
      const tickCount = toFiniteNum(trade.tickCount);
      if (tickCount !== null && tickCount > 0) {
        if (!settled && Array.isArray(trade.tickStream) && trade.tickStream.length > 0) {
          els.tdmDuration.textContent = `${Math.max(0, trade.tickStream.length - 1)} / ${tickCount} ticks`;
        } else {
          els.tdmDuration.textContent = `${tickCount} tick${tickCount === 1 ? '' : 's'}`;
        }
      } else if (trade.duration && trade.durationUnit) {
        els.tdmDuration.textContent = `${trade.duration}${trade.durationUnit}`;
      } else if (trade.dateStart && trade.dateExpiry && trade.dateExpiry > trade.dateStart) {
        els.tdmDuration.textContent = `${Math.round(trade.dateExpiry - trade.dateStart)}s`;
      } else if (trade.purchaseTime && trade.sellTime && trade.sellTime > trade.purchaseTime) {
        els.tdmDuration.textContent = `${Math.round(trade.sellTime - trade.purchaseTime)}s`;
      } else {
        els.tdmDuration.textContent = '—';
      }
    }

    if (els.tdmStake) els.tdmStake.textContent = formatMoney(stakeVal, curr);
    const payoutVal = toFiniteNum(trade.payout);
    const sellVal = toFiniteNum(trade.sellPrice);
    if (els.tdmPayout) {
      els.tdmPayout.textContent = payoutVal !== null && payoutVal > 0
        ? formatMoney(payoutVal, curr)
        : (sellVal !== null && sellVal > 0 ? formatMoney(sellVal, curr) : '—');
    }

    const entryStr = formatTradeSpot(trade.entryPrice ?? trade.entrySpot, trade.symbol, trade.pipSize);
    const exitOrSpot = settled
      ? (trade.exitPrice ?? trade.exitSpot ?? trade.currentSpot)
      : (trade.currentSpot ?? trade.exitPrice);
    const exitStr = formatTradeSpot(exitOrSpot, trade.symbol, trade.pipSize);
    if (els.tdmEntry) els.tdmEntry.textContent = entryStr;
    if (els.tdmBarrier) {
      els.tdmBarrier.textContent = (trade.highBarrier && trade.lowBarrier)
        ? `${trade.lowBarrier} / ${trade.highBarrier}`
        : (trade.barrier || '—');
    }
    if (els.tdmExit) els.tdmExit.textContent = exitStr;
    if (els.tdmTimes) {
      const openTime = formatTradeTimestamp(trade.dateStart || trade.entryEpoch || trade.purchaseTime);
      const closeTime = settled ? formatTradeTimestamp(trade.exitEpoch || trade.sellTime) : 'Live';
      els.tdmTimes.textContent = `${openTime} → ${closeTime}`;
    }

    const ticks = Array.isArray(trade.tickStream)
      ? trade.tickStream.filter((pt) => pt && toFiniteNum(pt.quote ?? pt.tick) !== null)
      : [];
    const isHydrating = hydratingTradeIds.has(contractId);
    if (els.tdmTicksMeta) {
      els.tdmTicksMeta.textContent = isHydrating
        ? 'Fetching tick path from Deriv…'
        : (ticks.length > 0
            ? `${ticks.length} tick${ticks.length === 1 ? '' : 's'} recorded`
            : 'No tick stream recorded');
    }

    if (els.tdmTickList) {
      els.tdmTickList.replaceChildren();
      const pip = resolveTradePipDecimals(trade);
      for (let i = 0; i < ticks.length; i += 1) {
        const quote = toFiniteNum(ticks[i].quote ?? ticks[i].tick);
        const chip = document.createElement('span');
        const isEntry = i === 0;
        const isExit = settled && i === ticks.length - 1 && ticks.length > 1;
        if (isEntry) {
          chip.className = 'tdm-tick-chip is-entry';
          chip.textContent = `Entry ${quote.toFixed(pip)}`;
        } else {
          const prevQuote = toFiniteNum(ticks[i - 1].quote ?? ticks[i - 1].tick);
          const diff = prevQuote !== null ? quote - prevQuote : 0;
          const arrow = diff > 1e-9 ? '▲' : (diff < -1e-9 ? '▼' : '•');
          const deltaStr = Math.abs(diff) > 1e-9 ? ` ${diff > 0 ? '+' : ''}${diff.toFixed(pip)}` : '';
          chip.className = isExit
            ? 'tdm-tick-chip is-exit'
            : (diff > 1e-9 ? 'tdm-tick-chip is-up' : (diff < -1e-9 ? 'tdm-tick-chip is-down' : 'tdm-tick-chip'));
          const prefix = isExit ? `T${i} (Exit)` : `T${i}`;
          chip.textContent = `${prefix} ${quote.toFixed(pip)} ${arrow}${deltaStr}`;
        }
        els.tdmTickList.append(chip);
      }
    }

    if (els.tdmLongcode) {
      if (trade.longcode) {
        els.tdmLongcode.hidden = false;
        els.tdmLongcode.textContent = trade.longcode;
      } else {
        els.tdmLongcode.hidden = true;
        els.tdmLongcode.textContent = '';
      }
    }

    renderTradeDetailTickCanvas(els.tdmTickCanvas, trade, isHydrating);
    window.requestAnimationFrame(() => {
      if (state.detailTradeId === contractId && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
        renderTradeDetailTickCanvas(els.tdmTickCanvas, trade, hydratingTradeIds.has(contractId));
      }
    });

    if (!skipHydrate && !ticks.length && state.connected && /^\d+$/.test(contractId)) {
      hydrateTradeDetailFromDeriv(contractId);
    }
  }

  function openTradeDetailModal(trade) {
    if (!trade || !els.tradeDetailModal) return;
    const id = String(trade.contractId || '');
    state.detailTradeId = id;
    els.tradeDetailModal.hidden = false;
    const resolved = (id && getLedgerTradeById(id)) || trade;
    renderTradeDetailModal(resolved);
    if (els.tdmCloseBtn) {
      window.requestAnimationFrame(() => els.tdmCloseBtn.focus());
    }
  }

  function closeTradeDetailModal() {
    state.detailTradeId = null;
    if (els.tradeDetailModal) els.tradeDetailModal.hidden = true;
  }

  function showPage(page) {
    const links = [...document.querySelectorAll('.side-nav .nav-link')];
    const normalized = page === 'bots' || page === 'bot-builder'
      ? 'bots'
      : (page === 'manual-trades' || page === 'manual-trades-section'
        ? 'manual-trades'
        : (page === 'history' || page === 'history-section' ? 'history' : 'overview'));
    state.activePage = normalized;
    const navigationPage = page === 'activity' ? 'activity' : normalized;
    const activeLink = links.find((link) => link.dataset.page === navigationPage) || links[0];
    for (const section of document.querySelectorAll('section[data-page]')) {
      section.hidden = section.dataset.page !== normalized;
    }
    for (const link of links) {
      const active = link === activeLink;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    els.pageTitle.textContent = PAGE_TITLES[normalized];
    document.title = `${PAGE_TITLES[normalized]} — Orbit`;
    if (normalized === 'manual-trades') {
      bootstrapDTrader();
      window.requestAnimationFrame(() => {
        if (dtraderChart) dtraderChart.resize();
      });
    } else if (normalized === 'history') {
      renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
      if (state.connected && !state.historySynced && !state.historyLoading) {
        syncDerivProfitTable(true).catch(() => {});
      }
    }
    if (page === 'connection' || page === 'bot-builder' || page === 'activity') {
      window.requestAnimationFrame(() => {
        const target = document.getElementById(page);
        if (target) target.scrollIntoView({ block: 'start' });
      });
    }
  }

  function updateActiveNavigation(explicitHash) {
    const hash = typeof explicitHash === 'string' ? explicitHash : window.location.hash.slice(1);
    showPage(hash || 'overview');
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

  if (els.oauthLogin) {
    els.oauthLogin.addEventListener('click', (event) => {
      if (els.oauthLogin.classList.contains('loading')) {
        event.preventDefault();
        return;
      }
      els.oauthLogin.classList.add('loading');
      els.oauthLogin.setAttribute('aria-disabled', 'true');
      els.oauthLogin.textContent = 'Redirecting to auth.deriv.com…';
    });
  }
  if (els.oauthLogout) els.oauthLogout.addEventListener('click', signOutOAuth);
  if (els.unlockRiskButton) els.unlockRiskButton.addEventListener('click', unlockRiskLock);
  els.connect.addEventListener('click', () => connectAccount());
  els.botForm.addEventListener('submit', addBot);
  if (els.cancelBotEditButton) {
    els.cancelBotEditButton.addEventListener('click', cancelEditBot);
  }
  if (els.botLibraryFilters) {
    for (const btn of els.botLibraryFilters.querySelectorAll('[data-lib-cat]')) {
      btn.addEventListener('click', () => {
        state.botLibraryCategory = btn.dataset.libCat || 'all';
        for (const tab of els.botLibraryFilters.querySelectorAll('[data-lib-cat]')) {
          const active = tab === btn;
          tab.classList.toggle('is-active', active);
          tab.setAttribute('aria-selected', active ? 'true' : 'false');
        }
        renderBotLibrary();
      });
    }
  }
  els.market.addEventListener('change', () => {
    loadMarketContracts(true);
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
    });
  }
  if (els.stakeLegB) {
    els.stakeLegB.addEventListener('input', () => {
      updateBatchRiskHint();
    });
  }
  if (els.scanPayoutsButton) {
    els.scanPayoutsButton.addEventListener('click', scanProfitableDurations);
  }
  if (els.batchCount) {
    els.batchCount.addEventListener('input', () => {
      updateBatchRiskHint();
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
  els.durationUnit.addEventListener('change', () => {
    updateDurationConstraints(selectedContractMetadata());
  });
  els.stake.addEventListener('input', () => {
    els.stake.dataset.userEdited = 'true';
    updateBatchRiskHint();
  });

  // DTrader Workspace Event Wiring
  const INTERVAL_GRANULARITIES = {
    '1t': 0,
    '1m': 60,
    '2m': 120,
    '3m': 180,
    '5m': 300,
    '15m': 900,
    '30m': 1800,
    '1h': 3600
  };

  function toggleDTraderPopover(popover, trigger) {
    if (!popover) return;
    const willOpen = popover.hidden;
    closeAllDTraderPopovers(willOpen ? popover : null);
    popover.hidden = !willOpen;
    if (trigger) trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen && popover === els.dtMarketPopover) {
      renderDTraderMarketList();
      if (els.dtMarketSearch) {
        window.requestAnimationFrame(() => els.dtMarketSearch.focus());
      }
    }
  }

  if (els.dtMarketTrigger) {
    els.dtMarketTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDTraderPopover(els.dtMarketPopover, els.dtMarketTrigger);
    });
  }
  if (els.dtMarketPopover) {
    els.dtMarketPopover.addEventListener('click', (e) => e.stopPropagation());
  }
  if (els.dtMarketSearch) {
    els.dtMarketSearch.addEventListener('input', () => {
      renderDTraderMarketList(els.dtMarketSearch.value);
    });
  }

  if (els.dtChartTypeBtn) {
    els.dtChartTypeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDTraderPopover(els.dtChartTypeMenu, els.dtChartTypeBtn);
    });
  }
  if (els.dtChartTypeMenu) {
    els.dtChartTypeMenu.addEventListener('click', (e) => e.stopPropagation());
    for (const btn of els.dtChartTypeMenu.querySelectorAll('[data-chart-type]')) {
      btn.addEventListener('click', () => {
        const nextType = btn.dataset.chartType || 'area';
        state.dt.chartType = nextType;
        for (const item of els.dtChartTypeMenu.querySelectorAll('[data-chart-type]')) {
          item.classList.toggle('is-active', item === btn);
        }
        if (dtraderChart) dtraderChart.setChartType(nextType);
        closeAllDTraderPopovers();
        if ((nextType === 'candles' || nextType === 'hollow') && state.dt.granularity === 0) {
          state.dt.interval = '1m';
          state.dt.granularity = 60;
          if (els.dtIntervalTag) els.dtIntervalTag.textContent = '1m';
          for (const chip of els.dtChartTypeMenu.querySelectorAll('[data-interval]')) {
            chip.classList.toggle('is-active', chip.dataset.interval === '1m');
          }
          subscribeDTraderFeed();
        }
      });
    }
    for (const chip of els.dtChartTypeMenu.querySelectorAll('[data-interval]')) {
      chip.addEventListener('click', () => {
        const interval = chip.dataset.interval || '1t';
        const granularity = INTERVAL_GRANULARITIES[interval] ?? 0;
        state.dt.interval = interval;
        state.dt.granularity = granularity;
        if (els.dtIntervalTag) els.dtIntervalTag.textContent = interval;
        for (const item of els.dtChartTypeMenu.querySelectorAll('[data-interval]')) {
          item.classList.toggle('is-active', item === chip);
        }
        if (granularity > 0 && state.dt.chartType === 'area') {
          state.dt.chartType = 'candles';
          if (dtraderChart) dtraderChart.setChartType('candles');
        } else if (granularity === 0 && (state.dt.chartType === 'candles' || state.dt.chartType === 'hollow')) {
          state.dt.chartType = 'area';
          if (dtraderChart) dtraderChart.setChartType('area');
        }
        for (const item of els.dtChartTypeMenu.querySelectorAll('[data-chart-type]')) {
          item.classList.toggle('is-active', item.dataset.chartType === state.dt.chartType);
        }
        closeAllDTraderPopovers();
        subscribeDTraderFeed();
      });
    }
  }

  if (els.dtIndicatorsBtn) {
    els.dtIndicatorsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDTraderPopover(els.dtIndicatorsMenu, els.dtIndicatorsBtn);
    });
  }
  if (els.dtIndicatorsMenu) {
    els.dtIndicatorsMenu.addEventListener('click', (e) => e.stopPropagation());
    const syncIndicators = () => {
      state.dt.indicators = {
        sma: Boolean(els.dtIndSma && els.dtIndSma.checked),
        ema: Boolean(els.dtIndEma && els.dtIndEma.checked),
        bb: Boolean(els.dtIndBb && els.dtIndBb.checked),
        rsi: Boolean(els.dtIndRsi && els.dtIndRsi.checked)
      };
      if (dtraderChart) dtraderChart.setIndicators(state.dt.indicators);
      const anyActive = Object.values(state.dt.indicators).some(Boolean);
      if (els.dtIndicatorsBtn) els.dtIndicatorsBtn.classList.toggle('is-active', anyActive);
    };
    for (const cb of [els.dtIndSma, els.dtIndEma, els.dtIndBb, els.dtIndRsi]) {
      if (cb) cb.addEventListener('change', syncIndicators);
    }
  }

  if (els.dtZoomIn) els.dtZoomIn.addEventListener('click', () => { if (dtraderChart) dtraderChart.zoomIn(); });
  if (els.dtZoomOut) els.dtZoomOut.addEventListener('click', () => { if (dtraderChart) dtraderChart.zoomOut(); });
  if (els.dtZoomReset) {
    els.dtZoomReset.addEventListener('click', () => {
      if (!dtraderChart) return;
      dtraderChart.resetView();
      dtraderChart.jumpToLive();
    });
  }

  if (els.dtThemeToggle) {
    els.dtThemeToggle.addEventListener('click', () => {
      state.dt.theme = state.dt.theme === 'dark' ? 'light' : 'dark';
      if (els.dtraderWorkspace) els.dtraderWorkspace.dataset.theme = state.dt.theme;
      els.dtThemeToggle.classList.toggle('is-active', state.dt.theme === 'light');
      if (dtraderChart) dtraderChart.setTheme(state.dt.theme);
    });
  }

  document.addEventListener('click', () => closeAllDTraderPopovers());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllDTraderPopovers();
      if (state.detailTradeId && els.tradeDetailModal && !els.tradeDetailModal.hidden) {
        closeTradeDetailModal();
        return;
      }
      if (state.liveMonitorBotId && els.botLiveModal && !els.botLiveModal.hidden) {
        if (state.blmFullscreen) {
          setBotLiveFullscreen(false);
          return;
        }
        closeBotLiveMonitor();
      }
    }
  });

  if (els.histRefreshButton) {
    els.histRefreshButton.addEventListener('click', () => syncDerivProfitTable(false));
  }
  if (els.histExportCsv) {
    els.histExportCsv.addEventListener('click', exportTradeHistoryCsv);
  }
  if (els.histSubtabs) {
    for (const btn of els.histSubtabs.querySelectorAll('[data-hist-tab]')) {
      btn.addEventListener('click', () => {
        state.historyFilters.tab = btn.dataset.histTab || 'all';
        renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
      });
    }
  }
  if (els.histSourceFilter) {
    els.histSourceFilter.addEventListener('change', () => {
      state.historyFilters.source = els.histSourceFilter.value || 'all';
      renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
    });
  }
  if (els.histResultFilter) {
    els.histResultFilter.addEventListener('change', () => {
      state.historyFilters.result = els.histResultFilter.value || 'all';
      renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
    });
  }
  if (els.histPeriodFilter) {
    els.histPeriodFilter.addEventListener('change', () => {
      state.historyFilters.period = els.histPeriodFilter.value || 'all';
      renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
    });
  }
  function toggleLiveMonitorBot() {
    if (!state.liveMonitorBotId) return;
    const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
    if (!bot) return;
    if (bot.status === 'running' || bot.status === 'reconnecting') {
      stopBot(bot, 'Stopped manually', 'Stopped manually.', 'neutral');
    } else {
      startBot(bot);
    }
    renderBotLiveMonitor();
  }

  if (els.blmCloseBtn) {
    els.blmCloseBtn.addEventListener('click', closeBotLiveMonitor);
  }
  if (els.botLiveModal) {
    els.botLiveModal.addEventListener('click', (event) => {
      if (event.target === els.botLiveModal) closeBotLiveMonitor();
    });
  }
  if (els.blmToggleBtn) {
    els.blmToggleBtn.addEventListener('click', toggleLiveMonitorBot);
  }
  if (els.blmFullscreenBtn) {
    els.blmFullscreenBtn.addEventListener('click', () => setBotLiveFullscreen(!state.blmFullscreen));
  }
  if (els.blmCollapseBtn) {
    els.blmCollapseBtn.addEventListener('click', () => setBotLiveCollapsed(true));
  }
  if (els.blmExpandBtn) {
    els.blmExpandBtn.addEventListener('click', () => setBotLiveCollapsed(false));
  }
  if (els.blmMiniCloseBtn) {
    els.blmMiniCloseBtn.addEventListener('click', closeBotLiveMonitor);
  }
  if (els.blmMiniToggleBtn) {
    els.blmMiniToggleBtn.addEventListener('click', toggleLiveMonitorBot);
  }
  if (els.blmSaveLogBtn) {
    els.blmSaveLogBtn.addEventListener('click', () => {
      const bot = state.bots.find((item) => item.id === state.liveMonitorBotId);
      if (bot) handleSaveBotRunLog(bot);
    });
  }
  if (els.blmFolderBtn) {
    els.blmFolderBtn.addEventListener('click', handleChangeLogFolder);
  }
  if (els.blmUnlockBtn) {
    els.blmUnlockBtn.addEventListener('click', () => {
      closeBotLiveMonitor();
      showPage('overview');
      window.requestAnimationFrame(() => {
        const useLossInput = state.riskLockReason === 'loss_limit' && els.lossLimit;
        const target = useLossInput
          ? els.lossLimit
          : (els.riskLockBanner && !els.riskLockBanner.hidden ? els.riskLockBanner : els.lossLimit);
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (useLossInput && typeof els.lossLimit.focus === 'function') {
          els.lossLimit.focus();
        } else if (els.unlockRiskButton && !els.unlockRiskButton.hidden && typeof els.unlockRiskButton.focus === 'function') {
          els.unlockRiskButton.focus();
        }
      });
    });
  }
  if (els.blmTabPrice) {
    els.blmTabPrice.addEventListener('click', () => setBotLiveChartTab('price'));
  }
  if (els.blmTabEquity) {
    els.blmTabEquity.addEventListener('click', () => setBotLiveChartTab('equity'));
  }
  if (els.blmZoomIn) {
    els.blmZoomIn.addEventListener('click', () => { if (botLiveChart) botLiveChart.zoomIn(); });
  }
  if (els.blmZoomOut) {
    els.blmZoomOut.addEventListener('click', () => { if (botLiveChart) botLiveChart.zoomOut(); });
  }
  if (els.blmZoomReset) {
    els.blmZoomReset.addEventListener('click', () => {
      if (!botLiveChart) return;
      botLiveChart.resetView();
      botLiveChart.jumpToLive();
    });
  }
  if (els.tdmCloseBtn) {
    els.tdmCloseBtn.addEventListener('click', closeTradeDetailModal);
  }
  if (els.tradeDetailModal) {
    els.tradeDetailModal.addEventListener('click', (event) => {
      if (event.target === els.tradeDetailModal) closeTradeDetailModal();
    });
  }

  if (els.dtTradeTypeSelect) {
    els.dtTradeTypeSelect.addEventListener('change', () => {
      state.dt.tradeType = els.dtTradeTypeSelect.value;
      syncDTraderOrderTicket(true);
      scheduleDTraderQuote();
    });
  }

  const selectDtSide = (nextSide) => {
    if (nextSide !== 'A' && nextSide !== 'B') return;
    if (state.dt.activeSide === nextSide) return;
    state.dt.activeSide = nextSide;
    if (state.dt.tradeType === 'higher_lower') {
      state.dt.barrier = formatSignedDtBarrier(state.dt.barrier, nextSide)
        || getDefaultDtBarrier(getDTraderActivePair(), 'higher_lower', nextSide);
    }
    syncDTraderOrderTicket(false);
    scheduleDTraderQuote();
  };

  if (els.dtSideA) els.dtSideA.addEventListener('click', () => selectDtSide('A'));
  if (els.dtSideB) els.dtSideB.addEventListener('click', () => selectDtSide('B'));

  if (els.dtDurationUnit) {
    els.dtDurationUnit.addEventListener('change', () => {
      state.dt.durationUnit = els.dtDurationUnit.value || 't';
      syncDTraderOrderTicket(false);
      scheduleDTraderQuote();
    });
  }

  const applyDtDuration = (nextVal) => {
    const min = Number(els.dtDurationInput && els.dtDurationInput.min) || 1;
    const max = Number(els.dtDurationInput && els.dtDurationInput.max) || 10;
    const clamped = Math.max(min, Math.min(max, Math.floor(Number(nextVal) || min)));
    state.dt.duration = clamped;
    syncDTraderOrderTicket(false);
    scheduleDTraderQuote();
  };

  if (els.dtDurMinus) {
    els.dtDurMinus.addEventListener('click', () => applyDtDuration((Number(state.dt.duration) || 1) - 1));
  }
  if (els.dtDurPlus) {
    els.dtDurPlus.addEventListener('click', () => applyDtDuration((Number(state.dt.duration) || 1) + 1));
  }
  if (els.dtDurationInput) {
    els.dtDurationInput.addEventListener('input', () => {
      const val = Number(els.dtDurationInput.value);
      if (Number.isFinite(val) && val >= 1) {
        state.dt.duration = Math.floor(val);
        scheduleDTraderQuote();
      }
    });
    els.dtDurationInput.addEventListener('change', () => applyDtDuration(els.dtDurationInput.value));
  }

  const applyDtStake = (nextStake) => {
    const decimals = getCurrencyDecimals(state.currency || 'USD');
    const minStake = decimals === 0 ? 1 : (decimals > 2 ? 10 ** -decimals : 0.35);
    const parsed = Number(nextStake);
    const clamped = Number.isFinite(parsed) && parsed > 0
      ? Math.max(minStake, Strategy.roundCurrency(parsed, state.currency || 'USD'))
      : 1;
    state.dt.stake = clamped;
    syncDTraderOrderTicket(false);
    scheduleDTraderQuote();
  };

  if (els.dtStakeMinus) {
    els.dtStakeMinus.addEventListener('click', () => {
      const curr = Number(state.dt.stake) || 1;
      const step = curr <= 2 ? 0.5 : (curr <= 10 ? 1 : 5);
      applyDtStake(curr - step);
    });
  }
  if (els.dtStakePlus) {
    els.dtStakePlus.addEventListener('click', () => {
      const curr = Number(state.dt.stake) || 1;
      const step = curr < 2 ? 0.5 : (curr < 10 ? 1 : 5);
      applyDtStake(curr + step);
    });
  }
  if (els.dtStakeInput) {
    els.dtStakeInput.addEventListener('input', () => {
      const val = Number(els.dtStakeInput.value);
      if (Number.isFinite(val) && val > 0) {
        state.dt.stake = val;
        scheduleDTraderQuote();
      }
    });
    els.dtStakeInput.addEventListener('change', () => applyDtStake(els.dtStakeInput.value));
  }

  if (els.dtBarrierInput) {
    els.dtBarrierInput.addEventListener('input', () => {
      state.dt.barrier = els.dtBarrierInput.value.trim();
      syncDTraderChartOverlays();
      updateDTraderActionButtons();
      scheduleDTraderQuote();
    });
  }

  if (els.dtDigitGrid) {
    for (const btn of els.dtDigitGrid.querySelectorAll('[data-dt-digit]')) {
      btn.addEventListener('click', () => {
        state.dt.digit = Number(btn.dataset.dtDigit) || 0;
        syncDTraderOrderTicket(false);
        scheduleDTraderQuote();
      });
    }
  }

  if (els.dtAllowEquals) {
    els.dtAllowEquals.addEventListener('change', () => {
      state.dt.allowEquals = Boolean(els.dtAllowEquals.checked);
      syncDTraderOrderTicket(false);
      scheduleDTraderQuote();
    });
  }

  if (els.dtBuyButton) els.dtBuyButton.addEventListener('click', executeDTraderBuy);
  if (els.dtHedgeButton) els.dtHedgeButton.addEventListener('click', executeDTraderHedge);
  if (els.dtAutoButton) els.dtAutoButton.addEventListener('click', runManualAutoTrade);
  if (els.dtCcSellBtn) {
    els.dtCcSellBtn.addEventListener('click', () => {
      const id = els.dtContractCard && els.dtContractCard.dataset.contractId;
      if (id) sellContractEarly(id, els.dtCcSellBtn);
    });
  }
  if (els.dtCcDismiss) {
    els.dtCcDismiss.addEventListener('click', () => {
      const id = els.dtContractCard && els.dtContractCard.dataset.contractId;
      if (!id) return;
      const isSettled = els.dtContractCard.dataset.settled === '1';
      if (isSettled) {
        state.recentSettledContracts = state.recentSettledContracts.filter(
          (item) => item && String(item.contractId) !== id
        );
      } else {
        const rec = state.contracts.get(id);
        if (rec) rec.cardDismissed = true;
      }
      if (state.dt.focusedContractId === id) {
        state.dt.focusedContractId = null;
      }
      syncDTraderChartOverlays();
      renderDTraderContractCard();
      renderDTraderPositions();
    });
  }
  els.disconnect.addEventListener('click', disconnect);
  if (els.lossLimit) {
    els.lossLimit.addEventListener('input', markRiskControlsDirty);
    els.lossLimit.addEventListener('change', updateLossLimit);
  }
  for (const riskEl of [els.takeProfitInput, els.trailingStopInput, els.maxConsecLossesInput]) {
    if (riskEl) {
      riskEl.addEventListener('input', markRiskControlsDirty);
      riskEl.addEventListener('change', () => {
        readRiskControlsFromInputs();
        if (state.connected) checkSessionRiskGuard(true);
      });
    }
  }
  for (const stakeLimitEl of [els.minStakeLimitInput, els.maxStakeLimitInput]) {
    if (stakeLimitEl) {
      stakeLimitEl.addEventListener('input', markRiskControlsDirty);
      stakeLimitEl.addEventListener('change', () => {
        const minVal = Math.max(0, Number(els.minStakeLimitInput && els.minStakeLimitInput.value) || 0);
        const maxVal = Math.max(0, Number(els.maxStakeLimitInput && els.maxStakeLimitInput.value) || 0);
        if (minVal > 0 && maxVal > 0 && minVal > maxVal) {
          showToast('Minimum stake limit cannot be greater than maximum stake limit.', 'error');
          return;
        }
        readRiskControlsFromInputs();
        renderBots();
      });
    }
  }
  $('#position-minus').addEventListener('click', () => {
    setPositionLimit(state.maxPositions - 1);
    markRiskControlsDirty();
  });
  $('#position-plus').addEventListener('click', () => {
    setPositionLimit(state.maxPositions + 1);
    markRiskControlsDirty();
  });
  if (els.maxPositionsInput) {
    els.maxPositionsInput.addEventListener('input', () => {
      if (els.maxPositionsInput.value.trim() !== '') {
        setPositionLimit(els.maxPositionsInput.value);
      }
      markRiskControlsDirty();
    });
    els.maxPositionsInput.addEventListener('change', () => {
      setPositionLimit(els.maxPositionsInput.value);
      els.maxPositionsInput.value = String(state.maxPositions);
      markRiskControlsDirty();
    });
  }
  if (els.saveRiskControlsBtn) {
    els.saveRiskControlsBtn.addEventListener('click', () => saveRiskControls({ showFeedback: true }));
  }
  $('#clear-activity-button').addEventListener('click', () => {
    els.activity.replaceChildren();
    const empty = document.createElement('li');
    empty.className = 'activity-empty';
    empty.textContent = 'Activity will appear here when you connect and run a bot.';
    els.activity.append(empty);
  });
  window.addEventListener('pageshow', (event) => {
    resetOAuthLoginButton();
    if (event && event.persisted) handleBrowserWake();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') handleBrowserWake();
  });
  window.addEventListener('focus', () => {
    handleBrowserWake({ throttleMs: 1500 });
  });
  window.addEventListener('online', () => {
    if (state.reconnectInGrace) {
      state.reconnectAttempts = 0;
    }
    handleBrowserWake();
  });
  window.addEventListener('offline', () => {
    if (state.reconnectInGrace) {
      cancelReconnectTimer();
      setConnectionState('connecting', 'Offline · waiting for network…');
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if ((state.connected || state.reconnectInGrace) &&
        state.bots.some((bot) => bot.status === 'running' || bot.status === 'reconnecting')) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  renderBotLibrary();
  loadPresets();
  updateAdvancedOptionsUI(false);
  syncDTraderOrderTicket(true);
  renderDTraderQuote();
  loadSavedRiskControls();
  updateSummary();
  renderOpenContracts();
  renderDTraderPositions();
  renderDTraderContractCard();
  renderTradeHistory();
  refreshLogFolderLabel().catch(() => {});
  (async () => {
    try {
      await initializeOAuth();
    } catch (error) {
      showToast(error.message || 'Could not initialize Deriv OAuth.', 'error');
      logActivity('OAuth initialization failed', error.message || 'Could not initialize Deriv OAuth.', 'error');
    }
  })();
})();
