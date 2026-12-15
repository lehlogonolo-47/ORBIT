/**
 * OrbitStrategy — Pure Quantitative Strategy Engine
 * Zero-dependency strict-mode UMD module supporting Browser (window.OrbitStrategy)
 * and Node.js (module.exports).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (root && typeof root === 'object') {
    root.OrbitStrategy = factory();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  /**
   * Authoritative decimal precision map for crypto, stablecoins, and common fiat currencies.
   */
  const CURRENCY_DECIMALS = Object.freeze({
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
    JPY: 0,
    USD: 2,
    EUR: 2,
    GBP: 2,
    AUD: 2
  });

  const UNIT_MS_WEIGHT = Object.freeze({
    t: 1,
    s: 1000,
    m: 60000,
    h: 3600000,
    d: 86400000
  });

  const CURRENCY_SYMBOL_MAP = Object.freeze({
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    AUD: 'A$'
  });

  const EPSILON = 1e-9;

  /**
   * Clean minor binary floating-point artifacts (e.g. 0.30000000000000004 -> 0.3).
   * @param {number} value
   * @returns {number}
   */
  function cleanFloat(value) {
    if (!Number.isFinite(value)) return 0;
    const cleaned = Number(value.toFixed(8));
    return cleaned === 0 ? 0 : cleaned;
  }

  /**
   * Shift decimal point of a finite number using exponential notation to avoid float drift.
   * @param {number} num
   * @param {number} exp
   * @returns {number}
   */
  function shiftDecimal(num, exp) {
    if (num === 0 || exp === 0) return num;
    const str = num.toString();
    const parts = str.split('e');
    if (parts.length === 2) {
      return Number(`${parts[0]}e${Number(parts[1]) + exp}`);
    }
    return Number(`${str}e${exp}`);
  }

  /**
   * Determine the decimal precision for a given currency code.
   * Checks CURRENCY_DECIMALS first, then falls back to Intl.NumberFormat for valid ISO fiat,
   * defaulting to 2.
   * @param {string} [currency='USD']
   * @returns {number}
   */
  function getCurrencyDecimals(currency = 'USD') {
    const code = String(currency || 'USD').trim().toUpperCase();
    if (!code) return 2;
    if (Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, code)) {
      return CURRENCY_DECIMALS[code];
    }
    if (/^[A-Z]{3}$/.test(code) && typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function') {
      try {
        const resolved = new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: code
        }).resolvedOptions();
        if (typeof resolved.maximumFractionDigits === 'number') {
          return resolved.maximumFractionDigits;
        }
      } catch (_) {
        // Invalid ISO code — fall through to default 2
      }
    }
    return 2;
  }

  /**
   * Round a numeric value to the exact minor-unit precision of a currency without float drift.
   * @param {number} value
   * @param {string} [currency='USD']
   * @returns {number}
   */
  function roundCurrency(value, currency = 'USD') {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    const decimals = getCurrencyDecimals(currency);
    if (decimals <= 0) {
      const res = Math.round(num);
      return res === 0 ? 0 : res;
    }
    const sign = num < 0 ? -1 : 1;
    const abs = Math.abs(num);
    const shifted = shiftDecimal(abs, decimals);
    const roundedInt = Number.isFinite(shifted)
      ? Math.round(shifted)
      : Math.round(abs * Math.pow(10, decimals));
    const unshifted = shiftDecimal(roundedInt, -decimals);
    const result = Number.isFinite(unshifted)
      ? sign * unshifted
      : sign * (roundedInt / Math.pow(10, decimals));
    return result === 0 ? 0 : result;
  }

  /**
   * Format a signed or unsigned currency amount cleanly for human-readable summaries.
   * @param {number} amount
   * @param {string} [currency='USD']
   * @param {boolean} [showPlus=false]
   * @returns {string}
   */
  function formatMoney(amount, currency = 'USD', showPlus = false) {
    const code = String(currency || 'USD').trim().toUpperCase();
    const decimals = getCurrencyDecimals(code);
    const rounded = roundCurrency(amount, code);
    const sign = rounded < 0 ? '-' : (showPlus && rounded > 0 ? '+' : '');
    const absStr = Math.abs(rounded).toFixed(decimals);
    const symbol = CURRENCY_SYMBOL_MAP[code];
    if (symbol) {
      return `${sign}${symbol}${absStr}`;
    }
    return `${sign}${absStr} ${code}`;
  }

  /**
   * Split a total stake across Leg A and Leg B in exact currency minor units,
   * or validate explicit asymmetric custom leg stakes against minimum per-leg thresholds.
   *
   * @param {number} totalStake
   * @param {string} [currency='USD']
   * @param {number|null} [customLegA]
   * @param {number|null} [customLegB]
   * @param {Object} [options]
   * @param {number} [options.minLegStake]
   * @returns {{ legA: number, legB: number, total: number, valid: boolean, error: string|null }}
   */
  function splitPairStake(totalStake, currency = 'USD', customLegA = null, customLegB = null, options = {}) {
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const decimals = getCurrencyDecimals(curr);
    let opts = options;
    let legAInput = customLegA;
    let legBInput = customLegB;

    if (typeof customLegA === 'object' && customLegA !== null) {
      opts = customLegA;
      legAInput = null;
      legBInput = null;
    }

    const defaultMin = decimals >= 6 ? 0.00001 : 0.35;
    const minLegStake = (opts && opts.minLegStake != null && Number.isFinite(Number(opts.minLegStake)))
      ? Number(opts.minLegStake)
      : defaultMin;

    const hasA = legAInput !== null && legAInput !== undefined && legAInput !== '';
    const hasB = legBInput !== null && legBInput !== undefined && legBInput !== '';

    let legA = 0;
    let legB = 0;

    if (hasA && hasB) {
      const numA = Number(legAInput);
      const numB = Number(legBInput);
      if (!Number.isFinite(numA) || !Number.isFinite(numB) || numA <= 0 || numB <= 0) {
        return { legA: 0, legB: 0, total: 0, valid: false, error: 'Custom leg stakes must be positive numbers.' };
      }
      legA = roundCurrency(numA, curr);
      legB = roundCurrency(numB, curr);
    } else if (hasA || hasB) {
      const totalNum = Number(totalStake);
      if (!Number.isFinite(totalNum) || totalNum <= 0) {
        return { legA: 0, legB: 0, total: 0, valid: false, error: 'Total stake must be a positive number.' };
      }
      const roundedTotal = roundCurrency(totalNum, curr);
      if (hasA) {
        const numA = Number(legAInput);
        if (!Number.isFinite(numA) || numA <= 0) {
          return { legA: 0, legB: 0, total: 0, valid: false, error: 'Custom Leg A stake must be a positive number.' };
        }
        legA = roundCurrency(numA, curr);
        legB = roundCurrency(roundedTotal - legA, curr);
      } else {
        const numB = Number(legBInput);
        if (!Number.isFinite(numB) || numB <= 0) {
          return { legA: 0, legB: 0, total: 0, valid: false, error: 'Custom Leg B stake must be a positive number.' };
        }
        legB = roundCurrency(numB, curr);
        legA = roundCurrency(roundedTotal - legB, curr);
      }
    } else {
      const totalNum = Number(totalStake);
      if (!Number.isFinite(totalNum) || totalNum <= 0) {
        return { legA: 0, legB: 0, total: 0, valid: false, error: 'Total stake must be a positive number.' };
      }
      const roundedTotal = roundCurrency(totalNum, curr);
      const totalMinor = Math.round(shiftDecimal(roundedTotal, decimals));
      const legAMinor = Math.floor(totalMinor / 2);
      const legBMinor = totalMinor - legAMinor;
      legA = roundCurrency(shiftDecimal(legAMinor, -decimals), curr);
      legB = roundCurrency(shiftDecimal(legBMinor, -decimals), curr);
    }

    const total = roundCurrency(legA + legB, curr);

    if (legA <= 0 || legB <= 0) {
      return {
        legA,
        legB,
        total,
        valid: false,
        error: `Both legs must be greater than zero (${curr}).`
      };
    }

    if (legA < minLegStake - 1e-12 || legB < minLegStake - 1e-12) {
      return {
        legA,
        legB,
        total,
        valid: false,
        error: `Each leg must be at least ${formatMoney(minLegStake, curr)}.`
      };
    }

    return { legA, legB, total, valid: true, error: null };
  }

  /**
   * Parse a barrier value such as "+0.30", "-0.30", or 0.5 into a finite number (or null).
   * @param {number|string|null|undefined} barrier
   * @returns {number|null}
   */
  function parseBarrier(barrier) {
    if (barrier === null || barrier === undefined || barrier === '') return null;
    const n = Number(barrier);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * Determine if two Higher/Lower legs have overlapping win zones (Higher barrier < Lower barrier).
   * @param {Object} legA
   * @param {Object} legB
   * @returns {boolean}
   */
  function hasHigherLowerOverlap(legA, legB) {
    const bA = parseBarrier(legA && legA.barrier);
    const bB = parseBarrier(legB && legB.barrier);
    if (bA === null || bB === null) return false;

    const typeA = String((legA && legA.contractType) || '').toUpperCase();
    const typeB = String((legB && legB.contractType) || '').toUpperCase();

    const aIsLower = typeA === 'PUT' || typeA === 'PUTE' || typeA === 'LOWER';
    const bIsHigher = typeB === 'CALL' || typeB === 'CALLE' || typeB === 'HIGHER';

    const higherBarrier = (aIsLower && bIsHigher) ? bB : bA;
    const lowerBarrier = (aIsLower && bIsHigher) ? bA : bB;

    return higherBarrier < lowerBarrier - EPSILON;
  }

  /**
   * Evaluate the full payoff matrix and profit gate for a dual-leg contract pair.
   *
   * @param {Object} params
   * @param {Object} params.legA - { stake, payout, askPrice, contractType, barrier }
   * @param {Object} params.legB - { stake, payout, askPrice, contractType, barrier }
   * @param {string} params.pairType - 'rise_fall' | 'higher_lower' | 'even_odd' | etc.
   * @param {number} [params.minNetProfitPct=0]
   * @param {boolean} [params.allowOverlap=false]
   * @param {string} [params.currency='USD']
   * @returns {Object}
   */
  function evaluateDualLegPayoff({
    legA = {},
    legB = {},
    pairType = 'rise_fall',
    minNetProfitPct = 0.01,
    allowOverlap = false,
    currency = 'USD'
  } = {}) {
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const minGatePct = Number.isFinite(Number(minNetProfitPct)) ? Number(minNetProfitPct) : 0.01;

    const stakeA = roundCurrency(Number(legA.askPrice || legA.stake || 0), curr);
    const stakeB = roundCurrency(Number(legB.askPrice || legB.stake || 0), curr);
    const payoutA = roundCurrency(Number(legA.payout || 0), curr);
    const payoutB = roundCurrency(Number(legB.payout || 0), curr);

    const totalStake = roundCurrency(stakeA + stakeB, curr);
    const legAOnlyNet = roundCurrency(payoutA - totalStake, curr);
    const legBOnlyNet = roundCurrency(payoutB - totalStake, curr);

    const legAOnlyRoiPct = totalStake > 0 ? cleanFloat((legAOnlyNet / totalStake) * 100) : 0;
    const legBOnlyRoiPct = totalStake > 0 ? cleanFloat((legBOnlyNet / totalStake) * 100) : 0;

    const minSingleLegNet = Math.min(legAOnlyNet, legBOnlyNet);
    const minSingleLegRoiPct = Math.min(legAOnlyRoiPct, legBOnlyRoiPct);

    const normalizedPairType = String(pairType || '').toLowerCase();
    const isHigherLowerOverlap = normalizedPairType === 'higher_lower' && hasHigherLowerOverlap(legA, legB);
    const isRiseFallEqual = normalizedPairType === 'rise_fall_equal';
    const bothWinPossible = isHigherLowerOverlap || isRiseFallEqual;

    const bothWinNet = bothWinPossible ? roundCurrency(payoutA + payoutB - totalStake, curr) : null;
    const bothWinRoiPct = (bothWinPossible && totalStake > 0)
      ? cleanFloat((bothWinNet / totalStake) * 100)
      : null;
    const bothLoseNet = roundCurrency(-totalStake, curr);

    const singleLegProfitable = totalStake > 0
      && minSingleLegNet > 0
      && minSingleLegRoiPct >= minGatePct - EPSILON;

    const overlapProfitable = bothWinPossible
      && totalStake > 0
      && bothWinNet > 0
      && bothWinRoiPct >= minGatePct - EPSILON;

    const passesProfitGate = bothWinPossible ? (singleLegProfitable || overlapProfitable) : singleLegProfitable;

    let status = 'unprofitable';
    if (singleLegProfitable) {
      status = 'profitable_single';
    } else if (passesProfitGate && bothWinPossible) {
      status = 'profitable_overlap';
    }

    let summary;
    if (status === 'profitable_single') {
      const tieSuffix = isRiseFallEqual
        ? ` (ties win both legs: ${formatMoney(bothWinNet, curr, true)})`
        : '';
      summary = `Each winning leg nets ${formatMoney(minSingleLegNet, curr, true)} (${minSingleLegRoiPct >= 0 ? '+' : ''}${minSingleLegRoiPct.toFixed(1)}%)${tieSuffix} — clears >=${minGatePct}% profit gate.`;
    } else if (status === 'profitable_overlap') {
      const zoneLabel = isRiseFallEqual ? 'Tie win-both zone' : 'Overlap win zone';
      summary = `${zoneLabel} nets ${formatMoney(bothWinNet, curr, true)} (+${bothWinRoiPct.toFixed(1)}%) — clears >=${minGatePct}% profit gate.`;
    } else if (minSingleLegNet <= 0) {
      summary = `Unprofitable: winning leg returns less than combined stake (${formatMoney(minSingleLegNet, curr, true)}). Try even ticks on Step Index or wider barriers.`;
    } else {
      summary = `Unprofitable: single-leg ROI (+${minSingleLegRoiPct.toFixed(1)}%) is below required +${minGatePct}% profit gate.`;
    }

    return {
      currency: curr,
      totalStake,
      stakeA,
      stakeB,
      payoutA,
      payoutB,
      legAOnlyNet,
      legAOnlyRoiPct,
      legBOnlyNet,
      legBOnlyRoiPct,
      minSingleLegNet,
      minSingleLegRoiPct,
      bothWinPossible,
      bothWinNet,
      bothWinRoiPct,
      bothLoseNet,
      allowOverlap: Boolean(allowOverlap),
      singleLegProfitable,
      passesProfitGate,
      status,
      summary
    };
  }

  /**
   * Compute exact symmetric random-walk (Step Index) tie probability P(S_n = 0) after nTicks.
   * For odd nTicks, tie probability is 0; for even nTicks = 2k, returns C(2k, k) / 2^(2k).
   *
   * @param {number} nTicks
   * @returns {number}
   */
  function computeBinomialTieProbability(nTicks) {
    const n = Math.floor(Number(nTicks));
    if (!Number.isFinite(n) || n <= 0 || n % 2 !== 0) {
      return 0;
    }
    const k = n / 2;
    let prob = 1;
    for (let i = 1; i <= k; i += 1) {
      prob *= (2 * i - 1) / (2 * i);
    }
    return cleanFloat(prob);
  }

  /**
   * Compute expected payout, efficiency %, house edge %, and win probability for a Step Index dual-leg pair.
   *
   * @param {Object} params
   * @param {number} [params.durationTicks=2]
   * @param {number} [params.payoutA=0]
   * @param {number} [params.payoutB=0]
   * @param {number} [params.totalStake=0]
   * @param {string} [params.pairType='rise_fall']
   * @returns {Object}
   */
  function computeStepIndexEfficiency({
    durationTicks = 2,
    payoutA = 0,
    payoutB = 0,
    totalStake = 0,
    pairType = 'rise_fall'
  } = {}) {
    const n = Math.max(1, Math.floor(Number(durationTicks) || 1));
    const payA = Math.max(0, Number(payoutA) || 0);
    const payB = Math.max(0, Number(payoutB) || 0);
    const stake = Math.max(0, Number(totalStake) || 0);
    const type = String(pairType || 'rise_fall').toLowerCase();

    const tieProb = computeBinomialTieProbability(n);
    const nonTieProb = cleanFloat(1 - tieProb);
    const halfNonTie = nonTieProb / 2;

    let expectedPayout = 0;
    let winProb = 0;
    let bothWinNet = null;

    if (type === 'rise_fall_equal') {
      expectedPayout = halfNonTie * payA + halfNonTie * payB + tieProb * (payA + payB);
      if (payA > stake + EPSILON) winProb += halfNonTie;
      if (payB > stake + EPSILON) winProb += halfNonTie;
      if (payA + payB > stake + EPSILON) winProb += tieProb;
      bothWinNet = cleanFloat(payA + payB - stake);
    } else {
      expectedPayout = halfNonTie * payA + halfNonTie * payB;
      if (payA > stake + EPSILON) winProb += halfNonTie;
      if (payB > stake + EPSILON) winProb += halfNonTie;
    }

    const expectedNet = cleanFloat(expectedPayout - stake);
    const efficiencyPct = stake > 0 ? cleanFloat((expectedPayout / stake) * 100) : 0;
    const expectedRoiPct = stake > 0 ? cleanFloat((expectedNet / stake) * 100) : 0;
    const houseEdgePct = stake > 0 ? cleanFloat((-expectedNet / stake) * 100) : 0;
    const minPay = Math.min(payA, payB);
    const singleLegRoiPct = stake > 0 ? cleanFloat(((minPay - stake) / stake) * 100) : 0;

    return {
      durationTicks: n,
      pairType: type,
      tieProb,
      tieProbPct: cleanFloat(tieProb * 100),
      nonTieProb,
      winProb: cleanFloat(winProb),
      winRatePct: cleanFloat(winProb * 100),
      expectedPayout: cleanFloat(expectedPayout),
      expectedNet,
      efficiencyPct,
      expectedRoiPct,
      houseEdgePct,
      singleLegRoiPct,
      bothWinNet
    };
  }

  /**
   * Create a fast deterministic Mulberry32 PRNG for reproducible Monte Carlo simulations.
   * @param {number} seed
   * @returns {function(): number}
   */
  function createSeededRng(seed) {
    let state = (Number(seed) >>> 0) || 1;
    return function () {
      state = (state + 0x6D2B79F5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Run Monte Carlo Hit-and-Run sessions with Take-Profit and Stop-Loss bounds.
   * Supports 2-outcome (win/loss) and optional 3-outcome (win/bothWin/loss) cycles.
   *
   * @param {Object} params
   * @param {number} [params.winProb=0.5] - Probability of a single-leg win (0..1)
   * @param {number} [params.winNet=1] - Net P&L on single-leg win
   * @param {number} [params.lossNet=-1] - Net P&L on a losing cycle
   * @param {number} [params.bothWinProb=0] - Optional probability of both legs winning (0..1)
   * @param {number} [params.bothWinNet=0] - Net P&L when both legs win
   * @param {number} [params.takeProfit=15] - Take-profit target
   * @param {number} [params.stopLoss=20] - Stop-loss threshold (positive or negative magnitude)
   * @param {number} [params.sessions=1000]
   * @param {number} [params.maxCyclesPerSession=500]
   * @param {number|null} [params.seed=null]
   * @returns {Object}
   */
  function runMonteCarloSessions({
    winProb = 0.5,
    winNet = 1,
    lossNet = -1,
    bothWinProb = 0,
    bothWinNet = 0,
    takeProfit = 15,
    stopLoss = 20,
    sessions = 1000,
    maxCyclesPerSession = 500,
    seed = null
  } = {}) {
    const numSessions = Math.max(1, Math.floor(Number(sessions) || 1000));
    const maxCycles = Math.max(1, Math.floor(Number(maxCyclesPerSession) || 500));
    const pWin = Math.max(0, Math.min(1, Number(winProb) || 0));
    const pBoth = Math.max(0, Math.min(1 - pWin, Number(bothWinProb) || 0));
    const wNet = Number(winNet) || 0;
    const bNet = Number(bothWinNet) || 0;
    const lNet = Number(lossNet) || 0;
    const tp = Math.abs(Number(takeProfit) || 0);
    const sl = -Math.abs(Number(stopLoss) || 0);

    const rng = (seed !== null && seed !== undefined)
      ? createSeededRng(seed)
      : Math.random;

    let tpHits = 0;
    let slHits = 0;
    let timeouts = 0;
    let totalNetPnl = 0;
    let totalCycles = 0;
    let totalMaxDrawdown = 0;
    let profitableSessions = 0;
    const finalPnls = [];

    for (let s = 0; s < numSessions; s += 1) {
      let pnl = 0;
      let peak = 0;
      let maxDd = 0;
      let cycles = 0;
      let outcome = 'timeout';

      while (cycles < maxCycles) {
        cycles += 1;
        const r = rng();
        if (r < pWin) {
          pnl += wNet;
        } else if (r < pWin + pBoth) {
          pnl += bNet;
        } else {
          pnl += lNet;
        }

        if (pnl > peak) peak = pnl;
        const dd = peak - pnl;
        if (dd > maxDd) maxDd = dd;

        if (tp > 0 && pnl >= tp - EPSILON) {
          outcome = 'take_profit';
          break;
        }
        if (sl < 0 && pnl <= sl + EPSILON) {
          outcome = 'stop_loss';
          break;
        }
      }

      if (outcome === 'take_profit') tpHits += 1;
      else if (outcome === 'stop_loss') slHits += 1;
      else timeouts += 1;

      if (pnl > EPSILON) profitableSessions += 1;
      totalNetPnl += pnl;
      totalCycles += cycles;
      totalMaxDrawdown += maxDd;
      finalPnls.push(pnl);
    }

    finalPnls.sort((a, b) => a - b);
    const mid = Math.floor(finalPnls.length / 2);
    const medianSessionPnl = finalPnls.length % 2 === 0
      ? (finalPnls[mid - 1] + finalPnls[mid]) / 2
      : finalPnls[mid];

    return {
      sessions: numSessions,
      tpHits,
      slHits,
      timeouts,
      tpHitRatePct: cleanFloat((tpHits / numSessions) * 100),
      slHitRatePct: cleanFloat((slHits / numSessions) * 100),
      timeoutRatePct: cleanFloat((timeouts / numSessions) * 100),
      profitableSessionsPct: cleanFloat((profitableSessions / numSessions) * 100),
      expectedSessionPnl: cleanFloat(totalNetPnl / numSessions),
      medianSessionPnl: cleanFloat(medianSessionPnl),
      totalNetPnl: cleanFloat(totalNetPnl),
      avgCyclesPerSession: cleanFloat(totalCycles / numSessions),
      avgMaxDrawdown: cleanFloat(totalMaxDrawdown / numSessions),
      seed: (seed !== null && seed !== undefined) ? seed : null
    };
  }

  /**
   * Convert duration + unit into a comparable monotonic scalar for tie-breaking shortest first.
   * @param {number} duration
   * @param {string} [durationUnit='t']
   * @returns {number}
   */
  function durationSortWeight(duration, durationUnit = 't') {
    const unit = String(durationUnit || 't').toLowerCase();
    const factor = UNIT_MS_WEIGHT[unit] || 1;
    const d = Number(duration);
    return Number.isFinite(d) ? d * factor : Infinity;
  }

  /**
   * Evaluate and rank scanned dual-leg proposal pairs best-first.
   *
   * @param {Array<Object>} candidates
   * @param {Object} [options]
   * @param {number} [options.minNetProfitPct=0.01]
   * @param {boolean} [options.allowOverlap=false]
   * @param {string} [options.sortBy='roi'] - 'efficiency' | 'roi' | 'win_rate'
   * @param {string} [options.currency='USD']
   * @returns {{ best: Object|null, profitableCandidates: Array<Object>, allCandidates: Array<Object> }}
   */
  function rankScannedPairs(candidates = [], options = {}) {
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return { best: null, profitableCandidates: [], allCandidates: [] };
    }

    const {
      minNetProfitPct = 0.01,
      allowOverlap = false,
      sortBy = 'roi',
      currency: defaultCurrency = 'USD'
    } = options || {};

    const sortMode = String(sortBy || 'roi').toLowerCase();

    const annotated = candidates.map((candidate) => {
      const curr = (candidate && candidate.currency) || defaultCurrency;
      const payoff = evaluateDualLegPayoff({
        legA: candidate && candidate.legA,
        legB: candidate && candidate.legB,
        pairType: candidate && candidate.pairType,
        minNetProfitPct,
        allowOverlap,
        currency: curr
      });
      const efficiency = computeStepIndexEfficiency({
        durationTicks: (candidate && candidate.duration) || 1,
        payoutA: payoff.payoutA,
        payoutB: payoff.payoutB,
        totalStake: payoff.totalStake,
        pairType: (candidate && candidate.pairType) || 'rise_fall'
      });
      const effPct = (candidate && candidate.efficiencyPct != null)
        ? Number(candidate.efficiencyPct)
        : efficiency.efficiencyPct;
      const winPct = (candidate && candidate.winRatePct != null)
        ? Number(candidate.winRatePct)
        : efficiency.winRatePct;

      return Object.assign({}, candidate, {
        currency: payoff.currency,
        payoff,
        efficiency: Object.assign({}, efficiency, {
          efficiencyPct: effPct,
          winRatePct: winPct
        }),
        profitable: payoff.passesProfitGate
      });
    });

    annotated.sort((a, b) => {
      if (a.profitable !== b.profitable) {
        return a.profitable ? -1 : 1;
      }
      if (sortMode === 'efficiency') {
        if (Math.abs(b.efficiency.efficiencyPct - a.efficiency.efficiencyPct) > EPSILON) {
          return b.efficiency.efficiencyPct - a.efficiency.efficiencyPct;
        }
        if (Math.abs(b.payoff.minSingleLegRoiPct - a.payoff.minSingleLegRoiPct) > EPSILON) {
          return b.payoff.minSingleLegRoiPct - a.payoff.minSingleLegRoiPct;
        }
      } else if (sortMode === 'win_rate') {
        if (Math.abs(b.efficiency.winRatePct - a.efficiency.winRatePct) > EPSILON) {
          return b.efficiency.winRatePct - a.efficiency.winRatePct;
        }
        if (Math.abs(b.efficiency.efficiencyPct - a.efficiency.efficiencyPct) > EPSILON) {
          return b.efficiency.efficiencyPct - a.efficiency.efficiencyPct;
        }
      } else {
        if (b.payoff.minSingleLegRoiPct !== a.payoff.minSingleLegRoiPct) {
          return b.payoff.minSingleLegRoiPct - a.payoff.minSingleLegRoiPct;
        }
      }
      return durationSortWeight(a.duration, a.durationUnit) - durationSortWeight(b.duration, b.durationUnit);
    });

    const profitableCandidates = annotated.filter((c) => c.profitable);
    const best = profitableCandidates.length > 0 ? profitableCandidates[0] : null;

    return {
      best,
      profitableCandidates,
      allCandidates: annotated
    };
  }

  /**
   * Return smart tick duration candidates filtered to [minTicks, maxTicks],
   * prioritizing even ticks first ([2, 4, 6, 8, 10, 1, 3, 5, 7, 9]) for Step Index Rise/Fall.
   *
   * @param {number} [minTicks=1]
   * @param {number} [maxTicks=10]
   * @param {string} [pairType='rise_fall']
   * @returns {Array<number>}
   */
  function getCandidateTickDurations(minTicks = 1, maxTicks = 10, pairType = 'rise_fall') {
    const min = Math.max(1, Math.floor(Number(minTicks) || 1));
    const max = Math.max(min, Math.floor(Number(maxTicks) || 10));
    const priorityOrder = [2, 4, 6, 8, 10, 1, 3, 5, 7, 9];

    if (max > 10) {
      for (let t = 12; t <= max; t += 2) priorityOrder.push(t);
      for (let t = 11; t <= max; t += 2) priorityOrder.push(t);
    }

    // Even ticks are favored on Step Index Rise/Fall; also valid for other pairTypes after range filtering
    void pairType;
    return priorityOrder.filter((t) => t >= min && t <= max);
  }

  /**
   * Clamp a stake value cleanly to an optional [minStake, maxStake] range in currency minor units.
   * If minStake > maxStake due to caller mismatch, prefers maxStake.
   *
   * @param {number} value
   * @param {Object} [options]
   * @param {number} [options.minStake=0]
   * @param {number} [options.maxStake=Infinity]
   * @param {string} [options.currency='USD']
   * @returns {number}
   */
  function clampStakeToRange(value, { minStake = 0, maxStake = Infinity, currency = 'USD' } = {}) {
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const raw = Number(value);
    let clamped = roundCurrency(Number.isFinite(raw) ? Math.max(0, raw) : 0, curr);
    const minNum = Number(minStake);
    const maxNum = Number(maxStake);
    const floor = (minStake != null && minStake !== '' && Number.isFinite(minNum) && minNum > 0)
      ? roundCurrency(minNum, curr)
      : 0;
    const cap = (maxStake != null && maxStake !== '' && Number.isFinite(maxNum) && maxNum > 0)
      ? roundCurrency(maxNum, curr)
      : Infinity;

    if (floor > 0 && clamped < floor) {
      clamped = floor;
    }
    if (Number.isFinite(cap) && clamped > cap) {
      clamped = cap;
    }
    return clamped;
  }

  /**
   * Compute the next cycle's stake based on progression strategy ('fixed', 'paroli', 'smart_recovery').
   *
   * @param {Object} params
   * @returns {{ stake: number, recoveryStep: number, paroliStep: number, strategy: string }}
   */
  function computeNextStake({
    strategy = 'fixed',
    baseStake = 1,
    currentStake,
    lastOutcome = null,
    consecutiveWins = 0,
    consecutiveLosses = 0,
    cumulativeLoss = 0,
    lastPayoutRatio = 1.9,
    maxRecoverySteps = 2,
    recoveryStep = 0,
    paroliSteps = 3,
    minStake = 0,
    maxStake = Infinity,
    currency = 'USD'
  } = {}) {
    void consecutiveLosses;
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const strat = String(strategy || 'fixed').toLowerCase();
    const base = roundCurrency(Math.max(0, Number(baseStake) || 0), curr);
    const currStake = roundCurrency(
      Math.max(0, Number(currentStake != null ? currentStake : base) || 0),
      curr
    );
    const clampedBase = clampStakeToRange(base, { minStake, maxStake, currency: curr });
    const ratio = (Number.isFinite(Number(lastPayoutRatio)) && Number(lastPayoutRatio) > 0)
      ? Number(lastPayoutRatio)
      : 1.9;

    if (strat === 'paroli') {
      const maxSteps = Math.max(1, Math.floor(Number(paroliSteps) || 3));
      const wins = Math.max(0, Math.floor(Number(consecutiveWins) || 0));
      if (lastOutcome === 'win' && wins < maxSteps) {
        const compounded = currStake * Math.min(2, ratio);
        const stake = clampStakeToRange(compounded, { minStake, maxStake, currency: curr });
        return {
          stake,
          recoveryStep: 0,
          paroliStep: wins,
          strategy: 'paroli'
        };
      }
      return {
        stake: clampedBase,
        recoveryStep: 0,
        paroliStep: 0,
        strategy: 'paroli'
      };
    }

    if (strat === 'smart_recovery') {
      const maxRec = Math.max(0, Math.floor(Number(maxRecoverySteps) || 0));
      const recStep = Math.max(0, Math.floor(Number(recoveryStep) || 0));
      if (lastOutcome === 'loss' && recStep < maxRec) {
        const netRate = Math.max(0.25, ratio - 1);
        const loss = Math.max(0, Number(cumulativeLoss) || 0);
        const needed = (loss + base * 0.25) / netRate;
        const stake = clampStakeToRange(Math.max(base, needed), { minStake, maxStake, currency: curr });
        return {
          stake,
          recoveryStep: recStep + 1,
          paroliStep: 0,
          strategy: 'smart_recovery'
        };
      }
      return {
        stake: clampedBase,
        recoveryStep: 0,
        paroliStep: 0,
        strategy: 'smart_recovery'
      };
    }

    return {
      stake: clampedBase,
      recoveryStep: 0,
      paroliStep: 0,
      strategy: 'fixed'
    };
  }

  /**
   * Evaluate session risk limits: loss limit, take-profit, trailing profit lock, and max consecutive losses.
   *
   * @param {Object} params
   * @returns {{ blocked: boolean, reason: string|null, message: string, peakSessionPnl: number }}
   */
  function evaluateSessionGuard({
    sessionPnl = 0,
    peakSessionPnl = 0,
    lossLimit = 0,
    takeProfit = 0,
    trailingStop = 0,
    consecutiveLosses = 0,
    maxConsecutiveLosses = 0,
    currency = 'USD'
  } = {}) {
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const pnl = roundCurrency(Number(sessionPnl) || 0, curr);
    const prevPeak = roundCurrency(Number(peakSessionPnl) || 0, curr);
    const nextPeak = Math.max(prevPeak, pnl);

    if (lossLimit > 0 && pnl <= -roundCurrency(Math.abs(lossLimit), curr) + EPSILON) {
      return {
        blocked: true,
        reason: 'loss_limit',
        message: `Session loss limit reached (${formatMoney(pnl, curr, true)} <= -${formatMoney(Math.abs(lossLimit), curr)}).`,
        peakSessionPnl: nextPeak
      };
    }

    if (takeProfit > 0 && pnl >= roundCurrency(takeProfit, curr) - EPSILON) {
      return {
        blocked: true,
        reason: 'take_profit',
        message: `Take-profit target reached (${formatMoney(pnl, curr, true)} >= ${formatMoney(takeProfit, curr)}).`,
        peakSessionPnl: nextPeak
      };
    }

    if (
      trailingStop > 0
      && nextPeak >= trailingStop - EPSILON
      && roundCurrency(nextPeak - pnl, curr) >= roundCurrency(trailingStop, curr) - EPSILON
    ) {
      return {
        blocked: true,
        reason: 'trailing_stop',
        message: `Trailing profit lock triggered (peak ${formatMoney(nextPeak, curr, true)}, pullback ${formatMoney(nextPeak - pnl, curr)}).`,
        peakSessionPnl: nextPeak
      };
    }

    if (maxConsecutiveLosses > 0 && consecutiveLosses >= maxConsecutiveLosses) {
      return {
        blocked: true,
        reason: 'consecutive_losses',
        message: `Max consecutive losses reached (${consecutiveLosses}/${maxConsecutiveLosses}).`,
        peakSessionPnl: nextPeak
      };
    }

    return {
      blocked: false,
      reason: null,
      message: 'Session within risk limits.',
      peakSessionPnl: nextPeak
    };
  }

  /**
   * Determine the decimal places corresponding to a pipSize (e.g., 0.1 -> 1, 0.01 -> 2).
   * @param {number} [pipSize=0.1]
   * @returns {number}
   */
  function getPipDecimals(pipSize = 0.1) {
    const p = Number(pipSize);
    if (!Number.isFinite(p) || p <= 0) return 1;
    if (p >= 1) return 0;
    const str = p.toString();
    if (str.includes('e-')) {
      return Math.max(0, Number(str.split('e-')[1]) || 0);
    }
    const dotIdx = str.indexOf('.');
    if (dotIdx !== -1) {
      return str.length - dotIdx - 1;
    }
    return Math.max(0, Math.round(-Math.log10(p)));
  }

  /**
   * Extract the last decimal digit of a formatted quote given pipSize.
   * @param {number} quote
   * @param {number} [pipSize=0.1]
   * @returns {number}
   */
  function extractLastDigit(quote, pipSize = 0.1) {
    const decimals = getPipDecimals(pipSize);
    const formatted = Number(quote).toFixed(decimals);
    return Number(formatted.charAt(formatted.length - 1));
  }

  /**
   * Extract a finite numeric quote from a raw number or tick object.
   * @param {number|Object} item
   * @returns {number}
   */
  function toFiniteQuote(item) {
    const raw = (item && typeof item === 'object' && 'quote' in item) ? item.quote : item;
    if (raw === null || raw === undefined || raw === '') return NaN;
    const num = Number(raw);
    return Number.isFinite(num) ? num : NaN;
  }

  /**
   * Compute standard Exponential Moving Average (EMA) series seeded with the SMA
   * of the first `period` values and multiplier k = 2 / (period + 1).
   *
   * @param {Array<number|{quote:number}>} values
   * @param {number} period
   * @returns {Array<number|null>}
   */
  function computeEmaSeries(values, period) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const p = Math.floor(Number(period));
    const len = values.length;
    const out = new Array(len).fill(null);
    if (!Number.isFinite(p) || p < 1 || len < p) {
      return out;
    }

    let sum = 0;
    for (let i = 0; i < p; i += 1) {
      const v = toFiniteQuote(values[i]);
      if (!Number.isFinite(v)) return out;
      sum += v;
    }

    let ema = sum / p;
    out[p - 1] = ema;

    const k = 2 / (p + 1);
    for (let i = p; i < len; i += 1) {
      const v = toFiniteQuote(values[i]);
      if (!Number.isFinite(v)) return out;
      ema = v * k + ema * (1 - k);
      out[i] = ema;
    }

    return out;
  }

  /**
   * Compute tick Relative Strength Index (RSI) over the last `period` price changes.
   * Returns 0..100, or null if fewer than `period + 1` valid values are provided.
   *
   * @param {Array<number|{quote:number}>} values
   * @param {number} [period=7]
   * @returns {number|null}
   */
  function computeRsi(values, period = 7) {
    const p = Math.floor(Number(period));
    if (!Array.isArray(values) || !Number.isFinite(p) || p < 1 || values.length < p + 1) {
      return null;
    }

    let gainSum = 0;
    let lossSum = 0;
    const start = values.length - p;
    for (let i = start; i < values.length; i += 1) {
      const curr = toFiniteQuote(values[i]);
      const prev = toFiniteQuote(values[i - 1]);
      if (!Number.isFinite(curr) || !Number.isFinite(prev)) {
        return null;
      }
      const delta = curr - prev;
      if (delta > 0) {
        gainSum += delta;
      } else if (delta < 0) {
        lossSum += -delta;
      }
    }

    const avgGain = gainSum / p;
    const avgLoss = lossSum / p;
    if (avgGain === 0 && avgLoss === 0) return 50;
    if (avgLoss === 0 && avgGain > 0) return 100;

    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  /**
   * Compute sample Pearson autocorrelation of tick-to-tick returns (delta_t = values[t] - values[t-1])
   * at a given positive lag.
   *
   * @param {Array<number|{quote:number}>} values
   * @param {number} [lag=1]
   * @returns {{ lag: number, r: number, n: number }}
   */
  function computeLagAutocorrelation(values, lag = 1) {
    const k = Math.max(1, Math.floor(Number(lag) || 1));
    if (!Array.isArray(values) || values.length < 2) {
      return { lag: k, r: 0, n: 0 };
    }

    const deltas = [];
    for (let t = 1; t < values.length; t += 1) {
      const curr = toFiniteQuote(values[t]);
      const prev = toFiniteQuote(values[t - 1]);
      if (!Number.isFinite(curr) || !Number.isFinite(prev)) {
        return { lag: k, r: 0, n: 0 };
      }
      deltas.push(curr - prev);
    }

    const n = deltas.length - k;
    if (n < 2) {
      return { lag: k, r: 0, n: Math.max(0, n) };
    }

    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < n; i += 1) {
      sumX += deltas[i];
      sumY += deltas[i + k];
    }
    const meanX = sumX / n;
    const meanY = sumY / n;

    let cov = 0;
    let varX = 0;
    let varY = 0;
    for (let i = 0; i < n; i += 1) {
      const dx = deltas[i] - meanX;
      const dy = deltas[i + k] - meanY;
      cov += dx * dy;
      varX += dx * dx;
      varY += dy * dy;
    }

    const denom = Math.sqrt(varX * varY);
    if (!(denom > 0) || !Number.isFinite(denom)) {
      return { lag: k, r: 0, n };
    }

    const r = Math.max(-1, Math.min(1, cov / denom));
    return { lag: k, r, n };
  }

  /**
   * Resolve normalized periods, thresholds, and minimum tick lookback for directional triggers.
   *
   * @param {string} type
   * @param {Object} params
   * @returns {Object|null}
   */
  function resolveDirectionalTriggerConfig(type, params = {}) {
    const p = params || {};
    if (type === 'ema_trend') {
      const rawFast = p.emaFastPeriod != null
        ? p.emaFastPeriod
        : (p.triggerParam != null ? p.triggerParam : p.streakLength);
      const fast = (rawFast != null && Number.isFinite(Number(rawFast)))
        ? Math.max(2, Math.min(20, Math.floor(Number(rawFast) || 5)))
        : 5;
      const slow = (p.emaSlowPeriod != null && Number.isFinite(Number(p.emaSlowPeriod)))
        ? Math.max(fast + 1, Math.floor(Number(p.emaSlowPeriod)))
        : Math.max(fast * 2 + 1, Math.min(50, fast * 3));
      return { fast, slow, minTicks: slow + 2 };
    }

    if (type === 'rsi_reversion') {
      let period = 7;
      if (p.rsiPeriod != null && Number.isFinite(Number(p.rsiPeriod))) {
        period = Math.max(2, Math.floor(Number(p.rsiPeriod)));
      } else {
        const rawParam = p.triggerParam != null ? p.triggerParam : p.streakLength;
        if (rawParam != null && Number.isFinite(Number(rawParam))) {
          const cand = Math.floor(Number(rawParam));
          if (cand >= 3 && cand <= 25) {
            period = cand;
          }
        }
      }
      const oversold = (p.rsiOversold != null && Number.isFinite(Number(p.rsiOversold)))
        ? Number(p.rsiOversold)
        : 25;
      const overbought = (p.rsiOverbought != null && Number.isFinite(Number(p.rsiOverbought)))
        ? Number(p.rsiOverbought)
        : 75;
      return { period, oversold, overbought, minTicks: period + 1 };
    }

    if (type === 'momentum_breakout') {
      const rawWin = p.momentumWindow != null
        ? p.momentumWindow
        : (p.triggerParam != null ? p.triggerParam : p.streakLength);
      const win = (rawWin != null && Number.isFinite(Number(rawWin)))
        ? Math.max(3, Math.min(30, Math.floor(Number(rawWin) || 8)))
        : 8;
      return { win, minTicks: win + 1 };
    }

    return null;
  }

  /**
   * Evaluate pluggable entry triggers against a historical or live tick buffer.
   *
   * @param {Object} params
   * @returns {{ triggered: boolean, direction: string|null, reason: string }}
   */
  function evaluateEntryTrigger({
    triggerType = 'immediate',
    ticks = [],
    streakLength,
    squeezeWindow = 10,
    squeezeMaxRange = 0.3,
    digitStreakLength = 4,
    pipSize = 0.1,
    emaFastPeriod,
    emaSlowPeriod,
    rsiPeriod,
    rsiOversold = 25,
    rsiOverbought = 75,
    momentumWindow,
    triggerParam
  } = {}) {
    const type = String(triggerType || 'immediate').toLowerCase();

    if (type === 'immediate') {
      return {
        triggered: true,
        direction: 'both',
        reason: 'Immediate entry'
      };
    }

    if (!Array.isArray(ticks) || ticks.length === 0) {
      return {
        triggered: false,
        direction: null,
        reason: 'No tick data available.'
      };
    }

    if (type === 'tick_streak') {
      const len = Math.max(1, Math.floor(Number(streakLength !== undefined ? streakLength : 3) || 3));
      if (ticks.length < len + 1) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${len + 1} ticks for ${len}-tick streak (have ${ticks.length}).`
        };
      }
      const slice = ticks.slice(-(len + 1));
      let allUp = true;
      let allDown = true;
      for (let i = 1; i < slice.length; i += 1) {
        const delta = Number(slice[i].quote) - Number(slice[i - 1].quote);
        if (!(delta > 0)) allUp = false;
        if (!(delta < 0)) allDown = false;
      }
      if (allUp) {
        return {
          triggered: true,
          direction: 'up',
          reason: `${len} consecutive up ticks detected.`
        };
      }
      if (allDown) {
        return {
          triggered: true,
          direction: 'down',
          reason: `${len} consecutive down ticks detected.`
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `No ${len}-tick directional streak.`
      };
    }

    if (type === 'volatility_squeeze') {
      const win = Math.max(2, Math.floor(Number(squeezeWindow) || 10));
      const maxRange = Number.isFinite(Number(squeezeMaxRange)) ? Number(squeezeMaxRange) : 0.3;
      if (ticks.length < win) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${win} ticks for squeeze window (have ${ticks.length}).`
        };
      }
      const slice = ticks.slice(-win);
      let minQ = Infinity;
      let maxQ = -Infinity;
      for (let i = 0; i < slice.length; i += 1) {
        const q = Number(slice[i].quote);
        if (q < minQ) minQ = q;
        if (q > maxQ) maxQ = q;
      }
      const range = cleanFloat(maxQ - minQ);
      if (range <= maxRange + EPSILON) {
        return {
          triggered: true,
          direction: 'both',
          reason: `Volatility squeeze triggered (range ${range} <= ${maxRange}).`
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `Range ${range} exceeds squeeze max ${maxRange}.`
      };
    }

    if (type === 'digit_streak') {
      const len = Math.max(1, Math.floor(Number(digitStreakLength) || 4));
      if (ticks.length < len) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${len} ticks for digit streak (have ${ticks.length}).`
        };
      }
      const slice = ticks.slice(-len);
      let allEven = true;
      let allOdd = true;
      for (let i = 0; i < slice.length; i += 1) {
        const digit = extractLastDigit(slice[i].quote, pipSize);
        if (digit % 2 === 0) {
          allOdd = false;
        } else {
          allEven = false;
        }
      }
      if (allEven) {
        return {
          triggered: true,
          direction: 'even',
          reason: `${len} consecutive even digits detected.`
        };
      }
      if (allOdd) {
        return {
          triggered: true,
          direction: 'odd',
          reason: `${len} consecutive odd digits detected.`
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `No ${len}-digit even/odd streak.`
      };
    }

    if (type === 'ema_trend') {
      const { fast, slow, minTicks } = resolveDirectionalTriggerConfig('ema_trend', {
        emaFastPeriod,
        emaSlowPeriod,
        triggerParam,
        streakLength
      });

      const quotes = ticks.map(toFiniteQuote);
      if (quotes.length < minTicks) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${minTicks} ticks for EMA(${fast}/${slow}) (have ${quotes.length}).`
        };
      }

      const fastEma = computeEmaSeries(quotes, fast);
      const slowEma = computeEmaSeries(quotes, slow);
      const idx = quotes.length - 1;
      const fastNow = fastEma[idx];
      const fastPrev = fastEma[idx - 1];
      const slowNow = slowEma[idx];
      const slowPrev = slowEma[idx - 1];

      if (!Number.isFinite(fastNow) || !Number.isFinite(fastPrev) || !Number.isFinite(slowNow) || !Number.isFinite(slowPrev)) {
        return {
          triggered: false,
          direction: null,
          reason: `Invalid tick quotes for EMA(${fast}/${slow}).`
        };
      }

      const diffNow = fastNow - slowNow;
      const diffPrev = fastPrev - slowPrev;
      const fastSlope = fastNow - fastPrev;

      if (diffNow > 0 && fastSlope > 0 && diffNow >= diffPrev) {
        return {
          triggered: true,
          direction: 'up',
          reason: `EMA(${fast}/${slow}) bullish momentum (spread +${cleanFloat(diffNow)}).`
        };
      }
      if (diffNow < 0 && fastSlope < 0 && diffNow <= diffPrev) {
        return {
          triggered: true,
          direction: 'down',
          reason: `EMA(${fast}/${slow}) bearish momentum (spread ${cleanFloat(diffNow)}).`
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `EMA(${fast}/${slow}) awaiting directional momentum.`
      };
    }

    if (type === 'rsi_reversion') {
      const { period: effectivePeriod, oversold, overbought, minTicks } = resolveDirectionalTriggerConfig('rsi_reversion', {
        rsiPeriod,
        rsiOversold,
        rsiOverbought,
        triggerParam,
        streakLength
      });

      const quotes = ticks.map(toFiniteQuote);
      if (quotes.length < minTicks) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${minTicks} ticks for RSI(${effectivePeriod}) (have ${quotes.length}).`,
          rsi: null
        };
      }

      const rsi = computeRsi(quotes, effectivePeriod);
      if (rsi === null) {
        return {
          triggered: false,
          direction: null,
          reason: `Invalid tick quotes for RSI(${effectivePeriod}).`,
          rsi: null
        };
      }

      if (rsi <= oversold) {
        return {
          triggered: true,
          direction: 'up',
          reason: `RSI(${effectivePeriod})=${rsi.toFixed(1)} oversold -> Rise/Higher`,
          rsi
        };
      }
      if (rsi >= overbought) {
        return {
          triggered: true,
          direction: 'down',
          reason: `RSI(${effectivePeriod})=${rsi.toFixed(1)} overbought -> Fall/Lower`,
          rsi
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `RSI(${effectivePeriod})=${rsi.toFixed(1)} neutral (${oversold}-${overbought}).`,
        rsi
      };
    }

    if (type === 'momentum_breakout') {
      const { win, minTicks } = resolveDirectionalTriggerConfig('momentum_breakout', {
        momentumWindow,
        triggerParam,
        streakLength
      });

      const quotes = ticks.map(toFiniteQuote);
      if (quotes.length < minTicks) {
        return {
          triggered: false,
          direction: null,
          reason: `Need ${minTicks} ticks for ${win}-tick breakout (have ${quotes.length}).`
        };
      }

      const prior = quotes.slice(-win - 1, -1);
      const latest = quotes[quotes.length - 1];
      const prev = quotes[quotes.length - 2];
      if (!Number.isFinite(latest) || !Number.isFinite(prev) || prior.some((q) => !Number.isFinite(q))) {
        return {
          triggered: false,
          direction: null,
          reason: `Invalid tick quotes for ${win}-tick breakout.`
        };
      }

      const priorHigh = Math.max(...prior);
      const priorLow = Math.min(...prior);
      const range = cleanFloat(priorHigh - priorLow);

      if (latest > priorHigh && latest > prev && range > 0) {
        return {
          triggered: true,
          direction: 'up',
          reason: `Broke ${win}-tick high -> Rise/Higher`
        };
      }
      if (latest < priorLow && latest < prev && range > 0) {
        return {
          triggered: true,
          direction: 'down',
          reason: `Broke ${win}-tick low -> Fall/Lower`
        };
      }
      return {
        triggered: false,
        direction: null,
        reason: `No ${win}-tick breakout.`
      };
    }

    return {
      triggered: false,
      direction: null,
      reason: `Unsupported triggerType: ${triggerType}`
    };
  }

  /**
   * Check whether spot has moved favorably enough after Leg 1 entry to fire Leg 2
   * and lock in a profitable Rise/Fall corridor.
   *
   * @param {Object} params
   * @param {string} params.leg1Direction - 'CALL' | 'PUT' (or 'RISE' | 'FALL')
   * @param {number} params.leg1EntrySpot
   * @param {number} params.currentSpot
   * @param {number} params.minGap
   * @returns {{ ready: boolean, corridorWidth: number }}
   */
  function evaluateGapLockTrigger({
    leg1Direction,
    leg1EntrySpot,
    currentSpot,
    minGap = 0
  } = {}) {
    const dir = String(leg1Direction || '').trim().toUpperCase();
    const entry = Number(leg1EntrySpot);
    const spot = Number(currentSpot);
    const gap = Number(minGap) || 0;

    if (!Number.isFinite(entry) || !Number.isFinite(spot)) {
      return { ready: false, corridorWidth: 0 };
    }

    if (dir === 'CALL' || dir === 'RISE') {
      const corridorWidth = cleanFloat(spot - entry);
      return {
        ready: corridorWidth >= gap - EPSILON,
        corridorWidth
      };
    }

    if (dir === 'PUT' || dir === 'FALL') {
      const corridorWidth = cleanFloat(entry - spot);
      return {
        ready: corridorWidth >= gap - EPSILON,
        corridorWidth
      };
    }

    return { ready: false, corridorWidth: 0 };
  }

  /**
   * Run a non-overlapping cycle backtest over historical ticks ({ epoch, quote }).
   *
   * @param {Object} params
   * @returns {Object}
   */
  function runTickBacktest({
    ticks = [],
    mode = 'dual_rise_fall',
    durationTicks = 2,
    stakeA = 2,
    stakeB = 2,
    payoutMultiplierA,
    payoutMultiplierB = 3.815,
    payoutRatio,
    higherBarrier = 0.5,
    lowerBarrier = -0.5,
    higherBarrierOffset,
    lowerBarrierOffset,
    digitA = 5,
    digitB = 4,
    asymmetricAlign = 'static',
    batchCount = 1,
    triggerType = 'immediate',
    triggerParams = {},
    emaFastPeriod,
    emaSlowPeriod,
    rsiPeriod,
    rsiOversold,
    rsiOverbought,
    momentumWindow,
    invertSignal = false,
    stakeStrategy = 'fixed',
    stakeParams = {},
    lossLimit = 0,
    takeProfit = 0,
    trailingStop = 0,
    maxConsecutiveLosses = 0,
    pipSize = 0.1,
    currency = 'USD'
  } = {}) {
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const dur = Math.max(1, Math.floor(Number(durationTicks) || 1));
    const batches = Math.max(1, Math.floor(Number(batchCount) || 1));
    const backtestMode = String(mode || 'dual_rise_fall').toLowerCase();
    const isSignalMode = backtestMode === 'signal_rise_fall' || backtestMode === 'signal_higher_lower';
    const isSingle = backtestMode === 'single_rise' || backtestMode === 'single_fall' || isSignalMode;
    const alignMode = String(asymmetricAlign || 'static').toLowerCase();

    const baseA = roundCurrency(Math.max(0, Number(stakeA) || 0), curr);
    const baseB = isSingle ? 0 : roundCurrency(Math.max(0, Number(stakeB) || 0), curr);
    const baseTotal = roundCurrency(baseA + baseB, curr);
    const multA = (payoutRatio != null && Number.isFinite(Number(payoutRatio)))
      ? Number(payoutRatio)
      : (payoutMultiplierA != null && Number.isFinite(Number(payoutMultiplierA))
        ? Number(payoutMultiplierA)
        : (isSignalMode ? 1.95 : 3.815));
    const multB = Number(payoutMultiplierB) || 0;
    const overDigit = Number.isFinite(Number(digitA)) ? Number(digitA) : 5;
    const underDigit = Number.isFinite(Number(digitB)) ? Number(digitB) : 4;
    const higherBarrierMag = Math.abs(
      (higherBarrierOffset != null && Number.isFinite(Number(higherBarrierOffset)))
        ? Number(higherBarrierOffset)
        : Number(higherBarrier)
    );
    const lowerBarrierMag = Math.abs(
      (lowerBarrierOffset != null && Number.isFinite(Number(lowerBarrierOffset)))
        ? Number(lowerBarrierOffset)
        : Number(lowerBarrier)
    );
    const shouldInvertSignal = Boolean(invertSignal || (triggerParams && triggerParams.invertSignal));

    const tp = triggerParams || {};
    const effectivePipSize = (tp.pipSize != null)
      ? tp.pipSize
      : pipSize;

    const trigTypeLower = String(triggerType || 'immediate').toLowerCase();
    const streakLen = Math.max(1, Math.floor(tp.streakLength || 3));
    const squeezeWin = Math.max(2, Math.floor(tp.squeezeWindow || 10));
    const digitLen = Math.max(1, Math.floor(tp.digitStreakLength || 4));
    let lookbackNeeded = Math.max(streakLen + 1, squeezeWin, digitLen);

    const baseTriggerParams = {};
    if (emaFastPeriod !== undefined) baseTriggerParams.emaFastPeriod = emaFastPeriod;
    if (emaSlowPeriod !== undefined) baseTriggerParams.emaSlowPeriod = emaSlowPeriod;
    if (rsiPeriod !== undefined) baseTriggerParams.rsiPeriod = rsiPeriod;
    if (rsiOversold !== undefined) baseTriggerParams.rsiOversold = rsiOversold;
    if (rsiOverbought !== undefined) baseTriggerParams.rsiOverbought = rsiOverbought;
    if (momentumWindow !== undefined) baseTriggerParams.momentumWindow = momentumWindow;
    const mergedTriggerOpts = Object.assign(baseTriggerParams, tp);

    const dirTriggerCfg = resolveDirectionalTriggerConfig(trigTypeLower, mergedTriggerOpts);
    if (dirTriggerCfg) {
      lookbackNeeded = Math.max(lookbackNeeded, dirTriggerCfg.minTicks);
    }

    let totalCycles = 0;
    let totalContracts = 0;
    let wins = 0;
    let bothWins = 0;
    let singleWins = 0;
    let losses = 0;
    let bothLosses = 0;
    let ties = 0;

    let netPnl = 0;
    let peakPnl = 0;
    let maxDrawdown = 0;
    let stoppedReason = null;

    let consecutiveWins = 0;
    let consecutiveLosses = 0;
    let cumulativeLoss = 0;
    let recoveryStep = 0;
    let currentTotalStake = baseTotal;
    let lastOutcome = null;

    let defaultWinRatio = 1.9;
    if (stakeParams && stakeParams.lastPayoutRatio != null) {
      defaultWinRatio = Number(stakeParams.lastPayoutRatio) || 1.9;
    } else if (baseTotal > 0) {
      const potA = baseA * multA;
      const potB = isSingle ? 0 : baseB * multB;
      const maxSingle = Math.max(potA, potB);
      if (maxSingle > baseTotal) {
        defaultWinRatio = cleanFloat(maxSingle / baseTotal);
      } else if (!isSingle && (potA + potB) > baseTotal) {
        defaultWinRatio = cleanFloat((potA + potB) / baseTotal);
      }
    }
    let lastPayoutRatio = defaultWinRatio;

    const equityCurve = [0];
    const trades = [];

    if (!Array.isArray(ticks) || ticks.length <= dur) {
      return {
        totalCycles: 0,
        totalContracts: 0,
        wins: 0,
        bothWins: 0,
        singleWins: 0,
        losses: 0,
        bothLosses: 0,
        ties: 0,
        winRatePct: 0,
        netPnl: 0,
        peakPnl: 0,
        maxDrawdown: 0,
        stoppedReason: null,
        equityCurve,
        trades
      };
    }

    let i = 0;
    while (i + dur < ticks.length) {
      const windowSlice = ticks.slice(Math.max(0, i + 1 - lookbackNeeded), i + 1);
      const triggerResult = evaluateEntryTrigger(Object.assign({}, mergedTriggerOpts, {
        triggerType,
        ticks: windowSlice,
        pipSize: effectivePipSize
      }));

      if (!triggerResult.triggered) {
        i += 1;
        continue;
      }

      if (isSignalMode && triggerResult.direction !== 'up' && triggerResult.direction !== 'down') {
        i += 1;
        continue;
      }

      const effectiveSignalDirection = isSignalMode
        ? (shouldInvertSignal
          ? (triggerResult.direction === 'up' ? 'down' : 'up')
          : triggerResult.direction)
        : triggerResult.direction;

      const entryTick = ticks[i];
      const exitTick = ticks[i + dur];
      const entryQuote = Number(entryTick.quote);
      const exitQuote = Number(exitTick.quote);

      const scaleFactor = baseTotal > 0 ? currentTotalStake / baseTotal : 1;
      let cycleStakeA = roundCurrency(baseA * scaleFactor, curr);
      let cycleStakeB = isSingle ? 0 : roundCurrency(currentTotalStake - cycleStakeA, curr);

      if (
        backtestMode === 'dual_even_odd'
        && !isSingle
        && Math.abs(cycleStakeA - cycleStakeB) > EPSILON
        && (alignMode === 'fade_streak' || alignMode === 'follow_streak')
      ) {
        const big = Math.max(cycleStakeA, cycleStakeB);
        const small = Math.min(cycleStakeA, cycleStakeB);
        if (alignMode === 'fade_streak') {
          if (triggerResult.direction === 'even') {
            cycleStakeA = small;
            cycleStakeB = big;
          } else if (triggerResult.direction === 'odd') {
            cycleStakeA = big;
            cycleStakeB = small;
          }
        } else if (alignMode === 'follow_streak') {
          if (triggerResult.direction === 'even') {
            cycleStakeA = big;
            cycleStakeB = small;
          } else if (triggerResult.direction === 'odd') {
            cycleStakeA = small;
            cycleStakeB = big;
          }
        }
      }

      const perBatchStake = roundCurrency(cycleStakeA + cycleStakeB, curr);
      const totalCycleStake = roundCurrency(perBatchStake * batches, curr);

      let legAWon = false;
      let legBWon = false;
      let isTie = false;

      if (backtestMode === 'dual_rise_fall') {
        if (exitQuote > entryQuote) {
          legAWon = true;
        } else if (exitQuote < entryQuote) {
          legBWon = true;
        } else {
          isTie = true;
        }
      } else if (backtestMode === 'dual_rise_fall_equal') {
        if (exitQuote > entryQuote) {
          legAWon = true;
        } else if (exitQuote < entryQuote) {
          legBWon = true;
        } else {
          legAWon = true;
          legBWon = true;
          isTie = true;
        }
      } else if (backtestMode === 'dual_higher_lower') {
        if (exitQuote > entryQuote + Number(higherBarrier)) {
          legAWon = true;
        }
        if (exitQuote < entryQuote + Number(lowerBarrier)) {
          legBWon = true;
        }
      } else if (backtestMode === 'dual_over_under') {
        const lastDigit = extractLastDigit(exitQuote, effectivePipSize);
        if (lastDigit > overDigit) {
          legAWon = true;
        }
        if (lastDigit < underDigit) {
          legBWon = true;
        }
      } else if (backtestMode === 'dual_even_odd') {
        const lastDigit = extractLastDigit(exitQuote, effectivePipSize);
        if (lastDigit % 2 === 0) {
          legAWon = true;
        } else {
          legBWon = true;
        }
      } else if (backtestMode === 'single_rise') {
        if (exitQuote > entryQuote) {
          legAWon = true;
        } else if (exitQuote === entryQuote) {
          isTie = true;
        }
      } else if (backtestMode === 'single_fall') {
        if (exitQuote < entryQuote) {
          legAWon = true;
        } else if (exitQuote === entryQuote) {
          isTie = true;
        }
      } else if (backtestMode === 'signal_rise_fall') {
        if (effectiveSignalDirection === 'up') {
          if (exitQuote > entryQuote) {
            legAWon = true;
          } else if (exitQuote === entryQuote) {
            isTie = true;
          }
        } else if (effectiveSignalDirection === 'down') {
          if (exitQuote < entryQuote) {
            legAWon = true;
          } else if (exitQuote === entryQuote) {
            isTie = true;
          }
        }
      } else if (backtestMode === 'signal_higher_lower') {
        if (effectiveSignalDirection === 'up') {
          if (exitQuote > entryQuote + higherBarrierMag) {
            legAWon = true;
          }
        } else if (effectiveSignalDirection === 'down') {
          if (exitQuote < entryQuote - lowerBarrierMag) {
            legAWon = true;
          }
        }
      }

      const payoutA = legAWon ? roundCurrency(cycleStakeA * multA, curr) : 0;
      const payoutB = (!isSingle && legBWon) ? roundCurrency(cycleStakeB * multB, curr) : 0;
      const totalCyclePayout = roundCurrency((payoutA + payoutB) * batches, curr);
      const cycleNet = roundCurrency(totalCyclePayout - totalCycleStake, curr);

      totalCycles += 1;
      totalContracts += (isSingle ? 1 : 2) * batches;
      if (isTie) ties += 1;

      if (isSingle) {
        if (legAWon) {
          singleWins += 1;
          wins += 1;
        } else {
          bothLosses += 1;
          losses += 1;
        }
      } else {
        if (legAWon && legBWon) {
          bothWins += 1;
          wins += 1;
        } else if (legAWon || legBWon) {
          singleWins += 1;
          if (cycleNet > 0) {
            wins += 1;
          } else {
            losses += 1;
          }
        } else {
          bothLosses += 1;
          losses += 1;
        }
      }

      netPnl = roundCurrency(netPnl + cycleNet, curr);
      peakPnl = roundCurrency(Math.max(peakPnl, netPnl), curr);
      const drawdown = roundCurrency(peakPnl - netPnl, curr);
      maxDrawdown = roundCurrency(Math.max(maxDrawdown, drawdown), curr);
      equityCurve.push(netPnl);

      if (cycleNet > 0) {
        lastOutcome = 'win';
        consecutiveWins += 1;
        consecutiveLosses = 0;
        cumulativeLoss = 0;
        if (totalCycleStake > 0) {
          lastPayoutRatio = cleanFloat(totalCyclePayout / totalCycleStake);
        }
      } else {
        lastOutcome = 'loss';
        consecutiveLosses += 1;
        consecutiveWins = 0;
        cumulativeLoss = roundCurrency(cumulativeLoss + Math.abs(cycleNet), curr);
      }

      if (trades.length >= 200) {
        trades.shift();
      }
      trades.push({
        cycle: totalCycles,
        entryEpoch: entryTick.epoch,
        exitEpoch: exitTick.epoch,
        entrySpot: entryQuote,
        exitSpot: exitQuote,
        stake: totalCycleStake,
        stakeA: cycleStakeA,
        stakeB: cycleStakeB,
        payout: totalCyclePayout,
        netPnl: cycleNet,
        cumulativePnl: netPnl,
        legAWon,
        legBWon,
        isTie,
        batchCount: batches,
        triggerDirection: triggerResult.direction
      });

      const guard = evaluateSessionGuard({
        sessionPnl: netPnl,
        peakSessionPnl: peakPnl,
        lossLimit,
        takeProfit,
        trailingStop,
        consecutiveLosses,
        maxConsecutiveLosses,
        currency: curr
      });
      peakPnl = guard.peakSessionPnl;

      if (guard.blocked) {
        stoppedReason = guard.reason;
        break;
      }

      const nextStakeInfo = computeNextStake(Object.assign({}, stakeParams, {
        strategy: stakeStrategy,
        baseStake: baseTotal,
        currentStake: currentTotalStake,
        lastOutcome,
        consecutiveWins,
        consecutiveLosses,
        cumulativeLoss: roundCurrency(cumulativeLoss / batches, curr),
        lastPayoutRatio,
        recoveryStep,
        currency: curr
      }));

      currentTotalStake = nextStakeInfo.stake;
      recoveryStep = nextStakeInfo.recoveryStep;

      i += dur;
    }

    const winRatePct = totalCycles > 0 ? cleanFloat((wins / totalCycles) * 100) : 0;

    return {
      totalCycles,
      totalContracts,
      wins,
      bothWins,
      singleWins,
      losses,
      bothLosses,
      ties,
      winRatePct,
      netPnl,
      peakPnl,
      maxDrawdown,
      stoppedReason,
      equityCurve,
      trades
    };
  }

  /**
   * Normalize a Deriv symbol token from a shortcode or underlying_symbol field.
   * @param {string} rawSymbol
   * @returns {string}
   */
  function normalizeDerivSymbol(rawSymbol) {
    const sym = String(rawSymbol || '').trim();
    if (!sym) return '';
    const stpMatch = /^STPRNG(\d*)$/i.exec(sym);
    if (stpMatch) {
      return `stpRNG${stpMatch[1]}`;
    }
    return sym;
  }

  /**
   * Parse contract type and symbol from a Deriv contract shortcode.
   * @param {string} shortcode
   * @returns {{ contractType: string, symbol: string }}
   */
  function parseDerivShortcode(shortcode) {
    const code = String(shortcode || '').trim();
    if (!code) return { contractType: '', symbol: '' };
    const tokens = code.split('_');
    const contractType = String(tokens[0] || '').trim().toUpperCase();
    let rawSymbol = String(tokens[1] || '').trim();
    if (rawSymbol === 'R' && /^\d+$/.test(tokens[2] || '')) {
      rawSymbol = `R_${tokens[2]}`;
    }
    return {
      contractType,
      symbol: normalizeDerivSymbol(rawSymbol)
    };
  }

  /**
   * Normalize a Deriv `{ profit_table: 1, description: 1 }` transaction row
   * into a standard ORBIT history record.
   * @param {Object} tx
   * @returns {Object}
   */
  function normalizeDerivProfitTableRow(tx) {
    const row = tx && typeof tx === 'object' ? tx : {};
    const parsed = parseDerivShortcode(row.shortcode);

    const contractId = String(
      row.contract_id != null && row.contract_id !== ''
        ? row.contract_id
        : (row.transaction_id != null ? row.transaction_id : '')
    );

    const rawContractType = row.contract_type != null && String(row.contract_type).trim() !== ''
      ? String(row.contract_type).trim().toUpperCase()
      : parsed.contractType;

    const rawSymbol = row.underlying_symbol || row.symbol || '';
    const symbol = rawSymbol ? normalizeDerivSymbol(rawSymbol) : parsed.symbol;

    const buyPrice = Number.isFinite(Number(row.buy_price)) ? Number(row.buy_price) : 0;
    const sellPrice = Number.isFinite(Number(row.sell_price)) ? Number(row.sell_price) : 0;
    const payout = Number.isFinite(Number(row.payout)) ? Number(row.payout) : 0;

    const hasExplicitProfit = row.profit !== undefined &&
      row.profit !== null &&
      row.profit !== '' &&
      Number.isFinite(Number(row.profit));
    const profit = roundCurrency(hasExplicitProfit ? Number(row.profit) : (sellPrice - buyPrice), 'USD');

    const purchaseTime = Number.isFinite(Number(row.purchase_time)) ? Number(row.purchase_time) : 0;
    const sellTime = Number.isFinite(Number(row.sell_time)) ? Number(row.sell_time) : 0;
    const status = profit > 0 ? 'won' : (profit < 0 ? 'lost' : 'sold');

    return {
      contractId,
      source: 'deriv',
      sourceLabel: 'Deriv Account',
      botId: null,
      botName: '',
      contractType: rawContractType,
      symbol,
      buyPrice,
      sellPrice,
      payout,
      profit,
      purchaseTime,
      sellTime,
      status,
      settled: true,
      longcode: String(row.longcode || '')
    };
  }

  /**
   * Convert an epoch timestamp (seconds or milliseconds) to epoch milliseconds.
   * @param {number|string} ts
   * @returns {number}
   */
  function toEpochMs(ts) {
    const num = Number(ts);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return num > 1e12 ? num : num * 1000;
  }

  /**
   * Filter and sort ORBIT trade history records according to MT4/MT5 tab, source, result, and period filters.
   * @param {Array<Object>} trades
   * @param {Object} [filters]
   * @returns {Array<Object>}
   */
  function filterTradeHistory(trades, filters = {}) {
    if (!Array.isArray(trades)) return [];
    const f = filters && typeof filters === 'object' ? filters : {};
    const tab = f.tab || 'all';
    const source = f.source || 'all';
    const result = f.result || 'all';
    const period = f.period || 'all';
    const nowMs = Number.isFinite(Number(f.nowMs)) ? Number(f.nowMs) : Date.now();

    let dayStartMs = 0;
    if (period === 'today') {
      const dayStart = new Date(nowMs);
      dayStart.setHours(0, 0, 0, 0);
      dayStartMs = dayStart.getTime();
    }
    const sevenDaysAgoMs = nowMs - 7 * 86400000;

    const filtered = trades.filter((t) => {
      if (!t || typeof t !== 'object') return false;
      const isSettled = Boolean(t.settled);

      if (tab === 'live' && isSettled) return false;
      if (tab === 'closed' && !isSettled) return false;

      if (source === 'manual' && t.source !== 'manual') return false;
      if (source === 'bots' && t.source !== 'bot') return false;
      if (typeof source === 'string' && source.indexOf('bot:') === 0) {
        const targetBotId = source.slice(4);
        if (!targetBotId || t.botId !== targetBotId) return false;
      }

      if (result === 'open' && isSettled) return false;
      if (result === 'won' && (!isSettled || t.status !== 'won')) return false;
      if (result === 'lost' && (!isSettled || t.status !== 'lost')) return false;
      if (result === 'sold' && (!isSettled || t.status !== 'sold')) return false;

      if (period === 'session') {
        if (!t.fromSession) return false;
      } else if (period === 'today') {
        const tsMs = toEpochMs(t.sellTime || t.purchaseTime);
        if (tsMs <= 0 || tsMs < dayStartMs) return false;
      } else if (period === '7d') {
        const tsMs = toEpochMs(t.sellTime || t.purchaseTime);
        if (tsMs <= 0 || tsMs < sevenDaysAgoMs) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      const aSettled = Boolean(a.settled);
      const bSettled = Boolean(b.settled);
      if (aSettled !== bSettled) {
        return aSettled ? 1 : -1;
      }
      if (!aSettled) {
        return (Number(b.purchaseTime) || 0) - (Number(a.purchaseTime) || 0);
      }
      const aTime = Number(a.sellTime || a.purchaseTime || 0);
      const bTime = Number(b.sellTime || b.purchaseTime || 0);
      return bTime - aTime;
    });

    return filtered;
  }

  /**
   * Compute MT4/MT5-grade summary statistics over a list of trade records.
   * @param {Array<Object>} trades
   * @param {string} [currency='USD']
   * @returns {Object}
   */
  function computeTradeHistoryStats(trades, currency = 'USD') {
    const list = Array.isArray(trades) ? trades : [];
    const curr = String(currency || 'USD').trim().toUpperCase() || 'USD';

    let openCount = 0;
    let closedCount = 0;
    let wins = 0;
    let losses = 0;
    let breakeven = 0;
    let floatingSum = 0;
    let realizedSum = 0;
    let grossProfitSum = 0;
    let grossLossSum = 0;
    let totalStakeSum = 0;
    let totalPayoutSum = 0;
    let bestTrade = 0;
    let worstTrade = 0;
    let hasClosed = false;

    for (let i = 0; i < list.length; i += 1) {
      const t = list[i];
      if (!t || typeof t !== 'object') continue;

      const stakeVal = t.buyPrice != null ? Number(t.buyPrice) : Number(t.stake);
      if (Number.isFinite(stakeVal)) {
        totalStakeSum += stakeVal;
      }

      const hasProfit = t.profit !== undefined && t.profit !== null && t.profit !== '' && Number.isFinite(Number(t.profit));
      const profitVal = hasProfit ? Number(t.profit) : 0;

      if (!t.settled) {
        openCount += 1;
        if (hasProfit) {
          floatingSum += profitVal;
        }
        const openPayout = Number(t.payout);
        if (Number.isFinite(openPayout)) {
          totalPayoutSum += openPayout;
        }
      } else {
        closedCount += 1;
        if (hasProfit) {
          realizedSum += profitVal;
        }

        const isWin = hasProfit ? profitVal > 0 : t.status === 'won';
        const isLoss = hasProfit ? profitVal < 0 : t.status === 'lost';

        if (isWin) {
          wins += 1;
          if (profitVal > 0) {
            grossProfitSum += profitVal;
          }
          const sellVal = Number(t.sellPrice);
          const payoutVal = Number(t.payout);
          if (t.sellPrice != null && Number.isFinite(sellVal) && sellVal > 0) {
            totalPayoutSum += sellVal;
          } else if (Number.isFinite(payoutVal)) {
            totalPayoutSum += payoutVal;
          }
        } else if (isLoss) {
          losses += 1;
          if (profitVal < 0) {
            grossLossSum += Math.abs(profitVal);
          }
        } else {
          breakeven += 1;
        }

        if (!hasClosed) {
          bestTrade = profitVal;
          worstTrade = profitVal;
          hasClosed = true;
        } else {
          if (profitVal > bestTrade) bestTrade = profitVal;
          if (profitVal < worstTrade) worstTrade = profitVal;
        }
      }
    }

    const totalCount = openCount + closedCount;
    const winRatePct = closedCount > 0 ? cleanFloat((wins / closedCount) * 100) : 0;
    const floatingPnl = roundCurrency(floatingSum, curr);
    const realizedPnl = roundCurrency(realizedSum, curr);
    const netPnl = roundCurrency(realizedPnl + floatingPnl, curr);
    const grossProfit = roundCurrency(grossProfitSum, curr);
    const grossLoss = roundCurrency(grossLossSum, curr);
    const profitFactor = grossLoss > 0
      ? cleanFloat(grossProfit / grossLoss)
      : (grossProfit > 0 ? Infinity : 0);

    return {
      totalCount,
      openCount,
      closedCount,
      wins,
      losses,
      breakeven,
      winRatePct,
      floatingPnl,
      realizedPnl,
      netPnl,
      grossProfit,
      grossLoss,
      profitFactor,
      totalStake: roundCurrency(totalStakeSum, curr),
      totalPayout: roundCurrency(totalPayoutSum, curr),
      bestTrade: hasClosed ? roundCurrency(bestTrade, curr) : 0,
      worstTrade: hasClosed ? roundCurrency(worstTrade, curr) : 0
    };
  }

  /**
   * Neutralize CSV formula injection while preserving valid signed numbers,
   * and escape quotes / wrap fields containing commas, quotes, or newlines.
   * @param {*} value
   * @returns {string}
   */
  function escapeCsvField(value) {
    let str = value == null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(str) && !/^[+-]?\d+(?:\.\d+)?$/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Format an epoch timestamp or string for CSV export.
   * @param {number|string} value
   * @returns {string}
   */
  function formatCsvTimestamp(value) {
    if (value == null || value === '' || value === 0) return '';
    if (typeof value === 'string' && Number.isNaN(Number(value))) {
      return value;
    }
    const ms = toEpochMs(value);
    if (ms <= 0) return '';
    return new Date(ms).toISOString();
  }

  /**
   * Format a numeric amount for CSV output without currency symbols.
   * @param {*} value
   * @param {string} currency
   * @param {boolean} showPlus
   * @returns {string}
   */
  function formatCsvAmount(value, currency, showPlus) {
    if (value == null || value === '') return '';
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    const decimals = getCurrencyDecimals(currency);
    const rounded = roundCurrency(num, currency);
    const prefix = showPlus && rounded > 0 ? '+' : '';
    return `${prefix}${rounded.toFixed(decimals)}`;
  }

  /**
   * Generate an MT4/MT5-style CSV string with safe quoting and formula-injection neutralization.
   * @param {Array<Object>} trades
   * @returns {string}
   */
  function formatTradesCsv(trades) {
    const headers = [
      'Contract ID',
      'Open Time',
      'Close Time',
      'Source',
      'Symbol',
      'Type',
      'Entry Spot',
      'Exit/Current Spot',
      'Barrier',
      'Stake',
      'Payout',
      'Status',
      'Profit'
    ];
    const lines = [headers.join(',')];
    if (!Array.isArray(trades)) {
      return lines[0];
    }

    for (let i = 0; i < trades.length; i += 1) {
      const t = trades[i];
      if (!t || typeof t !== 'object') continue;
      const curr = t.currency || 'USD';
      const isSettled = Boolean(t.settled);
      const sourceText = t.sourceLabel || (
        t.source === 'bot'
          ? (t.botName || 'Bot')
          : (t.source === 'manual' ? 'Manual' : (t.source || ''))
      );
      const closeTimeRaw = isSettled ? (t.sellTime || t.closeTime || '') : '';
      const payoutRaw = t.payout != null && t.payout !== ''
        ? t.payout
        : (isSettled ? t.sellPrice : '');

      const row = [
        t.contractId != null ? t.contractId : (t.contract_id != null ? t.contract_id : ''),
        formatCsvTimestamp(t.purchaseTime || t.openTime),
        formatCsvTimestamp(closeTimeRaw),
        sourceText,
        t.symbol || '',
        t.contractType || t.contract_type || '',
        t.entrySpot != null ? t.entrySpot : (t.entry_spot != null ? t.entry_spot : ''),
        t.exitSpot != null
          ? t.exitSpot
          : (t.currentSpot != null
            ? t.currentSpot
            : (t.exit_spot != null ? t.exit_spot : (t.spot != null ? t.spot : ''))),
        t.barrier != null ? t.barrier : '',
        formatCsvAmount(t.buyPrice != null ? t.buyPrice : t.stake, curr, false),
        formatCsvAmount(payoutRaw, curr, false),
        t.status || (isSettled ? 'closed' : 'open'),
        formatCsvAmount(t.profit, curr, true)
      ];

      lines.push(row.map(escapeCsvField).join(','));
    }

    return lines.join('\n');
  }

  return {
    CURRENCY_DECIMALS,
    getCurrencyDecimals,
    roundCurrency,
    splitPairStake,
    evaluateDualLegPayoff,
    computeBinomialTieProbability,
    computeStepIndexEfficiency,
    runMonteCarloSessions,
    rankScannedPairs,
    getCandidateTickDurations,
    clampStakeToRange,
    computeNextStake,
    evaluateSessionGuard,
    computeEmaSeries,
    computeRsi,
    computeLagAutocorrelation,
    evaluateEntryTrigger,
    evaluateGapLockTrigger,
    runTickBacktest,
    normalizeDerivProfitTableRow,
    filterTradeHistory,
    computeTradeHistoryStats,
    formatTradesCsv
  };
}));
