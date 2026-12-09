(() => {
  'use strict';

  const DERIV_PUBLIC_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const MAX_VISIBLE_ROWS = 100;
  const DEFAULT_STEP_MULTIPLIERS = { 1: 1.95, 2: 3.815, 3: 1.95, 4: 2.65, 5: 1.95, 6: 2.38 };
  const STRATEGY_LABELS = {
    dual_rise_fall: 'Dual Rise + Fall',
    dual_higher_lower: 'Dual Higher + Lower',
    dual_even_odd: 'Dual Even + Odd',
    single_rise: 'Single Rise',
    single_fall: 'Single Fall'
  };

  const state = {
    running: false,
    busyLive: false,
    timer: null,
    journalCount: 0,
    payoutUserEdited: false,
    simPrices: [],
    simIndex: 0,
    simCarry: { streakWins: 0, streakLosses: 0, lastPnl: 0 },
    metrics: createEmptyMetrics()
  };

  function createEmptyMetrics() {
    return {
      cycles: 0,
      contracts: 0,
      singleWins: 0,
      bothWins: 0,
      deadzoneLosses: 0,
      stake: 0,
      payout: 0,
      runs: 0,
      lost: 0,
      won: 0,
      profitLoss: 0,
      peakPnl: 0,
      maxDrawdown: 0
    };
  }

  const $ = (selector) => document.querySelector(selector);
  const elements = {
    drawer: $('#execution-drawer'),
    content: $('#drawer-content'),
    collapseToggle: $('#collapse-toggle'),
    resetButton: $('#reset-button'),
    runLiveButton: $('#bt-run-live'),
    runToggle: $('#run-toggle'),
    statusText: $('#execution-status-text'),
    summaryBanner: $('#bt-summary-banner'),
    progress: $('#execution-progress'),
    transactionRows: $('#transaction-rows'),
    transactionCount: $('#transaction-count'),
    journalEntries: $('#journal-entries'),
    journalCount: $('#journal-count'),
    infoButton: $('#metrics-info-button'),
    tooltip: $('#metrics-tooltip'),
    market: $('#bt-market'),
    strategy: $('#bt-strategy'),
    duration: $('#bt-duration'),
    stake: $('#bt-stake'),
    payoutMult: $('#bt-payout-mult'),
    batch: $('#bt-batch'),
    ticks: $('#bt-ticks'),
    trigger: $('#bt-trigger'),
    stakeEngine: $('#bt-stake-engine'),
    barrierWrap: $('#bt-barrier-wrap'),
    barrierHigh: $('#bt-barrier-high'),
    barrierLow: $('#bt-barrier-low')
  };

  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => document.querySelector(`#${tab.getAttribute('aria-controls')}`));

  function formatMoney(amount) {
    return `${Number(amount).toFixed(2)} USD`;
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function timeStamp(epochSec) {
    const date = Number.isFinite(epochSec) ? new Date(epochSec * 1000) : new Date();
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(date);
  }

  function defaultPayoutMultiplier(market, strategy, duration) {
    if (strategy === 'dual_rise_fall') {
      if (market === 'stpRNG') return DEFAULT_STEP_MULTIPLIERS[duration] || 1.95;
      return 1.95;
    }
    if (strategy === 'dual_higher_lower') return 2.20;
    if (strategy === 'dual_even_odd') return 1.96;
    return 1.95;
  }

  function syncStrategyUi(forceDefaultMultiplier = false) {
    const strategy = elements.strategy.value;
    const market = elements.market.value;
    const duration = Number(elements.duration.value) || 2;
    elements.barrierWrap.hidden = strategy !== 'dual_higher_lower';
    if (forceDefaultMultiplier || !state.payoutUserEdited) {
      elements.payoutMult.value = String(defaultPayoutMultiplier(market, strategy, duration));
    }
  }

  function setRunning(running, label = '') {
    state.running = running;
    elements.drawer.classList.toggle('is-running', running);
    elements.runToggle.classList.toggle('is-stop', running);
    elements.runToggle.setAttribute('aria-pressed', String(running));
    elements.runToggle.querySelector('.button-label').textContent = running ? 'Stop' : 'Run Offline Demo';
    elements.runLiveButton.disabled = running || state.busyLive;
    elements.statusText.textContent = label || (running ? 'Offline demo running' : 'Ready for backtest or demo');
    elements.progress.setAttribute('aria-valuetext', running ? 'Execution is active' : 'Idle');
    if (running) elements.progress.removeAttribute('aria-valuenow');
    else elements.progress.setAttribute('aria-valuenow', '0');
  }

  function setLiveBusy(busy, label = '') {
    state.busyLive = busy;
    elements.drawer.classList.toggle('is-running', busy || state.running);
    elements.runLiveButton.disabled = busy || state.running;
    elements.runToggle.disabled = busy;
    elements.runLiveButton.textContent = busy ? 'Fetching Deriv Ticks…' : 'Run Live Historical Backtest';
    if (label) elements.statusText.textContent = label;
    if (busy) elements.progress.removeAttribute('aria-valuenow');
    else if (!state.running) elements.progress.setAttribute('aria-valuenow', '0');
  }

  function renderMetrics() {
    const m = state.metrics;
    const winCycles = m.singleWins + m.bothWins;
    const winRate = m.cycles > 0 ? (winCycles / m.cycles) * 100 : 0;

    $('#bt-metric-cycles').textContent = String(m.cycles);
    $('#bt-metric-contracts').textContent = String(m.contracts);
    $('#bt-metric-single-wins').textContent = String(m.singleWins);
    $('#bt-metric-both-wins').textContent = String(m.bothWins);
    $('#bt-metric-deadzone-losses').textContent = String(m.deadzoneLosses);
    $('#bt-metric-win-rate').textContent = `${winRate.toFixed(1)}%`;

    const netPnlEl = $('#bt-metric-net-pnl');
    netPnlEl.textContent = formatMoney(m.profitLoss);
    netPnlEl.classList.toggle('is-negative', m.profitLoss < 0);
    netPnlEl.classList.toggle('is-positive', m.profitLoss > 0);

    const ddEl = $('#bt-metric-max-drawdown');
    ddEl.textContent = formatMoney(m.maxDrawdown);
    ddEl.classList.toggle('is-negative', m.maxDrawdown > 0);

    $('#metric-stake').textContent = formatMoney(m.stake);
    $('#metric-payout').textContent = formatMoney(m.payout);
    $('#metric-runs').textContent = String(m.runs);
    $('#metric-lost').textContent = String(m.lost);
    $('#metric-won').textContent = String(m.won);

    const profitLoss = $('#metric-profit-loss');
    profitLoss.textContent = formatMoney(m.profitLoss);
    profitLoss.classList.toggle('is-negative', m.profitLoss < 0);
    profitLoss.classList.toggle('is-positive', m.profitLoss > 0);
  }

  function prependRow(container, row, emptySelector) {
    const empty = container.querySelector(emptySelector);
    if (empty) empty.remove();
    container.prepend(row);
    while (container.children.length > MAX_VISIBLE_ROWS) container.lastElementChild.remove();
  }

  function addTransaction({ timestamp, contract, stake, payout, resultLabel, won }) {
    const row = document.createElement('tr');
    const values = [timestamp, contract, formatMoney(stake), formatMoney(payout)];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const resultCell = document.createElement('td');
    const result = document.createElement('span');
    result.className = `result-pill ${won ? 'won' : 'lost'}`;
    result.textContent = resultLabel || (won ? 'Won' : 'Lost');
    resultCell.append(result);
    row.append(resultCell);
    prependRow(elements.transactionRows, row, '.empty-row');
    elements.transactionCount.textContent = String(state.metrics.cycles);
  }

  function addJournalEntry(title, detail, tone = 'default', epochSec = undefined) {
    const entry = document.createElement('li');
    entry.className = `journal-entry${tone === 'trade' ? ' is-trade' : tone === 'warning' ? ' is-warning' : ''}`;
    const time = document.createElement('time');
    time.className = 'journal-time';
    time.dateTime = (Number.isFinite(epochSec) ? new Date(epochSec * 1000) : new Date()).toISOString();
    time.textContent = timeStamp(epochSec);
    const dot = document.createElement('span');
    dot.className = 'journal-dot';
    dot.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.className = 'journal-copy';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const description = document.createElement('span');
    description.textContent = detail;
    copy.append(heading, description);
    entry.append(time, dot, copy);
    prependRow(elements.journalEntries, entry, '.journal-empty');
    state.journalCount += 1;
    elements.journalCount.textContent = String(state.journalCount);
  }

  function readBacktestConfig() {
    const market = elements.market.value || 'stpRNG';
    const strategy = elements.strategy.value || 'dual_rise_fall';
    const duration = Math.max(1, Math.min(20, Math.round(Number(elements.duration.value) || 2)));
    const stake = Math.max(0.35, Number(elements.stake.value) || 2);
    const payoutMult = Math.max(1.01, Number(elements.payoutMult.value) || 1.95);
    const batch = Math.max(1, Math.min(10, Math.round(Number(elements.batch.value) || 1)));
    const tickCount = Math.max(100, Math.min(5000, Math.round(Number(elements.ticks.value) || 1000)));
    const trigger = elements.trigger.value || 'immediate';
    const stakeEngine = elements.stakeEngine.value || 'fixed';
    const barrierHigh = (elements.barrierHigh.value || '+0.20').trim();
    const barrierLow = (elements.barrierLow.value || '-0.20').trim();
    return { market, strategy, duration, stake, payoutMult, batch, tickCount, trigger, stakeEngine, barrierHigh, barrierLow };
  }

  function resolveBarrier(entryPrice, rawBarrier, fallbackOffset) {
    const text = String(rawBarrier || '').trim();
    const num = Number(text);
    if (!text || !Number.isFinite(num)) return entryPrice + fallbackOffset;
    return /^[+-]/.test(text) ? entryPrice + num : num;
  }

  function lastDigitOf(price, decimals) {
    const fixed = Number(price).toFixed(decimals);
    return Number(fixed.charAt(fixed.length - 1)) || 0;
  }

  function checkEntryTrigger(prices, index, trigger, market) {
    if (trigger === 'immediate') return true;
    const engine = window.OrbitStrategyEngine;
    if (engine && typeof engine.evaluateTrigger === 'function') {
      try {
        return Boolean(engine.evaluateTrigger(trigger, prices.slice(Math.max(0, index - 25), index + 1), { param: 3 }));
      } catch {
        // Fallback to local trigger logic below
      }
    }
    if (trigger === 'tick_streak') {
      if (index < 3) return false;
      const d1 = prices[index] - prices[index - 1];
      const d2 = prices[index - 1] - prices[index - 2];
      const d3 = prices[index - 2] - prices[index - 3];
      return (d1 > 0 && d2 > 0 && d3 > 0) || (d1 < 0 && d2 < 0 && d3 < 0);
    }
    if (trigger === 'volatility_squeeze') {
      if (index < 20) return false;
      let longRange = 0;
      for (let i = index - 19; i <= index; i += 1) {
        longRange += Math.abs(prices[i] - prices[i - 1]);
      }
      const avgStep = longRange / 20;
      const recentSlice = prices.slice(index - 4, index + 1);
      const recentSpan = Math.max(...recentSlice) - Math.min(...recentSlice);
      if (market === 'stpRNG') return recentSpan <= 0.201;
      return avgStep > 0 && recentSpan <= avgStep * 3.0;
    }
    if (trigger === 'digit_streak') {
      if (index < 3) return false;
      const decimals = market === 'stpRNG' ? 1 : 2;
      const p0 = lastDigitOf(prices[index], decimals) % 2;
      const p1 = lastDigitOf(prices[index - 1], decimals) % 2;
      const p2 = lastDigitOf(prices[index - 2], decimals) % 2;
      return p0 === p1 && p1 === p2;
    }
    return true;
  }

  function nextStakeForEngine(baseStake, engineName, carry) {
    if (engineName === 'paroli') {
      const step = Math.min(2, carry.streakWins);
      return roundMoney(baseStake * (2 ** step));
    }
    if (engineName === 'smart_recovery') {
      const step = Math.min(3, carry.streakLosses);
      return roundMoney(baseStake * (1.5 ** step));
    }
    return roundMoney(baseStake);
  }

  function evaluateCycleAt(prices, times, index, config, carry) {
    const entryPrice = prices[index];
    const exitPrice = prices[index + config.duration];
    const legStake = nextStakeForEngine(config.stake, config.stakeEngine, carry);
    const isDual = config.strategy.startsWith('dual_');
    const decimals = config.market === 'stpRNG' ? 1 : 2;

    let legAWon = false;
    let legBWon = false;

    if (config.strategy === 'dual_rise_fall') {
      legAWon = exitPrice > entryPrice;
      legBWon = exitPrice < entryPrice;
    } else if (config.strategy === 'dual_higher_lower') {
      const highB = resolveBarrier(entryPrice, config.barrierHigh, 0.2);
      const lowB = resolveBarrier(entryPrice, config.barrierLow, -0.2);
      legAWon = exitPrice > highB;
      legBWon = exitPrice < lowB;
    } else if (config.strategy === 'dual_even_odd') {
      const digit = lastDigitOf(exitPrice, decimals);
      legAWon = digit % 2 === 0;
      legBWon = digit % 2 !== 0;
    } else if (config.strategy === 'single_rise') {
      legAWon = exitPrice > entryPrice;
    } else if (config.strategy === 'single_fall') {
      legAWon = exitPrice < entryPrice;
    }

    const legsWonPerPair = (legAWon ? 1 : 0) + (isDual && legBWon ? 1 : 0);
    const contractsPerCycle = (isDual ? 2 : 1) * config.batch;
    const contractsWon = legsWonPerPair * config.batch;
    const contractsLost = contractsPerCycle - contractsWon;

    const cycleStake = roundMoney(legStake * contractsPerCycle);
    const cyclePayout = roundMoney(contractsWon * legStake * config.payoutMult);
    const cyclePnl = roundMoney(cyclePayout - cycleStake);

    if (cyclePnl > 0) {
      carry.streakWins += 1;
      carry.streakLosses = 0;
    } else if (cyclePnl < 0) {
      carry.streakLosses += 1;
      carry.streakWins = 0;
    }
    carry.lastPnl = cyclePnl;

    let resultLabel = 'Lost';
    if (isDual) {
      if (legsWonPerPair === 2) resultLabel = 'Both Won';
      else if (legsWonPerPair === 1) resultLabel = cyclePnl >= 0 ? '1-Leg Win' : '1-Leg (<200%)';
      else resultLabel = 'Tie / Dead-Zone';
    } else {
      resultLabel = legAWon ? 'Won' : 'Lost';
    }

    return {
      epoch: times[index + config.duration],
      entryPrice,
      exitPrice,
      isDual,
      legsWonPerPair,
      contractsPerCycle,
      contractsWon,
      contractsLost,
      cycleStake,
      cyclePayout,
      cyclePnl,
      resultLabel
    };
  }

  function applyCycleOutcome(outcome, config, recordRow = true) {
    const m = state.metrics;
    m.cycles += 1;
    m.runs += 1;
    m.contracts += outcome.contractsPerCycle;
    m.won += outcome.contractsWon;
    m.lost += outcome.contractsLost;

    if (outcome.isDual) {
      if (outcome.legsWonPerPair === 2) m.bothWins += 1;
      else if (outcome.legsWonPerPair === 1) m.singleWins += 1;
      else m.deadzoneLosses += 1;
    } else if (outcome.contractsWon > 0) {
      m.singleWins += 1;
    } else {
      m.deadzoneLosses += 1;
    }

    m.stake = roundMoney(m.stake + outcome.cycleStake);
    m.payout = roundMoney(m.payout + outcome.cyclePayout);
    m.profitLoss = roundMoney(m.profitLoss + outcome.cyclePnl);

    if (m.profitLoss > m.peakPnl) m.peakPnl = m.profitLoss;
    const drawdown = roundMoney(m.peakPnl - m.profitLoss);
    if (drawdown > m.maxDrawdown) m.maxDrawdown = drawdown;

    if (recordRow) {
      const label = `${STRATEGY_LABELS[config.strategy] || config.strategy}${config.batch > 1 ? ` ×${config.batch}` : ''}`;
      addTransaction({
        timestamp: timeStamp(outcome.epoch),
        contract: label,
        stake: outcome.cycleStake,
        payout: outcome.cyclePayout,
        resultLabel: outcome.resultLabel,
        won: outcome.cyclePnl > 0
      });
    }
  }

  function clearResultsForNewRun() {
    state.journalCount = 0;
    state.metrics = createEmptyMetrics();
    state.simCarry = { streakWins: 0, streakLosses: 0, lastPnl: 0 };
    elements.transactionRows.replaceChildren();
    const transactionEmpty = document.createElement('tr');
    transactionEmpty.className = 'empty-row';
    const transactionEmptyCell = document.createElement('td');
    transactionEmptyCell.colSpan = 5;
    transactionEmptyCell.textContent = 'No transactions yet. Run a live historical backtest or offline demo to begin.';
    transactionEmpty.append(transactionEmptyCell);
    elements.transactionRows.append(transactionEmpty);
    elements.journalEntries.replaceChildren();
    const journalEmpty = document.createElement('li');
    journalEmpty.className = 'journal-empty';
    journalEmpty.textContent = 'Execution events will appear here when you run a backtest or offline demo.';
    elements.journalEntries.append(journalEmpty);
    elements.transactionCount.textContent = '0';
    elements.journalCount.textContent = '0';
    renderMetrics();
  }

  function fetchDerivTickHistory(symbol, count) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new WebSocket(DERIV_PUBLIC_WS);
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try { socket.close(); } catch { /* ignore */ }
        reject(new Error('Deriv public tick history request timed out.'));
      }, 15000);

      socket.onopen = () => {
        try {
          socket.send(JSON.stringify({
            ticks_history: symbol,
            count,
            end: 'latest',
            style: 'ticks',
            req_id: 1
          }));
        } catch (err) {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          try { socket.close(); } catch { /* ignore */ }
          reject(err);
        }
      };

      socket.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        try { socket.close(); } catch { /* ignore */ }
        if (data.error) {
          reject(new Error(data.error.message || 'Deriv tick history request failed.'));
          return;
        }
        const prices = data.history && Array.isArray(data.history.prices) ? data.history.prices.map(Number) : [];
        const times = data.history && Array.isArray(data.history.times) ? data.history.times.map(Number) : [];
        if (prices.length < 10) {
          reject(new Error('Deriv returned insufficient tick history for this market.'));
          return;
        }
        resolve({ prices, times });
      };

      socket.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error('Could not reach wss://api.derivws.com. Use Run Offline Demo when offline.'));
      };

      socket.onclose = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error('Deriv public WebSocket closed before tick history arrived.'));
      };
    });
  }

  async function runLiveBacktest() {
    if (state.running || state.busyLive) return;
    const config = readBacktestConfig();
    clearResultsForNewRun();
    setLiveBusy(true, `Fetching ${config.tickCount} ${config.market} ticks from Deriv…`);
    addJournalEntry(
      'Live backtest started',
      `Fetching ${config.tickCount} historical ticks for ${config.market} (${STRATEGY_LABELS[config.strategy]}, ${config.duration}t, ${config.payoutMult}x, batch ×${config.batch}).`,
      'trade'
    );

    try {
      const { prices, times } = await fetchDerivTickHistory(config.market, config.tickCount);
      const engine = window.OrbitStrategy;
      if (engine && typeof engine.runTickBacktest === 'function') {
        const ticks = prices.map((quote, idx) => ({
          quote,
          epoch: times[idx] || Math.floor(Date.now() / 1000) + idx
        }));
        const highNum = Number(String(config.barrierHigh).replace(/^\+/, ''));
        const lowNum = Number(String(config.barrierLow).replace(/^\+/, ''));
        const result = engine.runTickBacktest({
          ticks,
          mode: config.strategy,
          durationTicks: config.duration,
          stakeA: config.stake,
          stakeB: config.stake,
          payoutMultiplierA: config.payoutMult,
          payoutMultiplierB: config.payoutMult,
          higherBarrier: Number.isFinite(highNum) ? highNum : 0.2,
          lowerBarrier: Number.isFinite(lowNum) ? lowNum : -0.2,
          batchCount: config.batch,
          triggerType: config.trigger,
          stakeStrategy: config.stakeEngine,
          pipSize: config.market === 'stpRNG' ? 0.1 : 0.01,
          currency: 'USD'
        });

        const m = state.metrics;
        m.cycles = result.totalCycles;
        m.runs = result.totalCycles;
        m.contracts = result.totalContracts;
        m.singleWins = result.singleWins;
        m.bothWins = result.bothWins;
        m.deadzoneLosses = (result.bothLosses || 0) + (result.ties || 0);
        m.profitLoss = result.netPnl;
        m.peakPnl = result.peakPnl;
        m.maxDrawdown = result.maxDrawdown;

        const isDual = config.strategy.startsWith('dual_');
        let totalStake = 0;
        let totalPayout = 0;
        let totalWon = 0;
        let totalLost = 0;
        for (const tr of result.trades) {
          totalStake = roundMoney(totalStake + tr.stake);
          totalPayout = roundMoney(totalPayout + tr.payout);
          const legsWon = (tr.legAWon ? 1 : 0) + (isDual && tr.legBWon ? 1 : 0);
          const cCount = (isDual ? 2 : 1) * tr.batchCount;
          const cWon = legsWon * tr.batchCount;
          totalWon += cWon;
          totalLost += cCount - cWon;
        }
        // If >200 trades ran, scale aggregate totals from result or trade history cleanly
        if (result.totalCycles > result.trades.length && result.trades.length > 0) {
          const avgStakePerCycle = totalStake / result.trades.length;
          m.stake = roundMoney(avgStakePerCycle * result.totalCycles);
          m.payout = roundMoney(m.stake + result.netPnl);
          m.won = Math.round((totalWon / result.trades.length) * result.totalCycles);
          m.lost = Math.max(0, result.totalContracts - m.won);
        } else {
          m.stake = totalStake;
          m.payout = totalPayout;
          m.won = totalWon;
          m.lost = totalLost;
        }

        const recentTrades = result.trades.slice(-MAX_VISIBLE_ROWS);
        const label = `${STRATEGY_LABELS[config.strategy] || config.strategy}${config.batch > 1 ? ` ×${config.batch}` : ''}`;
        for (const tr of recentTrades) {
          let resultLabel = 'Lost';
          if (isDual) {
            if (tr.legAWon && tr.legBWon) resultLabel = 'Both Won';
            else if (tr.legAWon || tr.legBWon) resultLabel = tr.netPnl >= 0 ? '1-Leg Win' : '1-Leg (<200%)';
            else resultLabel = 'Tie / Dead-Zone';
          } else {
            resultLabel = tr.legAWon ? 'Won' : 'Lost';
          }
          addTransaction({
            timestamp: timeStamp(tr.exitEpoch),
            contract: label,
            stake: tr.stake,
            payout: tr.payout,
            resultLabel,
            won: tr.netPnl > 0
          });
        }
        elements.transactionCount.textContent = String(m.cycles);
        renderMetrics();

        const summary = `${m.cycles} cycles (${m.contracts} contracts) on ${prices.length} real ${config.market} ticks · Win rate ${result.winRatePct.toFixed(1)}% · Net P&L ${formatMoney(m.profitLoss)} · Max DD ${formatMoney(m.maxDrawdown)}.`;
        elements.summaryBanner.textContent = summary;
        addJournalEntry('Live backtest completed', summary, m.profitLoss >= 0 ? 'trade' : 'warning');
        setLiveBusy(false, `Backtest complete · ${m.cycles} cycles on ${prices.length} ticks`);
        return;
      }

      const carry = { streakWins: 0, streakLosses: 0, lastPnl: 0 };
      const outcomes = [];
      let index = 0;

      while (index + config.duration < prices.length) {
        if (checkEntryTrigger(prices, index, config.trigger, config.market)) {
          const outcome = evaluateCycleAt(prices, times, index, config, carry);
          outcomes.push(outcome);
          index += config.duration;
        } else {
          index += 1;
        }
      }

      const startRowIdx = Math.max(0, outcomes.length - MAX_VISIBLE_ROWS);
      outcomes.forEach((outcome, idx) => {
        applyCycleOutcome(outcome, config, idx >= startRowIdx);
      });
      renderMetrics();

      const m = state.metrics;
      const winRate = m.cycles > 0 ? (((m.singleWins + m.bothWins) / m.cycles) * 100).toFixed(1) : '0.0';
      const summary = `${m.cycles} cycles (${m.contracts} contracts) on ${prices.length} real ${config.market} ticks · Win rate ${winRate}% · Net P&L ${formatMoney(m.profitLoss)} · Max DD ${formatMoney(m.maxDrawdown)}.`;
      elements.summaryBanner.textContent = summary;
      addJournalEntry('Live backtest completed', summary, m.profitLoss >= 0 ? 'trade' : 'warning');
      setLiveBusy(false, `Backtest complete · ${m.cycles} cycles on ${prices.length} ticks`);
    } catch (error) {
      const msg = error.message || 'Live historical backtest failed.';
      elements.summaryBanner.textContent = `Live Deriv fetch failed: ${msg}`;
      addJournalEntry('Live backtest failed', msg, 'warning');
      setLiveBusy(false, 'Live fetch failed — try Offline Demo');
    }
  }

  function generateNextSyntheticPrice(prevPrice, market) {
    if (market === 'stpRNG') {
      const step = Math.random() < 0.5 ? 0.1 : -0.1;
      return Number((prevPrice + step).toFixed(1));
    }
    const vol = market === 'R_100' ? 0.8 : market === 'R_75' ? 0.6 : market === 'R_50' ? 0.4 : market === 'R_25' ? 0.25 : 0.12;
    const delta = (Math.random() - 0.5) * 2 * vol;
    return Number((prevPrice + delta).toFixed(2));
  }

  function seedSyntheticSeries(market, length = 30) {
    const start = market === 'stpRNG' ? 8420.0 : 1200.0;
    const arr = [start];
    for (let i = 1; i < length; i += 1) {
      arr.push(generateNextSyntheticPrice(arr[i - 1], market));
    }
    return arr;
  }

  function stepOfflineDemo() {
    if (!state.running) return;
    const config = readBacktestConfig();
    if (state.simPrices.length < 30) {
      state.simPrices = seedSyntheticSeries(config.market, 35);
    }

    // Advance by duration ticks so each interval produces a full simulated cycle
    let triggered = false;
    for (let guard = 0; guard < 12; guard += 1) {
      const entryIdx = state.simPrices.length - 1;
      for (let t = 0; t < config.duration; t += 1) {
        state.simPrices.push(generateNextSyntheticPrice(state.simPrices[state.simPrices.length - 1], config.market));
      }
      if (state.simPrices.length > 200) state.simPrices.splice(0, state.simPrices.length - 200);
      const safeEntryIdx = Math.max(0, state.simPrices.length - 1 - config.duration);
      if (checkEntryTrigger(state.simPrices, safeEntryIdx, config.trigger, config.market) || guard === 11) {
        const fakeTimes = state.simPrices.map((_, idx) => Math.floor(Date.now() / 1000) - (state.simPrices.length - idx));
        const outcome = evaluateCycleAt(state.simPrices, fakeTimes, safeEntryIdx, config, state.simCarry);
        applyCycleOutcome(outcome, config, true);
        renderMetrics();
        addJournalEntry(
          `Demo cycle #${state.metrics.cycles} (${outcome.resultLabel})`,
          `${STRATEGY_LABELS[config.strategy]} · ${config.market} · stake ${formatMoney(outcome.cycleStake)} · payout ${formatMoney(outcome.cyclePayout)} · P/L ${formatMoney(outcome.cyclePnl)}.`,
          outcome.cyclePnl >= 0 ? 'trade' : 'warning'
        );
        triggered = true;
        break;
      }
    }
    if (!triggered) renderMetrics();
  }

  function startSimulation() {
    if (state.running || state.busyLive) return;
    const config = readBacktestConfig();
    state.simPrices = seedSyntheticSeries(config.market, 35);
    setRunning(true, `Offline demo running · ${config.market}`);
    addJournalEntry('Offline demo started', `Simulating ${STRATEGY_LABELS[config.strategy]} on ${config.market} (${config.duration}t, batch ×${config.batch}).`, 'trade');
    stepOfflineDemo();
    state.timer = window.setInterval(stepOfflineDemo, 1400);
  }

  function stopSimulation(logEvent = true) {
    if (!state.running) return;
    window.clearInterval(state.timer);
    state.timer = null;
    setRunning(false, 'Offline demo stopped');
    if (logEvent) addJournalEntry('Offline demo stopped', 'No further simulated contracts will be opened.');
  }

  function resetSimulation() {
    stopSimulation(false);
    clearResultsForNewRun();
    elements.summaryBanner.textContent = 'Choose a market and strategy above, then click Run Live Historical Backtest to replay real Deriv ticks (zero login required) or Run Offline Demo.';
    elements.statusText.textContent = 'Ready for backtest or demo';
  }

  function selectTab(selectedIndex, moveFocus = false) {
    tabs.forEach((tab, index) => {
      const active = index === selectedIndex;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
    if (moveFocus) tabs[selectedIndex].focus();
  }

  elements.market.addEventListener('change', () => syncStrategyUi(true));
  elements.strategy.addEventListener('change', () => syncStrategyUi(true));
  elements.duration.addEventListener('change', () => syncStrategyUi(true));
  elements.payoutMult.addEventListener('input', () => {
    state.payoutUserEdited = true;
  });

  elements.runLiveButton.addEventListener('click', runLiveBacktest);
  elements.runToggle.addEventListener('click', () => {
    if (state.running) stopSimulation();
    else startSimulation();
  });
  elements.resetButton.addEventListener('click', resetSimulation);

  elements.collapseToggle.addEventListener('click', () => {
    const expanded = elements.collapseToggle.getAttribute('aria-expanded') === 'true';
    elements.drawer.classList.toggle('is-collapsed', expanded);
    elements.collapseToggle.setAttribute('aria-expanded', String(!expanded));
    elements.collapseToggle.setAttribute('aria-label', expanded ? 'Expand drawer' : 'Collapse drawer');
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      selectTab((index + offset + tabs.length) % tabs.length, true);
    });
  });

  elements.infoButton.addEventListener('click', () => {
    const open = elements.infoButton.getAttribute('aria-expanded') === 'true';
    elements.infoButton.setAttribute('aria-expanded', String(!open));
    elements.tooltip.hidden = open;
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.metrics-info')) return;
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || elements.tooltip.hidden) return;
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
    elements.infoButton.focus();
  });

  window.addEventListener('pagehide', () => {
    if (state.timer !== null) window.clearInterval(state.timer);
  });

  syncStrategyUi(true);
  renderMetrics();
})();
