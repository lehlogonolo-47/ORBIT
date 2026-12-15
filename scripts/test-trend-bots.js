'use strict';

const OrbitStrategy = require('../strategy-engine.js');

const {
  roundCurrency,
  computeLagAutocorrelation,
  runTickBacktest
} = OrbitStrategy;

const WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
const PROPOSAL_PACE_MS = 450;
const TARGET_TICKS = 5000;
const FIXED_STAKE = 2.0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class DerivPublicClient {
  constructor(url = WS_URL) {
    this.url = url;
    this.ws = null;
    this.reqId = 1;
    this.pending = new Map();
    this.lastProposalAt = 0;
  }

  async connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      const timer = setTimeout(() => {
        reject(new Error('WebSocket connection timeout'));
      }, 15000);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        this.ws = ws;
        resolve();
      });

      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`WebSocket error: ${err && err.message ? err.message : 'unknown'}`));
      });

      ws.addEventListener('message', (event) => {
        let data;
        try {
          data = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
        } catch (_) {
          return;
        }
        const id = data.req_id;
        if (id && this.pending.has(id)) {
          const entry = this.pending.get(id);
          this.pending.delete(id);
          clearTimeout(entry.timer);
          if (data.error) {
            const err = new Error(`${data.error.code || 'APIError'}: ${data.error.message || 'Unknown error'}`);
            err.code = data.error.code;
            entry.reject(err);
          } else {
            entry.resolve(data);
          }
        }
      });

      ws.addEventListener('close', () => {
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error('WebSocket closed before response'));
          this.pending.delete(id);
        }
      });
    });
  }

  async request(payload, timeoutMs = 15000) {
    await this.connect();
    const id = this.reqId++;
    const body = Object.assign({}, payload, { req_id: id });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Request ${id} timed out (${Object.keys(payload)[0]})`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify(body));
    });
  }

  async requestProposal(params, retries = 5) {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const now = Date.now();
      const elapsed = now - this.lastProposalAt;
      if (elapsed < PROPOSAL_PACE_MS) {
        await sleep(PROPOSAL_PACE_MS - elapsed);
      }
      this.lastProposalAt = Date.now();
      try {
        const res = await this.request(Object.assign({ proposal: 1 }, params));
        return res.proposal;
      } catch (err) {
        if ((err.code === 'RateLimit' || /rate/i.test(err.message)) && attempt < retries) {
          const backoff = 800 * (attempt + 1);
          await sleep(backoff);
          continue;
        }
        throw err;
      }
    }
    throw new Error('Exhausted proposal retries');
  }

  async fetchTicksHistory(symbol, targetCount = TARGET_TICKS) {
    const allTicks = [];
    let end = 'latest';
    let pipSize = null;

    while (allTicks.length < targetCount) {
      const needed = Math.min(2000, targetCount - allTicks.length);
      const res = await this.request({
        ticks_history: symbol,
        adjust_start_time: 1,
        count: needed,
        end: end === 'latest' ? 'latest' : String(end),
        style: 'ticks'
      });

      if (res.pip_size != null && pipSize === null) {
        const rawPip = Number(res.pip_size);
        pipSize = rawPip >= 1 ? Math.pow(10, -rawPip) : rawPip;
      }
      const history = res.history || {};
      const times = Array.isArray(history.times) ? history.times : [];
      const prices = Array.isArray(history.prices) ? history.prices : [];

      if (times.length === 0) break;

      const chunk = [];
      for (let i = 0; i < times.length; i += 1) {
        chunk.push({ epoch: Number(times[i]), quote: Number(prices[i]) });
      }

      allTicks.unshift(...chunk);

      const oldestEpoch = chunk[0].epoch;
      if (end !== 'latest' && oldestEpoch >= Number(end)) break;
      end = oldestEpoch - 1;
      await sleep(200);
    }

    const seen = new Set();
    const deduped = [];
    for (const t of allTicks) {
      if (!seen.has(t.epoch)) {
        seen.add(t.epoch);
        deduped.push(t);
      }
    }
    deduped.sort((a, b) => a.epoch - b.epoch);
    const trimmed = deduped.slice(-targetCount);

    return {
      symbol,
      pipSize: pipSize != null ? pipSize : inferPipSize(trimmed),
      ticks: trimmed
    };
  }

  close() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
  }
}

function inferPipSize(ticks) {
  let maxDecimals = 1;
  for (let i = 0; i < Math.min(50, ticks.length); i += 1) {
    const s = String(ticks[i].quote);
    const dot = s.indexOf('.');
    if (dot !== -1) {
      maxDecimals = Math.max(maxDecimals, s.length - dot - 1);
    }
  }
  return Math.pow(10, -maxDecimals);
}

function computeTickDirectionStats(ticks) {
  let up = 0;
  let down = 0;
  let flat = 0;
  for (let i = 1; i < ticks.length; i += 1) {
    const delta = ticks[i].quote - ticks[i - 1].quote;
    if (delta > 0) up += 1;
    else if (delta < 0) down += 1;
    else flat += 1;
  }
  const total = up + down + flat;
  return {
    total,
    up,
    down,
    flat,
    upPct: total > 0 ? (up / total) * 100 : 0,
    downPct: total > 0 ? (down / total) * 100 : 0,
    flatPct: total > 0 ? (flat / total) * 100 : 0
  };
}

function computeProfitFactorFromEquityCurve(equityCurve) {
  if (!Array.isArray(equityCurve) || equityCurve.length < 2) {
    return { grossProfit: 0, grossLoss: 0, profitFactor: 0 };
  }
  let grossProfit = 0;
  let grossLoss = 0;
  for (let i = 1; i < equityCurve.length; i += 1) {
    const delta = roundCurrency(equityCurve[i] - equityCurve[i - 1], 'USD');
    if (delta > 0) grossProfit += delta;
    else if (delta < 0) grossLoss += Math.abs(delta);
  }
  const profitFactor = grossLoss > 0
    ? grossProfit / grossLoss
    : (grossProfit > 0 ? Infinity : 0);
  return { grossProfit, grossLoss, profitFactor };
}

function fmtSignedMoney(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'N/A';
  if (num < 0) return `-$${Math.abs(num).toFixed(2)}`;
  if (num > 0) return `+$${num.toFixed(2)}`;
  return '$0.00';
}

function fmtMoneyAbs(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'N/A';
  return `$${num.toFixed(2)}`;
}

function fmtPf(pf) {
  if (pf === Infinity) return 'Inf';
  if (!Number.isFinite(pf)) return 'N/A';
  return pf.toFixed(3);
}

function formatTable(rows) {
  const headers = [
    'Strategy Name',
    'Market',
    'Contract',
    'Duration',
    'Payout Ratio',
    'Trades',
    'Win Rate %',
    'Net P&L ($)',
    'Profit Factor',
    'Max DD ($)',
    'Avg P&L/Trade ($)'
  ];

  const rightAlign = new Set([3, 4, 5, 6, 7, 8, 9, 10]);

  const strRows = rows.map((r) => [
    r.strategyName,
    r.market,
    r.contract,
    r.duration,
    r.payoutRatioLabel,
    String(r.trades),
    `${r.winRatePct.toFixed(2)}%`,
    fmtSignedMoney(r.netPnl),
    fmtPf(r.profitFactor),
    fmtMoneyAbs(r.maxDrawdown),
    fmtSignedMoney(r.avgPnlPerTrade)
  ]);

  const widths = headers.map((h, idx) => {
    let w = h.length;
    for (const row of strRows) {
      if (row[idx].length > w) w = row[idx].length;
    }
    return w;
  });

  const formatLine = (cells) => cells.map((cell, idx) => (
    rightAlign.has(idx) ? cell.padStart(widths[idx]) : cell.padEnd(widths[idx])
  )).join(' | ');

  const sep = widths.map((w) => '-'.repeat(w)).join('-+-');

  const lines = [
    formatLine(headers),
    sep,
    ...strRows.map(formatLine)
  ];
  return lines.join('\n');
}

async function main() {
  const client = new DerivPublicClient();
  console.log('=== ORBIT Live Directional Trend vs Dual-Leg Empirical Backtest ===');
  console.log(`WebSocket: ${WS_URL}`);
  console.log(`Target History: ${TARGET_TICKS} ticks/symbol | Fixed Stake: $${FIXED_STAKE.toFixed(2)} | Proposal Pace: ${PROPOSAL_PACE_MS}ms\n`);

  try {
    const symbols = ['stpRNG', '1HZ100V', 'R_100'];
    const tickBundles = {};

    console.log('--- 1. FETCHING 5,000 LIVE HISTORICAL TICKS PER MARKET ---');
    for (const sym of symbols) {
      const bundle = await client.fetchTicksHistory(sym, TARGET_TICKS);
      tickBundles[sym] = bundle;
      const first = bundle.ticks[0];
      const last = bundle.ticks[bundle.ticks.length - 1];
      console.log(
        `  ${sym.padEnd(7)}: ${bundle.ticks.length} ticks | pipSize=${bundle.pipSize} | ` +
        `${new Date(first.epoch * 1000).toISOString()} -> ${new Date(last.epoch * 1000).toISOString()}`
      );
    }

    console.log('\n--- 2. FETCHING REAL LIVE DERIV PROPOSAL PAYOUTS ($2.00 STAKE) ---');
    const proposalRequests = [
      { key: 'stpRNG_RF_5t', symbol: 'stpRNG', label: 'Rise/Fall 5t', duration: 5, callType: 'CALL', putType: 'PUT', callBarrier: null, putBarrier: null },
      { key: 'stpRNG_RF_6t', symbol: 'stpRNG', label: 'Rise/Fall 6t', duration: 6, callType: 'CALL', putType: 'PUT', callBarrier: null, putBarrier: null },
      { key: 'stpRNG_RF_10t', symbol: 'stpRNG', label: 'Rise/Fall 10t', duration: 10, callType: 'CALL', putType: 'PUT', callBarrier: null, putBarrier: null },
      { key: '1HZ100V_RF_5t', symbol: '1HZ100V', label: 'Rise/Fall 5t', duration: 5, callType: 'CALL', putType: 'PUT', callBarrier: null, putBarrier: null },
      { key: '1HZ100V_HL_10t', symbol: '1HZ100V', label: 'Higher/Lower 10t (+0.30/-0.30)', duration: 10, callType: 'HIGHER', putType: 'LOWER', callBarrier: '+0.30', putBarrier: '-0.30' },
      { key: 'R_100_RF_5t', symbol: 'R_100', label: 'Rise/Fall 5t', duration: 5, callType: 'CALL', putType: 'PUT', callBarrier: null, putBarrier: null },
      { key: 'R_100_HL_5t', symbol: 'R_100', label: 'Higher/Lower 5t (+0.30/-0.30)', duration: 5, callType: 'HIGHER', putType: 'LOWER', callBarrier: '+0.30', putBarrier: '-0.30' },
      { key: 'R_100_HL_10t', symbol: 'R_100', label: 'Higher/Lower 10t (+0.30/-0.30)', duration: 10, callType: 'HIGHER', putType: 'LOWER', callBarrier: '+0.30', putBarrier: '-0.30' }
    ];

    const quotes = {};
    for (const req of proposalRequests) {
      const propCall = await client.requestProposal({
        underlying_symbol: req.symbol,
        contract_type: req.callType,
        amount: FIXED_STAKE,
        basis: 'stake',
        currency: 'USD',
        duration: req.duration,
        duration_unit: 't',
        ...(req.callBarrier != null ? { barrier: req.callBarrier } : {})
      });

      const propPut = await client.requestProposal({
        underlying_symbol: req.symbol,
        contract_type: req.putType,
        amount: FIXED_STAKE,
        basis: 'stake',
        currency: 'USD',
        duration: req.duration,
        duration_unit: 't',
        ...(req.putBarrier != null ? { barrier: req.putBarrier } : {})
      });

      const stakeCall = Number(propCall.ask_price || FIXED_STAKE);
      const payoutCall = Number(propCall.payout || 0);
      const ratioCall = stakeCall > 0 ? payoutCall / stakeCall : 0;

      const stakePut = Number(propPut.ask_price || FIXED_STAKE);
      const payoutPut = Number(propPut.payout || 0);
      const ratioPut = stakePut > 0 ? payoutPut / stakePut : 0;

      const avgRatio = (ratioCall + ratioPut) / 2;

      quotes[req.key] = {
        stakeCall,
        payoutCall,
        ratioCall,
        stakePut,
        payoutPut,
        ratioPut,
        avgRatio
      };

      const callTag = req.callBarrier != null ? `${req.callType}(${req.callBarrier})` : req.callType;
      const putTag = req.putBarrier != null ? `${req.putType}(${req.putBarrier})` : req.putType;
      console.log(
        `  ${req.symbol.padEnd(7)} | ${req.label.padEnd(30)} | ` +
        `${callTag}: $${stakeCall.toFixed(2)} -> $${payoutCall.toFixed(2)} (${ratioCall.toFixed(4)}x) | ` +
        `${putTag}: $${stakePut.toFixed(2)} -> $${payoutPut.toFixed(2)} (${ratioPut.toFixed(4)}x)`
      );
    }

    console.log('\n--- 3. STATISTICAL RANDOMNESS / PREDICTABILITY AUDIT ---');
    const lags = [1, 2, 3, 5];
    for (const sym of symbols) {
      const ticks = tickBundles[sym].ticks;
      const dirStats = computeTickDirectionStats(ticks);
      const lagResults = lags.map((lag) => computeLagAutocorrelation(ticks, lag));
      const n1 = lagResults[0].n;
      const band95 = n1 > 0 ? 1.96 / Math.sqrt(n1) : 0;
      const lagText = lagResults
        .map((res) => `lag-${res.lag}=${res.r >= 0 ? '+' : ''}${res.r.toFixed(4)}${Math.abs(res.r) > band95 ? '*' : ''}`)
        .join(' | ');
      console.log(
        `  ${sym.padEnd(7)} (N_deltas=${dirStats.total}, 95% CI=+/-${band95.toFixed(4)}): ` +
        `Up=${dirStats.upPct.toFixed(2)}% (${dirStats.up}) | Down=${dirStats.downPct.toFixed(2)}% (${dirStats.down}) | ` +
        `Flat=${dirStats.flatPct.toFixed(2)}% (${dirStats.flat})`
      );
      console.log(`           Autocorrelations: ${lagText} (* = outside 95% band)`);
    }

    console.log('\n--- 4. RUNNING FIXED-STAKE BACKTESTS (5,000 LIVE TICKS) ---');
    const rows = [];

    const directionalStrategies = [
      {
        name: 'ema_trend (5/15 EMA)',
        triggerType: 'ema_trend',
        extra: { emaFastPeriod: 5, emaSlowPeriod: 15, invertSignal: false }
      },
      {
        name: 'rsi_reversion (7t <=25/>=75)',
        triggerType: 'rsi_reversion',
        extra: { rsiPeriod: 7, rsiOversold: 25, rsiOverbought: 75, invertSignal: false }
      },
      {
        name: 'momentum_breakout (8t Donchian)',
        triggerType: 'momentum_breakout',
        extra: { momentumWindow: 8, invertSignal: false }
      },
      {
        name: 'tick_streak (3t Follow)',
        triggerType: 'tick_streak',
        extra: { triggerParams: { streakLength: 3 }, invertSignal: false }
      },
      {
        name: 'tick_streak (3t Fade/Invert)',
        triggerType: 'tick_streak',
        extra: { triggerParams: { streakLength: 3 }, invertSignal: true }
      }
    ];

    const rfTargets = [
      { symbol: '1HZ100V', duration: 5, quoteKey: '1HZ100V_RF_5t' },
      { symbol: 'R_100', duration: 5, quoteKey: 'R_100_RF_5t' },
      { symbol: 'stpRNG', duration: 5, quoteKey: 'stpRNG_RF_5t' },
      { symbol: 'stpRNG', duration: 6, quoteKey: 'stpRNG_RF_6t' },
      { symbol: 'stpRNG', duration: 10, quoteKey: 'stpRNG_RF_10t' }
    ];

    for (const target of rfTargets) {
      const q = quotes[target.quoteKey];
      const bundle = tickBundles[target.symbol];
      const payoutRatio = q.avgRatio;

      for (const strat of directionalStrategies) {
        const bt = runTickBacktest(Object.assign({
          ticks: bundle.ticks,
          mode: 'signal_rise_fall',
          durationTicks: target.duration,
          stakeA: FIXED_STAKE,
          payoutRatio,
          triggerType: strat.triggerType,
          stakeStrategy: 'fixed',
          pipSize: bundle.pipSize,
          currency: 'USD'
        }, strat.extra));

        const pfStats = computeProfitFactorFromEquityCurve(bt.equityCurve);
        const avgPnl = bt.totalCycles > 0 ? bt.netPnl / bt.totalCycles : 0;

        rows.push({
          strategyName: strat.name,
          market: target.symbol,
          contract: 'Rise/Fall',
          duration: `${target.duration}t`,
          payoutRatioLabel: `${payoutRatio.toFixed(4)}x`,
          trades: bt.totalCycles,
          winRatePct: bt.winRatePct,
          netPnl: bt.netPnl,
          profitFactor: pfStats.profitFactor,
          maxDrawdown: bt.maxDrawdown,
          avgPnlPerTrade: avgPnl
        });
      }
    }

    const hlStrategies = [
      {
        name: 'ema_trend (5/15 EMA)',
        triggerType: 'ema_trend',
        extra: { emaFastPeriod: 5, emaSlowPeriod: 15, invertSignal: false }
      },
      {
        name: 'rsi_reversion (7t <=25/>=75)',
        triggerType: 'rsi_reversion',
        extra: { rsiPeriod: 7, rsiOversold: 25, rsiOverbought: 75, invertSignal: false }
      },
      {
        name: 'momentum_breakout (8t Donchian)',
        triggerType: 'momentum_breakout',
        extra: { momentumWindow: 8, invertSignal: false }
      }
    ];

    const hlTargets = [
      { symbol: '1HZ100V', duration: 10, quoteKey: '1HZ100V_HL_10t' },
      { symbol: 'R_100', duration: 10, quoteKey: 'R_100_HL_10t' }
    ];

    for (const target of hlTargets) {
      const q = quotes[target.quoteKey];
      const bundle = tickBundles[target.symbol];
      const payoutRatio = q.avgRatio;

      for (const strat of hlStrategies) {
        const bt = runTickBacktest(Object.assign({
          ticks: bundle.ticks,
          mode: 'signal_higher_lower',
          durationTicks: target.duration,
          stakeA: FIXED_STAKE,
          payoutRatio,
          higherBarrier: 0.30,
          lowerBarrier: -0.30,
          triggerType: strat.triggerType,
          stakeStrategy: 'fixed',
          pipSize: bundle.pipSize,
          currency: 'USD'
        }, strat.extra));

        const pfStats = computeProfitFactorFromEquityCurve(bt.equityCurve);
        const avgPnl = bt.totalCycles > 0 ? bt.netPnl / bt.totalCycles : 0;

        rows.push({
          strategyName: strat.name,
          market: target.symbol,
          contract: 'H/L (+0.30/-0.30)',
          duration: `${target.duration}t`,
          payoutRatioLabel: `${payoutRatio.toFixed(4)}x`,
          trades: bt.totalCycles,
          winRatePct: bt.winRatePct,
          netPnl: bt.netPnl,
          profitFactor: pfStats.profitFactor,
          maxDrawdown: bt.maxDrawdown,
          avgPnlPerTrade: avgPnl
        });
      }
    }

    // Dual-Leg Hedge Baselines ($2/$2 fixed stake)
    const dualBaselines = [
      {
        strategyName: 'Dual-Leg Hedge (tick_streak=3)',
        market: 'stpRNG',
        contract: 'Dual Rise/Fall',
        duration: 10,
        mode: 'dual_rise_fall',
        quoteKey: 'stpRNG_RF_10t',
        triggerType: 'tick_streak',
        triggerParams: { streakLength: 3 }
      },
      {
        strategyName: 'Dual-Leg Strangle (immediate)',
        market: '1HZ100V',
        contract: 'Dual H/L (+0.30/-0.30)',
        duration: 10,
        mode: 'dual_higher_lower',
        quoteKey: '1HZ100V_HL_10t',
        higherBarrier: 0.30,
        lowerBarrier: -0.30,
        triggerType: 'immediate',
        triggerParams: {}
      },
      {
        strategyName: 'Dual-Leg Strangle (tick_streak=4)',
        market: 'R_100',
        contract: 'Dual H/L (+0.30/-0.30)',
        duration: 10,
        mode: 'dual_higher_lower',
        quoteKey: 'R_100_HL_10t',
        higherBarrier: 0.30,
        lowerBarrier: -0.30,
        triggerType: 'tick_streak',
        triggerParams: { streakLength: 4 }
      }
    ];

    for (const base of dualBaselines) {
      const q = quotes[base.quoteKey];
      const bundle = tickBundles[base.market];
      const bt = runTickBacktest({
        ticks: bundle.ticks,
        mode: base.mode,
        durationTicks: base.duration,
        stakeA: FIXED_STAKE,
        stakeB: FIXED_STAKE,
        payoutMultiplierA: q.ratioCall,
        payoutMultiplierB: q.ratioPut,
        higherBarrier: base.higherBarrier != null ? base.higherBarrier : 0.5,
        lowerBarrier: base.lowerBarrier != null ? base.lowerBarrier : -0.5,
        triggerType: base.triggerType,
        triggerParams: base.triggerParams,
        stakeStrategy: 'fixed',
        pipSize: bundle.pipSize,
        currency: 'USD'
      });

      const pfStats = computeProfitFactorFromEquityCurve(bt.equityCurve);
      const avgPnl = bt.totalCycles > 0 ? bt.netPnl / bt.totalCycles : 0;

      rows.push({
        strategyName: base.strategyName,
        market: base.market,
        contract: base.contract,
        duration: `${base.duration}t`,
        payoutRatioLabel: `${q.ratioCall.toFixed(3)}x/${q.ratioPut.toFixed(3)}x`,
        trades: bt.totalCycles,
        winRatePct: bt.winRatePct,
        netPnl: bt.netPnl,
        profitFactor: pfStats.profitFactor,
        maxDrawdown: bt.maxDrawdown,
        avgPnlPerTrade: avgPnl
      });
    }

    console.log('\n' + formatTable(rows));
    console.log(`\nCompleted ${rows.length} fixed-stake backtests across 3 markets.`);
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exitCode = 1;
});
