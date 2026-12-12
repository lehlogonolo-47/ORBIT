'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const OrbitStrategy = require('../strategy-engine.js');

const {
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
  computeNextStake,
  evaluateSessionGuard,
  evaluateEntryTrigger,
  evaluateGapLockTrigger,
  runTickBacktest,
  normalizeDerivProfitTableRow,
  filterTradeHistory,
  computeTradeHistoryStats,
  formatTradesCsv
} = OrbitStrategy;

// ---------------------------------------------------------------------------
// 0. UMD Dual-Environment Compatibility (Node + Browser window.OrbitStrategy)
// ---------------------------------------------------------------------------
test('UMD module exposes identical API on browser window.OrbitStrategy', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'strategy-engine.js'), 'utf8');
  const fakeWindow = {};
  const sandbox = {
    window: fakeWindow,
    Intl,
    Math,
    Number,
    String,
    Object,
    Array,
    Boolean
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox);

  assert.ok(fakeWindow.OrbitStrategy, 'window.OrbitStrategy should be defined');
  for (const key of Object.keys(OrbitStrategy)) {
    assert.equal(
      typeof fakeWindow.OrbitStrategy[key],
      typeof OrbitStrategy[key],
      `Exported member ${key} should match between Node and Browser`
    );
  }
});

// ---------------------------------------------------------------------------
// 1. Currency & Minor-Unit Math
// ---------------------------------------------------------------------------
test('CURRENCY_DECIMALS & getCurrencyDecimals resolve crypto, fiat, and fallback codes', () => {
  assert.equal(CURRENCY_DECIMALS.BTC, 8);
  assert.equal(CURRENCY_DECIMALS.XRP, 6);
  assert.equal(CURRENCY_DECIMALS.JPY, 0);
  assert.equal(CURRENCY_DECIMALS.USD, 2);
  assert.equal(CURRENCY_DECIMALS.TUSDT, 2);

  assert.equal(getCurrencyDecimals('btc'), 8);
  assert.equal(getCurrencyDecimals('xrp'), 6);
  assert.equal(getCurrencyDecimals('JPY'), 0);
  assert.equal(getCurrencyDecimals('BHD'), 3); // Valid ISO fiat via Intl.NumberFormat
  assert.equal(getCurrencyDecimals('INVALID_CODE'), 2); // Safe fallback
  assert.equal(getCurrencyDecimals(''), 2);
});

test('roundCurrency avoids floating-point drift across currencies', () => {
  assert.equal(roundCurrency(0.1 + 0.2, 'USD'), 0.3);
  assert.equal(roundCurrency(1.005, 'USD'), 1.01);
  assert.equal(roundCurrency(-0.0001, 'USD'), 0); // No -0
  assert.equal(roundCurrency(0.123456789, 'BTC'), 0.12345679);
  assert.equal(roundCurrency(1e-7, 'BTC'), 1e-7);
  assert.equal(roundCurrency(123.6, 'JPY'), 124);
  assert.equal(roundCurrency(NaN, 'USD'), 0);
});

test('splitPairStake handles equal minor-unit splits, odd minor units, asymmetric splits, and min-stake bounds', () => {
  const equal = splitPairStake(4, 'USD');
  assert.deepEqual(equal, { legA: 2, legB: 2, total: 4, valid: true, error: null });

  // Odd minor unit (1.01 -> 0.50 + 0.51 === 1.01)
  const oddCent = splitPairStake(1.01, 'USD');
  assert.equal(oddCent.valid, true);
  assert.equal(oddCent.legA + oddCent.legB, 1.01);
  assert.equal(oddCent.total, 1.01);

  // Asymmetric explicit legs
  const asym = splitPairStake(null, 'USD', 1.25, 2.75);
  assert.deepEqual(asym, { legA: 1.25, legB: 2.75, total: 4, valid: true, error: null });

  // Single custom leg derived from total
  const derivedB = splitPairStake(5, 'USD', 1.5, null);
  assert.deepEqual(derivedB, { legA: 1.5, legB: 3.5, total: 5, valid: true, error: null });

  // Below default USD minimum (0.35 per leg)
  const tooSmallUsd = splitPairStake(0.60, 'USD');
  assert.equal(tooSmallUsd.valid, false);
  assert.ok(tooSmallUsd.error);

  // Crypto 8-decimal minimum (0.00001 per leg)
  const validBtc = splitPairStake(0.00002, 'BTC');
  assert.deepEqual(validBtc, { legA: 0.00001, legB: 0.00001, total: 0.00002, valid: true, error: null });

  const tooSmallBtc = splitPairStake(0.000015, 'BTC');
  assert.equal(tooSmallBtc.valid, false);

  // Custom minLegStake option override
  const customMinFail = splitPairStake(2, 'USD', null, null, { minLegStake: 1.5 });
  assert.equal(customMinFail.valid, false);
});

// ---------------------------------------------------------------------------
// 2. Dual-Leg Payoff Matrix & Profit Gate
// ---------------------------------------------------------------------------
test('evaluateDualLegPayoff: Step 100 2-tick Rise+Fall ($2 + $2 -> $7.63 payout) clears profit gate', () => {
  const res = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 7.63, contractType: 'CALL' },
    legB: { stake: 2, payout: 7.63, contractType: 'PUT' },
    pairType: 'rise_fall',
    currency: 'USD'
  });

  assert.equal(res.totalStake, 4);
  assert.equal(res.legAOnlyNet, 3.63);
  assert.equal(res.legBOnlyNet, 3.63);
  assert.equal(res.legAOnlyRoiPct, 90.75);
  assert.equal(res.minSingleLegNet, 3.63);
  assert.equal(res.minSingleLegRoiPct, 90.75);
  assert.equal(res.bothWinPossible, false);
  assert.equal(res.bothWinNet, null);
  assert.equal(res.bothLoseNet, -4);
  assert.equal(res.singleLegProfitable, true);
  assert.equal(res.passesProfitGate, true);
  assert.equal(res.status, 'profitable_single');
  assert.match(res.summary, /\+\$3\.63/);
  assert.match(res.summary, /\+90\.8%/);
});

test('evaluateDualLegPayoff: 1-tick Equal Rise+Fall ($2 + $2 -> $3.90 payout) fails profit gate', () => {
  const res = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 3.90, contractType: 'CALL' },
    legB: { stake: 2, payout: 3.90, contractType: 'PUT' },
    pairType: 'rise_fall',
    currency: 'USD'
  });

  assert.equal(res.totalStake, 4);
  assert.equal(res.minSingleLegNet, -0.1);
  assert.equal(res.minSingleLegRoiPct, -2.5);
  assert.equal(res.bothWinPossible, false);
  assert.equal(res.singleLegProfitable, false);
  assert.equal(res.passesProfitGate, false);
  assert.equal(res.status, 'unprofitable');
  assert.match(res.summary, /-\$0\.10/);
});

test('evaluateDualLegPayoff: Overlapping Higher/Lower barriers (-0.30 / +0.30) detect bothWinPossible', () => {
  const overlap = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 3.50, contractType: 'CALL', barrier: '-0.30' },
    legB: { stake: 2, payout: 3.50, contractType: 'PUT', barrier: '+0.30' },
    pairType: 'higher_lower',
    allowOverlap: true,
    currency: 'USD'
  });

  assert.equal(overlap.bothWinPossible, true);
  assert.equal(overlap.bothWinNet, 3); // 3.50 + 3.50 - 4.00
  assert.equal(overlap.singleLegProfitable, false);
  assert.equal(overlap.passesProfitGate, true);
  assert.equal(overlap.status, 'profitable_overlap');

  // Non-overlapping strangle (+0.50 Higher / -0.50 Lower)
  const strangle = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 5.50, contractType: 'CALL', barrier: '+0.50' },
    legB: { stake: 2, payout: 5.50, contractType: 'PUT', barrier: '-0.50' },
    pairType: 'higher_lower',
    currency: 'USD'
  });

  assert.equal(strangle.bothWinPossible, false);
  assert.equal(strangle.bothWinNet, null);
  assert.equal(strangle.singleLegProfitable, true);
  assert.equal(strangle.passesProfitGate, true);
  assert.equal(strangle.status, 'profitable_single');
});

// ---------------------------------------------------------------------------
// 3. Auto-Scanner Proposal Ranker & Candidate Tick Durations
// ---------------------------------------------------------------------------
test('rankScannedPairs ranks 2-tick profitable pair above 1-tick, 3-tick, and 4-tick candidates', () => {
  const candidates = [
    {
      duration: 1,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 3.90, contractType: 'CALL' },
      legB: { stake: 2, payout: 3.90, contractType: 'PUT' }
    },
    {
      duration: 3,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 3.88, contractType: 'CALL' },
      legB: { stake: 2, payout: 3.88, contractType: 'PUT' }
    },
    {
      duration: 4,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 7.63, contractType: 'CALL' },
      legB: { stake: 2, payout: 7.63, contractType: 'PUT' }
    },
    {
      duration: 2,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 7.63, contractType: 'CALL' },
      legB: { stake: 2, payout: 7.63, contractType: 'PUT' }
    }
  ];

  const ranked = rankScannedPairs(candidates, { minNetProfitPct: 50, currency: 'USD' });
  assert.equal(ranked.profitableCandidates.length, 2);
  assert.equal(ranked.best.duration, 2); // Same ROI as 4-tick, shorter duration wins tie-break
  assert.equal(ranked.allCandidates[0].duration, 2);
  assert.equal(ranked.allCandidates[1].duration, 4);
  assert.equal(ranked.allCandidates[2].profitable, false);

  const nonePassing = rankScannedPairs([candidates[0]], { minNetProfitPct: 10 });
  assert.equal(nonePassing.best, null);
  assert.equal(nonePassing.profitableCandidates.length, 0);
});

test('getCandidateTickDurations puts even ticks first and filters to [minTicks, maxTicks]', () => {
  assert.deepEqual(getCandidateTickDurations(1, 10, 'rise_fall'), [2, 4, 6, 8, 10, 1, 3, 5, 7, 9]);
  assert.deepEqual(getCandidateTickDurations(2, 6, 'rise_fall'), [2, 4, 6, 3, 5]);
  assert.deepEqual(getCandidateTickDurations(5, 8, 'higher_lower'), [6, 8, 5, 7]);
});

// ---------------------------------------------------------------------------
// 4. Stake Progression Engines (Fixed, Paroli, Capped Smart Recovery)
// ---------------------------------------------------------------------------
test('computeNextStake: fixed strategy always returns baseStake', () => {
  const res = computeNextStake({
    strategy: 'fixed',
    baseStake: 2,
    currentStake: 8,
    lastOutcome: 'loss',
    consecutiveLosses: 4,
    cumulativeLoss: 20
  });
  assert.deepEqual(res, { stake: 2, recoveryStep: 0, paroliStep: 0, strategy: 'fixed' });
});

test('computeNextStake: Paroli compounds wins up to paroliSteps then resets cleanly, and resets on loss', () => {
  // Win 1 (< 3 steps): compounds 2 * 1.9 = 3.80
  const w1 = computeNextStake({
    strategy: 'paroli',
    baseStake: 2,
    currentStake: 2,
    lastOutcome: 'win',
    consecutiveWins: 1,
    lastPayoutRatio: 1.9,
    paroliSteps: 3,
    maxStake: 20
  });
  assert.equal(w1.stake, 3.8);
  assert.equal(w1.paroliStep, 1);

  // Win 2 (< 3 steps): compounds 3.8 * 1.9 = 7.22
  const w2 = computeNextStake({
    strategy: 'paroli',
    baseStake: 2,
    currentStake: w1.stake,
    lastOutcome: 'win',
    consecutiveWins: 2,
    lastPayoutRatio: 1.9,
    paroliSteps: 3,
    maxStake: 20
  });
  assert.equal(w2.stake, 7.22);
  assert.equal(w2.paroliStep, 2);

  // Win 3 (>= 3 steps): locks profit and resets to baseStake
  const w3 = computeNextStake({
    strategy: 'paroli',
    baseStake: 2,
    currentStake: w2.stake,
    lastOutcome: 'win',
    consecutiveWins: 3,
    lastPayoutRatio: 1.9,
    paroliSteps: 3,
    maxStake: 20
  });
  assert.equal(w3.stake, 2);
  assert.equal(w3.paroliStep, 0);

  // Loss resets immediately
  const onLoss = computeNextStake({
    strategy: 'paroli',
    baseStake: 2,
    currentStake: 7.22,
    lastOutcome: 'loss',
    consecutiveWins: 0,
    paroliSteps: 3
  });
  assert.equal(onLoss.stake, 2);
  assert.equal(onLoss.paroliStep, 0);
});

test('computeNextStake: Smart Recovery recovers cumulativeLoss up to maxRecoverySteps, then resets instead of infinite Martingale', () => {
  // Step 0 -> 1
  const r1 = computeNextStake({
    strategy: 'smart_recovery',
    baseStake: 2,
    currentStake: 2,
    lastOutcome: 'loss',
    cumulativeLoss: 2,
    lastPayoutRatio: 1.9,
    maxRecoverySteps: 2,
    recoveryStep: 0,
    maxStake: 50
  });
  // needed = (2 + 2*0.25) / 0.9 = 2.777... -> 2.78
  assert.equal(r1.stake, 2.78);
  assert.equal(r1.recoveryStep, 1);

  // Step 1 -> 2
  const r2 = computeNextStake({
    strategy: 'smart_recovery',
    baseStake: 2,
    currentStake: r1.stake,
    lastOutcome: 'loss',
    cumulativeLoss: 4.78,
    lastPayoutRatio: 1.9,
    maxRecoverySteps: 2,
    recoveryStep: r1.recoveryStep,
    maxStake: 50
  });
  // needed = (4.78 + 0.5) / 0.9 = 5.866... -> 5.87
  assert.equal(r2.stake, 5.87);
  assert.equal(r2.recoveryStep, 2);

  // Step 2 >= maxRecoverySteps (2): MUST reset to baseStake!
  const r3 = computeNextStake({
    strategy: 'smart_recovery',
    baseStake: 2,
    currentStake: r2.stake,
    lastOutcome: 'loss',
    cumulativeLoss: 10.65,
    lastPayoutRatio: 1.9,
    maxRecoverySteps: 2,
    recoveryStep: r2.recoveryStep,
    maxStake: 50
  });
  assert.equal(r3.stake, 2);
  assert.equal(r3.recoveryStep, 0);

  // Respects maxStake cap during recovery
  const capped = computeNextStake({
    strategy: 'smart_recovery',
    baseStake: 2,
    currentStake: 2,
    lastOutcome: 'loss',
    cumulativeLoss: 20,
    lastPayoutRatio: 1.5,
    maxRecoverySteps: 2,
    recoveryStep: 0,
    maxStake: 10
  });
  assert.equal(capped.stake, 10);
});

// ---------------------------------------------------------------------------
// 5. Session Risk & Trailing Profit Guard
// ---------------------------------------------------------------------------
test('evaluateSessionGuard enforces loss_limit, take_profit, trailing_stop, and consecutive_losses', () => {
  const lossBlocked = evaluateSessionGuard({
    sessionPnl: -10,
    peakSessionPnl: 4,
    lossLimit: 10,
    takeProfit: 20
  });
  assert.equal(lossBlocked.blocked, true);
  assert.equal(lossBlocked.reason, 'loss_limit');

  const tpBlocked = evaluateSessionGuard({
    sessionPnl: 20.5,
    peakSessionPnl: 18,
    lossLimit: 10,
    takeProfit: 20
  });
  assert.equal(tpBlocked.blocked, true);
  assert.equal(tpBlocked.reason, 'take_profit');
  assert.equal(tpBlocked.peakSessionPnl, 20.5);

  const trailBlocked = evaluateSessionGuard({
    sessionPnl: 12,
    peakSessionPnl: 18,
    trailingStop: 6
  });
  assert.equal(trailBlocked.blocked, true);
  assert.equal(trailBlocked.reason, 'trailing_stop');

  const streakBlocked = evaluateSessionGuard({
    sessionPnl: -2,
    peakSessionPnl: 2,
    consecutiveLosses: 3,
    maxConsecutiveLosses: 3
  });
  assert.equal(streakBlocked.blocked, true);
  assert.equal(streakBlocked.reason, 'consecutive_losses');

  const ok = evaluateSessionGuard({
    sessionPnl: 5,
    peakSessionPnl: 3,
    lossLimit: 10,
    takeProfit: 20,
    trailingStop: 4,
    consecutiveLosses: 0,
    maxConsecutiveLosses: 3
  });
  assert.equal(ok.blocked, false);
  assert.equal(ok.reason, null);
  assert.equal(ok.peakSessionPnl, 5);
});

// ---------------------------------------------------------------------------
// 6. Pluggable Entry Triggers & Gap-Lock Trigger
// ---------------------------------------------------------------------------
test('evaluateEntryTrigger handles immediate, tick_streak, volatility_squeeze, and digit_streak', () => {
  assert.deepEqual(evaluateEntryTrigger({ triggerType: 'immediate' }), {
    triggered: true,
    direction: 'both',
    reason: 'Immediate entry'
  });

  // Tick streak UP (3 strictly positive deltas -> 4 ticks)
  const upTicks = [
    { epoch: 1, quote: 100.0 },
    { epoch: 2, quote: 100.1 },
    { epoch: 3, quote: 100.2 },
    { epoch: 4, quote: 100.3 }
  ];
  const streakUp = evaluateEntryTrigger({ triggerType: 'tick_streak', ticks: upTicks, streakLength: 3 });
  assert.equal(streakUp.triggered, true);
  assert.equal(streakUp.direction, 'up');

  // Tick streak DOWN
  const downTicks = [
    { epoch: 1, quote: 100.5 },
    { epoch: 2, quote: 100.4 },
    { epoch: 3, quote: 100.3 },
    { epoch: 4, quote: 100.2 }
  ];
  const streakDown = evaluateEntryTrigger({ triggerType: 'tick_streak', ticks: downTicks, streakLength: 3 });
  assert.equal(streakDown.triggered, true);
  assert.equal(streakDown.direction, 'down');

  // Volatility squeeze
  const tightTicks = [100.0, 100.1, 100.0, 100.2, 100.1].map((q, idx) => ({ epoch: idx, quote: q }));
  const squeezePass = evaluateEntryTrigger({
    triggerType: 'volatility_squeeze',
    ticks: tightTicks,
    squeezeWindow: 5,
    squeezeMaxRange: 0.2
  });
  assert.equal(squeezePass.triggered, true);
  assert.equal(squeezePass.direction, 'both');

  const wideTicks = [100.0, 100.5, 100.0, 100.2, 100.1].map((q, idx) => ({ epoch: idx, quote: q }));
  const squeezeFail = evaluateEntryTrigger({
    triggerType: 'volatility_squeeze',
    ticks: wideTicks,
    squeezeWindow: 5,
    squeezeMaxRange: 0.2
  });
  assert.equal(squeezeFail.triggered, false);

  // Digit streak (including trailing .0 precision with pipSize: 0.1)
  const evenDigitTicks = [
    { epoch: 1, quote: 8500.2 },
    { epoch: 2, quote: 8501.0 }, // Must read as "8501.0" -> last digit 0 (even), NOT 1!
    { epoch: 3, quote: 8501.4 },
    { epoch: 4, quote: 8501.8 }
  ];
  const evenStreak = evaluateEntryTrigger({
    triggerType: 'digit_streak',
    ticks: evenDigitTicks,
    digitStreakLength: 4,
    pipSize: 0.1
  });
  assert.equal(evenStreak.triggered, true);
  assert.equal(evenStreak.direction, 'even');

  const oddDigitTicks = [
    { epoch: 1, quote: 8500.1 },
    { epoch: 2, quote: 8500.3 },
    { epoch: 3, quote: 8500.5 },
    { epoch: 4, quote: 8500.7 }
  ];
  const oddStreak = evaluateEntryTrigger({
    triggerType: 'digit_streak',
    ticks: oddDigitTicks,
    digitStreakLength: 4,
    pipSize: 0.1
  });
  assert.equal(oddStreak.triggered, true);
  assert.equal(oddStreak.direction, 'odd');
});

test('evaluateGapLockTrigger detects corridor width for CALL and PUT Leg 1 directions', () => {
  const callReady = evaluateGapLockTrigger({
    leg1Direction: 'CALL',
    leg1EntrySpot: 8500.0,
    currentSpot: 8500.3,
    minGap: 0.3
  });
  assert.equal(callReady.ready, true);
  assert.equal(callReady.corridorWidth, 0.3);

  const callNotReady = evaluateGapLockTrigger({
    leg1Direction: 'CALL',
    leg1EntrySpot: 8500.0,
    currentSpot: 8500.2,
    minGap: 0.3
  });
  assert.equal(callNotReady.ready, false);

  const putReady = evaluateGapLockTrigger({
    leg1Direction: 'PUT',
    leg1EntrySpot: 8500.5,
    currentSpot: 8500.1,
    minGap: 0.3
  });
  assert.equal(putReady.ready, true);
  assert.equal(putReady.corridorWidth, 0.4);
});

// ---------------------------------------------------------------------------
// 7. Real Historical Tick Backtester
// ---------------------------------------------------------------------------
test('runTickBacktest accurately models Step Index ++, --, and +- tie settlements, batch multipliers, and drawdown', () => {
  // Construct 7 ticks (0..6) -> 3 non-overlapping 2-tick cycles:
  // Cycle 1 (0 -> 2): 8500.0 -> 8500.2 (++ Rise wins, +$3.63 * 2 batches = +$7.26)
  // Cycle 2 (2 -> 4): 8500.2 -> 8500.2 (+- Tie! Both lose, -$4.00 * 2 batches = -$8.00)
  // Cycle 3 (4 -> 6): 8500.2 -> 8500.0 (-- Fall wins, +$3.63 * 2 batches = +$7.26)
  const stepTicks = [
    { epoch: 1000, quote: 8500.0 },
    { epoch: 1001, quote: 8500.1 },
    { epoch: 1002, quote: 8500.2 }, // Cycle 1 exit (+0.2 -> Rise win)
    { epoch: 1003, quote: 8500.3 },
    { epoch: 1004, quote: 8500.2 }, // Cycle 2 exit (+0.1, -0.1 -> Tie!)
    { epoch: 1005, quote: 8500.1 },
    { epoch: 1006, quote: 8500.0 }  // Cycle 3 exit (-0.2 -> Fall win)
  ];

  const bt = runTickBacktest({
    ticks: stepTicks,
    mode: 'dual_rise_fall',
    durationTicks: 2,
    stakeA: 2,
    stakeB: 2,
    payoutMultiplierA: 3.815,
    payoutMultiplierB: 3.815,
    batchCount: 2,
    currency: 'USD'
  });

  assert.equal(bt.totalCycles, 3);
  assert.equal(bt.totalContracts, 12); // 3 cycles * 2 legs * 2 batches
  assert.equal(bt.wins, 2);
  assert.equal(bt.singleWins, 2);
  assert.equal(bt.bothWins, 0);
  assert.equal(bt.losses, 1);
  assert.equal(bt.bothLosses, 1);
  assert.equal(bt.ties, 1);
  assert.equal(bt.netPnl, 6.52); // 7.26 - 8.00 + 7.26
  assert.equal(bt.peakPnl, 7.26);
  assert.equal(bt.maxDrawdown, 8);
  assert.deepEqual(bt.equityCurve, [0, 7.26, -0.74, 6.52]);
  assert.equal(bt.stoppedReason, null);
});

test('runTickBacktest handles dual_higher_lower overlap, single_rise, take-profit stop, and 200-trade cap', () => {
  // Overlapping Higher (-0.2) / Lower (+0.2): spot unchanged -> BOTH legs win!
  const flatTicks = [
    { epoch: 1, quote: 100.0 },
    { epoch: 2, quote: 100.05 },
    { epoch: 3, quote: 100.0 },
    { epoch: 4, quote: 100.05 },
    { epoch: 5, quote: 100.0 }
  ];

  const hl = runTickBacktest({
    ticks: flatTicks,
    mode: 'dual_higher_lower',
    durationTicks: 2,
    stakeA: 2,
    stakeB: 2,
    payoutMultiplierA: 1.75,
    payoutMultiplierB: 1.75,
    higherBarrier: -0.2,
    lowerBarrier: 0.2,
    takeProfit: 5,
    currency: 'USD'
  });

  // Cycle 1: both win -> 3.50 + 3.50 - 4.00 = +3.00
  // Cycle 2: both win -> +3.00 -> total +6.00 >= 5 takeProfit -> stops!
  assert.equal(hl.totalCycles, 2);
  assert.equal(hl.bothWins, 2);
  assert.equal(hl.netPnl, 6);
  assert.equal(hl.stoppedReason, 'take_profit');

  // Verify trades cap at 200 entries on long tick series
  const longTicks = Array.from({ length: 500 }, (_, idx) => ({
    epoch: 2000 + idx,
    quote: 500 + (idx % 2 === 0 ? 0.1 : -0.1)
  }));
  const longBt = runTickBacktest({
    ticks: longTicks,
    mode: 'single_rise',
    durationTicks: 1,
    stakeA: 1,
    payoutMultiplierA: 1.95
  });
  assert.equal(longBt.totalCycles, 499);
  assert.equal(longBt.trades.length, 200);
  assert.equal(longBt.trades[0].cycle, 300);
  assert.equal(longBt.trades[199].cycle, 499);
});

test('runTickBacktest supports dual_even_odd, single_fall, digit_streak trigger, and smart_recovery progression', () => {
  const digitTicks = [
    { epoch: 1, quote: 100.2 },
    { epoch: 2, quote: 100.4 },
    { epoch: 3, quote: 100.6 },
    { epoch: 4, quote: 100.8 }, // 4 even digits -> triggers digit_streak
    { epoch: 5, quote: 100.9 }, // +1t exit (odd -> legB wins)
    { epoch: 6, quote: 100.7 },
    { epoch: 7, quote: 100.5 }
  ];

  const eo = runTickBacktest({
    ticks: digitTicks,
    mode: 'dual_even_odd',
    durationTicks: 1,
    stakeA: 2,
    stakeB: 2,
    payoutMultiplierA: 1.95,
    payoutMultiplierB: 1.95,
    triggerType: 'digit_streak',
    triggerParams: { digitStreakLength: 4, pipSize: 0.1 },
    pipSize: 0.1
  });

  assert.equal(eo.totalCycles, 1);
  assert.equal(eo.trades[0].legAWon, false);
  assert.equal(eo.trades[0].legBWon, true);

  const fallTicks = [
    { epoch: 1, quote: 100.5 },
    { epoch: 2, quote: 100.4 }, // win
    { epoch: 3, quote: 100.6 }, // loss -> triggers smart_recovery
    { epoch: 4, quote: 100.3 }  // win with recovery stake
  ];
  const sf = runTickBacktest({
    ticks: fallTicks,
    mode: 'single_fall',
    durationTicks: 1,
    stakeA: 2,
    payoutMultiplierA: 1.95,
    stakeStrategy: 'smart_recovery',
    stakeParams: { maxRecoverySteps: 2, maxStake: 20 }
  });
  assert.equal(sf.totalCycles, 3);
  assert.equal(sf.wins, 2);
  assert.equal(sf.losses, 1);
  assert.ok(sf.trades[2].stake > 2); // Recovery stake stepped up after cycle 2 loss
});

// ---------------------------------------------------------------------------
// 8. Rise/Fall Equal, Default 0.01% Gate, Binomial Ties, Efficiency, Monte Carlo & Sort Modes
// ---------------------------------------------------------------------------
test('evaluateDualLegPayoff supports rise_fall_equal (CALLE+PUTE) and 0.01% default profit gate', () => {
  // Tiny cents profit ($4.02 on $4.00 = +0.50%) passes default 0.01% gate
  const centsPass = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 4.02, contractType: 'CALL' },
    legB: { stake: 2, payout: 4.02, contractType: 'PUT' },
    pairType: 'rise_fall',
    currency: 'USD'
  });
  assert.equal(centsPass.minSingleLegNet, 0.02);
  assert.equal(centsPass.minSingleLegRoiPct, 0.5);
  assert.equal(centsPass.passesProfitGate, true);
  assert.equal(centsPass.status, 'profitable_single');

  // CALLE + PUTE: non-tie returns 1 leg ($2.80 -> -$1.20), tie wins BOTH ($5.60 -> +$1.60)
  const rfe = evaluateDualLegPayoff({
    legA: { stake: 2, payout: 2.80, contractType: 'CALLE' },
    legB: { stake: 2, payout: 2.80, contractType: 'PUTE' },
    pairType: 'rise_fall_equal',
    currency: 'USD'
  });
  assert.equal(rfe.bothWinPossible, true);
  assert.equal(rfe.bothWinNet, 1.6);
  assert.equal(rfe.bothWinRoiPct, 40);
  assert.equal(rfe.minSingleLegNet, -1.2);
  assert.equal(rfe.singleLegProfitable, false);
  assert.equal(rfe.passesProfitGate, true);
  assert.equal(rfe.status, 'profitable_overlap');
});

test('computeBinomialTieProbability returns exact symmetric random-walk tie probabilities', () => {
  assert.equal(computeBinomialTieProbability(0), 0);
  assert.equal(computeBinomialTieProbability(-2), 0);
  assert.equal(computeBinomialTieProbability(1), 0);
  assert.equal(computeBinomialTieProbability(3), 0);
  assert.equal(computeBinomialTieProbability(2), 0.5);
  assert.equal(computeBinomialTieProbability(4), 0.375);
  assert.equal(computeBinomialTieProbability(6), 0.3125);
  assert.equal(computeBinomialTieProbability(8), 0.2734375);
  assert.equal(computeBinomialTieProbability(10), 0.24609375);
});

test('computeStepIndexEfficiency computes EV, efficiency %, house edge %, and win rate for CALL+PUT and CALLE+PUTE', () => {
  const rf2 = computeStepIndexEfficiency({
    durationTicks: 2,
    payoutA: 7.63,
    payoutB: 7.63,
    totalStake: 4,
    pairType: 'rise_fall'
  });
  assert.equal(rf2.tieProb, 0.5);
  assert.equal(rf2.winRatePct, 50);
  assert.equal(rf2.expectedPayout, 3.815);
  assert.equal(rf2.expectedNet, -0.185);
  assert.equal(rf2.efficiencyPct, 95.375);
  assert.equal(rf2.expectedRoiPct, -4.625);
  assert.equal(rf2.houseEdgePct, 4.625);

  const rfe4 = computeStepIndexEfficiency({
    durationTicks: 4,
    payoutA: 2.80,
    payoutB: 2.80,
    totalStake: 4,
    pairType: 'rise_fall_equal'
  });
  // 0.625 * 2.80 + 0.375 * 5.60 = 1.75 + 2.10 = 3.85 -> 96.25% efficiency
  assert.equal(rfe4.tieProb, 0.375);
  assert.equal(rfe4.winRatePct, 37.5);
  assert.equal(rfe4.expectedPayout, 3.85);
  assert.equal(rfe4.efficiencyPct, 96.25);
  assert.equal(rfe4.houseEdgePct, 3.75);
  assert.equal(rfe4.bothWinNet, 1.6);
});

test('rankScannedPairs supports sortBy efficiency, win_rate, and roi', () => {
  const candidates = [
    {
      duration: 2,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 7.63, contractType: 'CALL' },
      legB: { stake: 2, payout: 7.63, contractType: 'PUT' }
    },
    {
      duration: 6,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 5.70, contractType: 'CALL' },
      legB: { stake: 2, payout: 5.70, contractType: 'PUT' }
    },
    {
      duration: 10,
      durationUnit: 't',
      pairType: 'rise_fall',
      legA: { stake: 2, payout: 5.06, contractType: 'CALL' },
      legB: { stake: 2, payout: 5.06, contractType: 'PUT' }
    }
  ];

  // ROI mode: 2-tick (+90.75%) wins
  const byRoi = rankScannedPairs(candidates, { sortBy: 'roi' });
  assert.equal(byRoi.best.duration, 2);

  // Efficiency mode: 6-tick (0.6875 * 5.70 / 4 = 97.96875%) beats 10-tick (95.37%) & 2-tick (95.375%)
  const byEff = rankScannedPairs(candidates, { sortBy: 'efficiency' });
  assert.equal(byEff.best.duration, 6);

  // Win-rate mode: 10-tick (75.39%) wins
  const byWin = rankScannedPairs(candidates, { sortBy: 'win_rate' });
  assert.equal(byWin.best.duration, 10);
});

test('runMonteCarloSessions is deterministic with seed and respects TP/SL bounds', () => {
  const mc1 = runMonteCarloSessions({
    winProb: 0.5,
    winNet: 3.63,
    lossNet: -4.0,
    takeProfit: 15,
    stopLoss: 20,
    sessions: 500,
    maxCyclesPerSession: 400,
    seed: 42
  });
  const mc2 = runMonteCarloSessions({
    winProb: 0.5,
    winNet: 3.63,
    lossNet: -4.0,
    takeProfit: 15,
    stopLoss: 20,
    sessions: 500,
    maxCyclesPerSession: 400,
    seed: 42
  });

  assert.deepEqual(mc1, mc2);
  assert.equal(mc1.sessions, 500);
  assert.equal(mc1.tpHits + mc1.slHits + mc1.timeouts, 500);
  assert.ok(mc1.tpHitRatePct > 30 && mc1.tpHitRatePct < 80);

  // 3-outcome CALLE+PUTE simulation
  const mc3 = runMonteCarloSessions({
    winProb: 0.375,
    winNet: 1.60,
    bothWinProb: 0,
    bothWinNet: 0,
    lossNet: -1.20,
    takeProfit: 15,
    stopLoss: 20,
    sessions: 500,
    maxCyclesPerSession: 400,
    seed: 99
  });
  assert.equal(mc3.tpHits + mc3.slHits + mc3.timeouts, 500);
});

test('runTickBacktest supports dual_rise_fall_equal, dual_over_under, and dual_even_odd asymmetric stakes', () => {
  // 1. dual_rise_fall_equal: tie wins BOTH legs (+$1.60), non-tie returns 1 leg (-$1.20)
  const rfeTicks = [
    { epoch: 1, quote: 8500.0 },
    { epoch: 2, quote: 8500.1 },
    { epoch: 3, quote: 8500.0 }, // Cycle 1 (0->2): tie! both win -> 2.80+2.80-4.00 = +1.60
    { epoch: 4, quote: 8500.1 },
    { epoch: 5, quote: 8500.2 }  // Cycle 2 (2->4): rise! 1 leg wins -> 2.80-4.00 = -1.20
  ];
  const rfeBt = runTickBacktest({
    ticks: rfeTicks,
    mode: 'dual_rise_fall_equal',
    durationTicks: 2,
    stakeA: 2,
    stakeB: 2,
    payoutMultiplierA: 1.4,
    payoutMultiplierB: 1.4
  });
  assert.equal(rfeBt.totalCycles, 2);
  assert.equal(rfeBt.bothWins, 1);
  assert.equal(rfeBt.singleWins, 1);
  assert.equal(rfeBt.wins, 1);
  assert.equal(rfeBt.losses, 1);
  assert.equal(rfeBt.ties, 1);
  assert.equal(rfeBt.netPnl, 0.4);

  // 2. dual_over_under: Over 5 / Under 4 with pipSize 0.1
  const ouTicks = [
    { epoch: 1, quote: 100.0 },
    { epoch: 2, quote: 100.7 }, // digit 7 (>5) -> legA wins (+$0.76)
    { epoch: 3, quote: 100.2 }, // digit 2 (<4) -> legB wins (+$0.76)
    { epoch: 4, quote: 100.5 }  // digit 5 -> both lose (-$4.00)
  ];
  const ouBt = runTickBacktest({
    ticks: ouTicks,
    mode: 'dual_over_under',
    durationTicks: 1,
    stakeA: 2,
    stakeB: 2,
    payoutMultiplierA: 2.38,
    payoutMultiplierB: 2.38,
    digitA: 5,
    digitB: 4,
    pipSize: 0.1
  });
  assert.equal(ouBt.totalCycles, 3);
  assert.equal(ouBt.wins, 2);
  assert.equal(ouBt.losses, 1);
  assert.equal(ouBt.bothLosses, 1);
  assert.equal(ouBt.netPnl, -2.48); // 0.76 + 0.76 - 4.00

  // 3. dual_even_odd asymmetric stakes ($3 Even + $1 Odd, 1.95x) with smart_recovery
  const asymTicks = [
    { epoch: 1, quote: 100.0 },
    { epoch: 2, quote: 100.1 }, // Odd -> $1 leg wins ($1.95 - $4.00 = -$2.05 loss!)
    { epoch: 3, quote: 100.2 }  // Even -> $3 leg wins with recovery scaling!
  ];
  const asymBt = runTickBacktest({
    ticks: asymTicks,
    mode: 'dual_even_odd',
    durationTicks: 1,
    stakeA: 3,
    stakeB: 1,
    payoutMultiplierA: 1.95,
    payoutMultiplierB: 1.95,
    stakeStrategy: 'smart_recovery',
    stakeParams: { maxRecoverySteps: 2, maxStake: 40 },
    pipSize: 0.1
  });
  assert.equal(asymBt.totalCycles, 2);
  assert.equal(asymBt.losses, 1);
  assert.equal(asymBt.wins, 1);
  assert.equal(asymBt.trades[0].stake, 4);
  assert.equal(asymBt.trades[0].netPnl, -2.05);
  assert.ok(asymBt.trades[1].stake > 4);
  assert.ok(asymBt.netPnl > 0);
});

// ---------------------------------------------------------------------------
// 7. MT4/MT5 Trade History Normalization, Filtering, Stats & Safe CSV Export
// ---------------------------------------------------------------------------
test('normalizeDerivProfitTableRow parses Step Index, R_100, and 1HZ100V shortcodes & derives profit/status', () => {
  const stpWin = normalizeDerivProfitTableRow({
    contract_id: 2450192831,
    buy_price: '2.00',
    sell_price: '3.82',
    payout: '3.82',
    purchase_time: 1700000100,
    sell_time: 1700000110,
    shortcode: 'CALL_STPRNG_2_1700000100_2T_S0P_0',
    longcode: 'Win payout if Step Index is strictly higher than entry spot after 2 ticks.'
  });

  assert.equal(stpWin.contractId, '2450192831');
  assert.equal(stpWin.source, 'deriv');
  assert.equal(stpWin.sourceLabel, 'Deriv Account');
  assert.equal(stpWin.botId, null);
  assert.equal(stpWin.botName, '');
  assert.equal(stpWin.contractType, 'CALL');
  assert.equal(stpWin.symbol, 'stpRNG');
  assert.equal(stpWin.buyPrice, 2);
  assert.equal(stpWin.sellPrice, 3.82);
  assert.equal(stpWin.payout, 3.82);
  assert.equal(stpWin.profit, 1.82);
  assert.equal(stpWin.purchaseTime, 1700000100);
  assert.equal(stpWin.sellTime, 1700000110);
  assert.equal(stpWin.status, 'won');
  assert.equal(stpWin.settled, true);
  assert.match(stpWin.longcode, /Step Index/);

  const stp2Tie = normalizeDerivProfitTableRow({
    transaction_id: 998877,
    buy_price: 2,
    sell_price: 2,
    payout: 3.10,
    purchase_time: 1700000200,
    sell_time: 1700000204,
    shortcode: 'CALLE_STPRNG2_2_1700000200_2T_S0P_0'
  });
  assert.equal(stp2Tie.contractId, '998877');
  assert.equal(stp2Tie.contractType, 'CALLE');
  assert.equal(stp2Tie.symbol, 'stpRNG2');
  assert.equal(stp2Tie.profit, 0);
  assert.equal(stp2Tie.status, 'sold');

  const r100Loss = normalizeDerivProfitTableRow({
    contract_id: 556677,
    buy_price: 2,
    sell_price: 0,
    payout: 3.91,
    purchase_time: 1700000300,
    sell_time: 1700000305,
    shortcode: 'DIGITOVER_R_100_2_1700000300_1T_5_0'
  });
  assert.equal(r100Loss.contractType, 'DIGITOVER');
  assert.equal(r100Loss.symbol, 'R_100');
  assert.equal(r100Loss.profit, -2);
  assert.equal(r100Loss.status, 'lost');

  const hzExplicit = normalizeDerivProfitTableRow({
    contract_id: 112233,
    contract_type: 'HIGHER',
    underlying_symbol: '1HZ100V',
    buy_price: 5,
    sell_price: 7.5,
    payout: 7.5,
    profit: 2.45, // explicit finite profit overrides sell - buy
    purchase_time: 1700000400,
    sell_time: 1700000420,
    shortcode: 'CALL_1HZ100V_5_1700000400_5T_S0P_0'
  });
  assert.equal(hzExplicit.contractType, 'HIGHER');
  assert.equal(hzExplicit.symbol, '1HZ100V');
  assert.equal(hzExplicit.profit, 2.45);
  assert.equal(hzExplicit.status, 'won');
});

test('filterTradeHistory filters across tabs, sources, results, and periods and sorts open first then newest', () => {
  const nowDate = new Date(2026, 5, 15, 15, 0, 0); // June 15, 2026 15:00 local
  const nowMs = nowDate.getTime();
  const nowSec = Math.floor(nowMs / 1000);
  const dayStartSec = Math.floor(new Date(2026, 5, 15, 0, 0, 0).getTime() / 1000);

  const trades = [
    {
      contractId: 'open-old',
      source: 'manual',
      botId: null,
      settled: false,
      status: 'open',
      fromSession: true,
      purchaseTime: nowSec - 120,
      sellTime: 0
    },
    {
      contractId: 'open-new',
      source: 'bot',
      botId: 'bot-alpha',
      settled: false,
      status: 'open',
      fromSession: true,
      purchaseTime: nowSec - 30,
      sellTime: 0
    },
    {
      contractId: 'closed-today-win',
      source: 'bot',
      botId: 'bot-alpha',
      settled: true,
      status: 'won',
      fromSession: true,
      purchaseTime: dayStartSec + 60,
      sellTime: dayStartSec + 120
    },
    {
      contractId: 'closed-3d-loss',
      source: 'bot',
      botId: 'bot-beta',
      settled: true,
      status: 'lost',
      fromSession: false,
      purchaseTime: nowSec - 3 * 86400,
      sellTime: nowSec - 3 * 86400 + 10
    },
    {
      contractId: 'closed-10d-sold',
      source: 'manual',
      botId: null,
      settled: true,
      status: 'sold',
      fromSession: false,
      purchaseTime: nowSec - 10 * 86400,
      sellTime: nowSec - 10 * 86400 + 15
    }
  ];

  // Tab 'all': open trades first (newest purchaseTime), then closed (newest sellTime)
  const all = filterTradeHistory(trades, { tab: 'all', nowMs });
  assert.deepEqual(all.map(t => t.contractId), [
    'open-new',
    'open-old',
    'closed-today-win',
    'closed-3d-loss',
    'closed-10d-sold'
  ]);

  // Tab 'live' & 'closed'
  assert.deepEqual(filterTradeHistory(trades, { tab: 'live' }).map(t => t.contractId), ['open-new', 'open-old']);
  assert.deepEqual(filterTradeHistory(trades, { tab: 'closed' }).map(t => t.contractId), [
    'closed-today-win',
    'closed-3d-loss',
    'closed-10d-sold'
  ]);

  // Source filters
  assert.deepEqual(filterTradeHistory(trades, { source: 'manual' }).map(t => t.contractId), ['open-old', 'closed-10d-sold']);
  assert.deepEqual(filterTradeHistory(trades, { source: 'bots' }).map(t => t.contractId), [
    'open-new',
    'closed-today-win',
    'closed-3d-loss'
  ]);
  assert.deepEqual(filterTradeHistory(trades, { source: 'bot:bot-alpha' }).map(t => t.contractId), [
    'open-new',
    'closed-today-win'
  ]);

  // Result filters
  assert.deepEqual(filterTradeHistory(trades, { result: 'open' }).map(t => t.contractId), ['open-new', 'open-old']);
  assert.deepEqual(filterTradeHistory(trades, { result: 'won' }).map(t => t.contractId), ['closed-today-win']);
  assert.deepEqual(filterTradeHistory(trades, { result: 'lost' }).map(t => t.contractId), ['closed-3d-loss']);
  assert.deepEqual(filterTradeHistory(trades, { result: 'sold' }).map(t => t.contractId), ['closed-10d-sold']);

  // Period filters
  assert.deepEqual(filterTradeHistory(trades, { period: 'session', nowMs }).map(t => t.contractId), [
    'open-new',
    'open-old',
    'closed-today-win'
  ]);
  assert.deepEqual(filterTradeHistory(trades, { period: 'today', nowMs }).map(t => t.contractId), [
    'open-new',
    'open-old',
    'closed-today-win'
  ]);
  assert.deepEqual(filterTradeHistory(trades, { period: '7d', nowMs }).map(t => t.contractId), [
    'open-new',
    'open-old',
    'closed-today-win',
    'closed-3d-loss'
  ]);
});

test('computeTradeHistoryStats computes MT4/MT5 floating/realized P&L, win rate, profit factor, and extremes', () => {
  const stats = computeTradeHistoryStats([
    { settled: false, buyPrice: 2, payout: 3.82, profit: 0.45, status: 'open' },
    { settled: false, buyPrice: 3, payout: 5.50, profit: -0.20, status: 'open' },
    { settled: true, buyPrice: 2, sellPrice: 3.82, payout: 3.82, profit: 1.82, status: 'won' },
    { settled: true, buyPrice: 2, sellPrice: 4.18, payout: 4.18, profit: 2.18, status: 'won' },
    { settled: true, buyPrice: 2, sellPrice: 0, payout: 3.82, profit: -2.00, status: 'lost' },
    { settled: true, buyPrice: 1, sellPrice: 1, payout: 1.90, profit: 0, status: 'sold' }
  ], 'USD');

  assert.equal(stats.totalCount, 6);
  assert.equal(stats.openCount, 2);
  assert.equal(stats.closedCount, 4);
  assert.equal(stats.wins, 2);
  assert.equal(stats.losses, 1);
  assert.equal(stats.breakeven, 1);
  assert.equal(stats.winRatePct, 50);
  assert.equal(stats.floatingPnl, 0.25);
  assert.equal(stats.realizedPnl, 2);
  assert.equal(stats.netPnl, 2.25);
  assert.equal(stats.grossProfit, 4);
  assert.equal(stats.grossLoss, 2);
  assert.equal(stats.profitFactor, 2);
  assert.equal(stats.totalStake, 12);
  assert.equal(stats.totalPayout, 17.32); // open: 3.82 + 5.50, closed wins: 3.82 + 4.18
  assert.equal(stats.bestTrade, 2.18);
  assert.equal(stats.worstTrade, -2);

  // Edge cases: empty & wins-only Infinity profitFactor
  const emptyStats = computeTradeHistoryStats([], 'USD');
  assert.equal(emptyStats.totalCount, 0);
  assert.equal(emptyStats.winRatePct, 0);
  assert.equal(emptyStats.profitFactor, 0);
  assert.equal(emptyStats.bestTrade, 0);
  assert.equal(emptyStats.worstTrade, 0);

  const winOnlyStats = computeTradeHistoryStats([
    { settled: true, buyPrice: 2, sellPrice: 3.82, payout: 3.82, profit: 1.82, status: 'won' }
  ], 'USD');
  assert.equal(winOnlyStats.profitFactor, Infinity);
});

test('formatTradesCsv quotes special chars and neutralizes formula injection while keeping numeric signs', () => {
  const csv = formatTradesCsv([
    {
      contractId: 'C100',
      purchaseTime: 1700000100,
      sellTime: 1700000110,
      source: 'manual',
      sourceLabel: 'Manual, "Desk"',
      symbol: 'stpRNG',
      contractType: 'CALL',
      entrySpot: 8500.1,
      exitSpot: 8500.3,
      barrier: '+0.50',
      buyPrice: 2,
      payout: 3.14,
      status: 'won',
      settled: true,
      profit: 1.14
    },
    {
      contractId: '=CMD|calc',
      purchaseTime: 1700000200,
      sellTime: 1700000210,
      source: 'bot',
      botName: '+SUM(A1:A2)',
      symbol: '@R_100',
      contractType: '-EVIL',
      entrySpot: '\t=1+1',
      exitSpot: '\r=2+2',
      barrier: '-0.30',
      buyPrice: 2,
      payout: 3.82,
      status: 'lost',
      settled: true,
      profit: -2
    }
  ]);

  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'Contract ID,Open Time,Close Time,Source,Symbol,Type,Entry Spot,Exit/Current Spot,Barrier,Stake,Payout,Status,Profit'
  );
  assert.equal(lines.length, 3);

  // Row 1: proper quoting of comma & double quotes, signed numeric +0.50 & +1.14 preserved unescaped
  assert.ok(lines[1].includes('"Manual, ""Desk"""'));
  assert.ok(lines[1].includes(',+0.50,2.00,3.14,won,+1.14'));

  // Row 2: formula payloads prefixed with ', while numeric -0.30 and -2.00 stay unprefixed
  assert.ok(lines[2].startsWith("'=CMD|calc,"));
  assert.ok(lines[2].includes(",'+SUM(A1:A2),'@R_100,'-EVIL,"));
  assert.ok(lines[2].includes(",'\t=1+1,"));
  assert.ok(lines[2].includes("\"\'\r=2+2\"".replace(/\\'/g, "'")));
  assert.ok(lines[2].includes(',-0.30,2.00,3.82,lost,-2.00'));
});
