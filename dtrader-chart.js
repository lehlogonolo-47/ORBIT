/**
 * OrbitDTraderChart — Interactive HTML5 Canvas 2D Trading Chart Engine
 * Zero-dependency strict-mode UMD module supporting Browser (window.OrbitDTraderChart)
 * and Node.js (module.exports). 100% CSP-safe (zero inline styles).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (root && typeof root === 'object') {
    root.OrbitDTraderChart = factory();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // =========================================================================
  // Pure Quantitative & Viewport Helpers
  // =========================================================================

  /**
   * Compute Simple Moving Average (SMA).
   * Returns an array of the same length as `values` with `null` until `period - 1`.
   * @param {number[]} values
   * @param {number} [period=14]
   * @returns {(number|null)[]}
   */
  function computeSMA(values, period) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const p = Math.max(1, Math.floor(Number.isFinite(period) ? period : 14));
    const len = values.length;
    const out = new Array(len);

    for (let i = 0; i < len; i++) {
      if (i < p - 1) {
        out[i] = null;
        continue;
      }
      let sum = 0;
      let valid = true;
      for (let j = i - p + 1; j <= i; j++) {
        const v = values[j];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          valid = false;
          break;
        }
        sum += v;
      }
      out[i] = valid ? sum / p : null;
    }
    return out;
  }

  /**
   * Compute Exponential Moving Average (EMA).
   * Seeded at `period - 1` by the SMA of the first `period` values, then `k = 2 / (period + 1)`.
   * @param {number[]} values
   * @param {number} [period=20]
   * @returns {(number|null)[]}
   */
  function computeEMA(values, period) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const p = Math.max(1, Math.floor(Number.isFinite(period) ? period : 20));
    const len = values.length;
    const out = new Array(len);
    const k = 2 / (p + 1);

    let prevEma = null;
    for (let i = 0; i < len; i++) {
      if (i < p - 1) {
        out[i] = null;
        continue;
      }
      if (prevEma === null) {
        let sum = 0;
        let valid = true;
        for (let j = i - p + 1; j <= i; j++) {
          const v = values[j];
          if (typeof v !== 'number' || !Number.isFinite(v)) {
            valid = false;
            break;
          }
          sum += v;
        }
        if (!valid) {
          out[i] = null;
          continue;
        }
        prevEma = sum / p;
        out[i] = prevEma;
      } else {
        const v = values[i];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          out[i] = null;
          prevEma = null;
          continue;
        }
        prevEma = v * k + prevEma * (1 - k);
        out[i] = prevEma;
      }
    }
    return out;
  }

  /**
   * Compute Bollinger Bands (mid SMA, upper/lower population stdDev bands).
   * @param {number[]} values
   * @param {number} [period=20]
   * @param {number} [stdDevMult=2]
   * @returns {({ mid: number, upper: number, lower: number }|null)[]}
   */
  function computeBollingerBands(values, period, stdDevMult) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const p = Math.max(1, Math.floor(Number.isFinite(period) ? period : 20));
    const mult = Number.isFinite(stdDevMult) ? stdDevMult : 2;
    const len = values.length;
    const out = new Array(len);

    for (let i = 0; i < len; i++) {
      if (i < p - 1) {
        out[i] = null;
        continue;
      }
      let sum = 0;
      let valid = true;
      for (let j = i - p + 1; j <= i; j++) {
        const v = values[j];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          valid = false;
          break;
        }
        sum += v;
      }
      if (!valid) {
        out[i] = null;
        continue;
      }
      const mid = sum / p;
      let sqSum = 0;
      for (let j = i - p + 1; j <= i; j++) {
        const diff = values[j] - mid;
        sqSum += diff * diff;
      }
      const stdDev = Math.sqrt(sqSum / p);
      out[i] = {
        mid: mid,
        upper: mid + mult * stdDev,
        lower: mid - mult * stdDev
      };
    }
    return out;
  }

  /**
   * Compute Wilder's Smoothed Relative Strength Index (RSI, 0..100).
   * Returns `null` until index `period`.
   * @param {number[]} values
   * @param {number} [period=14]
   * @returns {(number|null)[]}
   */
  function computeRSI(values, period) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const p = Math.max(1, Math.floor(Number.isFinite(period) ? period : 14));
    const len = values.length;
    const out = new Array(len).fill(null);
    if (len <= p) return out;

    let sumGain = 0;
    let sumLoss = 0;
    for (let i = 1; i <= p; i++) {
      const prev = values[i - 1];
      const curr = values[i];
      if (
        typeof prev !== 'number' || !Number.isFinite(prev) ||
        typeof curr !== 'number' || !Number.isFinite(curr)
      ) {
        return out;
      }
      const delta = curr - prev;
      if (delta > 0) sumGain += delta;
      else if (delta < 0) sumLoss += -delta;
    }

    let avgGain = sumGain / p;
    let avgLoss = sumLoss / p;

    const calcRsi = function (g, l) {
      if (l === 0 && g === 0) return 50;
      if (l === 0) return 100;
      if (g === 0) return 0;
      const rs = g / l;
      return 100 - 100 / (1 + rs);
    };

    out[p] = calcRsi(avgGain, avgLoss);

    for (let i = p + 1; i < len; i++) {
      const prev = values[i - 1];
      const curr = values[i];
      if (
        typeof prev !== 'number' || !Number.isFinite(prev) ||
        typeof curr !== 'number' || !Number.isFinite(curr)
      ) {
        out[i] = null;
        continue;
      }
      const delta = curr - prev;
      const gain = delta > 0 ? delta : 0;
      const loss = delta < 0 ? -delta : 0;
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
      out[i] = calcRsi(avgGain, avgLoss);
    }

    return out;
  }

  /**
   * Aggregate a live tick `{ epoch, quote }` into an OHLC candle array
   * using bucket `Math.floor(tick.epoch / granularitySec) * granularitySec`.
   * Updates existing candle or appends a new candle in place, and returns the array.
   * @param {Array<{ epoch: number, open: number, high: number, low: number, close: number }>} candles
   * @param {{ epoch: number, quote: number }} tick
   * @param {number} granularitySec
   * @returns {Array<{ epoch: number, open: number, high: number, low: number, close: number }>}
   */
  function aggregateTickToCandles(candles, tick, granularitySec) {
    const list = Array.isArray(candles) ? candles : [];
    if (!tick || !Number.isFinite(Number(tick.epoch)) || !Number.isFinite(Number(tick.quote))) {
      return list;
    }
    const gran = Math.max(1, Math.floor(Number.isFinite(granularitySec) && granularitySec > 0 ? granularitySec : 60));
    const epoch = Number(tick.epoch);
    const quote = Number(tick.quote);
    const bucketEpoch = Math.floor(epoch / gran) * gran;

    if (list.length === 0) {
      list.push({
        epoch: bucketEpoch,
        open: quote,
        high: quote,
        low: quote,
        close: quote
      });
      return list;
    }

    const last = list[list.length - 1];
    if (last.epoch === bucketEpoch) {
      if (quote > last.high) last.high = quote;
      if (quote < last.low) last.low = quote;
      last.close = quote;
      return list;
    }

    if (bucketEpoch > last.epoch) {
      list.push({
        epoch: bucketEpoch,
        open: quote,
        high: quote,
        low: quote,
        close: quote
      });
      return list;
    }

    // Out-of-order tick: check if bucket exists earlier
    for (let i = list.length - 2; i >= 0; i--) {
      if (list[i].epoch === bucketEpoch) {
        if (quote > list[i].high) list[i].high = quote;
        if (quote < list[i].low) list[i].low = quote;
        list[i].close = quote;
        return list;
      }
      if (list[i].epoch < bucketEpoch) {
        list.splice(i + 1, 0, {
          epoch: bucketEpoch,
          open: quote,
          high: quote,
          low: quote,
          close: quote
        });
        return list;
      }
    }

    list.unshift({
      epoch: bucketEpoch,
      open: quote,
      high: quote,
      low: quote,
      close: quote
    });
    return list;
  }

  /**
   * Compute clamped visible index window for zooming & panning.
   * @param {number} totalPoints
   * @param {number} zoomCount
   * @param {number} panOffset
   * @returns {{ startIndex: number, endIndex: number, visibleCount: number, isAtLiveEdge: boolean }}
   */
  function computeVisibleRange(totalPoints, zoomCount, panOffset) {
    const total = Math.max(0, Math.floor(Number.isFinite(totalPoints) ? totalPoints : 0));
    if (total === 0) {
      return {
        startIndex: 0,
        endIndex: -1,
        visibleCount: 0,
        isAtLiveEdge: true
      };
    }

    const rawZoom = Number.isFinite(zoomCount) ? Math.round(zoomCount) : total;
    const visibleCount = Math.min(total, Math.max(1, rawZoom));
    const maxPan = Math.max(0, total - visibleCount);
    const rawPan = Number.isFinite(panOffset) ? Math.round(panOffset) : 0;
    const clampedPan = Math.min(maxPan, Math.max(0, rawPan));

    const endIndex = total - 1 - clampedPan;
    const startIndex = Math.max(0, endIndex - visibleCount + 1);

    return {
      startIndex: startIndex,
      endIndex: endIndex,
      visibleCount: visibleCount,
      isAtLiveEdge: clampedPan === 0
    };
  }

  // =========================================================================
  // Internal Formatting & Theme Utilities
  // =========================================================================

  const THEMES = Object.freeze({
    dark: {
      bg: '#121417',
      grid: '#1d2126',
      axisBorder: '#1d2126',
      axisText: '#6f7782',
      legendBg: 'rgba(18, 20, 23, 0.82)',
      legendText: '#c9d1d9',
      emerald: '#00a79e',
      coral: '#ff444f',
      areaLine: '#ffffff',
      areaFillTop: 'rgba(255, 255, 255, 0.16)',
      areaFillBottom: 'rgba(255, 255, 255, 0.0)',
      spotLine: 'rgba(255, 255, 255, 0.75)',
      spotDot: '#ffffff',
      spotHalo: 'rgba(255, 255, 255, 0.22)',
      spotPillBg: '#ffffff',
      spotPillText: '#121417',
      crosshairLine: 'rgba(255, 255, 255, 0.35)',
      crosshairPillBg: '#2b303a',
      crosshairPillText: '#ffffff',
      sma: '#f5a623',
      ema: '#60a5fa',
      bbLine: '#8b5cf6',
      bbMid: '#a78bfa',
      bbFill: 'rgba(139, 92, 246, 0.08)',
      rsiLine: '#a855f7',
      rsiGuide: 'rgba(168, 85, 247, 0.35)',
      barrierConfigured: '#3b9eff',
      barrierActive: '#f5a623',
      pillText: '#ffffff'
    },
    light: {
      bg: '#ffffff',
      grid: '#edf0f0',
      axisBorder: '#e2e6e9',
      axisText: '#6e7681',
      legendBg: 'rgba(255, 255, 255, 0.86)',
      legendText: '#333333',
      emerald: '#00a79e',
      coral: '#ff444f',
      areaLine: '#2b3137',
      areaFillTop: 'rgba(0, 167, 158, 0.18)',
      areaFillBottom: 'rgba(0, 167, 158, 0.0)',
      spotLine: '#2b3137',
      spotDot: '#2b3137',
      spotHalo: 'rgba(43, 49, 55, 0.20)',
      spotPillBg: '#15181c',
      spotPillText: '#ffffff',
      crosshairLine: 'rgba(14, 14, 14, 0.35)',
      crosshairPillBg: '#333333',
      crosshairPillText: '#ffffff',
      sma: '#d97706',
      ema: '#2563eb',
      bbLine: '#7c3aed',
      bbMid: '#8b5cf6',
      bbFill: 'rgba(124, 58, 237, 0.07)',
      rsiLine: '#9333ea',
      rsiGuide: 'rgba(147, 51, 234, 0.3)',
      barrierConfigured: '#3b9eff',
      barrierActive: '#d97706',
      pillText: '#ffffff'
    }
  });

  const Y_AXIS_WIDTH = 72;
  const X_AXIS_HEIGHT = 26;
  const PAD_TOP = 12;
  const PAD_LEFT = 8;
  const MIN_ZOOM_POINTS = 8;
  const DEFAULT_ZOOM_POINTS = 80;
  const MAX_TICKS = 1000;
  const MAX_CANDLES = 600;
  const TICK_LERP_MS = 120;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatEpochTime(epochSec, includeSeconds) {
    if (!Number.isFinite(epochSec)) return '';
    const d = new Date(epochSec * 1000);
    const hh = pad2(d.getHours());
    const mm = pad2(d.getMinutes());
    if (includeSeconds) {
      return hh + ':' + mm + ':' + pad2(d.getSeconds());
    }
    return hh + ':' + mm;
  }

  function detectPipSize(data, mode) {
    if (!Array.isArray(data) || data.length === 0) return 2;
    let maxDecimals = 0;
    const start = Math.max(0, data.length - 100);
    for (let i = start; i < data.length; i++) {
      const item = data[i];
      if (!item) continue;
      const samples = mode === 'candles'
        ? [item.open, item.high, item.low, item.close]
        : [item.quote];
      for (let s = 0; s < samples.length; s++) {
        const val = samples[s];
        if (typeof val !== 'number' || !Number.isFinite(val)) continue;
        const str = val.toString();
        const dotIdx = str.indexOf('.');
        if (dotIdx !== -1 && str.indexOf('e') === -1 && str.indexOf('E') === -1) {
          const dec = str.length - dotIdx - 1;
          if (dec > maxDecimals) maxDecimals = dec;
        }
      }
    }
    if (maxDecimals === 0) return 1;
    return Math.min(6, maxDecimals);
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function computeNiceStep(range, targetTicks) {
    if (!Number.isFinite(range) || range <= 0) return 1;
    const rough = range / Math.max(1, targetTicks);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    let niceFrac;
    if (frac <= 1.5) niceFrac = 1;
    else if (frac <= 3) niceFrac = 2;
    else if (frac <= 7) niceFrac = 5;
    else niceFrac = 10;
    return niceFrac * pow10;
  }

  // =========================================================================
  // Interactive DTraderChart Class
  // =========================================================================

  class DTraderChart {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {object} [options]
     */
    constructor(canvas, options) {
      if (!canvas) {
        throw new Error('DTraderChart requires a canvas element');
      }
      const opts = options || {};
      this.canvas = canvas;
      this.ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

      this.theme = opts.theme === 'light' ? 'light' : 'dark';
      this.chartType = this._normalizeChartType(opts.chartType || 'area');
      this.granularity = Number.isFinite(opts.granularity) ? Number(opts.granularity) : 0;
      this._explicitPipSize =
        Number.isInteger(opts.pipSize) && opts.pipSize >= 0 ? opts.pipSize : null;
      this.pipSize = this._explicitPipSize !== null ? this._explicitPipSize : 2;

      this.indicators = {
        sma: Boolean(opts.indicators && opts.indicators.sma),
        ema: Boolean(opts.indicators && opts.indicators.ema),
        bb: Boolean(opts.indicators && opts.indicators.bb),
        rsi: Boolean(opts.indicators && opts.indicators.rsi)
      };

      this.onCrosshair = typeof opts.onCrosshair === 'function' ? opts.onCrosshair : null;
      this.onPanStateChange =
        typeof opts.onPanStateChange === 'function' ? opts.onPanStateChange : null;
      this.onBarrierDrag =
        typeof opts.onBarrierDrag === 'function' ? opts.onBarrierDrag : null;

      this.mode = this.granularity > 0 ? 'candles' : 'ticks';
      this.data = [];
      this.overlays = { barriers: [], contracts: [] };

      this.zoomCount = DEFAULT_ZOOM_POINTS;
      this.panOffset = 0;
      this._lastIsAtLiveEdge = true;
      this._lastTickDirection = 1; // 1 = up/flat, -1 = down

      this.cssWidth = 0;
      this.cssHeight = 0;
      this.dpr = 1;
      this._rafId = null;
      this._destroyed = false;

      // Performance caches & monotonic data version
      this._dataVersion = 0;
      this._cachedCloses = [];
      this._cachedClosesVersion = -1;
      this._indicatorCache = { version: -1, sma: null, ema: null, bb: null, rsi: null };
      this._areaGradientCache = { key: '', grad: null };
      this._rect = null;
      this._lastCrosshairKey = null;
      this._anim = null;
      this._windowDragBound = false;
      this._cursor = '';

      // Crosshair & pointer interaction state
      this._hoverPos = null; // { x, y }
      this._dragState = null; // { startX, startPanOffset, moved }
      this._barrierDragState = null; // { index, startY, minP, maxP, pendingPrice, rafId }
      this._pinchState = null; // { startDist, startZoom, centerFraction }
      this._lastLayout = null;

      this._bindEvents();
      this.resize();
    }

    _getMaxPoints() {
      return this.mode === 'candles' ? MAX_CANDLES : MAX_TICKS;
    }

    _updateRect() {
      if (!this.canvas || typeof this.canvas.getBoundingClientRect !== 'function') {
        this._rect = { left: 0, top: 0, width: this.cssWidth || 640, height: this.cssHeight || 360 };
        return this._rect;
      }
      this._rect = this.canvas.getBoundingClientRect();
      return this._rect;
    }

    _getCachedRect() {
      return this._rect || this._updateRect();
    }

    _getCloses() {
      if (this._cachedClosesVersion === this._dataVersion) {
        return this._cachedCloses;
      }
      const total = this.data.length;
      const closes = new Array(total);
      for (let i = 0; i < total; i++) {
        closes[i] = this._getCloseValue(this.data[i]);
      }
      this._cachedCloses = closes;
      this._cachedClosesVersion = this._dataVersion;
      return closes;
    }

    _getIndicators(closes) {
      const cache = this._indicatorCache;
      if (cache.version !== this._dataVersion) {
        cache.version = this._dataVersion;
        cache.sma = null;
        cache.ema = null;
        cache.bb = null;
        cache.rsi = null;
      }
      if (this.indicators.sma && cache.sma === null) {
        cache.sma = computeSMA(closes, 14);
      }
      if (this.indicators.ema && cache.ema === null) {
        cache.ema = computeEMA(closes, 20);
      }
      if (this.indicators.bb && cache.bb === null) {
        cache.bb = computeBollingerBands(closes, 20, 2);
      }
      if (this.indicators.rsi && cache.rsi === null) {
        cache.rsi = computeRSI(closes, 14);
      }
      return {
        sma: this.indicators.sma ? cache.sma : null,
        ema: this.indicators.ema ? cache.ema : null,
        bb: this.indicators.bb ? cache.bb : null,
        rsi: this.indicators.rsi ? cache.rsi : null
      };
    }

    _emitCrosshair(payload, key) {
      if (!this.onCrosshair) return;
      if (payload === null) {
        if (this._lastCrosshairKey !== null) {
          this._lastCrosshairKey = null;
          this.onCrosshair(null);
        }
        return;
      }
      if (this._lastCrosshairKey === key) return;
      this._lastCrosshairKey = key;
      this.onCrosshair(payload);
    }

    _normalizeChartType(type) {
      if (type === 'candles' || type === 'hollow' || type === 'line' || type === 'area') {
        return type;
      }
      return 'area';
    }

    _getCloseValue(item) {
      if (!item) return NaN;
      return this.mode === 'candles' ? item.close : item.quote;
    }

    _emitPanStateIfChanged() {
      const range = computeVisibleRange(this.data.length, this.zoomCount, this.panOffset);
      if (range.isAtLiveEdge !== this._lastIsAtLiveEdge) {
        this._lastIsAtLiveEdge = range.isAtLiveEdge;
        if (this.onPanStateChange) {
          this.onPanStateChange(range.isAtLiveEdge);
        }
      }
    }

    // -----------------------------------------------------------------------
    // Public Configuration & Data API
    // -----------------------------------------------------------------------

    setTheme(theme) {
      this.theme = theme === 'light' ? 'light' : 'dark';
      this._scheduleRender();
    }

    setChartType(chartType) {
      this.chartType = this._normalizeChartType(chartType);
      this._scheduleRender();
    }

    setIndicators(indicators) {
      if (!indicators || typeof indicators !== 'object') return;
      if ('sma' in indicators) this.indicators.sma = Boolean(indicators.sma);
      if ('ema' in indicators) this.indicators.ema = Boolean(indicators.ema);
      if ('bb' in indicators) this.indicators.bb = Boolean(indicators.bb);
      if ('rsi' in indicators) this.indicators.rsi = Boolean(indicators.rsi);
      this._scheduleRender();
    }

    setPipSize(pipSize) {
      if (Number.isInteger(pipSize) && pipSize >= 0) {
        this._explicitPipSize = pipSize;
        this.pipSize = pipSize;
      } else {
        this._explicitPipSize = null;
        this.pipSize = detectPipSize(this.data, this.mode);
      }
      this._scheduleRender();
    }

    setSeries(payload) {
      const p = payload || {};
      this.mode = p.mode === 'candles' ? 'candles' : 'ticks';
      if (Number.isFinite(p.granularity)) {
        this.granularity = Number(p.granularity);
      }

      const raw = Array.isArray(p.data) ? p.data : [];
      const normalized = [];
      for (let i = 0; i < raw.length; i++) {
        const d = raw[i];
        if (!d) continue;
        if (this.mode === 'candles') {
          const epoch = Number(d.epoch);
          const open = Number(d.open);
          const high = Number(d.high);
          const low = Number(d.low);
          const close = Number(d.close);
          if (
            Number.isFinite(epoch) &&
            Number.isFinite(open) &&
            Number.isFinite(high) &&
            Number.isFinite(low) &&
            Number.isFinite(close)
          ) {
            normalized.push({ epoch: epoch, open: open, high: high, low: low, close: close });
          }
        } else {
          const epoch = Number(d.epoch);
          const quote = Number(d.quote);
          if (Number.isFinite(epoch) && Number.isFinite(quote)) {
            normalized.push({ epoch: epoch, quote: quote });
          }
        }
      }

      const maxPoints = this._getMaxPoints();
      if (normalized.length > maxPoints) {
        this.data = normalized.slice(normalized.length - maxPoints);
      } else {
        this.data = normalized;
      }
      this._dataVersion += 1;
      this._anim = null;

      if (this._explicitPipSize === null) {
        this.pipSize = detectPipSize(this.data, this.mode);
      }

      if (this.data.length >= 2) {
        const last = this._getCloseValue(this.data[this.data.length - 1]);
        const prev = this._getCloseValue(this.data[this.data.length - 2]);
        this._lastTickDirection = last >= prev ? 1 : -1;
      } else {
        this._lastTickDirection = 1;
      }

      this.panOffset = 0;
      if (this.data.length > 0) {
        this.zoomCount = Math.min(this.data.length, DEFAULT_ZOOM_POINTS);
      } else {
        this.zoomCount = DEFAULT_ZOOM_POINTS;
      }
      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    pushTick(tick) {
      if (!tick) return;
      const epoch = Number(tick.epoch);
      const quote = Number(tick.quote);
      if (!Number.isFinite(epoch) || !Number.isFinite(quote)) return;

      const prevLastPrice =
        this.data.length > 0 ? this._getCloseValue(this.data[this.data.length - 1]) : NaN;
      if (Number.isFinite(prevLastPrice)) {
        if (quote > prevLastPrice) this._lastTickDirection = 1;
        else if (quote < prevLastPrice) this._lastTickDirection = -1;
      }

      const prevLength = this.data.length;

      if (this.mode === 'candles' && this.granularity > 0) {
        aggregateTickToCandles(this.data, { epoch: epoch, quote: quote }, this.granularity);
      } else {
        this.data.push({ epoch: epoch, quote: quote });
      }

      const maxPoints = this._getMaxPoints();
      if (this.data.length > maxPoints) {
        const overflow = this.data.length - maxPoints;
        this.data.splice(0, overflow);
      }
      this._dataVersion += 1;

      if (
        this.mode === 'ticks' &&
        this.panOffset === 0 &&
        Number.isFinite(prevLastPrice) &&
        prevLastPrice !== quote &&
        typeof requestAnimationFrame === 'function'
      ) {
        const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
        this._anim = { from: prevLastPrice, to: quote, start: now, duration: TICK_LERP_MS };
      } else {
        this._anim = null;
      }

      const addedNewBar = this.data.length > prevLength;
      if (addedNewBar && this.panOffset > 0) {
        const maxPan = Math.max(0, this.data.length - Math.min(this.data.length, this.zoomCount));
        this.panOffset = Math.min(maxPan, this.panOffset + 1);
      }

      if (this._explicitPipSize === null) {
        const detected = detectPipSize([{ quote: quote }], 'ticks');
        if (detected > this.pipSize) this.pipSize = detected;
      }

      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    pushOhlc(candle) {
      if (!candle) return;
      const epoch = Number(candle.epoch);
      const open = Number(candle.open);
      const high = Number(candle.high);
      const low = Number(candle.low);
      const close = Number(candle.close);
      if (
        !Number.isFinite(epoch) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close)
      ) {
        return;
      }

      const prevLastPrice =
        this.data.length > 0 ? this._getCloseValue(this.data[this.data.length - 1]) : open;
      if (close > prevLastPrice) this._lastTickDirection = 1;
      else if (close < prevLastPrice) this._lastTickDirection = -1;
      else this._lastTickDirection = close >= open ? 1 : -1;

      const normalized = { epoch: epoch, open: open, high: high, low: low, close: close };
      const prevLen = this.data.length;

      if (this.mode !== 'candles') {
        this.mode = 'candles';
      }

      if (this.data.length === 0) {
        this.data.push(normalized);
      } else {
        const last = this.data[this.data.length - 1];
        if (last.epoch === epoch) {
          this.data[this.data.length - 1] = normalized;
        } else if (epoch > last.epoch) {
          this.data.push(normalized);
        } else {
          for (let i = this.data.length - 2; i >= 0; i--) {
            if (this.data[i].epoch === epoch) {
              this.data[i] = normalized;
              break;
            }
          }
        }
      }

      if (this.data.length > MAX_CANDLES) {
        this.data.splice(0, this.data.length - MAX_CANDLES);
      }
      this._dataVersion += 1;
      this._anim = null;

      if (this.data.length > prevLen && this.panOffset > 0) {
        const maxPan = Math.max(0, this.data.length - Math.min(this.data.length, this.zoomCount));
        this.panOffset = Math.min(maxPan, this.panOffset + 1);
      }

      if (this._explicitPipSize === null) {
        const detected = detectPipSize([normalized], 'candles');
        if (detected > this.pipSize) this.pipSize = detected;
      }

      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    setOverlays(overlays) {
      const ov = overlays || {};
      this.overlays = {
        barriers: Array.isArray(ov.barriers) ? ov.barriers.slice() : [],
        contracts: Array.isArray(ov.contracts) ? ov.contracts.slice() : []
      };
      this._scheduleRender();
    }

    zoomIn() {
      const total = this.data.length;
      if (total <= 1) return;
      const minZoom = Math.min(total, MIN_ZOOM_POINTS);
      const next = Math.max(minZoom, Math.floor(this.zoomCount * 0.75));
      this.zoomCount = next === this.zoomCount && next > minZoom ? next - 1 : next;
      const clamped = computeVisibleRange(total, this.zoomCount, this.panOffset);
      this.panOffset = Math.max(0, total - 1 - clamped.endIndex);
      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    zoomOut() {
      const total = this.data.length;
      if (total <= 1) return;
      const next = Math.min(total, Math.ceil(this.zoomCount * 1.33));
      this.zoomCount = next === this.zoomCount && next < total ? next + 1 : next;
      const clamped = computeVisibleRange(total, this.zoomCount, this.panOffset);
      this.panOffset = Math.max(0, total - 1 - clamped.endIndex);
      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    resetView() {
      this.zoomCount = this.data.length > 0 ? Math.min(this.data.length, DEFAULT_ZOOM_POINTS) : DEFAULT_ZOOM_POINTS;
      this.panOffset = 0;
      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    jumpToLive() {
      this.panOffset = 0;
      this._emitPanStateIfChanged();
      this._scheduleRender();
    }

    resize() {
      if (this._destroyed) return;
      const rect = this._updateRect();
      const w = Math.max(1, Math.floor(rect.width || this.canvas.clientWidth || 640));
      const h = Math.max(1, Math.floor(rect.height || this.canvas.clientHeight || 360));
      const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(2, window.devicePixelRatio) : 1;

      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      const sizeChanged =
        w !== this.cssWidth ||
        h !== this.cssHeight ||
        dpr !== this.dpr ||
        this.canvas.width !== targetW ||
        this.canvas.height !== targetH;

      this.cssWidth = w;
      this.cssHeight = h;
      this.dpr = dpr;

      if (this.canvas.width !== targetW) this.canvas.width = targetW;
      if (this.canvas.height !== targetH) this.canvas.height = targetH;

      if (sizeChanged) {
        this._scheduleRender();
      }
    }

    destroy() {
      this._destroyed = true;
      if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      if (this._barrierDragState && this._barrierDragState.rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._barrierDragState.rafId);
      }
      this._barrierDragState = null;
      this._setCanvasCursor('');
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
      this._unbindEvents();
      this.onCrosshair = null;
      this.onPanStateChange = null;
      this.onBarrierDrag = null;
    }

    _setCanvasCursor(cursor) {
      const next = cursor || '';
      if (this._cursor === next) return;
      this._cursor = next;
      if (!this.canvas) return;
      if (typeof this.canvas.setAttribute === 'function' && typeof this.canvas.removeAttribute === 'function') {
        if (next) this.canvas.setAttribute('data-cursor', next);
        else this.canvas.removeAttribute('data-cursor');
      }
      if (this.canvas.classList && typeof this.canvas.classList.toggle === 'function') {
        this.canvas.classList.toggle('dt-barrier-hover', next === 'ns-resize');
      }
    }

    _hitTestBarrier(x, y) {
      if (!this.onBarrierDrag || !this._lastLayout) return null;
      const layout = this._lastLayout;
      const targets = layout.barrierTargets;
      if (!Array.isArray(targets) || targets.length === 0) return null;
      const axisX = layout.axisX;
      if (!Number.isFinite(axisX) || x < axisX - 2 || x > this.cssWidth) return null;

      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const inPill = y >= t.pillTop && y <= t.pillBottom;
        const dist = Math.abs(y - t.y);
        if (inPill || dist <= 10) {
          if (dist < bestDist) {
            bestDist = dist;
            best = t;
          }
        }
      }
      return best;
    }

    _computeBarrierDragPrice(y) {
      const st = this._barrierDragState;
      const layout = this._lastLayout;
      if (!st || !layout) return NaN;
      const mainY = layout.mainY;
      const mainH = layout.mainH;
      const clampedY = Math.min(mainY + mainH, Math.max(mainY, y));
      const span = st.maxP - st.minP;
      if (Number.isFinite(span) && span > 0 && mainH > 0) {
        return st.maxP - ((clampedY - mainY) / mainH) * span;
      }
      return typeof layout.yToPrice === 'function' ? layout.yToPrice(clampedY) : NaN;
    }

    _scheduleBarrierDragEmit(price) {
      const st = this._barrierDragState;
      if (!st || !this.onBarrierDrag || !Number.isFinite(price)) return;
      if (typeof requestAnimationFrame === 'function') {
        st.pendingPrice = price;
        if (st.rafId === null) {
          st.rafId = requestAnimationFrame(() => {
            if (this._destroyed || this._barrierDragState !== st) return;
            st.rafId = null;
            if (st.pendingPrice !== null && this.onBarrierDrag) {
              const p = st.pendingPrice;
              st.pendingPrice = null;
              this.onBarrierDrag(p, st.index);
            }
          });
        }
      } else {
        this.onBarrierDrag(price, st.index);
      }
    }

    _finishBarrierDrag() {
      const st = this._barrierDragState;
      if (!st) return false;
      if (st.rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      if (st.pendingPrice !== null && this.onBarrierDrag) {
        const p = st.pendingPrice;
        st.pendingPrice = null;
        this.onBarrierDrag(p, st.index);
      }
      this._barrierDragState = null;
      this._setCanvasCursor('');
      this._scheduleRender();
      return true;
    }

    // -----------------------------------------------------------------------
    // Event Binding & Interactive Viewport Controls
    // -----------------------------------------------------------------------

    _bindEvents() {
      const c = this.canvas;
      if (!c || typeof c.addEventListener !== 'function') return;

      this._onWheel = (e) => {
        e.preventDefault();
        if (this.data.length <= 1 || !this._lastLayout) return;

        const rect = this._getCachedRect();
        const mouseX = e.clientX - rect.left;
        const plotW = Math.max(1, this._lastLayout.plotW);
        const frac = Math.min(1, Math.max(0, (mouseX - PAD_LEFT) / plotW));

        const oldRange = computeVisibleRange(this.data.length, this.zoomCount, this.panOffset);
        const factor = e.deltaY < 0 ? 0.85 : 1.18;
        const minZoom = Math.min(this.data.length, MIN_ZOOM_POINTS);
        const nextZoom = Math.min(this.data.length, Math.max(minZoom, Math.round(this.zoomCount * factor)));
        if (nextZoom === this.zoomCount) return;

        // Anchor point under cursor stays visually stable
        const anchorIndex = oldRange.startIndex + frac * Math.max(0, oldRange.visibleCount - 1);
        const newStart = anchorIndex - frac * Math.max(0, nextZoom - 1);
        const newEnd = newStart + nextZoom - 1;
        const nextPan = Math.round(this.data.length - 1 - newEnd);

        this.zoomCount = nextZoom;
        const clamped = computeVisibleRange(this.data.length, this.zoomCount, nextPan);
        this.panOffset = Math.max(0, this.data.length - 1 - clamped.endIndex);
        this._emitPanStateIfChanged();
        this._scheduleRender();
      };

      this._onMouseEnter = () => {
        this._updateRect();
      };

      this._onMouseDown = (e) => {
        if (e.button !== 0) return;
        const rect = this._updateRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const barrierHit = this._hitTestBarrier(x, y);
        if (barrierHit) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          this._barrierDragState = {
            index: barrierHit.index,
            startY: y,
            minP: this._lastLayout.minP,
            maxP: this._lastLayout.maxP,
            pendingPrice: null,
            rafId: null
          };
          this._setCanvasCursor('ns-resize');
          this._bindWindowDrag();
          return;
        }

        this._dragState = {
          startX: x,
          startPanOffset: this.panOffset,
          moved: false
        };
        this._bindWindowDrag();
      };

      this._onMouseMove = (e) => {
        const rect = this._getCachedRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this._barrierDragState && this._lastLayout) {
          const newPrice = this._computeBarrierDragPrice(y);
          this._setCanvasCursor('ns-resize');
          this._hoverPos = null;
          this._emitCrosshair(null, null);
          this._scheduleBarrierDragEmit(newPrice);
          return;
        }

        if (this._dragState && this._lastLayout) {
          const dx = x - this._dragState.startX;
          if (Math.abs(dx) > 2) this._dragState.moved = true;
          const stepPx = Math.max(2, this._lastLayout.dataAreaW / Math.max(1, this.zoomCount));
          const deltaBars = Math.round(dx / stepPx);
          const nextPan = this._dragState.startPanOffset + deltaBars;
          const clamped = computeVisibleRange(this.data.length, this.zoomCount, nextPan);
          this.panOffset = Math.max(0, this.data.length - 1 - clamped.endIndex);
          this._emitPanStateIfChanged();
        } else {
          const barrierHit = this._hitTestBarrier(x, y);
          this._setCanvasCursor(barrierHit ? 'ns-resize' : '');
        }

        this._hoverPos = { x: x, y: y };
        this._scheduleRender();
      };

      this._onMouseUp = () => {
        if (this._finishBarrierDrag()) {
          this._unbindWindowDrag();
          return;
        }
        this._dragState = null;
        this._unbindWindowDrag();
      };

      this._onMouseLeave = () => {
        if (!this._dragState && !this._barrierDragState) {
          this._setCanvasCursor('');
          this._hoverPos = null;
          this._emitCrosshair(null, null);
          this._scheduleRender();
        }
      };

      this._onTouchStart = (e) => {
        if (!e.touches || e.touches.length === 0) return;
        const rect = this._updateRect();
        if (e.touches.length === 1) {
          const t = e.touches[0];
          const x = t.clientX - rect.left;
          const y = t.clientY - rect.top;
          this._pinchState = null;

          const barrierHit = this._hitTestBarrier(x, y);
          if (barrierHit) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            this._barrierDragState = {
              index: barrierHit.index,
              startY: y,
              minP: this._lastLayout.minP,
              maxP: this._lastLayout.maxP,
              pendingPrice: null,
              rafId: null
            };
            this._setCanvasCursor('ns-resize');
            return;
          }

          this._dragState = {
            startX: x,
            startPanOffset: this.panOffset,
            moved: false
          };
          this._hoverPos = { x: x, y: y };
          this._scheduleRender();
        } else if (e.touches.length === 2) {
          e.preventDefault();
          this._dragState = null;
          this._barrierDragState = null;
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          const centerX = ((t0.clientX + t1.clientX) / 2) - rect.left;
          const plotW = this._lastLayout ? Math.max(1, this._lastLayout.plotW) : Math.max(1, rect.width);
          this._pinchState = {
            startDist: Math.max(1, dist),
            startZoom: this.zoomCount,
            startPan: this.panOffset,
            centerFraction: Math.min(1, Math.max(0, (centerX - PAD_LEFT) / plotW))
          };
        }
      };

      this._onTouchMove = (e) => {
        if (!e.touches || e.touches.length === 0) return;
        const rect = this._getCachedRect();
        if (e.touches.length === 1 && this._barrierDragState && this._lastLayout) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          const t = e.touches[0];
          const y = t.clientY - rect.top;
          const newPrice = this._computeBarrierDragPrice(y);
          this._scheduleBarrierDragEmit(newPrice);
          return;
        }
        if (e.touches.length === 2 && this._pinchState && this._lastLayout) {
          e.preventDefault();
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.max(1, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
          const ratio = this._pinchState.startDist / dist;
          const minZoom = Math.min(this.data.length, MIN_ZOOM_POINTS);
          const nextZoom = Math.min(
            this.data.length,
            Math.max(minZoom, Math.round(this._pinchState.startZoom * ratio))
          );
          const oldRange = computeVisibleRange(
            this.data.length,
            this._pinchState.startZoom,
            this._pinchState.startPan
          );
          const frac = this._pinchState.centerFraction;
          const anchor = oldRange.startIndex + frac * Math.max(0, oldRange.visibleCount - 1);
          const newEnd = anchor + (1 - frac) * Math.max(0, nextZoom - 1);
          const nextPan = Math.round(this.data.length - 1 - newEnd);

          this.zoomCount = nextZoom;
          const clamped = computeVisibleRange(this.data.length, this.zoomCount, nextPan);
          this.panOffset = Math.max(0, this.data.length - 1 - clamped.endIndex);
          this._emitPanStateIfChanged();
          this._scheduleRender();
        } else if (e.touches.length === 1 && this._dragState && this._lastLayout) {
          e.preventDefault();
          const t = e.touches[0];
          const x = t.clientX - rect.left;
          const y = t.clientY - rect.top;
          const dx = x - this._dragState.startX;
          const stepPx = Math.max(2, this._lastLayout.dataAreaW / Math.max(1, this.zoomCount));
          const deltaBars = Math.round(dx / stepPx);
          const nextPan = this._dragState.startPanOffset + deltaBars;
          const clamped = computeVisibleRange(this.data.length, this.zoomCount, nextPan);
          this.panOffset = Math.max(0, this.data.length - 1 - clamped.endIndex);
          this._emitPanStateIfChanged();
          this._hoverPos = { x: x, y: y };
          this._scheduleRender();
        }
      };

      this._onTouchEnd = (e) => {
        if (!e.touches || e.touches.length === 0) {
          this._finishBarrierDrag();
          this._dragState = null;
          this._pinchState = null;
        }
      };

      c.addEventListener('wheel', this._onWheel, { passive: false });
      c.addEventListener('mouseenter', this._onMouseEnter);
      c.addEventListener('mousedown', this._onMouseDown);
      c.addEventListener('mousemove', this._onMouseMove);
      c.addEventListener('mouseup', this._onMouseUp);
      c.addEventListener('mouseleave', this._onMouseLeave);
      c.addEventListener('touchstart', this._onTouchStart, { passive: false });
      c.addEventListener('touchmove', this._onTouchMove, { passive: false });
      c.addEventListener('touchend', this._onTouchEnd);
      c.addEventListener('touchcancel', this._onTouchEnd);

      if (typeof ResizeObserver === 'function') {
        this._resizeObserver = new ResizeObserver(() => this.resize());
        this._resizeObserver.observe(c.parentElement || c);
      }
    }

    _bindWindowDrag() {
      if (this._windowDragBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
        return;
      }
      this._windowDragBound = true;
      window.addEventListener('mousemove', this._onMouseMove);
      window.addEventListener('mouseup', this._onMouseUp);
    }

    _unbindWindowDrag() {
      if (!this._windowDragBound || typeof window === 'undefined' || typeof window.removeEventListener !== 'function') {
        return;
      }
      this._windowDragBound = false;
      if (this._onMouseMove) window.removeEventListener('mousemove', this._onMouseMove);
      if (this._onMouseUp) window.removeEventListener('mouseup', this._onMouseUp);
    }

    _unbindEvents() {
      const c = this.canvas;
      if (c && typeof c.removeEventListener === 'function') {
        if (this._onWheel) c.removeEventListener('wheel', this._onWheel);
        if (this._onMouseEnter) c.removeEventListener('mouseenter', this._onMouseEnter);
        if (this._onMouseDown) c.removeEventListener('mousedown', this._onMouseDown);
        if (this._onMouseMove) c.removeEventListener('mousemove', this._onMouseMove);
        if (this._onMouseUp) c.removeEventListener('mouseup', this._onMouseUp);
        if (this._onMouseLeave) c.removeEventListener('mouseleave', this._onMouseLeave);
        if (this._onTouchStart) c.removeEventListener('touchstart', this._onTouchStart);
        if (this._onTouchMove) c.removeEventListener('touchmove', this._onTouchMove);
        if (this._onTouchEnd) {
          c.removeEventListener('touchend', this._onTouchEnd);
          c.removeEventListener('touchcancel', this._onTouchEnd);
        }
      }
      this._unbindWindowDrag();
    }

    _scheduleRender() {
      if (this._destroyed || !this.ctx) return;
      if (typeof requestAnimationFrame !== 'function') {
        this.render();
        return;
      }
      if (this._rafId !== null) return;
      this._rafId = requestAnimationFrame(() => {
        this._rafId = null;
        if (!this._destroyed) this.render();
      });
    }

    // -----------------------------------------------------------------------
    // Canvas 2D Rendering Pipeline
    // -----------------------------------------------------------------------

    render() {
      if (this._destroyed || !this.ctx) return;
      const ctx = this.ctx;
      const W = this.cssWidth;
      const H = this.cssHeight;
      if (W <= 0 || H <= 0) return;

      const palette = THEMES[this.theme] || THEMES.dark;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Clear background
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, W, H);

      const plotX = PAD_LEFT;
      const plotW = Math.max(40, W - PAD_LEFT - Y_AXIS_WIDTH);
      const totalPlotH = Math.max(40, H - PAD_TOP - X_AXIS_HEIGHT);

      const showRsi = Boolean(this.indicators.rsi);
      const rsiGap = showRsi ? 10 : 0;
      const rsiH = showRsi ? Math.max(54, Math.round(totalPlotH * 0.22)) : 0;
      const mainH = Math.max(40, totalPlotH - rsiH - rsiGap);
      const mainY = PAD_TOP;
      const rsiY = mainY + mainH + rsiGap;

      // Axis borders
      ctx.strokeStyle = palette.axisBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX + plotW + 0.5, PAD_TOP);
      ctx.lineTo(plotX + plotW + 0.5, H - X_AXIS_HEIGHT);
      ctx.moveTo(plotX, H - X_AXIS_HEIGHT + 0.5);
      ctx.lineTo(plotX + plotW, H - X_AXIS_HEIGHT + 0.5);
      if (showRsi) {
        ctx.moveTo(plotX, rsiY - Math.floor(rsiGap / 2) + 0.5);
        ctx.lineTo(plotX + plotW + Y_AXIS_WIDTH, rsiY - Math.floor(rsiGap / 2) + 0.5);
      }
      ctx.stroke();

      const total = this.data.length;
      if (total === 0) {
        ctx.fillStyle = palette.axisText;
        ctx.font = '12px Inter, system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Waiting for market data…', plotX + plotW / 2, mainY + mainH / 2);
        this._lastLayout = { plotX: plotX, plotW: plotW, dataAreaW: plotW, mainY: mainY, mainH: mainH };
        ctx.restore();
        return;
      }

      const range = computeVisibleRange(total, this.zoomCount, this.panOffset);
      const liveRightPad = Math.max(24, Math.round(plotW * 0.28));
      const minRightPad = 12;
      const baseDataW = Math.max(20, plotW - liveRightPad);
      const baseStepPx = range.visibleCount > 1
        ? Math.max(2, (baseDataW - 8) / (range.visibleCount - 1))
        : 16;
      const panBars = Math.max(0, total - 1 - range.endIndex);
      const rightPadPx = range.isAtLiveEdge
        ? liveRightPad
        : Math.max(minRightPad, Math.round(liveRightPad - panBars * baseStepPx));
      const dataAreaW = Math.max(20, plotW - rightPadPx);
      this._lastLayout = {
        plotX: plotX,
        plotW: plotW,
        dataAreaW: dataAreaW,
        mainY: mainY,
        mainH: mainH,
        rsiY: rsiY,
        rsiH: rsiH,
        range: range,
        axisX: plotX + plotW,
        barrierTargets: []
      };

      const indexToX = (idx) => {
        const rel = idx - range.startIndex;
        if (range.visibleCount <= 1) return plotX + dataAreaW * 0.5;
        return plotX + (rel / (range.visibleCount - 1)) * (dataAreaW - 8) + 4;
      };

      // Memoized closes & active indicators keyed by monotonic _dataVersion
      const closes = this._getCloses();
      const ind = this._getIndicators(closes);
      const smaSeries = ind.sma;
      const emaSeries = ind.ema;
      const bbSeries = ind.bb;
      const rsiSeries = ind.rsi;

      // Determine Y-axis domain from visible candles/ticks, BB, and barriers/contracts
      let minP = Infinity;
      let maxP = -Infinity;
      let span;
      if (
        this._barrierDragState &&
        Number.isFinite(this._barrierDragState.minP) &&
        Number.isFinite(this._barrierDragState.maxP) &&
        this._barrierDragState.maxP > this._barrierDragState.minP
      ) {
        minP = this._barrierDragState.minP;
        maxP = this._barrierDragState.maxP;
        span = maxP - minP;
      } else {
        for (let i = range.startIndex; i <= range.endIndex; i++) {
          const d = this.data[i];
          if (this.mode === 'candles') {
            if (d.low < minP) minP = d.low;
            if (d.high > maxP) maxP = d.high;
          } else {
            if (d.quote < minP) minP = d.quote;
            if (d.quote > maxP) maxP = d.quote;
          }
          if (smaSeries && smaSeries[i] !== null) {
            if (smaSeries[i] < minP) minP = smaSeries[i];
            if (smaSeries[i] > maxP) maxP = smaSeries[i];
          }
          if (emaSeries && emaSeries[i] !== null) {
            if (emaSeries[i] < minP) minP = emaSeries[i];
            if (emaSeries[i] > maxP) maxP = emaSeries[i];
          }
          if (bbSeries && bbSeries[i] !== null) {
            if (bbSeries[i].lower < minP) minP = bbSeries[i].lower;
            if (bbSeries[i].upper > maxP) maxP = bbSeries[i].upper;
          }
        }

        const rawSpan = Math.max(1e-6, maxP - minP);
        // Include reasonably close overlays in domain so barrier/entry lines remain visible
        const includeOverlayPrice = (val) => {
          if (typeof val !== 'number' || !Number.isFinite(val)) return;
          if (Math.abs(val - (minP + maxP) / 2) <= rawSpan * 4 + Math.abs(maxP) * 0.05) {
            if (val < minP) minP = val;
            if (val > maxP) maxP = val;
          }
        };

        for (let i = 0; i < this.overlays.barriers.length; i++) {
          includeOverlayPrice(Number(this.overlays.barriers[i].value));
        }
        for (let i = 0; i < this.overlays.contracts.length; i++) {
          const ct = this.overlays.contracts[i];
          includeOverlayPrice(Number(ct.entryPrice));
          includeOverlayPrice(Number(ct.barrier));
        }

        span = maxP - minP;
        if (span <= 0 || !Number.isFinite(span)) {
          const fallbackDelta = Math.max(Math.pow(10, -this.pipSize) * 5, Math.abs(maxP) * 0.001 || 1);
          minP -= fallbackDelta;
          maxP += fallbackDelta;
          span = maxP - minP;
        } else {
          const pad = span * 0.1;
          minP -= pad;
          maxP += pad;
          span = maxP - minP;
        }
      }

      const priceToY = (price) => {
        return mainY + ((maxP - price) / span) * mainH;
      };
      const yToPrice = (y) => {
        return maxP - ((y - mainY) / mainH) * span;
      };
      this._lastLayout.minP = minP;
      this._lastLayout.maxP = maxP;
      this._lastLayout.priceToY = priceToY;
      this._lastLayout.yToPrice = yToPrice;

      // 2. Grid lines & Y-axis / X-axis labels
      this._renderGridAndAxes(ctx, palette, {
        plotX: plotX,
        plotW: plotW,
        mainY: mainY,
        mainH: mainH,
        minP: minP,
        maxP: maxP,
        span: span,
        priceToY: priceToY,
        indexToX: indexToX,
        range: range,
        canvasH: H
      });

      // Clip main chart plot area for series & overlays
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotX, mainY, plotW, mainH);
      ctx.clip();

      // 3. Bollinger Bands (underneath price series)
      if (bbSeries) {
        this._renderBollingerBands(ctx, palette, bbSeries, range, indexToX, priceToY);
      }

      // 4. Primary Price Series
      const lastIndex = total - 1;
      const lastPrice = closes[lastIndex];
      let displayLastPrice = lastPrice;
      let animActive = false;
      if (
        this._anim &&
        this.mode === 'ticks' &&
        range.endIndex === lastIndex &&
        this.panOffset === 0 &&
        Number.isFinite(lastPrice) &&
        typeof requestAnimationFrame === 'function'
      ) {
        const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
        const t = Math.min(1, Math.max(0, (now - this._anim.start) / this._anim.duration));
        if (t >= 1) {
          this._anim = null;
        } else {
          const ease = 1 - Math.pow(1 - t, 3);
          displayLastPrice = this._anim.from + (this._anim.to - this._anim.from) * ease;
          animActive = true;
        }
      } else {
        this._anim = null;
      }

      const effectiveType =
        this.mode === 'ticks' && (this.chartType === 'candles' || this.chartType === 'hollow')
          ? 'area'
          : this.chartType;

      if (effectiveType === 'candles' || effectiveType === 'hollow') {
        this._renderCandles(ctx, palette, range, indexToX, priceToY, dataAreaW, effectiveType === 'hollow');
      } else {
        this._renderLineOrArea(
          ctx,
          palette,
          range,
          indexToX,
          priceToY,
          mainY + mainH,
          effectiveType === 'area',
          displayLastPrice
        );
      }

      // 5. SMA & EMA overlays
      if (smaSeries) {
        this._renderOverlayLine(ctx, smaSeries, range, indexToX, priceToY, palette.sma, 1.5);
      }
      if (emaSeries) {
        this._renderOverlayLine(ctx, emaSeries, range, indexToX, priceToY, palette.ema, 1.5);
      }

      // 6. Configured & Active Barriers + Active Contracts (in-plot elements)
      this._renderBarriersInPlot(ctx, palette, plotX, plotW, mainY, mainH, priceToY);
      this._renderContractsInPlot(ctx, palette, plotX, plotW, mainY, mainH, range, indexToX, priceToY);

      // 7. Live spot horizontal ray & concentric spot dot
      if (Number.isFinite(displayLastPrice)) {
        const spotY = priceToY(displayLastPrice);
        const isLiveVisible = range.endIndex === lastIndex;
        const isLineOrArea = effectiveType === 'area' || effectiveType === 'line';
        const spotX = isLiveVisible ? indexToX(lastIndex) : plotX;
        const rayStartX = isLiveVisible && isLineOrArea ? spotX : plotX;
        const ry = Math.round(spotY) + 0.5;

        ctx.save();
        ctx.strokeStyle = palette.spotLine;
        ctx.lineWidth = 1;
        ctx.setLineDash(isLiveVisible ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(rayStartX, ry);
        ctx.lineTo(plotX + plotW, ry);
        ctx.stroke();
        ctx.restore();

        if (isLiveVisible && isLineOrArea) {
          ctx.save();
          ctx.fillStyle = palette.spotHalo;
          ctx.beginPath();
          ctx.arc(spotX, spotY, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.spotDot;
          ctx.beginPath();
          ctx.arc(spotX, spotY, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore(); // end main plot clip

      // 8. Y-axis Barrier & Live Spot Price Pills (drawn outside clip in Y-axis gutter)
      this._lastLayout.barrierTargets = this._renderYAxisPills(
        ctx,
        palette,
        plotX + plotW,
        mainY,
        mainH,
        priceToY,
        displayLastPrice
      );

      // 9. Optional RSI(14) Sub-pane
      if (showRsi && rsiSeries) {
        this._renderRsiPane(ctx, palette, rsiSeries, range, indexToX, plotX, plotW, rsiY, rsiH);
      }

      // 10. Indicator Legend Chips (top-left)
      this._renderIndicatorLegend(ctx, palette, plotX + 6, mainY + 4, lastIndex, smaSeries, emaSeries, bbSeries);

      // 11. Interactive Hover / Touch Crosshair
      if (this._hoverPos) {
        this._renderCrosshair(ctx, palette, {
          pos: this._hoverPos,
          plotX: plotX,
          plotW: plotW,
          dataAreaW: dataAreaW,
          mainY: mainY,
          mainH: mainH,
          totalPlotH: totalPlotH,
          canvasH: H,
          range: range,
          indexToX: indexToX,
          yToPrice: yToPrice,
          smaSeries: smaSeries,
          emaSeries: emaSeries,
          bbSeries: bbSeries,
          rsiSeries: rsiSeries
        });
      }

      ctx.restore();

      if (animActive) {
        this._scheduleRender();
      }
    }

    _renderGridAndAxes(ctx, palette, cfg) {
      const { plotX, plotW, mainY, mainH, minP, maxP, span, priceToY, indexToX, range, canvasH } = cfg;

      // Collect horizontal & vertical grid lines and batch into a single stroke()
      const approxTicks = Math.max(3, Math.floor(mainH / 48));
      const step = computeNiceStep(span, approxTicks);
      const firstTick = Math.ceil(minP / step) * step;

      const yLabels = [];
      const xLabels = [];

      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();

      let gridCount = 0;
      for (let val = firstTick; val <= maxP + step * 1e-6 && gridCount < 40; val += step, gridCount++) {
        const y = Math.round(priceToY(val)) + 0.5;
        if (y < mainY + 6 || y > mainY + mainH - 6) continue;
        ctx.moveTo(plotX, y);
        ctx.lineTo(plotX + plotW, y);
        yLabels.push({ y: y, text: val.toFixed(this.pipSize) });
      }

      const includeSeconds = this.mode === 'ticks' || (this.granularity > 0 && this.granularity < 180);
      const maxXLabels = Math.max(2, Math.floor(plotW / 95));
      const labelStep = Math.max(1, Math.ceil(range.visibleCount / maxXLabels));
      let lastDrawnX = -Infinity;

      for (let i = range.startIndex; i <= range.endIndex; i += labelStep) {
        const x = Math.round(indexToX(i)) + 0.5;
        if (x - lastDrawnX < 68 || x > plotX + plotW - 18) continue;
        lastDrawnX = x;
        ctx.moveTo(x, mainY);
        ctx.lineTo(x, canvasH - X_AXIS_HEIGHT);
        xLabels.push({ x: x, text: formatEpochTime(this.data[i].epoch, includeSeconds) });
      }

      if (xLabels.length >= 2) {
        const gridColSpacing = xLabels[xLabels.length - 1].x - xLabels[xLabels.length - 2].x;
        if (gridColSpacing >= 68) {
          for (let gx = xLabels[xLabels.length - 1].x + gridColSpacing; gx <= plotX + plotW - 10; gx += gridColSpacing) {
            ctx.moveTo(gx, mainY);
            ctx.lineTo(gx, canvasH - X_AXIS_HEIGHT);
          }
        }
      }

      ctx.stroke();

      // Axis text labels
      ctx.font = '11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = palette.axisText;
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      for (let i = 0; i < yLabels.length; i++) {
        ctx.fillText(yLabels[i].text, plotX + plotW + 8, yLabels[i].y);
      }

      ctx.textAlign = 'center';
      const xTextY = canvasH - X_AXIS_HEIGHT / 2 + 1;
      for (let i = 0; i < xLabels.length; i++) {
        ctx.fillText(xLabels[i].text, xLabels[i].x, xTextY);
      }
    }

    _renderLineOrArea(ctx, palette, range, indexToX, priceToY, bottomY, isArea, overrideLastPrice) {
      if (range.visibleCount === 0) return;

      const totalLast = this.data.length - 1;
      ctx.save();
      ctx.beginPath();
      let minLineY = bottomY;
      for (let i = range.startIndex; i <= range.endIndex; i++) {
        const x = indexToX(i);
        const val = (i === totalLast && Number.isFinite(overrideLastPrice))
          ? overrideLastPrice
          : this._getCloseValue(this.data[i]);
        const y = priceToY(val);
        if (y < minLineY) minLineY = y;
        if (i === range.startIndex) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = palette.areaLine;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isArea && range.visibleCount >= 1) {
        const firstX = indexToX(range.startIndex);
        const lastX = indexToX(range.endIndex);
        ctx.lineTo(lastX, bottomY);
        ctx.lineTo(firstX, bottomY);
        ctx.closePath();

        const topY = Math.max(0, Math.min(bottomY - 1, Math.floor(minLineY)));
        const gradKey = this.theme + ':' + topY + ':' + bottomY;
        let grad = this._areaGradientCache.key === gradKey ? this._areaGradientCache.grad : null;
        if (!grad) {
          grad = ctx.createLinearGradient(0, topY, 0, bottomY);
          grad.addColorStop(0, palette.areaFillTop);
          grad.addColorStop(1, palette.areaFillBottom);
          this._areaGradientCache = { key: gradKey, grad: grad };
        }
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }

    _renderCandles(ctx, palette, range, indexToX, priceToY, dataAreaW, isHollow) {
      if (range.visibleCount === 0) return;
      const slotW = dataAreaW / Math.max(1, range.visibleCount);
      const bodyW = Math.max(2, Math.min(18, Math.floor(slotW * 0.66)));
      const halfBody = bodyW / 2;

      // Batch all bullish wicks + bodies and all bearish wicks + bodies
      // into 4 draw passes total instead of per-candle beginPath/fill/stroke.
      for (let pass = 0; pass < 2; pass++) {
        const renderBull = pass === 0;
        const color = renderBull ? palette.emerald : palette.coral;

        // 1. Wicks
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        let hasAny = false;
        for (let i = range.startIndex; i <= range.endIndex; i++) {
          const c = this.data[i];
          const isBull = c.close >= c.open;
          if (isBull !== renderBull) continue;
          hasAny = true;
          const cx = Math.round(indexToX(i)) + 0.5;
          ctx.moveTo(cx, priceToY(c.high));
          ctx.lineTo(cx, priceToY(c.low));
        }
        if (!hasAny) continue;
        ctx.stroke();

        // 2. Bodies
        ctx.beginPath();
        for (let i = range.startIndex; i <= range.endIndex; i++) {
          const c = this.data[i];
          const isBull = c.close >= c.open;
          if (isBull !== renderBull) continue;
          const cx = Math.round(indexToX(i)) + 0.5;
          const yOpen = priceToY(c.open);
          const yClose = priceToY(c.close);
          const top = Math.min(yOpen, yClose);
          const height = Math.max(1.5, Math.abs(yClose - yOpen));
          ctx.rect(cx - halfBody, top, bodyW, height);
        }
        if (isHollow && renderBull) {
          ctx.fillStyle = palette.bg;
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = color;
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          ctx.fill();
        }
      }
    }

    _renderOverlayLine(ctx, series, range, indexToX, priceToY, color, lineWidth) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let started = false;
      for (let i = range.startIndex; i <= range.endIndex; i++) {
        const v = series[i];
        if (v === null || !Number.isFinite(v)) {
          started = false;
          continue;
        }
        const x = indexToX(i);
        const y = priceToY(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    _renderBollingerBands(ctx, palette, bbSeries, range, indexToX, priceToY) {
      // Shaded channel between upper and lower
      const pts = [];
      for (let i = range.startIndex; i <= range.endIndex; i++) {
        const b = bbSeries[i];
        if (b !== null) {
          pts.push({ x: indexToX(i), upperY: priceToY(b.upper), midY: priceToY(b.mid), lowerY: priceToY(b.lower) });
        }
      }
      if (pts.length >= 2) {
        ctx.save();
        ctx.fillStyle = palette.bbFill;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].upperY);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].upperY);
        for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].lowerY);
        ctx.closePath();
        ctx.fill();

        // Dashed upper and lower bands
        ctx.strokeStyle = palette.bbLine;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].upperY);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].upperY);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].lowerY);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].lowerY);
        ctx.stroke();

        // Mid SMA band
        ctx.setLineDash([]);
        ctx.strokeStyle = palette.bbMid;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].midY);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].midY);
        ctx.stroke();
        ctx.restore();
      }
    }

    _renderBarriersInPlot(ctx, palette, plotX, plotW, mainY, mainH, priceToY) {
      const barriers = this.overlays.barriers;
      for (let i = 0; i < barriers.length; i++) {
        const b = barriers[i];
        const val = Number(b && b.value);
        if (!Number.isFinite(val)) continue;
        const y = priceToY(val);
        if (y < mainY - 2 || y > mainY + mainH + 2) continue;

        const isActive = b.kind === 'active';
        const isConfigured = b.kind === 'configured';
        const color = isActive ? palette.barrierActive : palette.barrierConfigured;
        const ry = Math.round(y) + 0.5;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = isActive ? 1.5 : 1.25;
        ctx.setLineDash(isActive ? [6, 3] : [4, 4]);
        ctx.beginPath();
        ctx.moveTo(plotX, ry);
        ctx.lineTo(plotX + plotW, ry);
        ctx.stroke();

        if (!isConfigured && b.label) {
          ctx.setLineDash([]);
          ctx.font = '600 10px Inter, system-ui, sans-serif';
          const textW = ctx.measureText(String(b.label)).width;
          const badgeW = textW + 12;
          const badgeH = 17;
          const badgeX = plotX + 8;
          const badgeY = Math.max(mainY + 2, ry - badgeH - 3);
          ctx.fillStyle = color;
          drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 4);
          ctx.fill();
          ctx.fillStyle = palette.pillText;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(b.label), badgeX + 6, badgeY + badgeH / 2);
        }
        ctx.restore();
      }
    }

    _findXForEpoch(epoch, range, indexToX) {
      if (!Number.isFinite(epoch) || this.data.length === 0) return null;
      const startE = this.data[range.startIndex].epoch;
      const endE = this.data[range.endIndex].epoch;
      if (epoch < startE || epoch > endE) return null;

      for (let i = range.startIndex; i <= range.endIndex; i++) {
        if (this.data[i].epoch === epoch) return indexToX(i);
        if (this.data[i].epoch > epoch && i > range.startIndex) {
          const prevE = this.data[i - 1].epoch;
          const nextE = this.data[i].epoch;
          const t = nextE > prevE ? (epoch - prevE) / (nextE - prevE) : 0;
          const x0 = indexToX(i - 1);
          const x1 = indexToX(i);
          return x0 + t * (x1 - x0);
        }
      }
      return null;
    }

    _renderContractsInPlot(ctx, palette, plotX, plotW, mainY, mainH, range, indexToX, priceToY) {
      const contracts = this.overlays.contracts;
      for (let i = 0; i < contracts.length; i++) {
        const ct = contracts[i];
        if (!ct) continue;
        const entryPrice = Number(ct.entryPrice);
        const barrier = Number(ct.barrier);
        const entryEpoch = Number(ct.entryEpoch);
        const profit = Number(ct.profit);
        const hasProfit = Number.isFinite(profit);
        const statusColor = !hasProfit || profit >= 0 ? palette.emerald : palette.coral;

        // Entry price horizontal line
        if (Number.isFinite(entryPrice)) {
          const ey = Math.round(priceToY(entryPrice)) + 0.5;
          if (ey >= mainY && ey <= mainY + mainH) {
            ctx.save();
            ctx.strokeStyle = statusColor;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(plotX, ey);
            ctx.lineTo(plotX + plotW, ey);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Contract barrier horizontal line if provided
        if (Number.isFinite(barrier) && barrier !== entryPrice) {
          const by = Math.round(priceToY(barrier)) + 0.5;
          if (by >= mainY && by <= mainY + mainH) {
            ctx.save();
            ctx.strokeStyle = palette.barrierActive;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([5, 3]);
            ctx.beginPath();
            ctx.moveTo(plotX, by);
            ctx.lineTo(plotX + plotW, by);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Entry vertical line + entry dot
        const ex = this._findXForEpoch(entryEpoch, range, indexToX);
        if (ex !== null && Number.isFinite(entryPrice)) {
          const ey = priceToY(entryPrice);
          ctx.save();
          ctx.strokeStyle = statusColor;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(Math.round(ex) + 0.5, mainY);
          ctx.lineTo(Math.round(ex) + 0.5, mainY + mainH);
          ctx.stroke();

          ctx.globalAlpha = 0.25;
          ctx.fillStyle = statusColor;
          ctx.beginPath();
          ctx.arc(ex, ey, 8, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(ex, ey, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = palette.bg;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }

        // Live floating P&L pill
        if (hasProfit || ct.label) {
          const dirPrefix = ct.direction === 'CALL' || ct.direction === 'UP' ? '▲ ' : ct.direction === 'PUT' || ct.direction === 'DOWN' ? '▼ ' : '';
          const pnlText = hasProfit ? (profit >= 0 ? '+' : '-') + Math.abs(profit).toFixed(2) : '';
          const text = (dirPrefix + (ct.label ? ct.label + (pnlText ? ' ' : '') : '') + pnlText).trim();
          if (text) {
            ctx.save();
            ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
            const tw = ctx.measureText(text).width;
            const pillW = tw + 14;
            const pillH = 20;
            const anchorY = Number.isFinite(entryPrice) ? priceToY(entryPrice) : mainY + 28 + i * 24;
            const px = ex !== null ? Math.min(plotX + plotW - pillW - 6, Math.max(plotX + 6, ex + 8)) : plotX + plotW - pillW - 8;
            const py = Math.min(mainY + mainH - pillH - 4, Math.max(mainY + 4, anchorY - pillH - 6));

            ctx.fillStyle = statusColor;
            drawRoundedRect(ctx, px, py, pillW, pillH, 5);
            ctx.fill();

            ctx.fillStyle = palette.pillText;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, px + 7, py + pillH / 2 + 0.5);
            ctx.restore();
          }
        }
      }
    }

    _renderYAxisPills(ctx, palette, axisX, mainY, mainH, priceToY, lastPrice) {
      const barrierTargets = [];
      const drawAxisPill = (price, text, bgColor, textColor, barrierIndex) => {
        if (!Number.isFinite(price)) return;
        const y = priceToY(price);
        if (y < mainY - 10 || y > mainY + mainH + 10) return;
        const pillH = 20;
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(text).width;
        const pillW = Math.min(Y_AXIS_WIDTH - 2, Math.max(Y_AXIS_WIDTH - 6, Math.ceil(tw + 12)));
        const px = axisX + 3;
        const py = Math.min(mainY + mainH - pillH / 2, Math.max(mainY + pillH / 2, y)) - pillH / 2;

        ctx.fillStyle = bgColor;
        drawRoundedRect(ctx, px, py, pillW, pillH, 4);
        ctx.fill();

        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, px + pillW / 2, py + pillH / 2 + 0.5);
        ctx.restore();

        if (barrierIndex !== null) {
          barrierTargets.push({
            index: barrierIndex,
            y: y,
            pillTop: py,
            pillBottom: py + pillH,
            value: price
          });
        }
      };

      const draggingIdx = this._barrierDragState ? this._barrierDragState.index : -1;
      const drawBarrier = (b, idx) => {
        const val = Number(b && b.value);
        if (!Number.isFinite(val)) return;
        const isConfigured = b.kind === 'configured';
        const bgColor = b.kind === 'active' ? palette.barrierActive : palette.barrierConfigured;
        let labelText;
        if (isConfigured && b.label !== undefined && b.label !== null && String(b.label).trim() !== '') {
          const raw = String(b.label).trim();
          labelText = raw.charAt(0) === '=' ? raw : '= ' + raw;
        } else {
          labelText = val.toFixed(this.pipSize);
        }
        drawAxisPill(val, labelText, bgColor, palette.pillText, isConfigured ? idx : null);
      };

      for (let i = 0; i < this.overlays.barriers.length; i++) {
        if (i === draggingIdx) continue;
        drawBarrier(this.overlays.barriers[i], i);
      }

      if (Number.isFinite(lastPrice)) {
        drawAxisPill(lastPrice, lastPrice.toFixed(this.pipSize), palette.spotPillBg, palette.spotPillText, null);
      }

      if (draggingIdx >= 0 && draggingIdx < this.overlays.barriers.length) {
        drawBarrier(this.overlays.barriers[draggingIdx], draggingIdx);
      }

      return barrierTargets;
    }

    _renderRsiPane(ctx, palette, rsiSeries, range, indexToX, plotX, plotW, rsiY, rsiH) {
      const rsiToY = (val) => rsiY + ((100 - val) / 100) * rsiH;

      // 70 / 30 guide lines
      const guides = [70, 30];
      ctx.save();
      ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (let g = 0; g < guides.length; g++) {
        const gy = Math.round(rsiToY(guides[g])) + 0.5;
        ctx.strokeStyle = palette.rsiGuide;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(plotX, gy);
        ctx.lineTo(plotX + plotW, gy);
        ctx.stroke();

        ctx.fillStyle = palette.axisText;
        ctx.fillText(String(guides[g]), plotX + plotW + 8, gy);
      }

      // Clip & draw RSI curve
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotX, rsiY, plotW, rsiH);
      ctx.clip();

      ctx.setLineDash([]);
      ctx.strokeStyle = palette.rsiLine;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let started = false;
      let latestRsi = null;
      for (let i = range.startIndex; i <= range.endIndex; i++) {
        const v = rsiSeries[i];
        if (v === null || !Number.isFinite(v)) {
          started = false;
          continue;
        }
        latestRsi = v;
        const x = indexToX(i);
        const y = rsiToY(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();

      // RSI badge
      ctx.fillStyle = palette.axisText;
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('RSI(14)', plotX + 6, rsiY + 3);

      // Right-axis live RSI tag
      if (latestRsi !== null) {
        const ry = Math.min(rsiY + rsiH - 9, Math.max(rsiY + 9, rsiToY(latestRsi)));
        const pillW = Y_AXIS_WIDTH - 10;
        const pillH = 18;
        ctx.fillStyle = palette.rsiLine;
        drawRoundedRect(ctx, plotX + plotW + 5, ry - pillH / 2, pillW, pillH, 4);
        ctx.fill();
        ctx.fillStyle = palette.pillText;
        ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(latestRsi.toFixed(1), plotX + plotW + 5 + pillW / 2, ry + 0.5);
      }
      ctx.restore();
    }

    _renderIndicatorLegend(ctx, palette, x, y, lastIndex, smaSeries, emaSeries, bbSeries) {
      const chips = [];
      if (smaSeries && smaSeries[lastIndex] !== null) {
        chips.push({ label: 'SMA(14) ' + smaSeries[lastIndex].toFixed(this.pipSize), color: palette.sma });
      }
      if (emaSeries && emaSeries[lastIndex] !== null) {
        chips.push({ label: 'EMA(20) ' + emaSeries[lastIndex].toFixed(this.pipSize), color: palette.ema });
      }
      if (bbSeries && bbSeries[lastIndex] !== null) {
        chips.push({ label: 'BB(20,2) ' + bbSeries[lastIndex].mid.toFixed(this.pipSize), color: palette.bbLine });
      }
      if (chips.length === 0) return;

      ctx.save();
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      let curX = x;
      for (let i = 0; i < chips.length; i++) {
        const chip = chips[i];
        const tw = ctx.measureText(chip.label).width;
        const w = tw + 18;
        const h = 18;
        ctx.fillStyle = palette.legendBg;
        drawRoundedRect(ctx, curX, y, w, h, 4);
        ctx.fill();

        ctx.fillStyle = chip.color;
        ctx.beginPath();
        ctx.arc(curX + 7, y + h / 2, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = palette.legendText;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(chip.label, curX + 13, y + h / 2 + 0.5);
        curX += w + 6;
      }
      ctx.restore();
    }

    _renderCrosshair(ctx, palette, cfg) {
      const {
        pos,
        plotX,
        plotW,
        dataAreaW,
        mainY,
        mainH,
        canvasH,
        range,
        indexToX,
        yToPrice,
        smaSeries,
        emaSeries,
        bbSeries,
        rsiSeries
      } = cfg;

      if (
        pos.x < plotX ||
        pos.x > plotX + plotW ||
        pos.y < mainY ||
        pos.y > canvasH - X_AXIS_HEIGHT
      ) {
        this._emitCrosshair(null, null);
        return;
      }

      // Snap X to nearest bar index
      const frac = Math.min(1, Math.max(0, (pos.x - plotX - 4) / Math.max(1, dataAreaW - 8)));
      const relIdx = Math.round(frac * Math.max(0, range.visibleCount - 1));
      const snapIdx = Math.min(range.endIndex, Math.max(range.startIndex, range.startIndex + relIdx));
      const snapX = Math.round(indexToX(snapIdx)) + 0.5;
      const clampedY = Math.min(mainY + mainH, Math.max(mainY, pos.y));
      const snapY = Math.round(clampedY) + 0.5;
      const hoverPrice = yToPrice(clampedY);

      ctx.save();
      ctx.strokeStyle = palette.crosshairLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);

      // Vertical crosshair
      ctx.beginPath();
      ctx.moveTo(snapX, mainY);
      ctx.lineTo(snapX, canvasH - X_AXIS_HEIGHT);
      ctx.stroke();

      // Horizontal crosshair (if inside main price pane)
      if (pos.y <= mainY + mainH) {
        ctx.beginPath();
        ctx.moveTo(plotX, snapY);
        ctx.lineTo(plotX + plotW, snapY);
        ctx.stroke();

        // Y-axis crosshair price pill
        const pillH = 19;
        const pillW = Y_AXIS_WIDTH - 6;
        const py = Math.min(mainY + mainH - pillH, Math.max(mainY, snapY - pillH / 2));
        ctx.setLineDash([]);
        ctx.fillStyle = palette.crosshairPillBg;
        drawRoundedRect(ctx, plotX + plotW + 3, py, pillW, pillH, 4);
        ctx.fill();

        ctx.fillStyle = palette.crosshairPillText;
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hoverPrice.toFixed(this.pipSize), plotX + plotW + 3 + pillW / 2, py + pillH / 2 + 0.5);
      }

      // X-axis crosshair time pill
      const bar = this.data[snapIdx];
      if (bar) {
        const timeStr = formatEpochTime(bar.epoch, true);
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(timeStr).width;
        const tPillW = tw + 14;
        const tPillH = 20;
        const tx = Math.min(plotX + plotW - tPillW, Math.max(plotX, snapX - tPillW / 2));
        const ty = canvasH - X_AXIS_HEIGHT + 3;

        ctx.setLineDash([]);
        ctx.fillStyle = palette.crosshairPillBg;
        drawRoundedRect(ctx, tx, ty, tPillW, tPillH, 4);
        ctx.fill();

        ctx.fillStyle = palette.crosshairPillText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(timeStr, tx + tPillW / 2, ty + tPillH / 2 + 0.5);

        if (this.onCrosshair) {
          const closeVal = this._getCloseValue(bar);
          const crosshairKey = snapIdx + ':' + this._dataVersion;
          this._emitCrosshair({
            index: snapIdx,
            epoch: bar.epoch,
            price: closeVal,
            quote: this.mode === 'ticks' ? bar.quote : bar.close,
            open: this.mode === 'candles' ? bar.open : bar.quote,
            high: this.mode === 'candles' ? bar.high : bar.quote,
            low: this.mode === 'candles' ? bar.low : bar.quote,
            close: closeVal,
            hoverPrice: hoverPrice,
            x: snapX,
            y: snapY,
            sma: smaSeries ? smaSeries[snapIdx] : null,
            ema: emaSeries ? emaSeries[snapIdx] : null,
            bb: bbSeries ? bbSeries[snapIdx] : null,
            rsi: rsiSeries ? rsiSeries[snapIdx] : null
          }, crosshairKey);
        }
      }
      ctx.restore();
    }
  }

  // Expose pure helpers & class on OrbitDTraderChart (supports both
  // `new OrbitDTraderChart(canvas, opts)` and `new OrbitDTraderChart.DTraderChart(...)`)
  DTraderChart.DTraderChart = DTraderChart;
  DTraderChart.computeSMA = computeSMA;
  DTraderChart.computeEMA = computeEMA;
  DTraderChart.computeBollingerBands = computeBollingerBands;
  DTraderChart.computeRSI = computeRSI;
  DTraderChart.aggregateTickToCandles = aggregateTickToCandles;
  DTraderChart.computeVisibleRange = computeVisibleRange;

  return DTraderChart;
}));
