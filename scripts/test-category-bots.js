'use strict';

const OrbitStrategy = require('../strategy-engine.js');

const {
  roundCurrency,
  evaluateDualLegPayoff,
  computeBinomialTieProbability,
  computeStepIndexEfficiency,
  runMonteCarloSessions,
  rankScannedPairs,
  runTickBacktest
} = OrbitStrategy;

const WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
const PROPOSAL_PACE_MS = 320;
const TARGET_TICKS = 5000;
const MC_SESSIONS = 1000;
const MC_TP = 15;
const MC_SL = 20;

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
          const backoff = 700 * (attempt + 1);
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

      // Prepend older chunk before already-collected newer ticks
      allTicks.unshift(...chunk);

      const oldestEpoch = chunk[0].epoch;
      if (end !== 'latest' && oldestEpoch >= Number(end)) break;
      end = oldestEpoch - 1;
      await sleep(180);
    }

    // Deduplicate & sort ascending by epoch, keeping exact tail up to targetCount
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

  async fetchContractsFor(symbol) {
    const res = await this.request({ contracts_for: symbol });
    return (res.contracts_for && res.contracts_for.available) || [];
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

function computeRolling10TickQuantiles(ticks) {
  const ranges = [];
  for (let i = 9; i < ticks.length; i += 1) {
    let minQ = Infinity;
    let maxQ = -Infinity;
    for (let j = i - 9; j <= i; j += 1) {
      if (ticks[j].quote < minQ) minQ = ticks[j].quote;
      if (ticks[j].quote > maxQ) maxQ = ticks[j].quote;
    }
    ranges.push(maxQ - minQ);
  }
  ranges.sort((a, b) => a - b);
  return {
    p25: ranges[Math.floor(ranges.length * 0.25)] || 0,
    p50: ranges[Math.floor(ranges.length * 0.50)] || 0,
    p75: ranges[Math.floor(ranges.length * 0.75)] || 0
  };
}

function fmtMoney(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'N/A';
  return `${num < 0 ? '-' : (num > 0 ? '+' : '')}$${Math.abs(num).toFixed(2)}`;
}

function fmtPct(n, showPlus = false) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'N/A';
  return `${showPlus && num > 0 ? '+' : ''}${num.toFixed(2)}%`;
}

async function fetchPairProposals(client, spec) {
  const propA = await client.requestProposal({
    underlying_symbol: spec.symbol,
    contract_type: spec.legA.contractType,
    amount: spec.legA.stake,
    basis: 'stake',
    currency: 'USD',
    duration: spec.duration,
    duration_unit: 't',
    ...(spec.legA.barrier != null ? { barrier: String(spec.legA.barrier) } : {})
  });

  const propB = await client.requestProposal({
    underlying_symbol: spec.symbol,
    contract_type: spec.legB.contractType,
    amount: spec.legB.stake,
    basis: 'stake',
    currency: 'USD',
    duration: spec.duration,
    duration_unit: 't',
    ...(spec.legB.barrier != null ? { barrier: String(spec.legB.barrier) } : {})
  });

  return { propA, propB };
}

function evaluateCandidateBot(spec, propA, propB, tickBundle) {
  const stakeA = Number(propA.ask_price || spec.legA.stake);
  const stakeB = Number(propB.ask_price || spec.legB.stake);
  const payoutA = Number(propA.payout || 0);
  const payoutB = Number(propB.payout || 0);
  const totalStake = roundCurrency(stakeA + stakeB, 'USD');

  const payoff = evaluateDualLegPayoff({
    legA: {
      stake: stakeA,
      askPrice: stakeA,
      payout: payoutA,
      contractType: spec.legA.contractType,
      barrier: spec.legA.barrier
    },
    legB: {
      stake: stakeB,
      askPrice: stakeB,
      payout: payoutB,
      contractType: spec.legB.contractType,
      barrier: spec.legB.barrier
    },
    pairType: spec.pairType,
    allowOverlap: true,
    currency: 'USD'
  });

  const multA = stakeA > 0 ? payoutA / stakeA : 0;
  const multB = stakeB > 0 ? payoutB / stakeB : 0;

  const btOptions = {
    ticks: tickBundle.ticks,
    mode: spec.backtestMode,
    durationTicks: spec.duration,
    stakeA,
    stakeB,
    payoutMultiplierA: multA,
    payoutMultiplierB: multB,
    higherBarrier: spec.higherBarrier != null ? spec.higherBarrier : 0.5,
    lowerBarrier: spec.lowerBarrier != null ? spec.lowerBarrier : -0.5,
    digitA: spec.digitA != null ? spec.digitA : 5,
    digitB: spec.digitB != null ? spec.digitB : 4,
    asymmetricAlign: spec.asymmetricAlign || 'static',
    triggerType: spec.defaultTrigger || 'immediate',
    triggerParams: spec.defaultTriggerParams || {},
    stakeStrategy: 'fixed',
    pipSize: tickBundle.pipSize,
    currency: 'USD'
  };

  const btImmediate = runTickBacktest(Object.assign({}, btOptions, {
    triggerType: 'immediate',
    triggerParams: {}
  }));

  const btPrimary = (spec.defaultTrigger && spec.defaultTrigger !== 'immediate')
    ? runTickBacktest(btOptions)
    : btImmediate;

  // Compute theoretical + empirical win rates and efficiency %
  let theoretical = null;
  let mcParams = null;

  if (spec.pairType === 'rise_fall' || spec.pairType === 'rise_fall_equal') {
    theoretical = computeStepIndexEfficiency({
      durationTicks: spec.duration,
      payoutA,
      payoutB,
      totalStake,
      pairType: spec.pairType
    });

    if (spec.pairType === 'rise_fall_equal') {
      const tieProb = theoretical.tieProb;
      const singleNet = roundCurrency((payoutA + payoutB) / 2 - totalStake, 'USD');
      mcParams = {
        winProb: tieProb,
        winNet: payoff.bothWinNet,
        lossNet: singleNet
      };
    } else {
      mcParams = {
        winProb: theoretical.winProb,
        winNet: payoff.minSingleLegNet,
        lossNet: payoff.bothLoseNet
      };
    }
  } else if (spec.pairType === 'higher_lower') {
    const pBoth = btImmediate.totalCycles > 0 ? btImmediate.bothWins / btImmediate.totalCycles : 0;
    const pSingle = btImmediate.totalCycles > 0 ? btImmediate.singleWins / btImmediate.totalCycles : 0;
    const avgSinglePayout = (payoutA + payoutB) / 2;
    const empAvgPayout = btImmediate.totalCycles > 0
      ? (btImmediate.netPnl + btImmediate.totalCycles * totalStake) / btImmediate.totalCycles
      : 0;
    const empEffPct = totalStake > 0 ? (empAvgPayout / totalStake) * 100 : 0;

    if (payoff.bothWinPossible) {
      const singleLossNet = roundCurrency(avgSinglePayout - totalStake, 'USD');
      const empWinRate = btImmediate.winRatePct;
      theoretical = {
        winRatePct: empWinRate,
        efficiencyPct: empEffPct,
        expectedRoiPct: empEffPct - 100,
        bothWinRatePct: pBoth * 100
      };
      mcParams = {
        winProb: pBoth,
        winNet: payoff.bothWinNet,
        lossNet: singleLossNet
      };
    } else {
      theoretical = {
        winRatePct: btImmediate.winRatePct,
        efficiencyPct: empEffPct,
        expectedRoiPct: empEffPct - 100
      };
      mcParams = {
        winProb: pSingle,
        winNet: payoff.minSingleLegNet,
        bothWinProb: pBoth,
        bothWinNet: roundCurrency(payoutA + payoutB - totalStake, 'USD'),
        lossNet: payoff.bothLoseNet
      };
    }
  } else if (spec.pairType === 'over_under') {
    const pA = (9 - spec.digitA) / 10;
    const pB = spec.digitB / 10;
    const theoWin = pA + pB;
    const avgPayout = (pA * payoutA + pB * payoutB) / (theoWin || 1);
    const effPct = totalStake > 0 ? ((pA * payoutA + pB * payoutB) / totalStake) * 100 : 0;
    theoretical = {
      winRatePct: theoWin * 100,
      efficiencyPct: effPct,
      expectedRoiPct: effPct - 100
    };
    mcParams = {
      winProb: theoWin,
      winNet: roundCurrency(avgPayout - totalStake, 'USD'),
      lossNet: payoff.bothLoseNet
    };
  } else if (spec.pairType === 'even_odd') {
    const empWinProb = btPrimary.totalCycles > 0 ? btPrimary.wins / btPrimary.totalCycles : 0.5;
    const theoEff = totalStake > 0 ? ((0.5 * payoutA + 0.5 * payoutB) / totalStake) * 100 : 0;
    const winNet = roundCurrency(Math.max(payoutA, payoutB) - totalStake, 'USD');
    const lossNet = roundCurrency(Math.min(payoutA, payoutB) - totalStake, 'USD');
    theoretical = {
      winRatePct: empWinProb * 100,
      efficiencyPct: theoEff,
      expectedRoiPct: theoEff - 100
    };
    mcParams = {
      winProb: empWinProb,
      winNet,
      lossNet
    };
  }

  const mcTheo = runMonteCarloSessions(Object.assign({}, mcParams, {
    takeProfit: MC_TP,
    stopLoss: MC_SL,
    sessions: MC_SESSIONS,
    maxCyclesPerSession: 500,
    seed: 2026
  }));

  // Also run MC using strictly empirical 5,000-tick win rate for comparison
  let mcEmp = mcTheo;
  if (spec.pairType === 'rise_fall' && btImmediate.totalCycles > 0) {
    mcEmp = runMonteCarloSessions({
      winProb: btImmediate.wins / btImmediate.totalCycles,
      winNet: payoff.minSingleLegNet,
      lossNet: payoff.bothLoseNet,
      takeProfit: MC_TP,
      stopLoss: MC_SL,
      sessions: MC_SESSIONS,
      maxCyclesPerSession: 500,
      seed: 2026
    });
  } else if (spec.pairType === 'rise_fall_equal' && btImmediate.totalCycles > 0) {
    mcEmp = runMonteCarloSessions({
      winProb: btImmediate.bothWins / btImmediate.totalCycles,
      winNet: payoff.bothWinNet,
      lossNet: roundCurrency((payoutA + payoutB) / 2 - totalStake, 'USD'),
      takeProfit: MC_TP,
      stopLoss: MC_SL,
      sessions: MC_SESSIONS,
      maxCyclesPerSession: 500,
      seed: 2026
    });
  }

  return {
    spec,
    stakeA,
    stakeB,
    totalStake,
    payoutA,
    payoutB,
    multA,
    multB,
    payoff,
    theoretical,
    btImmediate,
    btPrimary,
    mcTheo,
    mcEmp
  };
}

function runTriggerAndStakeMatrix(res, tickBundle, squeezeRange) {
  const { spec, stakeA, stakeB, multA, multB } = res;
  const triggers = [
    { label: 'immediate', triggerType: 'immediate', triggerParams: {} },
    { label: 'tick_streak=3', triggerType: 'tick_streak', triggerParams: { streakLength: 3 } },
    { label: 'tick_streak=4', triggerType: 'tick_streak', triggerParams: { streakLength: 4 } },
    {
      label: `vol_squeeze(${squeezeRange.toFixed(2)})`,
      triggerType: 'volatility_squeeze',
      triggerParams: { squeezeWindow: 10, squeezeMaxRange: squeezeRange }
    },
    {
      label: 'digit_streak=4',
      triggerType: 'digit_streak',
      triggerParams: { digitStreakLength: 4, pipSize: tickBundle.pipSize }
    }
  ];

  const stakes = [
    { label: 'fixed', stakeStrategy: 'fixed', stakeParams: {} },
    { label: 'paroli(3)', stakeStrategy: 'paroli', stakeParams: { paroliSteps: 3, maxStake: 32 } },
    { label: 'smart_rec(2)', stakeStrategy: 'smart_recovery', stakeParams: { maxRecoverySteps: 2, maxStake: 32 } }
  ];

  const rows = [];
  for (const trig of triggers) {
    for (const stk of stakes) {
      const bt = runTickBacktest({
        ticks: tickBundle.ticks,
        mode: spec.backtestMode,
        durationTicks: spec.duration,
        stakeA,
        stakeB,
        payoutMultiplierA: multA,
        payoutMultiplierB: multB,
        higherBarrier: spec.higherBarrier != null ? spec.higherBarrier : 0.5,
        lowerBarrier: spec.lowerBarrier != null ? spec.lowerBarrier : -0.5,
        digitA: spec.digitA != null ? spec.digitA : 5,
        digitB: spec.digitB != null ? spec.digitB : 4,
        asymmetricAlign: spec.asymmetricAlign || 'static',
        triggerType: trig.triggerType,
        triggerParams: trig.triggerParams,
        stakeStrategy: stk.stakeStrategy,
        stakeParams: stk.stakeParams,
        pipSize: tickBundle.pipSize,
        currency: 'USD'
      });

      rows.push({
        trigger: trig.label,
        stake: stk.label,
        cycles: bt.totalCycles,
        winRatePct: bt.winRatePct,
        netPnl: bt.netPnl,
        maxDrawdown: bt.maxDrawdown,
        profitFactorEst: bt.maxDrawdown > 0 ? bt.netPnl / bt.maxDrawdown : bt.netPnl
      });
    }
  }

  // Also test hit-and-run session win rate on real ticks (sliced into sequential +$15 TP / -$20 SL sessions)
  const hitAndRunRows = [];
  for (const trig of triggers) {
    for (const stk of stakes) {
      let cursor = 0;
      let sessions = 0;
      let tpHits = 0;
      let slHits = 0;
      let totalPnl = 0;
      while (cursor + spec.duration + 20 < tickBundle.ticks.length) {
        const subTicks = tickBundle.ticks.slice(cursor);
        const sess = runTickBacktest({
          ticks: subTicks,
          mode: spec.backtestMode,
          durationTicks: spec.duration,
          stakeA,
          stakeB,
          payoutMultiplierA: multA,
          payoutMultiplierB: multB,
          higherBarrier: spec.higherBarrier != null ? spec.higherBarrier : 0.5,
          lowerBarrier: spec.lowerBarrier != null ? spec.lowerBarrier : -0.5,
          digitA: spec.digitA != null ? spec.digitA : 5,
          digitB: spec.digitB != null ? spec.digitB : 4,
          asymmetricAlign: spec.asymmetricAlign || 'static',
          triggerType: trig.triggerType,
          triggerParams: trig.triggerParams,
          stakeStrategy: stk.stakeStrategy,
          stakeParams: stk.stakeParams,
          takeProfit: MC_TP,
          lossLimit: MC_SL,
          pipSize: tickBundle.pipSize,
          currency: 'USD'
        });
        if (sess.totalCycles === 0 || !sess.stoppedReason) break;
        sessions += 1;
        totalPnl += sess.netPnl;
        if (sess.stoppedReason === 'take_profit') tpHits += 1;
        if (sess.stoppedReason === 'loss_limit') slHits += 1;

        const lastTrade = sess.trades[sess.trades.length - 1];
        const nextIdx = subTicks.findIndex((t) => t.epoch > lastTrade.exitEpoch);
        if (nextIdx <= 0) break;
        cursor += nextIdx;
      }
      hitAndRunRows.push({
        trigger: trig.label,
        stake: stk.label,
        sessions,
        tpHits,
        slHits,
        tpRatePct: sessions > 0 ? (tpHits / sessions) * 100 : 0,
        totalPnl: roundCurrency(totalPnl, 'USD')
      });
    }
  }

  return { rows, hitAndRunRows };
}

async function main() {
  const client = new DerivPublicClient();
  console.log('=== ORBIT Live Category Bot Benchmark ===');
  console.log(`WebSocket: ${WS_URL}`);
  console.log(`Target history: ${TARGET_TICKS} real ticks/symbol | Monte Carlo: ${MC_SESSIONS} sessions (+$${MC_TP} TP / -$${MC_SL} SL)\n`);

  try {
    // 1. Inspect available contracts_for (no currency/product_type)
    const symbols = ['stpRNG', '1HZ100V', 'R_100'];
    const contractSummaries = {};
    for (const sym of symbols) {
      const contracts = await client.fetchContractsFor(sym);
      const types = [...new Set(contracts.map((c) => c.contract_type))];
      const hlExample = contracts.find((c) => c.contract_category === 'higherlower' || (c.barriers === 1 && (c.contract_type === 'CALL' || c.contract_type === 'PUT')));
      contractSummaries[sym] = {
        totalContracts: contracts.length,
        types,
        hlExample: hlExample ? {
          contract_type: hlExample.contract_type,
          contract_category: hlExample.contract_category,
          barrier: hlExample.barrier,
          min_duration: hlExample.min_contract_duration,
          max_duration: hlExample.max_contract_duration
        } : null
      };
      console.log(`contracts_for(${sym}): ${contracts.length} entries | types: ${types.join(', ')}`);
      await sleep(200);
    }

    // 2. Fetch 5,000 real ticks per symbol
    console.log('\nFetching 5,000 historical ticks per symbol...');
    const tickBundles = {};
    const squeezeThresholds = {};
    for (const sym of symbols) {
      const bundle = await client.fetchTicksHistory(sym, TARGET_TICKS);
      tickBundles[sym] = bundle;
      const q = computeRolling10TickQuantiles(bundle.ticks);
      squeezeThresholds[sym] = sym === 'stpRNG' ? 0.3 : Number(q.p25.toFixed(2));
      const first = bundle.ticks[0];
      const last = bundle.ticks[bundle.ticks.length - 1];
      console.log(
        `  ${sym}: ${bundle.ticks.length} ticks | pipSize=${bundle.pipSize} | ` +
        `span=${new Date(first.epoch * 1000).toISOString()} -> ${new Date(last.epoch * 1000).toISOString()} | ` +
        `10t range p25=${q.p25.toFixed(2)} p50=${q.p50.toFixed(2)}`
      );
    }

    // 3. Define candidate category bots
    const candidates = [
      {
        id: '1_rf_stp_10t',
        category: 'Rise / Fall',
        name: 'Step 100 · 10-Tick High-Win-Rate Pair',
        symbol: 'stpRNG',
        pairType: 'rise_fall',
        backtestMode: 'dual_rise_fall',
        duration: 10,
        legA: { contractType: 'CALL', stake: 2 },
        legB: { contractType: 'PUT', stake: 2 }
      },
      {
        id: '2_rf_stp_2t',
        category: 'Rise / Fall',
        name: 'Step 100 · 2-Tick High-Payout Pair',
        symbol: 'stpRNG',
        pairType: 'rise_fall',
        backtestMode: 'dual_rise_fall',
        duration: 2,
        legA: { contractType: 'CALL', stake: 2 },
        legB: { contractType: 'PUT', stake: 2 }
      },
      {
        id: '3_rf_stp_4t',
        category: 'Rise / Fall',
        name: 'Step 100 · 4-Tick Balanced Pair',
        symbol: 'stpRNG',
        pairType: 'rise_fall',
        backtestMode: 'dual_rise_fall',
        duration: 4,
        legA: { contractType: 'CALL', stake: 2 },
        legB: { contractType: 'PUT', stake: 2 }
      },
      {
        id: '4_rfe_stp_6t',
        category: 'Rise/Eq + Fall/Eq',
        name: 'Step 100 · 6-Tick Tie Win-Both',
        symbol: 'stpRNG',
        pairType: 'rise_fall_equal',
        backtestMode: 'dual_rise_fall_equal',
        duration: 6,
        legA: { contractType: 'CALLE', stake: 2 },
        legB: { contractType: 'PUTE', stake: 2 }
      },
      {
        id: '5_rfe_stp_4t',
        category: 'Rise/Eq + Fall/Eq',
        name: 'Step 100 · 4-Tick Lowest-Edge Tie Win-Both',
        symbol: 'stpRNG',
        pairType: 'rise_fall_equal',
        backtestMode: 'dual_rise_fall_equal',
        duration: 4,
        legA: { contractType: 'CALLE', stake: 2 },
        legB: { contractType: 'PUTE', stake: 2 }
      },
      {
        id: '6a_hl_overlap_r100',
        category: 'Higher / Lower',
        name: 'V100 (R_100) · Range Win-Both Overlap (-0.20/+0.20, 5t)',
        symbol: 'R_100',
        pairType: 'higher_lower',
        backtestMode: 'dual_higher_lower',
        duration: 5,
        higherBarrier: -0.20,
        lowerBarrier: 0.20,
        legA: { contractType: 'HIGHER', barrier: '-0.20', stake: 2 },
        legB: { contractType: 'LOWER', barrier: '+0.20', stake: 2 }
      },
      {
        id: '6b_hl_overlap_1hz',
        category: 'Higher / Lower',
        name: 'V100 1s (1HZ100V) · Range Win-Both Overlap (-0.20/+0.20, 5t)',
        symbol: '1HZ100V',
        pairType: 'higher_lower',
        backtestMode: 'dual_higher_lower',
        duration: 5,
        higherBarrier: -0.20,
        lowerBarrier: 0.20,
        legA: { contractType: 'HIGHER', barrier: '-0.20', stake: 2 },
        legB: { contractType: 'LOWER', barrier: '+0.20', stake: 2 }
      },
      {
        id: '7a_hl_strangle_r100',
        category: 'Higher / Lower',
        name: 'V100 (R_100) · Breakout Strangle (+0.30/-0.30, 10t)',
        symbol: 'R_100',
        pairType: 'higher_lower',
        backtestMode: 'dual_higher_lower',
        duration: 10,
        higherBarrier: 0.30,
        lowerBarrier: -0.30,
        legA: { contractType: 'HIGHER', barrier: '+0.30', stake: 2 },
        legB: { contractType: 'LOWER', barrier: '-0.30', stake: 2 }
      },
      {
        id: '7b_hl_strangle_1hz_10t',
        category: 'Higher / Lower',
        name: 'V100 1s (1HZ100V) · Breakout Strangle (+0.30/-0.30, 10t)',
        symbol: '1HZ100V',
        pairType: 'higher_lower',
        backtestMode: 'dual_higher_lower',
        duration: 10,
        higherBarrier: 0.30,
        lowerBarrier: -0.30,
        legA: { contractType: 'HIGHER', barrier: '+0.30', stake: 2 },
        legB: { contractType: 'LOWER', barrier: '-0.30', stake: 2 }
      },
      {
        id: '7c_hl_strangle_1hz_5t_050',
        category: 'Higher / Lower',
        name: 'V100 1s (1HZ100V) · Breakout Strangle (+0.50/-0.50, 5t)',
        symbol: '1HZ100V',
        pairType: 'higher_lower',
        backtestMode: 'dual_higher_lower',
        duration: 5,
        higherBarrier: 0.50,
        lowerBarrier: -0.50,
        legA: { contractType: 'HIGHER', barrier: '+0.50', stake: 2 },
        legB: { contractType: 'LOWER', barrier: '-0.50', stake: 2 }
      },
      {
        id: '8_ou_5_4_r100',
        category: 'Over / Under',
        name: 'V100 (R_100) · Over 5 / Under 4 Digit Strangle (1t)',
        symbol: 'R_100',
        pairType: 'over_under',
        backtestMode: 'dual_over_under',
        duration: 1,
        digitA: 5,
        digitB: 4,
        legA: { contractType: 'DIGITOVER', barrier: '5', stake: 2 },
        legB: { contractType: 'DIGITUNDER', barrier: '4', stake: 2 }
      },
      {
        id: '9_ou_6_3_r100',
        category: 'Over / Under',
        name: 'V100 (R_100) · Over 6 / Under 3 High-Payout Digits (1t)',
        symbol: 'R_100',
        pairType: 'over_under',
        backtestMode: 'dual_over_under',
        duration: 1,
        digitA: 6,
        digitB: 3,
        legA: { contractType: 'DIGITOVER', barrier: '6', stake: 2 },
        legB: { contractType: 'DIGITUNDER', barrier: '3', stake: 2 }
      },
      {
        id: '10_eo_asym_r100',
        category: 'Even / Odd',
        name: 'V100 (R_100) · Digit-Streak Asymmetric Cushion ($3/$1, 1t, streak=4)',
        symbol: 'R_100',
        pairType: 'even_odd',
        backtestMode: 'dual_even_odd',
        duration: 1,
        defaultTrigger: 'digit_streak',
        defaultTriggerParams: { digitStreakLength: 4 },
        asymmetricAlign: 'fade_streak',
        legA: { contractType: 'DIGITEVEN', stake: 3 },
        legB: { contractType: 'DIGITODD', stake: 1 }
      }
    ];

    console.log('\nFetching LIVE Deriv proposal quotes (paced >=320ms)...\n');
    const results = [];

    for (const spec of candidates) {
      try {
        const { propA, propB } = await fetchPairProposals(client, spec);
        const evaluated = evaluateCandidateBot(spec, propA, propB, tickBundles[spec.symbol]);
        results.push(evaluated);
      } catch (err) {
        console.log(`[ERROR] ${spec.name} (${spec.symbol}): ${err.message}`);
      }
    }

    // Also run rankScannedPairs on Step 100 Rise/Fall & Rise/Fall-Eq candidates to verify ranking modes
    const stepCandidates = results
      .filter((r) => r.spec.symbol === 'stpRNG')
      .map((r) => ({
        name: r.spec.name,
        duration: r.spec.duration,
        durationUnit: 't',
        pairType: r.spec.pairType,
        legA: {
          stake: r.stakeA,
          payout: r.payoutA,
          contractType: r.spec.legA.contractType
        },
        legB: {
          stake: r.stakeB,
          payout: r.payoutB,
          contractType: r.spec.legB.contractType
        }
      }));

    const rankedEff = rankScannedPairs(stepCandidates, { sortBy: 'efficiency' });
    const rankedRoi = rankScannedPairs(stepCandidates, { sortBy: 'roi' });
    const rankedWin = rankScannedPairs(stepCandidates, { sortBy: 'win_rate' });

    console.log('=== 1. LIVE QUOTES, PAYOUTS, WIN RATES, EFFICIENCY & 5,000-TICK / MONTE CARLO RESULTS ===\n');
    for (const r of results) {
      const { spec, stakeA, stakeB, totalStake, payoutA, payoutB, payoff, theoretical, btImmediate, btPrimary, mcTheo, mcEmp } = r;
      console.log(`[${spec.category}] ${spec.name} (${spec.symbol}, ${spec.duration}t)`);
      console.log(
        `  Live Quote: LegA(${spec.legA.contractType}${spec.legA.barrier != null ? ' ' + spec.legA.barrier : ''}) $${stakeA.toFixed(2)} -> $${payoutA.toFixed(2)} (${(payoutA / stakeA).toFixed(3)}x) | ` +
        `LegB(${spec.legB.contractType}${spec.legB.barrier != null ? ' ' + spec.legB.barrier : ''}) $${stakeB.toFixed(2)} -> $${payoutB.toFixed(2)} (${(payoutB / stakeB).toFixed(3)}x)`
      );
      console.log(
        `  Payoff Gate: ${payoff.status} (passes=${payoff.passesProfitGate}) | Single-Leg Net=${fmtMoney(payoff.minSingleLegNet)} (${fmtPct(payoff.minSingleLegRoiPct, true)})` +
        (payoff.bothWinPossible ? ` | Both-Win Net=${fmtMoney(payoff.bothWinNet)} (${fmtPct(payoff.bothWinRoiPct, true)})` : '')
      );
      console.log(
        `  Model Metrics: Theo WinRate=${fmtPct(theoretical.winRatePct)} | Efficiency=${fmtPct(theoretical.efficiencyPct)} (EV=${fmtPct(theoretical.expectedRoiPct, true)})`
      );
      console.log(
        `  5,000-Tick Backtest (Immediate): cycles=${btImmediate.totalCycles} | wins=${btImmediate.wins} (both=${btImmediate.bothWins}, single=${btImmediate.singleWins}) | ` +
        `ties=${btImmediate.ties} | WinRate=${fmtPct(btImmediate.winRatePct)} | NetP&L=${fmtMoney(btImmediate.netPnl)} | MaxDD=$${btImmediate.maxDrawdown.toFixed(2)}`
      );
      if (btPrimary !== btImmediate) {
        console.log(
          `  5,000-Tick Backtest (${spec.defaultTrigger}, fade_streak): cycles=${btPrimary.totalCycles} | wins=${btPrimary.wins} | ` +
          `WinRate=${fmtPct(btPrimary.winRatePct)} | NetP&L=${fmtMoney(btPrimary.netPnl)} | MaxDD=$${btPrimary.maxDrawdown.toFixed(2)}`
        );
      }
      console.log(
        `  Monte Carlo (1,000 sessions, +$${MC_TP}/-$${MC_SL} SL): Theo TP-Hit=${fmtPct(mcTheo.tpHitRatePct)} (SL=${fmtPct(mcTheo.slHitRatePct)}, E[Sess]=${fmtMoney(mcTheo.expectedSessionPnl)}, AvgCycles=${mcTheo.avgCyclesPerSession.toFixed(1)})` +
        (mcEmp !== mcTheo
          ? ` | Emp TP-Hit=${fmtPct(mcEmp.tpHitRatePct)} (E[Sess]=${fmtMoney(mcEmp.expectedSessionPnl)})`
          : '')
      );
      console.log('');
    }

    console.log('=== 2. STEP 100 RANKING BY MODE (rankScannedPairs) ===\n');
    console.log('By Efficiency:', rankedEff.allCandidates.map((c) => `${c.name} (${c.efficiency.efficiencyPct.toFixed(2)}%, pass=${c.profitable})`).join(' | '));
    console.log('By ROI:', rankedRoi.allCandidates.map((c) => `${c.name} (${c.payoff.minSingleLegRoiPct.toFixed(2)}%, pass=${c.profitable})`).join(' | '));
    console.log('By Win Rate:', rankedWin.allCandidates.map((c) => `${c.name} (${c.efficiency.winRatePct.toFixed(2)}%, pass=${c.profitable})`).join(' | '));

    console.log('\n=== 3. ENTRY TRIGGER x STAKE ENGINE OPTIMIZATION PER CATEGORY ===\n');
    for (const r of results) {
      const sym = r.spec.symbol;
      const matrix = runTriggerAndStakeMatrix(r, tickBundles[sym], squeezeThresholds[sym]);
      const topFull = [...matrix.rows].filter((x) => x.cycles >= 15).sort((a, b) => b.netPnl - a.netPnl).slice(0, 3);
      const topSess = [...matrix.hitAndRunRows].filter((x) => x.sessions >= 3).sort((a, b) => b.tpRatePct - a.tpRatePct || b.totalPnl - a.totalPnl).slice(0, 3);

      console.log(`[${r.spec.name}]`);
      console.log('  Top 5,000-Tick Combos (cycles>=15):');
      for (const row of topFull) {
        console.log(
          `    - ${row.trigger} + ${row.stake}: cycles=${row.cycles}, WinRate=${row.winRatePct.toFixed(2)}%, NetP&L=${fmtMoney(row.netPnl)}, MaxDD=$${row.maxDrawdown.toFixed(2)}`
        );
      }
      if (topSess.length > 0) {
        console.log(`  Top Real-Tick Hit-and-Run Sessions (+$${MC_TP}/-$${MC_SL}):`);
        for (const s of topSess) {
          console.log(
            `    - ${s.trigger} + ${s.stake}: sessions=${s.sessions} (TP=${s.tpHits}, SL=${s.slHits}), TP-Rate=${s.tpRatePct.toFixed(1)}%, TotalP&L=${fmtMoney(s.totalPnl)}`
          );
        }
      } else {
        console.log('  Top Real-Tick Hit-and-Run Sessions: insufficient closed sessions (<3) for sparse trigger.');
      }
    }

    // Also test Even/Odd static vs follow_streak vs fade_streak with digit_streak=4
    const eoSpec = results.find((r) => r.spec.id === '10_eo_asym_r100');
    if (eoSpec) {
      console.log('\n=== 4. EVEN/ODD ($3/$1) ALIGNMENT COMPARISON (digit_streak=4, R_100) ===\n');
      for (const align of ['static', 'fade_streak', 'follow_streak']) {
        for (const stk of ['fixed', 'paroli', 'smart_recovery']) {
          const bt = runTickBacktest({
            ticks: tickBundles.R_100.ticks,
            mode: 'dual_even_odd',
            durationTicks: 1,
            stakeA: eoSpec.stakeA,
            stakeB: eoSpec.stakeB,
            payoutMultiplierA: eoSpec.multA,
            payoutMultiplierB: eoSpec.multB,
            asymmetricAlign: align,
            triggerType: 'digit_streak',
            triggerParams: { digitStreakLength: 4, pipSize: tickBundles.R_100.pipSize },
            stakeStrategy: stk,
            stakeParams: { maxRecoverySteps: 2, paroliSteps: 3, maxStake: 32 },
            pipSize: tickBundles.R_100.pipSize
          });
          console.log(
            `  align=${align.padEnd(13)} | stake=${stk.padEnd(14)} -> cycles=${bt.totalCycles}, wins=${bt.wins}, WinRate=${bt.winRatePct.toFixed(2)}%, NetP&L=${fmtMoney(bt.netPnl)}, MaxDD=$${bt.maxDrawdown.toFixed(2)}`
          );
        }
      }
    }
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exitCode = 1;
});
