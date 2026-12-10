'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const OrbitDTraderChart = require('../dtrader-chart.js');

const {
  DTraderChart,
  computeSMA,
  computeEMA,
  computeBollingerBands,
  computeRSI,
  aggregateTickToCandles,
  computeVisibleRange,
  computeContractITM,
  projectEpochToX
} = OrbitDTraderChart;

function assertClose(actual, expected, tol = 1e-9, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${expected} ± ${tol}, got ${actual}`
  );
}

// ---------------------------------------------------------------------------
// 0. UMD Browser Sandbox Compatibility & CSP Safety
// ---------------------------------------------------------------------------
test('UMD module exposes identical API on browser window.OrbitDTraderChart', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'dtrader-chart.js'), 'utf8');
  const fakeWindow = { devicePixelRatio: 2 };
  const sandbox = {
    window: fakeWindow,
    Math,
    Number,
    String,
    Object,
    Array,
    Boolean,
    Date,
    Error
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox);

  assert.equal(typeof fakeWindow.OrbitDTraderChart, 'function', 'window.OrbitDTraderChart should be constructor');
  assert.equal(fakeWindow.OrbitDTraderChart.DTraderChart, fakeWindow.OrbitDTraderChart);

  const expectedKeys = [
    'DTraderChart',
    'computeSMA',
    'computeEMA',
    'computeBollingerBands',
    'computeRSI',
    'aggregateTickToCandles',
    'computeVisibleRange',
    'computeContractITM',
    'projectEpochToX'
  ];
  for (const key of expectedKeys) {
    assert.equal(
      typeof fakeWindow.OrbitDTraderChart[key],
      typeof OrbitDTraderChart[key],
      `Exported member ${key} should match between Node and Browser`
    );
  }

  // CSP safety: zero inline styles or DOM HTML injection
  assert.equal(/\binnerHTML\b/.test(source), false, 'Should not use innerHTML');
  assert.equal(/\.style\./.test(source), false, 'Should not mutate element.style');
  assert.equal(/setAttribute\(\s*['"]style['"]/.test(source), false, 'Should not set style attribute');
});

// ---------------------------------------------------------------------------
// 1. computeSMA
// ---------------------------------------------------------------------------
test('computeSMA returns null until period - 1 and exact simple averages thereafter', () => {
  const values = [10, 20, 30, 40, 50, 60];
  const sma = computeSMA(values, 3);
  assert.equal(sma.length, 6);
  assert.deepEqual(sma, [null, null, 20, 30, 40, 50]);
});

test('computeSMA handles empty, short, and non-finite inputs cleanly', () => {
  assert.deepEqual(computeSMA([], 14), []);
  assert.deepEqual(computeSMA(null, 14), []);
  assert.deepEqual(computeSMA([1, 2, 3]), [null, null, null]); // default period 14
  assert.deepEqual(computeSMA([10, NaN, 30, 40, 50], 2), [null, null, null, 35, 45]);
});

// ---------------------------------------------------------------------------
// 2. computeEMA
// ---------------------------------------------------------------------------
test('computeEMA seeds with SMA at period - 1 and applies k = 2 / (period + 1)', () => {
  const values = [10, 20, 30, 40, 50];
  const period = 3;
  const k = 2 / (period + 1); // 0.5
  const ema = computeEMA(values, period);

  assert.equal(ema.length, 5);
  assert.equal(ema[0], null);
  assert.equal(ema[1], null);
  assertClose(ema[2], 20); // SMA(10, 20, 30)
  const expected3 = 40 * k + 20 * (1 - k); // 30
  assertClose(ema[3], expected3);
  const expected4 = 50 * k + expected3 * (1 - k); // 40
  assertClose(ema[4], expected4);
});

test('computeEMA handles short and empty arrays', () => {
  assert.deepEqual(computeEMA([], 20), []);
  assert.deepEqual(computeEMA([1, 2, 3], 5), [null, null, null]);
});

// ---------------------------------------------------------------------------
// 3. computeBollingerBands
// ---------------------------------------------------------------------------
test('computeBollingerBands computes exact mid, upper, and lower bands', () => {
  const values = [2, 4, 4, 4, 5, 5, 7, 9];
  // Window 4 at index 3: [2, 4, 4, 4] -> mean = 3.5, sqDiff = [2.25, 0.25, 0.25, 0.25], sum=3, var=0.75
  const bb = computeBollingerBands(values, 4, 2);
  assert.equal(bb.length, values.length);
  assert.equal(bb[0], null);
  assert.equal(bb[1], null);
  assert.equal(bb[2], null);

  const expectedStd3 = Math.sqrt(0.75);
  assertClose(bb[3].mid, 3.5);
  assertClose(bb[3].upper, 3.5 + 2 * expectedStd3);
  assertClose(bb[3].lower, 3.5 - 2 * expectedStd3);

  // Flat values have zero standard deviation
  const flat = computeBollingerBands([100, 100, 100, 100], 3, 2);
  assert.deepEqual(flat[2], { mid: 100, upper: 100, lower: 100 });
  assert.deepEqual(flat[3], { mid: 100, upper: 100, lower: 100 });
});

test('computeBollingerBands handles empty and short arrays', () => {
  assert.deepEqual(computeBollingerBands([], 20, 2), []);
  assert.deepEqual(computeBollingerBands([1, 2], 20, 2), [null, null]);
});

// ---------------------------------------------------------------------------
// 4. computeRSI
// ---------------------------------------------------------------------------
test('computeRSI computes Wilder smoothed RSI accurately', () => {
  // Period 3 on [44, 46, 45, 48, 50, 47]
  // Deltas: +2, -1, +3 (first 3 changes -> avgGain = 5/3, avgLoss = 1/3, RS = 5, RSI = 100 - 100/6 = 83.333333333)
  // Next delta (+2): avgGain = (5/3 * 2 + 2)/3 = 16/9, avgLoss = (1/3 * 2 + 0)/3 = 2/9, RS = 8, RSI = 100 - 100/9 = 88.888888889
  // Next delta (-3): avgGain = (16/9 * 2 + 0)/3 = 32/27, avgLoss = (2/9 * 2 + 3)/3 = 31/27, RS = 32/31, RSI = 100 - 100/(1+32/31) = 50.793650794
  const values = [44, 46, 45, 48, 50, 47];
  const rsi = computeRSI(values, 3);
  assert.equal(rsi.length, 6);
  assert.equal(rsi[0], null);
  assert.equal(rsi[1], null);
  assert.equal(rsi[2], null);
  assertClose(rsi[3], 100 - 100 / 6);
  assertClose(rsi[4], 100 - 100 / 9);
  assertClose(rsi[5], 100 - 100 / (1 + 32 / 31));
});

test('computeRSI handles monotonic uptrend, downtrend, flat, and short arrays', () => {
  assert.deepEqual(computeRSI([], 14), []);
  assert.deepEqual(computeRSI([1, 2, 3], 3), [null, null, null]);

  const up = computeRSI([10, 11, 12, 13, 14], 3);
  assert.equal(up[3], 100);
  assert.equal(up[4], 100);

  const down = computeRSI([14, 13, 12, 11, 10], 3);
  assert.equal(down[3], 0);
  assert.equal(down[4], 0);

  const flat = computeRSI([50, 50, 50, 50], 3);
  assert.equal(flat[3], 50);
});

// ---------------------------------------------------------------------------
// 5. aggregateTickToCandles
// ---------------------------------------------------------------------------
test('aggregateTickToCandles updates same-bucket OHLC and appends on new bucket', () => {
  const candles = [];
  aggregateTickToCandles(candles, { epoch: 1700000010, quote: 100.5 }, 60);
  assert.equal(candles.length, 1);
  assert.deepEqual(candles[0], {
    epoch: 1700000000 - (1700000000 % 60) + (Math.floor(1700000010 / 60) * 60 - (1700000000 - (1700000000 % 60))),
    open: 100.5,
    high: 100.5,
    low: 100.5,
    close: 100.5
  });
  const bucket0 = Math.floor(1700000010 / 60) * 60;
  assert.equal(candles[0].epoch, bucket0);

  // Higher tick in same bucket
  aggregateTickToCandles(candles, { epoch: bucket0 + 25, quote: 102.2 }, 60);
  // Lower tick in same bucket
  aggregateTickToCandles(candles, { epoch: bucket0 + 40, quote: 99.8 }, 60);
  // Closing tick in same bucket
  aggregateTickToCandles(candles, { epoch: bucket0 + 59, quote: 101.1 }, 60);

  assert.equal(candles.length, 1);
  assert.deepEqual(candles[0], {
    epoch: bucket0,
    open: 100.5,
    high: 102.2,
    low: 99.8,
    close: 101.1
  });

  // New bucket appends new candle
  const bucket1 = bucket0 + 60;
  aggregateTickToCandles(candles, { epoch: bucket1 + 2, quote: 101.9 }, 60);
  assert.equal(candles.length, 2);
  assert.deepEqual(candles[1], {
    epoch: bucket1,
    open: 101.9,
    high: 101.9,
    low: 101.9,
    close: 101.9
  });
});

// ---------------------------------------------------------------------------
// 6. computeVisibleRange
// ---------------------------------------------------------------------------
test('computeVisibleRange clamps zoom and pan cleanly without overflowing or going empty', () => {
  // Normal live edge
  assert.deepEqual(computeVisibleRange(100, 30, 0), {
    startIndex: 70,
    endIndex: 99,
    visibleCount: 30,
    isAtLiveEdge: true
  });

  // Panned back 15 points
  assert.deepEqual(computeVisibleRange(100, 30, 15), {
    startIndex: 55,
    endIndex: 84,
    visibleCount: 30,
    isAtLiveEdge: false
  });

  // Pan overflow clamped to startIndex 0
  assert.deepEqual(computeVisibleRange(100, 30, 500), {
    startIndex: 0,
    endIndex: 29,
    visibleCount: 30,
    isAtLiveEdge: false
  });

  // Negative pan clamped to live edge
  assert.deepEqual(computeVisibleRange(100, 30, -10), {
    startIndex: 70,
    endIndex: 99,
    visibleCount: 30,
    isAtLiveEdge: true
  });

  // Zoom larger than totalPoints
  assert.deepEqual(computeVisibleRange(20, 100, 5), {
    startIndex: 0,
    endIndex: 19,
    visibleCount: 20,
    isAtLiveEdge: true
  });

  // Zoom <= 0 clamped to at least 1 point (never empty)
  assert.deepEqual(computeVisibleRange(50, 0, 0), {
    startIndex: 49,
    endIndex: 49,
    visibleCount: 1,
    isAtLiveEdge: true
  });

  // Empty data
  assert.deepEqual(computeVisibleRange(0, 30, 0), {
    startIndex: 0,
    endIndex: -1,
    visibleCount: 0,
    isAtLiveEdge: true
  });
});

// ---------------------------------------------------------------------------
// 7. DTraderChart Instance API & Canvas Render Pipeline
// ---------------------------------------------------------------------------
function createMockCanvas() {
  const calls = [];
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    scale: noop,
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    quadraticCurveTo: noop,
    rect: noop,
    clip: noop,
    stroke: noop,
    fill: noop,
    setLineDash: noop,
    fillText: (...args) => calls.push(['fillText', ...args]),
    measureText: (t) => ({ width: String(t).length * 6.5 }),
    createLinearGradient: () => ({ addColorStop: noop })
  };

  return {
    width: 800,
    height: 400,
    clientWidth: 800,
    clientHeight: 400,
    calls,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
    getContext: () => ctx,
    addEventListener: noop,
    removeEventListener: noop
  };
}

test('DTraderChart lifecycle, indicators, overlays, zooming, and live ticks work cleanly', () => {
  const canvas = createMockCanvas();
  const panEvents = [];
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    indicators: { sma: true, ema: true, bb: true, rsi: true },
    onPanStateChange: (atLive) => panEvents.push(atLive)
  });

  assert.ok(chart instanceof DTraderChart);

  // Feed tick history (Step Index precision .1)
  const ticks = [];
  for (let i = 0; i < 40; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: Number((7290 + Math.sin(i * 0.3) * 2.5).toFixed(1)) });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });
  assert.equal(chart.pipSize, 1);
  assert.equal(chart.data.length, 40);

  // Push live tick
  chart.pushTick({ epoch: 1700000082, quote: 7293.4 });
  assert.equal(chart.data.length, 41);

  // Switch to candles & push OHLC
  chart.setSeries({
    mode: 'candles',
    granularity: 60,
    data: [
      { epoch: 1700000040, open: 100.12, high: 101.45, low: 99.98, close: 101.10 },
      { epoch: 1700000100, open: 101.10, high: 102.00, low: 100.80, close: 101.75 }
    ]
  });
  chart.setChartType('hollow');
  chart.setTheme('light');
  chart.setOverlays({
    barriers: [{ value: 101.50, label: 'Barrier', kind: 'configured' }],
    contracts: [{ entryEpoch: 1700000040, entryPrice: 100.50, barrier: 101.50, profit: 1.85, direction: 'CALL' }]
  });
  chart.pushOhlc({ epoch: 1700000100, open: 101.10, high: 102.30, low: 100.80, close: 102.05 });
  assert.equal(chart.data.length, 2);
  assert.equal(chart.data[1].high, 102.30);

  // Push tick in candle mode aggregates into current candle
  chart.pushTick({ epoch: 1700000130, quote: 102.55 });
  assert.equal(chart.data.length, 2);
  assert.equal(chart.data[1].high, 102.55);

  // Panning state & jumpToLive
  chart.panOffset = 1;
  chart._emitPanStateIfChanged();
  chart.jumpToLive();
  assert.equal(chart.panOffset, 0);

  chart.zoomIn();
  chart.zoomOut();
  chart.resetView();
  chart.setPipSize(3);
  assert.equal(chart.pipSize, 3);
  chart.setIndicators({ rsi: false });
  assert.equal(chart.indicators.rsi, false);
  assert.equal(chart.indicators.sma, true);

  assert.ok(canvas.calls.length > 0, 'Canvas render should have produced draw calls');
  chart.destroy();
});

// ---------------------------------------------------------------------------
// 8. Performance Optimizations: Indicator Memoization, Series Caps & Crosshair Dedup
// ---------------------------------------------------------------------------
test('DTraderChart memoizes indicator arrays across repeated renders when dataVersion is unchanged', () => {
  const canvas = createMockCanvas();
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    indicators: { sma: true, ema: true, bb: true, rsi: true }
  });

  const ticks = [];
  for (let i = 0; i < 60; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: 100 + Math.sin(i * 0.2) * 2 });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });

  const v1 = chart._dataVersion;
  const smaRef1 = chart._indicatorCache.sma;
  const emaRef1 = chart._indicatorCache.ema;
  const bbRef1 = chart._indicatorCache.bb;
  const rsiRef1 = chart._indicatorCache.rsi;
  assert.ok(Array.isArray(smaRef1) && Array.isArray(emaRef1) && Array.isArray(bbRef1) && Array.isArray(rsiRef1));

  // Repeated renders via zoom, theme change, overlays, and explicit render() must reuse cached arrays
  chart.zoomIn();
  chart.zoomOut();
  chart.setTheme('light');
  chart.setOverlays({ barriers: [{ value: 100.5, label: 'B1', kind: 'configured' }], contracts: [] });
  chart.render();

  assert.equal(chart._dataVersion, v1);
  assert.strictEqual(chart._indicatorCache.sma, smaRef1, 'SMA should not recompute when dataVersion unchanged');
  assert.strictEqual(chart._indicatorCache.ema, emaRef1, 'EMA should not recompute when dataVersion unchanged');
  assert.strictEqual(chart._indicatorCache.bb, bbRef1, 'BB should not recompute when dataVersion unchanged');
  assert.strictEqual(chart._indicatorCache.rsi, rsiRef1, 'RSI should not recompute when dataVersion unchanged');

  // Pushing a new tick increments dataVersion and refreshes indicator cache
  chart.pushTick({ epoch: 1700000122, quote: 101.25 });
  assert.equal(chart._dataVersion, v1 + 1);
  assert.notStrictEqual(chart._indicatorCache.sma, smaRef1, 'SMA should recompute when new tick arrives');
  chart.destroy();
});

test('DTraderChart caps tick history at 1000 and candle history at 600', () => {
  const canvas = createMockCanvas();
  const chart = new OrbitDTraderChart(canvas, { theme: 'dark', chartType: 'area', granularity: 0 });

  const manyTicks = [];
  for (let i = 0; i < 1200; i++) {
    manyTicks.push({ epoch: 1700000000 + i, quote: 500 + (i % 10) * 0.1 });
  }
  chart.setSeries({ mode: 'ticks', data: manyTicks, granularity: 0 });
  assert.equal(chart.data.length, 1000);
  assert.equal(chart.data[0].epoch, 1700000200);

  chart.pushTick({ epoch: 1700001200, quote: 501.5 });
  assert.equal(chart.data.length, 1000);
  assert.equal(chart.data[0].epoch, 1700000201);
  assert.equal(chart.data[999].epoch, 1700001200);

  const manyCandles = [];
  for (let i = 0; i < 750; i++) {
    manyCandles.push({ epoch: 1700000000 + i * 60, open: 100, high: 101, low: 99, close: 100.5 });
  }
  chart.setSeries({ mode: 'candles', data: manyCandles, granularity: 60 });
  assert.equal(chart.data.length, 600);
  assert.equal(chart.data[0].epoch, 1700000000 + 150 * 60);

  chart.pushOhlc({ epoch: 1700000000 + 750 * 60, open: 100.5, high: 102, low: 100, close: 101.5 });
  assert.equal(chart.data.length, 600);
  assert.equal(chart.data[0].epoch, 1700000000 + 151 * 60);
  assert.equal(chart.data[599].close, 101.5);
  chart.destroy();
});

test('DTraderChart deduplicates onCrosshair callbacks on same snapped index', () => {
  const listeners = {};
  const base = createMockCanvas();
  const canvas = {
    ...base,
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    removeEventListener: (ev) => { delete listeners[ev]; }
  };

  const crosshairEvents = [];
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    onCrosshair: (info) => crosshairEvents.push(info)
  });

  const ticks = [];
  for (let i = 0; i < 20; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: 100 + i * 0.25 });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });

  // Move slightly within the same snapped bar index -> callback fires only once
  listeners.mousemove({ clientX: 200, clientY: 180 });
  listeners.mousemove({ clientX: 201, clientY: 182 });
  listeners.mousemove({ clientX: 202, clientY: 185 });
  assert.equal(crosshairEvents.length, 1);
  assert.ok(crosshairEvents[0] !== null);

  // Move to a different snapped bar -> fires again
  listeners.mousemove({ clientX: 420, clientY: 185 });
  assert.equal(crosshairEvents.length, 2);
  assert.notEqual(crosshairEvents[1].index, crosshairEvents[0].index);

  // New tick at same hover position increments dataVersion -> fires update once
  chart.pushTick({ epoch: 1700000040, quote: 106.0 });
  assert.equal(crosshairEvents.length, 3);

  // Leave canvas -> emits null once, subsequent leave does not duplicate null
  listeners.mouseleave();
  listeners.mouseleave();
  assert.equal(crosshairEvents.length, 4);
  assert.equal(crosshairEvents[3], null);

  chart.destroy();
});

// ---------------------------------------------------------------------------
// 9. DTrader Visual Fidelity, 28% Future Space, & Draggable Blue Barrier Pill
// ---------------------------------------------------------------------------
function createInspectableCanvas() {
  const listeners = {};
  const attrs = {};
  const ctxCalls = [];
  const gradStops = [];
  const noop = () => {};

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineJoin: 'miter',
    lineCap: 'butt',
    save: noop,
    restore: noop,
    scale: noop,
    fillRect: (...args) => ctxCalls.push({ op: 'fillRect', args, fillStyle: ctx.fillStyle }),
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: (...args) => ctxCalls.push({ op: 'moveTo', args }),
    lineTo: (...args) => ctxCalls.push({ op: 'lineTo', args }),
    arc: (...args) => ctxCalls.push({ op: 'arc', args, fillStyle: ctx.fillStyle }),
    quadraticCurveTo: noop,
    rect: noop,
    clip: noop,
    stroke: () => ctxCalls.push({ op: 'stroke', strokeStyle: ctx.strokeStyle, lineWidth: ctx.lineWidth }),
    fill: () => ctxCalls.push({ op: 'fill', fillStyle: ctx.fillStyle }),
    setLineDash: (d) => ctxCalls.push({ op: 'setLineDash', args: [d] }),
    fillText: (...args) => ctxCalls.push({ op: 'fillText', args, fillStyle: ctx.fillStyle, font: ctx.font }),
    measureText: (t) => ({ width: String(t).length * 6.5 }),
    createLinearGradient: (...args) => ({
      addColorStop: (offset, color) => gradStops.push({ args, offset, color })
    })
  };

  return {
    width: 800,
    height: 400,
    clientWidth: 800,
    clientHeight: 400,
    attrs,
    listeners,
    ctxCalls,
    gradStops,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
    getContext: () => ctx,
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    removeEventListener: (ev) => { delete listeners[ev]; },
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; }
  };
}

test('DTraderChart renders dark obsidian palette, 28% future breathing space, live ray & white price pill', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'dtrader-chart.js'), 'utf8');
  assert.equal(/\bshadowBlur\b/.test(source), false, 'Should never use shadowBlur');

  const canvas = createInspectableCanvas();
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    pipSize: 2
  });

  const ticks = [];
  for (let i = 0; i < 40; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: 100 + Math.sin(i * 0.25) * 1.5 });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });

  // Verify 28% future breathing space when at live edge (plotW = 720 -> dataAreaW ~ 518 = 72%)
  const liveRatio = chart._lastLayout.dataAreaW / chart._lastLayout.plotW;
  assert.ok(liveRatio >= 0.70 && liveRatio <= 0.74, `Expected ~72% dataAreaW at live edge, got ${liveRatio}`);

  // Verify panning smoothly increases dataAreaW (reduces right breathing space)
  chart.zoomIn();
  const zoomedLiveDataW = chart._lastLayout.dataAreaW;
  chart.panOffset = 5;
  chart.render();
  assert.ok(chart._lastLayout.dataAreaW > zoomedLiveDataW, 'Panning away from live edge should expand dataAreaW smoothly');
  chart.jumpToLive();
  chart.resetView();

  // Inspect draw calls for DTrader dark theme tokens (fresh render with theme toggle to bypass gradient cache)
  chart.setTheme('light');
  canvas.ctxCalls.length = 0;
  canvas.gradStops.length = 0;
  chart.setTheme('dark');

  const bgFill = canvas.ctxCalls.find((c) => c.op === 'fillRect' && c.args[2] === 800 && c.args[3] === 400);
  assert.equal(bgFill.fillStyle, '#121417');

  const gridStroke = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.strokeStyle === '#1d2126');
  assert.ok(gridStroke, 'Should render subtle #1d2126 grid lines');

  const areaStroke = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.strokeStyle === '#ffffff' && c.lineWidth === 2);
  assert.ok(areaStroke, 'Should render crisp white #ffffff area line with lineWidth 2');

  assert.ok(
    canvas.gradStops.some((g) => g.offset === 0 && g.color === 'rgba(255, 255, 255, 0.16)') &&
    canvas.gradStops.some((g) => g.offset === 1 && g.color === 'rgba(255, 255, 255, 0.0)'),
    'Area fill gradient should run from rgba(255, 255, 255, 0.16) to rgba(255, 255, 255, 0.0)'
  );

  const liveRay = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.strokeStyle === 'rgba(255, 255, 255, 0.75)');
  assert.ok(liveRay, 'Should render crisp horizontal live-price ray');

  const haloArc = canvas.ctxCalls.find((c) => c.op === 'arc' && c.args[2] === 8 && c.fillStyle === 'rgba(255, 255, 255, 0.22)');
  const dotArc = canvas.ctxCalls.find((c) => c.op === 'arc' && c.args[2] === 3.5 && c.fillStyle === '#ffffff');
  assert.ok(haloArc && dotArc, 'Should draw live dot r=3.5 with r=8 soft halo');

  const livePriceText = ticks[ticks.length - 1].quote.toFixed(2);
  const livePillLabel = canvas.ctxCalls.find((c) => c.op === 'fillText' && c.args[0] === livePriceText && c.fillStyle === '#121417');
  assert.ok(livePillLabel, 'Should draw solid white right-axis pill with #121417 bold text');

  // Light theme check: #2b3137 line & #15181c live pill with #ffffff text
  canvas.ctxCalls.length = 0;
  chart.setTheme('light');
  const lightAreaStroke = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.strokeStyle === '#2b3137' && c.lineWidth === 2);
  const lightPillLabel = canvas.ctxCalls.find((c) => c.op === 'fillText' && c.args[0] === livePriceText && c.fillStyle === '#ffffff');
  assert.ok(lightAreaStroke && lightPillLabel, 'Light theme should render #2b3137 line and dark #15181c live pill');

  chart.destroy();
});

test('DTraderChart renders blue = <label> barrier pill and supports vertical onBarrierDrag without panning', () => {
  const canvas = createInspectableCanvas();
  const dragged = [];
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    pipSize: 2,
    onBarrierDrag: (price, idx) => dragged.push({ price, idx })
  });

  const ticks = [];
  for (let i = 0; i < 30; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: 100 + (i % 5) * 0.2 });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });

  canvas.ctxCalls.length = 0;
  chart.setOverlays({
    barriers: [{ value: 100.78, label: '+0.78', kind: 'configured' }],
    contracts: []
  });

  const barrierStroke = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.strokeStyle === '#3b9eff');
  const barrierPillText = canvas.ctxCalls.find((c) => c.op === 'fillText' && c.args[0] === '= +0.78' && c.fillStyle === '#ffffff');
  assert.ok(barrierStroke, 'Configured barrier should draw #3b9eff horizontal line');
  assert.ok(barrierPillText, 'Configured barrier should draw solid blue Y-axis pill displaying "= +0.78"');

  const target = chart._lastLayout.barrierTargets[0];
  assert.ok(target && target.index === 0);

  // Hovering over the right-axis barrier pill sets data-cursor="ns-resize"
  const axisHoverX = chart._lastLayout.axisX + 20;
  canvas.listeners.mousemove({ clientX: axisHoverX, clientY: target.y });
  assert.equal(canvas.attrs['data-cursor'], 'ns-resize');

  // Grabbing and dragging vertically triggers onBarrierDrag without panning
  const initialPan = chart.panOffset;
  canvas.listeners.mousedown({ button: 0, clientX: axisHoverX, clientY: target.y });
  const dragTargetY = target.y - 40;
  canvas.listeners.mousemove({ clientX: axisHoverX + 25, clientY: dragTargetY });
  canvas.listeners.mouseup();

  assert.equal(chart.panOffset, initialPan, 'Dragging barrier must not pan the chart');
  assert.equal(dragged.length, 1);
  assert.equal(dragged[0].idx, 0);
  assert.ok(dragged[0].price > 100.78, 'Dragging upward should compute higher barrier price');
  assert.equal(canvas.attrs['data-cursor'], undefined, 'Cursor resets after mouseup');

  chart.destroy();
});

// ---------------------------------------------------------------------------
// 10. Deriv SmartCharts Contract Lifecycle Helpers & Rendering
// ---------------------------------------------------------------------------
test('computeContractITM evaluates ABOVE, BELOW, BETWEEN, OUTSIDE, allowEquals, settled & fallback states', () => {
  // Explicit settled status takes precedence
  assert.equal(computeContractITM({ status: 'won', shade: 'ABOVE', barrier: 200 }, 100), true);
  assert.equal(computeContractITM({ status: 'lost', shade: 'ABOVE', barrier: 50 }, 100), false);
  assert.equal(computeContractITM({ settled: true, profit: 4.63 }, 100), true);
  assert.equal(computeContractITM({ settled: true, profit: -2.0 }, 100), false);

  // ABOVE / BELOW strict inequalities vs allowEquals / CALLE / PUTE
  assert.equal(computeContractITM({ shade: 'ABOVE', barrier: 100 }, 100.5), true);
  assert.equal(computeContractITM({ shade: 'ABOVE', barrier: 100 }, 100), false);
  assert.equal(computeContractITM({ shade: 'ABOVE', barrier: 100, allowEquals: true }, 100), true);
  assert.equal(computeContractITM({ shade: 'ABOVE', barrier: 100, contractType: 'CALLE' }, 100), true);

  assert.equal(computeContractITM({ shade: 'BELOW', barrier: 100 }, 99.5), true);
  assert.equal(computeContractITM({ shade: 'BELOW', barrier: 100 }, 100), false);
  assert.equal(computeContractITM({ shade: 'BELOW', barrier: 100, allowEquals: true }, 100), true);
  assert.equal(computeContractITM({ shade: 'BELOW', barrier: 100, contractType: 'PUTE' }, 100), true);

  // Dual-barrier BETWEEN / OUTSIDE
  assert.equal(computeContractITM({ shade: 'BETWEEN', lowBarrier: 95, highBarrier: 105 }, 100), true);
  assert.equal(computeContractITM({ shade: 'BETWEEN', lowBarrier: 95, highBarrier: 105 }, 95), false);
  assert.equal(computeContractITM({ shade: 'BETWEEN', lowBarrier: 95, highBarrier: 105 }, 106), false);

  assert.equal(computeContractITM({ shade: 'OUTSIDE', lowBarrier: 95, highBarrier: 105 }, 106), true);
  assert.equal(computeContractITM({ shade: 'OUTSIDE', lowBarrier: 95, highBarrier: 105 }, 94), true);
  assert.equal(computeContractITM({ shade: 'OUTSIDE', lowBarrier: 95, highBarrier: 105 }, 100), false);

  // Non-price (e.g. DIGITMATCH) & missing spot fallbacks
  assert.equal(computeContractITM({ contractType: 'DIGITMATCH', shade: 'NONE', profit: 1.5 }, 100), true);
  assert.equal(computeContractITM({ contractType: 'DIGITMATCH', shade: 'NONE', profit: -1.0 }, 100), false);
  assert.equal(computeContractITM({ contractType: 'DIGITMATCH', shade: 'NONE' }, 100), null);
  assert.equal(computeContractITM({ shade: 'ABOVE', barrier: 100 }, undefined), null);
});

test('projectEpochToX interpolates in-range epochs and projects future/past epochs accurately', () => {
  const data = [];
  for (let i = 0; i < 10; i++) {
    data.push({ epoch: 1000 + i * 2, quote: 100 + i });
  }
  const range = { startIndex: 0, endIndex: 9 };
  const stepPx = 10;
  const indexToX = (idx) => 50 + idx * stepPx;

  // Exact vertex match
  assertClose(projectEpochToX(1004, data, range, indexToX, stepPx, 1), 70);
  // Midpoint interpolation between idx 2 (1004 -> x=70) and idx 3 (1006 -> x=80)
  assertClose(projectEpochToX(1005, data, range, indexToX, stepPx, 1), 75);

  // Future dateExpiry projection using median delta (2s): 6s after endE (1018 -> x=140) => 140 + (6/2)*10 = 170
  assertClose(projectEpochToX(1024, data, range, indexToX, stepPx, 1), 170);

  // Entry epoch arriving 1 tick ahead of stream (1020 -> x=150)
  assertClose(projectEpochToX(1020, data, range, indexToX, stepPx, 1), 150);

  // Past epoch left of startE (996 -> 4s before 1000 => 50 - (4/2)*10 = 30)
  assertClose(projectEpochToX(996, data, range, indexToX, stepPx, 1), 30);

  // Single-point fallback uses defaultIntervalSec
  const single = [{ epoch: 2000, quote: 50 }];
  assertClose(projectEpochToX(2005, single, { startIndex: 0, endIndex: 0 }, () => 100, 12, 5), 112);
});

test('pushTick deduplicates identical epoch ticks in place without creating duplicate vertices', () => {
  const canvas = createMockCanvas();
  const chart = new OrbitDTraderChart(canvas, { theme: 'dark', chartType: 'area', granularity: 0 });
  chart.setSeries({
    mode: 'ticks',
    granularity: 0,
    data: [
      { epoch: 1700000000, quote: 100.1 },
      { epoch: 1700000002, quote: 100.2 }
    ]
  });

  const vBefore = chart._dataVersion;
  chart.pushTick({ epoch: 1700000002, quote: 100.45 });
  assert.equal(chart.data.length, 2, 'Duplicate epoch should update in place rather than push');
  assert.equal(chart.data[1].quote, 100.45);
  assert.equal(chart._dataVersion, vBefore + 1, 'Updating tick in place must still bump _dataVersion');

  chart.pushTick({ epoch: 1700000004, quote: 100.6 });
  assert.equal(chart.data.length, 3);
  assert.equal(chart.data[2].quote, 100.6);
  chart.destroy();
});

test('DTraderChart renders pre-trade directional shade, active tick-stream contracts, dual barriers & settled markers cleanly', () => {
  const canvas = createInspectableCanvas();
  const chart = new OrbitDTraderChart(canvas, {
    theme: 'dark',
    chartType: 'area',
    granularity: 0,
    pipSize: 2
  });

  const ticks = [];
  for (let i = 0; i < 30; i++) {
    ticks.push({ epoch: 1700000000 + i * 2, quote: 100 + Math.sin(i * 0.2) * 0.6 });
  }
  chart.setSeries({ mode: 'ticks', data: ticks, granularity: 0 });

  canvas.ctxCalls.length = 0;
  canvas.gradStops.length = 0;

  // Configured pre-trade barrier with blue directional shade + active tick contract + settled contract + dual-barrier contract
  chart.setOverlays({
    barriers: [
      { value: 100.25, label: '+0.25', kind: 'configured', shade: 'ABOVE' }
    ],
    contracts: [
      {
        contractId: 'c-active',
        contractType: 'CALL',
        direction: 'CALL',
        shade: 'ABOVE',
        entryEpoch: 1700000048,
        entryPrice: 99.50,
        barrier: 99.50,
        dateStart: 1700000046,
        dateExpiry: 1700000068,
        tickCount: 10,
        tickStream: [
          { epoch: 1700000048, quote: 99.50 },
          { epoch: 1700000050, quote: 99.65 },
          { epoch: 1700000052, quote: 99.70 },
          { epoch: 1700000054, quote: 99.75 },
          { epoch: 1700000058, quote: 99.72 }
        ],
        profit: 1.20,
        status: 'open',
        settled: false
      },
      {
        contractId: 'c-settled-win',
        contractType: 'CALL',
        direction: 'CALL',
        shade: 'ABOVE',
        entryEpoch: 1700000010,
        entryPrice: 100.55,
        barrier: 100.55,
        exitEpoch: 1700000024,
        exitPrice: 101.20,
        profit: 4.63,
        status: 'won',
        settled: true
      },
      {
        contractId: 'c-settled-loss',
        contractType: 'PUT',
        direction: 'PUT',
        shade: 'BELOW',
        entryEpoch: 1700000014,
        entryPrice: 100.10,
        barrier: 100.10,
        exitEpoch: 1700000028,
        exitPrice: 100.40,
        profit: -2.00,
        status: 'lost',
        settled: true
      },
      {
        contractId: 'c-dual-between',
        contractType: 'EXPIRYRANGE',
        shade: 'BETWEEN',
        entryEpoch: 1700000030,
        highBarrier: 101.35,
        lowBarrier: 99.10,
        dateExpiry: 1700000072,
        profit: 0.85,
        status: 'open',
        settled: false
      }
    ]
  });

  // Verify pre-trade blue directional win-zone gradient
  assert.ok(
    canvas.gradStops.some((g) => g.color === 'rgba(59, 158, 255, 0.10)') &&
    canvas.gradStops.some((g) => g.color === 'rgba(59, 158, 255, 0.01)'),
    'Pre-trade ABOVE barrier should paint translucent blue gradient'
  );

  // Verify Y-axis domain expanded to include dual barriers & exitPrice without clipping
  const { minP, maxP } = chart._lastLayout;
  assert.ok(maxP >= 101.35 && minP <= 99.10, 'Price domain should expand for highBarrier, lowBarrier, and exitPrice');

  // Verify expiry finish badge ('4 / 10 ticks' & '00:14'), active progress pill, and settled outcome pills
  const texts = canvas.ctxCalls.filter((c) => c.op === 'fillText').map((c) => c.args[0]);
  assert.ok(texts.includes('4 / 10 ticks'), 'Should render tick contract finish badge');
  assert.ok(texts.includes('00:14'), 'Should render time contract countdown finish badge');
  assert.ok(texts.includes('Won +$4.63'), 'Should render settled win outcome pill');
  assert.ok(texts.includes('Lost -$2.00'), 'Should render settled loss outcome pill');
  assert.ok(texts.some((t) => typeof t === 'string' && t.includes('4/10') && t.includes('+$1.20')), 'Should render active progress + profit pill');

  // Verify contract barrier Y-axis pills rendered
  const emeraldYAxisPill = canvas.ctxCalls.find(
    (c) => c.op === 'fillText' && c.args[0] === '99.50' && c.fillStyle === '#ffffff'
  );
  assert.ok(emeraldYAxisPill, 'Should render matching Y-axis pill for contract barrier');

  // Verify tickStream 2.5px highlight line rendered in emerald (#00a79e)
  const streamStroke = canvas.ctxCalls.find((c) => c.op === 'stroke' && c.lineWidth === 2.5 && c.strokeStyle === '#00a79e');
  assert.ok(streamStroke, 'Should stroke 2.5px contract tickStream path in emerald');

  // Verify coral (#ff444f) elements rendered for losing contract
  const coralPillFill = canvas.ctxCalls.find((c) => c.op === 'fill' && c.fillStyle === '#ff444f');
  assert.ok(coralPillFill, 'Should render coral fill for losing contract');

  // Verify zero NaN coordinates across all canvas operations
  for (const c of canvas.ctxCalls) {
    if (Array.isArray(c.args)) {
      for (const a of c.args) {
        if (typeof a === 'number') {
          assert.ok(Number.isFinite(a), `Canvas call ${c.op} had non-finite coordinate: ${a}`);
        }
      }
    }
  }

  chart.destroy();
});
