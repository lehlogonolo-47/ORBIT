'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Strategy = require('../strategy-engine.js');

const ROOT = path.resolve(__dirname, '..');

function makeTicks(quotes, startEpoch = 1700000000) {
  return quotes.map((quote, idx) => ({
    epoch: startEpoch + idx,
    quote
  }));
}

function extractBalancedArrayLiteral(source, declarationPattern) {
  const match = declarationPattern.exec(source);
  assert.ok(match, `Expected declaration matching ${declarationPattern}`);
  const startBracket = source.indexOf('[', match.index);
  assert.notEqual(startBracket, -1, 'Opening "[" not found');

  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;

  for (let i = startBracket; i < source.length; i += 1) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`') inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }
    if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(startBracket, i + 1);
      }
    }
  }
  throw new Error('Unbalanced array literal');
}

function extractFunctionBody(source, fnName) {
  const marker = `function ${fnName}(`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Function ${fnName} not found`);
  const braceStart = source.indexOf('{', start);
  assert.notEqual(braceStart, -1, `Opening brace for ${fnName} not found`);

  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;

  for (let i = braceStart; i < source.length; i += 1) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`') inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unbalanced function body for ${fnName}`);
}

// ---------------------------------------------------------------------------
// 1. Strategy.computeEmaSeries
// ---------------------------------------------------------------------------
test('Strategy.computeEmaSeries seeds with SMA and progresses with standard EMA multiplier', () => {
  const series = Strategy.computeEmaSeries([10, 12, 14, 16, 18], 3);
  assert.equal(series.length, 5);
  assert.equal(series[0], null);
  assert.equal(series[1], null);
  assert.equal(series[2], 12); // SMA(10, 12, 14) = 12
  // k = 2 / (3 + 1) = 0.5
  assert.equal(series[3], 14); // 16 * 0.5 + 12 * 0.5
  assert.equal(series[4], 16); // 18 * 0.5 + 14 * 0.5

  const tickObjects = makeTicks([10, 12, 14, 16, 18]);
  assert.deepEqual(Strategy.computeEmaSeries(tickObjects, 3), series);
});

test('Strategy.computeEmaSeries handles insufficient data, empty input, and invalid periods', () => {
  assert.deepEqual(Strategy.computeEmaSeries([], 3), []);
  assert.deepEqual(Strategy.computeEmaSeries(null, 3), []);
  assert.deepEqual(Strategy.computeEmaSeries([10, 12], 3), [null, null]);
  assert.deepEqual(Strategy.computeEmaSeries([10, 12, 14], 0), [null, null, null]);
  assert.deepEqual(Strategy.computeEmaSeries([10, NaN, 14, 16], 3), [null, null, null, null]);
});

// ---------------------------------------------------------------------------
// 2. Strategy.computeRsi
// ---------------------------------------------------------------------------
test('Strategy.computeRsi computes 100 on all gains, 0 on all losses, 50 on flat, and exact mixed values', () => {
  assert.equal(Strategy.computeRsi([100, 101, 102, 103, 104], 4), 100);
  assert.equal(Strategy.computeRsi([104, 103, 102, 101, 100], 4), 0);
  assert.equal(Strategy.computeRsi([100, 100, 100, 100, 100], 4), 50);

  // Mixed: deltas = [+2, +2, -2, +2] -> avgGain = 1.5, avgLoss = 0.5, RS = 3, RSI = 75
  const mixed = Strategy.computeRsi([100, 102, 104, 102, 104], 4);
  assert.equal(mixed, 75);

  // Supports tick objects as well
  assert.equal(Strategy.computeRsi(makeTicks([100, 102, 104, 102, 104]), 4), 75);
});

test('Strategy.computeRsi returns null on insufficient or invalid data', () => {
  assert.equal(Strategy.computeRsi([], 4), null);
  assert.equal(Strategy.computeRsi([100, 101, 102, 103], 4), null); // needs period + 1 = 5
  assert.equal(Strategy.computeRsi([100, 101, 102], 0), null);
  assert.equal(Strategy.computeRsi([100, NaN, 102, 103, 104], 4), null);
});

// ---------------------------------------------------------------------------
// 3. Strategy.computeLagAutocorrelation
// ---------------------------------------------------------------------------
test('Strategy.computeLagAutocorrelation distinguishes alternating vs trend series and handles insufficient data', () => {
  const alternating = [100, 101, 100, 101, 100, 101, 100];
  const altLag1 = Strategy.computeLagAutocorrelation(alternating, 1);
  assert.equal(altLag1.lag, 1);
  assert.equal(altLag1.n, 5);
  assert.ok(altLag1.r < -0.95, `Expected negative lag-1 autocorrelation for alternating series, got ${altLag1.r}`);

  const altLag2 = Strategy.computeLagAutocorrelation(alternating, 2);
  assert.equal(altLag2.lag, 2);
  assert.equal(altLag2.n, 4);
  assert.ok(altLag2.r > 0.95, `Expected positive lag-2 autocorrelation for alternating series, got ${altLag2.r}`);

  // Accelerating upward trend -> strictly increasing positive deltas [1, 2, 3, 4, 5, 6]
  const trend = [100, 101, 103, 106, 110, 115, 121];
  const trendLag1 = Strategy.computeLagAutocorrelation(trend, 1);
  assert.equal(trendLag1.lag, 1);
  assert.equal(trendLag1.n, 5);
  assert.ok(trendLag1.r > 0.95, `Expected positive lag-1 autocorrelation for trend series, got ${trendLag1.r}`);

  // Insufficient data
  assert.deepEqual(Strategy.computeLagAutocorrelation([], 1), { lag: 1, r: 0, n: 0 });
  assert.deepEqual(Strategy.computeLagAutocorrelation([100], 1), { lag: 1, r: 0, n: 0 });
  assert.deepEqual(Strategy.computeLagAutocorrelation([100, 101, 102], 1), { lag: 1, r: 0, n: 1 });
});

// ---------------------------------------------------------------------------
// 4. Strategy.evaluateEntryTrigger for ema_trend, rsi_reversion, momentum_breakout
// ---------------------------------------------------------------------------
test('Strategy.evaluateEntryTrigger evaluates ema_trend for up, down, and non-triggered cases', () => {
  const opts = { triggerType: 'ema_trend', emaFastPeriod: 3, emaSlowPeriod: 6 };

  const insufficient = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 101, 102, 103, 104, 105, 106])
  });
  assert.equal(insufficient.triggered, false);
  assert.equal(insufficient.direction, null);

  const up = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 100, 100, 100, 100, 100, 101, 103, 106])
  });
  assert.equal(up.triggered, true);
  assert.equal(up.direction, 'up');

  const down = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([106, 106, 106, 106, 106, 106, 105, 103, 100])
  });
  assert.equal(down.triggered, true);
  assert.equal(down.direction, 'down');

  const flat = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 100, 100, 100, 100, 100, 100, 100])
  });
  assert.equal(flat.triggered, false);
  assert.equal(flat.direction, null);
});

test('Strategy.evaluateEntryTrigger evaluates rsi_reversion for oversold (up), overbought (down), and neutral cases', () => {
  const opts = { triggerType: 'rsi_reversion', rsiPeriod: 5, rsiOversold: 25, rsiOverbought: 75 };

  const insufficient = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 99, 98, 97, 96])
  });
  assert.equal(insufficient.triggered, false);
  assert.equal(insufficient.direction, null);
  assert.equal(insufficient.rsi, null);

  const oversold = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([105, 104, 103, 102, 101, 100])
  });
  assert.equal(oversold.triggered, true);
  assert.equal(oversold.direction, 'up');
  assert.equal(oversold.rsi, 0);

  const overbought = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 101, 102, 103, 104, 105])
  });
  assert.equal(overbought.triggered, true);
  assert.equal(overbought.direction, 'down');
  assert.equal(overbought.rsi, 100);

  const neutral = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 101, 100, 101, 100, 101])
  });
  assert.equal(neutral.triggered, false);
  assert.equal(neutral.direction, null);
  assert.ok(neutral.rsi > 25 && neutral.rsi < 75);
});

test('Strategy.evaluateEntryTrigger evaluates momentum_breakout for up, down, and non-triggered cases', () => {
  const opts = { triggerType: 'momentum_breakout', momentumWindow: 5 };

  const insufficient = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 101, 100.5, 101.2, 102])
  });
  assert.equal(insufficient.triggered, false);
  assert.equal(insufficient.direction, null);

  const up = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 101, 100.5, 101.2, 100.8, 102])
  });
  assert.equal(up.triggered, true);
  assert.equal(up.direction, 'up');

  const down = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([102, 101, 101.5, 100.8, 101.2, 100])
  });
  assert.equal(down.triggered, true);
  assert.equal(down.direction, 'down');

  const insideRange = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 102, 100.5, 101.5, 101, 101.2])
  });
  assert.equal(insideRange.triggered, false);
  assert.equal(insideRange.direction, null);

  const flatPrior = Strategy.evaluateEntryTrigger({
    ...opts,
    ticks: makeTicks([100, 100, 100, 100, 100, 101])
  });
  assert.equal(flatPrior.triggered, false);
  assert.equal(flatPrior.direction, null);
});

// ---------------------------------------------------------------------------
// 5. Strategy.runTickBacktest for signal_rise_fall & signal_higher_lower
// ---------------------------------------------------------------------------
test('Strategy.runTickBacktest handles signal_rise_fall in follow and invertSignal modes', () => {
  const ticks = makeTicks([100, 101, 100.5, 101.2, 102, 103, 104]);

  const follow = Strategy.runTickBacktest({
    ticks,
    mode: 'signal_rise_fall',
    durationTicks: 2,
    stakeA: 2,
    payoutRatio: 1.95,
    triggerType: 'momentum_breakout',
    momentumWindow: 4,
    invertSignal: false,
    stakeStrategy: 'fixed',
    currency: 'USD'
  });

  assert.equal(follow.totalCycles, 1);
  assert.equal(follow.totalContracts, 1);
  assert.equal(follow.wins, 1);
  assert.equal(follow.losses, 0);
  assert.equal(follow.netPnl, 1.9);
  assert.equal(follow.trades[0].triggerDirection, 'up');

  const inverted = Strategy.runTickBacktest({
    ticks,
    mode: 'signal_rise_fall',
    durationTicks: 2,
    stakeA: 2,
    payoutRatio: 1.95,
    triggerType: 'momentum_breakout',
    momentumWindow: 4,
    invertSignal: true,
    stakeStrategy: 'fixed',
    currency: 'USD'
  });

  assert.equal(inverted.totalCycles, 1);
  assert.equal(inverted.totalContracts, 1);
  assert.equal(inverted.wins, 0);
  assert.equal(inverted.losses, 1);
  assert.equal(inverted.netPnl, -2);
  assert.equal(inverted.trades[0].triggerDirection, 'up');
});

test('Strategy.runTickBacktest handles signal_higher_lower barrier settlement for up and down signals', () => {
  const upClearTicks = makeTicks([100, 101, 100.5, 101.2, 102, 102.2, 102.6]);
  const upWin = Strategy.runTickBacktest({
    ticks: upClearTicks,
    mode: 'signal_higher_lower',
    durationTicks: 2,
    stakeA: 2,
    payoutRatio: 2.2,
    higherBarrierOffset: 0.4,
    lowerBarrierOffset: 0.4,
    triggerType: 'momentum_breakout',
    momentumWindow: 4,
    stakeStrategy: 'fixed',
    currency: 'USD'
  });
  assert.equal(upWin.totalCycles, 1);
  assert.equal(upWin.wins, 1);
  assert.equal(upWin.losses, 0);
  assert.equal(upWin.netPnl, 2.4);

  const upMissBarrierTicks = makeTicks([100, 101, 100.5, 101.2, 102, 102.1, 102.2]);
  const upLoss = Strategy.runTickBacktest({
    ticks: upMissBarrierTicks,
    mode: 'signal_higher_lower',
    durationTicks: 2,
    stakeA: 2,
    payoutRatio: 2.2,
    higherBarrierOffset: 0.4,
    lowerBarrierOffset: 0.4,
    triggerType: 'momentum_breakout',
    momentumWindow: 4,
    stakeStrategy: 'fixed',
    currency: 'USD'
  });
  assert.equal(upLoss.totalCycles, 1);
  assert.equal(upLoss.wins, 0);
  assert.equal(upLoss.losses, 1);
  assert.equal(upLoss.netPnl, -2);

  const downClearTicks = makeTicks([102, 101, 101.5, 100.8, 100, 99.8, 99.4]);
  const downWin = Strategy.runTickBacktest({
    ticks: downClearTicks,
    mode: 'signal_higher_lower',
    durationTicks: 2,
    stakeA: 2,
    payoutRatio: 2.2,
    higherBarrierOffset: 0.4,
    lowerBarrierOffset: 0.4,
    triggerType: 'momentum_breakout',
    momentumWindow: 4,
    stakeStrategy: 'fixed',
    currency: 'USD'
  });
  assert.equal(downWin.totalCycles, 1);
  assert.equal(downWin.wins, 1);
  assert.equal(downWin.losses, 0);
  assert.equal(downWin.netPnl, 2.4);
});

// ---------------------------------------------------------------------------
// 6. Fixed-stake UI & runtime guardrails
// ---------------------------------------------------------------------------
test('index.html #stake-strategy-select only offers fixed stake', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const selectMatch = html.match(/<select\s+id="stake-strategy-select"[^>]*>([\s\S]*?)<\/select>/i);
  assert.ok(selectMatch, '#stake-strategy-select element should exist in index.html');

  const optionValues = [...selectMatch[1].matchAll(/<option[^>]*value="([^"]+)"/gi)].map((m) => m[1]);
  assert.deepEqual(optionValues, ['fixed']);
});

test('app.js enforces fixed stake across CATEGORY_BOT_TEMPLATES, BUILT_IN_PRESETS, and applyBotCycleStakeUpdate', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  const templatesLiteral = extractBalancedArrayLiteral(appSource, /const\s+CATEGORY_BOT_TEMPLATES\s*=\s*/);
  const presetsLiteral = extractBalancedArrayLiteral(appSource, /const\s+BUILT_IN_PRESETS\s*=\s*/);

  const templates = vm.runInNewContext(`(${templatesLiteral})`, {});
  const presets = vm.runInNewContext(`(${presetsLiteral})`, {});

  assert.ok(templates.length >= 14, `Expected at least 14 CATEGORY_BOT_TEMPLATES, got ${templates.length}`);
  for (const tpl of templates) {
    assert.equal(
      tpl.stakeStrategy,
      'fixed',
      `Template ${tpl.id} must have stakeStrategy === 'fixed' (got ${tpl.stakeStrategy})`
    );
  }

  assert.ok(presets.length >= 3, `Expected at least 3 BUILT_IN_PRESETS, got ${presets.length}`);
  for (const preset of presets) {
    assert.equal(
      preset.config.stakeStrategy,
      'fixed',
      `Built-in preset ${preset.id} must have config.stakeStrategy === 'fixed' (got ${preset.config.stakeStrategy})`
    );
  }

  const updateFnSource = extractFunctionBody(appSource, 'applyBotCycleStakeUpdate');
  assert.match(updateFnSource, /strategy:\s*'fixed'/);
  assert.match(updateFnSource, /bot\.stakeStrategy\s*=\s*'fixed'/);

  // Execute applyBotCycleStakeUpdate in a lightweight VM sandbox to confirm runtime enforcement
  const sandbox = {
    Strategy,
    state: { currency: 'USD', consecutiveLosses: 0 },
    getEffectiveStakeRange: () => ({
      minStake: 0.35,
      maxStake: Infinity,
      currency: 'USD',
      conflict: false,
      hasCustomMin: false,
      hasMax: false
    }),
    module: { exports: null }
  };
  vm.runInNewContext(`${updateFnSource}\nmodule.exports = applyBotCycleStakeUpdate;`, sandbox);

  const bot = {
    tradeMode: 'single',
    baseStake: 2,
    stake: 2,
    stakeStrategy: 'martingale',
    stakeSteps: 4,
    consecutiveWins: 0,
    consecutiveLosses: 0,
    cumulativeLoss: 0,
    lastPayoutRatio: 1.95,
    asymmetricStake: false
  };

  sandbox.module.exports(bot, -2, 2, 0);
  assert.equal(bot.stakeStrategy, 'fixed');
  assert.equal(bot.stake, 2);
  assert.equal(bot.recoveryStep, 0);
  assert.equal(bot.paroliStep, 0);

  sandbox.module.exports(bot, 1.9, 2, 3.9);
  assert.equal(bot.stakeStrategy, 'fixed');
  assert.equal(bot.stake, 2);
});
