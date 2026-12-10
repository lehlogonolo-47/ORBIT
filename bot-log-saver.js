/**
 * OrbitLogSaver — Modular Browser + Node Bot Run Log Formatter & Local Saver
 * Zero-dependency strict-mode UMD module supporting Browser (window.OrbitLogSaver)
 * and Node.js (module.exports).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (root && typeof root === 'object') {
    root.OrbitLogSaver = factory();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const DB_NAME = 'orbit_local_storage_v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'handles';
  const HANDLE_KEY = 'defaultLogFolder';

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

  const FORMAT_MIME_MAP = Object.freeze({
    txt: 'text/plain;charset=utf-8',
    json: 'application/json;charset=utf-8',
    csv: 'text/csv;charset=utf-8'
  });

  /**
   * Determine whether the File System Access API directory picker is available.
   * @returns {boolean}
   */
  function supportsDirectoryPicker() {
    return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  }

  /**
   * Open the IndexedDB database used to persist directory handles.
   * Resolves null if IndexedDB is unavailable or blocked.
   * @returns {Promise<IDBDatabase|null>}
   */
  function openHandlesDb() {
    return new Promise((resolve) => {
      try {
        if (typeof indexedDB === 'undefined' || !indexedDB) {
          resolve(null);
          return;
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          try {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          } catch (_) {
            // Ignore upgrade errors; onerror/onsuccess will handle result
          }
        };
        request.onsuccess = () => {
          resolve(request.result || null);
        };
        request.onerror = () => {
          resolve(null);
        };
        request.onblocked = () => {
          resolve(null);
        };
      } catch (_) {
        resolve(null);
      }
    });
  }

  /**
   * Read the persisted FileSystemDirectoryHandle from IndexedDB, or null.
   * Never throws.
   * @returns {Promise<FileSystemDirectoryHandle|null>}
   */
  async function getSavedDirectoryHandle() {
    let db = null;
    try {
      db = await openHandlesDb();
      if (!db) return null;
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(HANDLE_KEY);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
          tx.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    } catch (_) {
      return null;
    } finally {
      if (db && typeof db.close === 'function') {
        try { db.close(); } catch (_) { /* ignore */ }
      }
    }
  }

  /**
   * Persist a FileSystemDirectoryHandle to IndexedDB.
   * @param {FileSystemDirectoryHandle} handle
   * @returns {Promise<boolean>}
   */
  async function saveDirectoryHandle(handle) {
    if (!handle) return false;
    let db = null;
    try {
      db = await openHandlesDb();
      if (!db) return false;
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(handle, HANDLE_KEY);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    } catch (_) {
      return false;
    } finally {
      if (db && typeof db.close === 'function') {
        try { db.close(); } catch (_) { /* ignore */ }
      }
    }
  }

  /**
   * Delete the saved directory handle from IndexedDB.
   * @returns {Promise<boolean>}
   */
  async function clearDirectoryHandle() {
    let db = null;
    try {
      db = await openHandlesDb();
      if (!db) return false;
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.delete(HANDLE_KEY);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    } catch (_) {
      return false;
    } finally {
      if (db && typeof db.close === 'function') {
        try { db.close(); } catch (_) { /* ignore */ }
      }
    }
  }

  /**
   * Read the saved folder name if a directory handle has been persisted.
   * @returns {Promise<string>}
   */
  async function getSavedFolderName() {
    const handle = await getSavedDirectoryHandle();
    return handle && handle.name ? String(handle.name) : '';
  }

  /**
   * Prompt the user to choose a default folder for ORBIT bot logs and persist the handle.
   * @returns {Promise<{ handle: FileSystemDirectoryHandle, folderName: string }>}
   */
  async function pickDefaultFolder() {
    if (!supportsDirectoryPicker()) {
      throw new Error('Directory picker is not supported in this browser.');
    }
    const handle = await window.showDirectoryPicker({
      id: 'orbit-bot-logs',
      mode: 'readwrite'
    });
    await saveDirectoryHandle(handle);
    return {
      handle,
      folderName: handle && handle.name ? String(handle.name) : ''
    };
  }

  /**
   * Verify or request readwrite permission on a FileSystemDirectoryHandle.
   * @param {FileSystemDirectoryHandle} handle
   * @returns {Promise<boolean>}
   */
  async function ensureReadWritePermission(handle) {
    if (!handle || typeof handle.queryPermission !== 'function') {
      return false;
    }
    try {
      const current = await handle.queryPermission({ mode: 'readwrite' });
      if (current === 'granted') {
        return true;
      }
      if (current === 'prompt' && typeof handle.requestPermission === 'function') {
        const requested = await handle.requestPermission({ mode: 'readwrite' });
        return requested === 'granted';
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  /**
   * Sanitize an arbitrary string for safe cross-platform filename segments.
   * Strips unsafe characters, collapses dashes/underscores, trims to 48 chars, defaults to 'bot'.
   * @param {string} name
   * @returns {string}
   */
  function sanitizeFilenameSegment(name) {
    const raw = String(name == null ? '' : name).trim();
    if (!raw) return 'bot';
    const cleaned = raw
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/[-_]{2,}/g, (match) => (match.includes('-') ? '-' : '_'))
      .replace(/^[-_.]+|[-_.]+$/g, '')
      .slice(0, 48)
      .replace(/^[-_.]+|[-_.]+$/g, '');
    return cleaned || 'bot';
  }

  /**
   * Normalize a format specifier to 'txt' | 'json' | 'csv'.
   * @param {string} [format='txt']
   * @returns {'txt'|'json'|'csv'}
   */
  function normalizeFormat(format = 'txt') {
    const fmt = String(format || 'txt').trim().toLowerCase();
    if (fmt === 'json' || fmt === 'csv' || fmt === 'txt') {
      return fmt;
    }
    return 'txt';
  }

  /**
   * Convert an epoch seconds, epoch milliseconds, or ISO date string into a valid Date or null.
   * @param {number|string|Date} value
   * @returns {Date|null}
   */
  function toDate(value) {
    if (value == null || value === '' || value === 0) return null;
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || value <= 0) return null;
      const ms = value < 1e11 ? value * 1000 : value;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const str = String(value).trim();
    if (!str) return null;
    const asNum = Number(str);
    if (!Number.isNaN(asNum) && asNum > 0) {
      const ms = asNum < 1e11 ? asNum * 1000 : asNum;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = Date.parse(str);
    if (Number.isNaN(parsed)) return null;
    return new Date(parsed);
  }

  function pad2(n) {
    return String(Math.floor(Math.abs(n))).padStart(2, '0');
  }

  /**
   * Build a safe, descriptive filename for an ORBIT bot run log.
   * @param {Object} payload
   * @param {'txt'|'json'|'csv'} [format='txt']
   * @returns {string}
   */
  function buildLogFilename(payload, format = 'txt') {
    const data = payload && typeof payload === 'object' ? payload : {};
    const bot = data.bot && typeof data.bot === 'object' ? data.bot : {};
    const run = data.run && typeof data.run === 'object' ? data.run : {};
    const ext = normalizeFormat(format);

    const botSegment = sanitizeFilenameSegment(bot.name || bot.id || 'bot');
    const runNumRaw = Number(run.runNumber);
    const runNumber = Number.isFinite(runNumRaw) && runNumRaw >= 1 ? Math.floor(runNumRaw) : 1;

    const dt = toDate(data.exportedAt) || toDate(run.endedAt) || toDate(run.startedAt) || new Date();
    const stamp = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}_${pad2(dt.getHours())}-${pad2(dt.getMinutes())}-${pad2(dt.getSeconds())}`;

    return `ORBIT_${botSegment}_Run${runNumber}_${stamp}.${ext}`;
  }

  function getDecimals(currency) {
    const code = String(currency || 'USD').trim().toUpperCase();
    if (Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, code)) {
      return CURRENCY_DECIMALS[code];
    }
    return 2;
  }

  function formatAmount(value, currency, showPlus) {
    if (value == null || value === '') return 'N/A';
    const num = Number(value);
    if (!Number.isFinite(num)) return 'N/A';
    const code = String(currency || 'USD').trim().toUpperCase() || 'USD';
    const decimals = getDecimals(code);
    const factor = Math.pow(10, decimals);
    const rounded = Math.round(num * factor) / factor;
    const clean = rounded === 0 ? 0 : rounded;
    const sign = clean < 0 ? '-' : (showPlus && clean > 0 ? '+' : '');
    return `${sign}${Math.abs(clean).toFixed(decimals)} ${code}`;
  }

  function formatPlainNumber(value, decimals) {
    if (value == null || value === '') return '';
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    if (typeof decimals === 'number') {
      return num.toFixed(decimals);
    }
    return String(num);
  }

  function formatTimestampText(value) {
    const dt = toDate(value);
    if (!dt) return value != null && value !== '' ? String(value) : 'N/A';
    return dt.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
  }

  function formatTimestampIso(value) {
    const dt = toDate(value);
    if (!dt) return value != null && value !== '' ? String(value) : '';
    return dt.toISOString();
  }

  function formatElapsedDuration(startedAt, endedAt) {
    const start = toDate(startedAt);
    const end = toDate(endedAt);
    if (!start || !end) return 'N/A';
    const totalSec = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  function formatRangeLimit(minVal, maxVal, currency) {
    const minNum = Number(minVal);
    const maxNum = Number(maxVal);
    const hasMin = minVal != null && minVal !== '' && Number.isFinite(minNum) && minNum > 0;
    const hasMax = maxVal != null && maxVal !== '' && Number.isFinite(maxNum) && maxNum > 0;
    if (!hasMin && !hasMax) return 'Unlimited';
    const minText = hasMin ? formatAmount(minNum, currency, false) : 'No min';
    const maxText = hasMax ? formatAmount(maxNum, currency, false) : 'No max';
    return `${minText} -> ${maxText}`;
  }

  function formatKvRow(label, value) {
    return `${String(label).padEnd(22, ' ')}: ${value}`;
  }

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
   * Format a bot run payload into 'txt', 'json', or 'csv'.
   * @param {Object} payload
   * @param {'txt'|'json'|'csv'} [format='txt']
   * @returns {string}
   */
  function formatBotRunLog(payload, format = 'txt') {
    const data = payload && typeof payload === 'object' ? payload : {};
    const fmt = normalizeFormat(format);

    if (fmt === 'json') {
      return JSON.stringify(data, null, 2);
    }

    const account = data.account && typeof data.account === 'object' ? data.account : {};
    const bot = data.bot && typeof data.bot === 'object' ? data.bot : {};
    const run = data.run && typeof data.run === 'object' ? data.run : {};
    const risk = data.riskControls && typeof data.riskControls === 'object' ? data.riskControls : {};
    const trades = Array.isArray(data.trades) ? data.trades : [];
    const currency = String(account.currency || 'USD').trim().toUpperCase() || 'USD';
    const decimals = getDecimals(currency);

    if (fmt === 'csv') {
      const headers = [
        'Run',
        'Trade#',
        'BotName',
        'ContractId',
        'Leg',
        'Symbol',
        'ContractType',
        'Duration',
        'Stake',
        'Payout',
        'Profit',
        'Status',
        'EntrySpot',
        'ExitSpot',
        'OpenedAt',
        'ClosedAt',
        'StopReason'
      ];
      const lines = [headers.join(',')];
      const runNum = run.runNumber != null ? run.runNumber : 1;
      const botName = bot.name || bot.id || '';
      const stopReason = bot.stopReason || '';

      for (let i = 0; i < trades.length; i += 1) {
        const t = trades[i];
        if (!t || typeof t !== 'object') continue;
        const durText = t.duration != null && t.duration !== ''
          ? `${t.duration}${t.durationUnit || ''}`
          : '';
        const row = [
          runNum,
          t.index != null ? t.index : (i + 1),
          botName,
          t.contractId != null ? t.contractId : '',
          t.leg || '',
          t.symbol || bot.symbol || '',
          t.contractType || '',
          durText,
          formatPlainNumber(t.stake, decimals),
          formatPlainNumber(t.payout, decimals),
          formatPlainNumber(t.profit, decimals),
          t.status || '',
          t.entrySpot != null ? t.entrySpot : '',
          t.exitSpot != null ? t.exitSpot : '',
          formatTimestampIso(t.purchaseTime),
          formatTimestampIso(t.sellTime),
          stopReason
        ];
        lines.push(row.map(escapeCsvField).join(','));
      }
      return lines.join('\n');
    }

    const lines = [];
    const botLabel = bot.name || bot.id || 'Unnamed Bot';
    const runNumber = run.runNumber != null ? run.runNumber : 1;
    const totalRuns = run.totalRuns != null ? run.totalRuns : runNumber;
    const tradesCount = run.tradesCount != null ? run.tradesCount : trades.length;
    const wins = run.wins != null ? run.wins : 0;
    const losses = run.losses != null ? run.losses : 0;
    const winRate = run.winRatePct != null && Number.isFinite(Number(run.winRatePct))
      ? `${Number(run.winRatePct).toFixed(1)}%`
      : '0.0%';

    lines.push('=== ORBIT BOT RUN LOG ===');
    lines.push(formatKvRow('Exported At', formatTimestampText(data.exportedAt || Date.now())));
    lines.push('');

    lines.push('--- RUN SUMMARY ---');
    lines.push(formatKvRow('Bot Name', `${botLabel}${bot.id ? ` (${bot.id})` : ''}`));
    lines.push(formatKvRow('Run #', `${runNumber} of ${totalRuns}`));
    lines.push(formatKvRow('Account', `${account.id || 'N/A'}${account.type ? ` (${account.type})` : ''}`));
    lines.push(formatKvRow('Currency', currency));
    lines.push(formatKvRow('Started', formatTimestampText(run.startedAt)));
    lines.push(formatKvRow('Ended', formatTimestampText(run.endedAt)));
    lines.push(formatKvRow('Run Duration', formatElapsedDuration(run.startedAt, run.endedAt)));
    lines.push(formatKvRow('Status', bot.status || 'stopped'));
    lines.push(formatKvRow('Stop Reason', `${bot.stopReason || 'N/A'}${bot.stopDetail ? ` — ${bot.stopDetail}` : ''}`));
    lines.push(formatKvRow('Trades', tradesCount));
    lines.push(formatKvRow('Wins / Losses', `${wins}W / ${losses}L`));
    lines.push(formatKvRow('Win Rate', winRate));
    lines.push(formatKvRow('Net P&L', formatAmount(run.netPnl, currency, true)));
    lines.push(formatKvRow('Peak P&L', formatAmount(run.peakPnl, currency, true)));
    lines.push(formatKvRow('Stake Progression', `${formatAmount(run.startingStake, currency, false)} -> ${formatAmount(run.finalStake, currency, false)}`));
    if (run.lifetimeTrades != null || run.lifetimePnl != null) {
      lines.push(formatKvRow(
        'Lifetime Stats',
        `${run.lifetimeTrades != null ? run.lifetimeTrades : 0} trades (${run.lifetimeWins || 0}W / ${run.lifetimeLosses || 0}L), P&L ${formatAmount(run.lifetimePnl, currency, true)}`
      ));
    }
    lines.push('');

    lines.push('--- BOT SETTINGS ---');
    lines.push(formatKvRow('Market', bot.symbolName ? `${bot.symbolName} (${bot.symbol || ''})` : (bot.symbol || 'N/A')));
    lines.push(formatKvRow('Mode / Pair Type', `${bot.tradeMode || 'N/A'} / ${bot.pairType || 'N/A'}`));
    lines.push(formatKvRow('Contracts', `${bot.contractType || 'N/A'}${bot.hedgeContractType ? ` + ${bot.hedgeContractType}` : ''}`));
    lines.push(formatKvRow('Contract Duration', bot.duration != null ? `${bot.duration}${bot.durationUnit || ''}` : 'N/A'));
    const barriers = [];
    if (bot.barrier != null && bot.barrier !== '') barriers.push(`barrier=${bot.barrier}`);
    if (bot.higherBarrier != null && bot.higherBarrier !== '') barriers.push(`high=${bot.higherBarrier}`);
    if (bot.lowerBarrier != null && bot.lowerBarrier !== '') barriers.push(`low=${bot.lowerBarrier}`);
    if (bot.higherBarrierTwo != null && bot.higherBarrierTwo !== '') barriers.push(`high2=${bot.higherBarrierTwo}`);
    if (bot.lowerBarrierTwo != null && bot.lowerBarrierTwo !== '') barriers.push(`low2=${bot.lowerBarrierTwo}`);
    lines.push(formatKvRow('Barriers', barriers.length ? barriers.join(', ') : 'None'));
    lines.push(formatKvRow('Batch Size', bot.batchCount != null ? bot.batchCount : 1));
    lines.push(formatKvRow('Auto-Optimize Ticks', bot.autoOptimizeTicks ? 'Enabled' : 'Disabled'));
    lines.push(formatKvRow('Entry Trigger', `${bot.entryTrigger || 'immediate'}${bot.triggerParam != null && bot.triggerParam !== '' ? ` (${bot.triggerParam})` : ''}`));
    lines.push(formatKvRow('Hedge Cycle', bot.hedgeCycle || 'N/A'));
    lines.push(formatKvRow('Stake Strategy', `${bot.stakeStrategy || 'fixed'}${bot.stakeSteps != null && bot.stakeSteps !== '' ? ` (steps: ${bot.stakeSteps})` : ''}`));
    lines.push(formatKvRow('Base / Active Stake', `${formatAmount(bot.baseStake, currency, false)} / ${formatAmount(bot.activeStake, currency, false)}`));
    lines.push(formatKvRow('Bot Stake Range', formatRangeLimit(bot.minStakeLimit, bot.maxStakeLimit, currency)));
    lines.push(formatKvRow('Max Trades / Run', bot.maxTrades != null && Number(bot.maxTrades) > 0 ? bot.maxTrades : 'Unlimited'));
    lines.push('');

    lines.push('--- RISK CONTROLS ---');
    lines.push(formatKvRow('Session Loss Limit', Number(risk.lossLimit) > 0 ? formatAmount(risk.lossLimit, currency, false) : 'Disabled'));
    lines.push(formatKvRow('Max Positions', Number(risk.maxPositions) > 0 ? risk.maxPositions : 'Unlimited'));
    lines.push(formatKvRow('Global Stake Range', formatRangeLimit(risk.minStakeLimit, risk.maxStakeLimit, currency)));
    lines.push(formatKvRow('Take Profit', Number(risk.takeProfit) > 0 ? formatAmount(risk.takeProfit, currency, false) : 'Disabled'));
    lines.push(formatKvRow('Trailing Profit Lock', Number(risk.trailingStop) > 0 ? formatAmount(risk.trailingStop, currency, false) : 'Disabled'));
    lines.push(formatKvRow('Max Streak Losses', Number(risk.maxConsecutiveLosses) > 0 ? risk.maxConsecutiveLosses : 'Disabled'));
    lines.push('');

    lines.push(`--- TRADES (${trades.length}) ---`);
    if (trades.length === 0) {
      lines.push('(No trades recorded in this run.)');
    } else {
      for (let i = 0; i < trades.length; i += 1) {
        const t = trades[i];
        if (!t || typeof t !== 'object') continue;
        const idx = t.index != null ? t.index : (i + 1);
        const cid = t.contractId != null ? t.contractId : 'N/A';
        const leg = t.leg || '-';
        const ctype = t.contractType || '-';
        const sym = t.symbol || bot.symbol || '-';
        const dur = t.duration != null && t.duration !== '' ? `${t.duration}${t.durationUnit || ''}` : '-';
        const stakeStr = formatAmount(t.stake, currency, false);
        const payoutStr = formatAmount(t.payout, currency, false);
        const pnlStr = formatAmount(t.profit, currency, true);
        const statusStr = String(t.status || 'unknown').toUpperCase();
        const entrySpot = t.entrySpot != null && t.entrySpot !== '' ? t.entrySpot : '-';
        const exitSpot = t.exitSpot != null && t.exitSpot !== '' ? t.exitSpot : '-';
        const openStr = formatTimestampText(t.purchaseTime);
        const closeStr = formatTimestampText(t.sellTime);

        lines.push(
          `#${String(idx).padStart(3, '0')} | ID:${cid} | Leg:${leg} | ${ctype} (${sym}, ${dur}) | Stake:${stakeStr} | Payout:${payoutStr} | P&L:${pnlStr} | ${statusStr} | Spots:${entrySpot}->${exitSpot} | ${openStr} -> ${closeStr}`
        );
        if (t.longcode) {
          lines.push(`     Note: ${t.longcode}`);
        }
      }
    }

    return lines.join('\n');
  }

  /**
   * Save a formatted bot run log to the saved/picked local folder (via File System Access API)
   * or trigger a browser file download fallback when showDirectoryPicker is unavailable.
   *
   * @param {Object} payload
   * @param {Object} [options]
   * @param {'txt'|'json'|'csv'} [options.format='txt']
   * @param {boolean} [options.forcePickFolder=false]
   * @returns {Promise<{ saved: boolean, cancelled?: boolean, mode?: 'folder'|'download', folderName?: string, filename?: string, format?: string }>}
   */
  async function saveBotRunLog(payload, { format = 'txt', forcePickFolder = false } = {}) {
    const fmt = normalizeFormat(format);
    const content = formatBotRunLog(payload, fmt);
    const filename = buildLogFilename(payload, fmt);
    const mimeType = FORMAT_MIME_MAP[fmt] || 'text/plain;charset=utf-8';

    if (supportsDirectoryPicker()) {
      let handle = forcePickFolder ? null : await getSavedDirectoryHandle();

      if (!handle) {
        try {
          const picked = await pickDefaultFolder();
          handle = picked.handle;
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return { saved: false, cancelled: true };
          }
          throw err;
        }
      }

      let hasPerm = await ensureReadWritePermission(handle);
      if (!hasPerm) {
        try {
          const picked = await pickDefaultFolder();
          handle = picked.handle;
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return { saved: false, cancelled: true };
          }
          throw err;
        }
        hasPerm = await ensureReadWritePermission(handle);
        if (!hasPerm) {
          return { saved: false, cancelled: true };
        }
      }

      const fileHandle = await handle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();

      return {
        saved: true,
        mode: 'folder',
        folderName: handle && handle.name ? String(handle.name) : '',
        filename,
        format: fmt
      };
    }

    if (
      typeof document === 'undefined'
      || typeof Blob === 'undefined'
      || typeof URL === 'undefined'
      || typeof URL.createObjectURL !== 'function'
    ) {
      throw new Error('Browser file download APIs are unavailable in this environment.');
    }

    const blob = new Blob([content], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    if (document.body) {
      document.body.appendChild(link);
    }
    try {
      link.click();
    } finally {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
    }

    return {
      saved: true,
      mode: 'download',
      folderName: 'Downloads',
      filename,
      format: fmt
    };
  }

  return {
    supportsDirectoryPicker,
    getSavedDirectoryHandle,
    saveDirectoryHandle,
    clearDirectoryHandle,
    getSavedFolderName,
    pickDefaultFolder,
    ensureReadWritePermission,
    sanitizeFilenameSegment,
    buildLogFilename,
    formatBotRunLog,
    saveBotRunLog
  };
}));
