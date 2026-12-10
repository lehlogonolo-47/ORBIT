'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Strategy = require('../strategy-engine');
const OrbitLogSaver = require('../bot-log-saver');

describe('Stake Range Limits & Bot Run Log Saver', () => {
  describe('Strategy.clampStakeToRange', () => {
    it('clamps below min up to min, above max down to max, and keeps inside-range unchanged', () => {
      assert.equal(Strategy.clampStakeToRange(0.5, { minStake: 2, maxStake: 10, currency: 'USD' }), 2);
      assert.equal(Strategy.clampStakeToRange(15.25, { minStake: 2, maxStake: 10, currency: 'USD' }), 10);
      assert.equal(Strategy.clampStakeToRange(5.75, { minStake: 2, maxStake: 10, currency: 'USD' }), 5.75);
      assert.equal(Strategy.clampStakeToRange(-4, { minStake: 1.5, maxStake: 10, currency: 'USD' }), 1.5);
      assert.equal(Strategy.clampStakeToRange(NaN, { minStake: 1.5, maxStake: 10, currency: 'USD' }), 1.5);
    });

    it('treats 0, Infinity, null, and empty string bounds as disabled', () => {
      assert.equal(Strategy.clampStakeToRange(0.35, { minStake: 0, maxStake: Infinity, currency: 'USD' }), 0.35);
      assert.equal(Strategy.clampStakeToRange(250, { minStake: 0, maxStake: 0, currency: 'USD' }), 250);
      assert.equal(Strategy.clampStakeToRange(42.5, { minStake: null, maxStake: '', currency: 'USD' }), 42.5);
      assert.equal(Strategy.clampStakeToRange(42.5), 42.5);
    });

    it('prefers the max cap when minStake > maxStake (conflict)', () => {
      assert.equal(Strategy.clampStakeToRange(12, { minStake: 20, maxStake: 10, currency: 'USD' }), 10);
      assert.equal(Strategy.clampStakeToRange(5, { minStake: 20, maxStake: 10, currency: 'USD' }), 10);
    });

    it('applies exact currency decimal rounding for crypto and fiat', () => {
      assert.equal(
        Strategy.clampStakeToRange(0.000012349, { minStake: 0.00001, maxStake: 0.005, currency: 'BTC' }),
        0.00001235
      );
      assert.equal(
        Strategy.clampStakeToRange(0.000001, { minStake: 0.00005, maxStake: 0.01, currency: 'BTC' }),
        0.00005
      );
      assert.equal(
        Strategy.clampStakeToRange(1.2345678, { minStake: 0.5, maxStake: 5, currency: 'XRP' }),
        1.234568
      );
      assert.equal(
        Strategy.clampStakeToRange(123.6, { minStake: 100, maxStake: 500, currency: 'JPY' }),
        124
      );
      assert.equal(
        Strategy.clampStakeToRange(1.235, { minStake: 1, maxStake: 5, currency: 'USD' }),
        1.24
      );
    });
  });

  describe('Strategy.computeNextStake with minStake and maxStake', () => {
    it('clamps fixed strategy baseStake to [minStake, maxStake]', () => {
      const belowMin = Strategy.computeNextStake({
        strategy: 'fixed',
        baseStake: 1,
        minStake: 3,
        maxStake: 15,
        currency: 'USD'
      });
      assert.equal(belowMin.stake, 3);
      assert.equal(belowMin.strategy, 'fixed');

      const aboveMax = Strategy.computeNextStake({
        strategy: 'fixed',
        baseStake: 25,
        minStake: 3,
        maxStake: 15,
        currency: 'USD'
      });
      assert.equal(aboveMax.stake, 15);
    });

    it('bounds paroli compounding to [minStake, maxStake] on wins and resets cleanly', () => {
      const win1 = Strategy.computeNextStake({
        strategy: 'paroli',
        baseStake: 2,
        currentStake: 2,
        lastOutcome: 'win',
        consecutiveWins: 1,
        lastPayoutRatio: 1.95,
        paroliSteps: 3,
        minStake: 1.5,
        maxStake: 6,
        currency: 'USD'
      });
      assert.equal(win1.stake, 3.9);
      assert.equal(win1.paroliStep, 1);

      const win2Capped = Strategy.computeNextStake({
        strategy: 'paroli',
        baseStake: 2,
        currentStake: 3.9,
        lastOutcome: 'win',
        consecutiveWins: 2,
        lastPayoutRatio: 1.95,
        paroliSteps: 3,
        minStake: 1.5,
        maxStake: 6,
        currency: 'USD'
      });
      assert.equal(win2Capped.stake, 6);
      assert.equal(win2Capped.paroliStep, 2);

      const resetToMinFloor = Strategy.computeNextStake({
        strategy: 'paroli',
        baseStake: 1,
        currentStake: 4,
        lastOutcome: 'loss',
        consecutiveWins: 0,
        paroliSteps: 3,
        minStake: 2.5,
        maxStake: 6,
        currency: 'USD'
      });
      assert.equal(resetToMinFloor.stake, 2.5);
      assert.equal(resetToMinFloor.paroliStep, 0);
    });

    it('bounds smart_recovery stake so it never exceeds maxStake and never drops below minStake', () => {
      const step1 = Strategy.computeNextStake({
        strategy: 'smart_recovery',
        baseStake: 1,
        currentStake: 1,
        lastOutcome: 'loss',
        cumulativeLoss: 1,
        lastPayoutRatio: 1.9,
        maxRecoverySteps: 3,
        recoveryStep: 0,
        minStake: 2,
        maxStake: 5,
        currency: 'USD'
      });
      // needed = (1 + 0.25) / 0.9 = 1.388... -> clamped up to minStake 2
      assert.equal(step1.stake, 2);
      assert.equal(step1.recoveryStep, 1);

      const step2Capped = Strategy.computeNextStake({
        strategy: 'smart_recovery',
        baseStake: 1,
        currentStake: 2,
        lastOutcome: 'loss',
        cumulativeLoss: 12,
        lastPayoutRatio: 1.9,
        maxRecoverySteps: 3,
        recoveryStep: 1,
        minStake: 2,
        maxStake: 5,
        currency: 'USD'
      });
      // needed = (12 + 0.25) / 0.9 = 13.61... -> capped at maxStake 5
      assert.equal(step2Capped.stake, 5);
      assert.equal(step2Capped.recoveryStep, 2);

      const winReset = Strategy.computeNextStake({
        strategy: 'smart_recovery',
        baseStake: 1,
        currentStake: 5,
        lastOutcome: 'win',
        cumulativeLoss: 0,
        lastPayoutRatio: 1.9,
        maxRecoverySteps: 3,
        recoveryStep: 2,
        minStake: 2,
        maxStake: 5,
        currency: 'USD'
      });
      assert.equal(winReset.stake, 2);
      assert.equal(winReset.recoveryStep, 0);
    });
  });

  describe('OrbitLogSaver filename helpers', () => {
    it('sanitizes unsafe characters, collapses separators, truncates to 48 chars, and defaults to bot', () => {
      assert.equal(OrbitLogSaver.sanitizeFilenameSegment('  Step 100 / Auto:Scan*?!  '), 'Step-100-Auto-Scan');
      assert.equal(OrbitLogSaver.sanitizeFilenameSegment('___alpha---beta___'), 'alpha-beta');
      assert.equal(OrbitLogSaver.sanitizeFilenameSegment('///...---'), 'bot');
      assert.equal(OrbitLogSaver.sanitizeFilenameSegment(''), 'bot');
      assert.equal(OrbitLogSaver.sanitizeFilenameSegment(null), 'bot');

      const longName = 'A'.repeat(65);
      const sanitizedLong = OrbitLogSaver.sanitizeFilenameSegment(longName);
      assert.equal(sanitizedLong.length, 48);
      assert.equal(sanitizedLong, 'A'.repeat(48));
    });

    it('builds descriptive run log filenames for txt, json, and csv', () => {
      const payload = {
        exportedAt: '2026-04-15T09:05:07.000Z',
        bot: { name: 'Step 100 / Hedge!' },
        run: { runNumber: 4 }
      };

      const txtName = OrbitLogSaver.buildLogFilename(payload, 'txt');
      const jsonName = OrbitLogSaver.buildLogFilename(payload, 'json');
      const csvName = OrbitLogSaver.buildLogFilename(payload, 'csv');
      const fallbackName = OrbitLogSaver.buildLogFilename(payload, 'xml');

      assert.match(txtName, /^ORBIT_Step-100-Hedge_Run4_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.txt$/);
      assert.match(jsonName, /^ORBIT_Step-100-Hedge_Run4_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/);
      assert.match(csvName, /^ORBIT_Step-100-Hedge_Run4_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.csv$/);
      assert.match(fallbackName, /\.txt$/);
    });
  });

  describe('OrbitLogSaver.formatBotRunLog', () => {
    const samplePayload = {
      exportedAt: '2026-04-15T12:30:00.000Z',
      account: { id: 'VRTC90001', type: 'demo', currency: 'USD' },
      bot: {
        id: 'bot-42',
        name: 'Step 100 Dual-Leg',
        symbol: 'stpRNG',
        symbolName: 'Step Index 100',
        tradeMode: 'hedge',
        pairType: 'rise_fall',
        contractType: 'CALL+PUT',
        hedgeContractType: 'PUT',
        duration: 2,
        durationUnit: 't',
        higherBarrier: '+0.50',
        lowerBarrier: '-0.50',
        batchCount: 2,
        autoOptimizeTicks: true,
        entryTrigger: 'volatility_squeeze',
        triggerParam: 0.3,
        hedgeCycle: 'synchronized',
        stakeStrategy: 'smart_recovery',
        stakeSteps: 3,
        baseStake: 2,
        activeStake: 3.5,
        minStakeLimit: 1.5,
        maxStakeLimit: 12,
        maxTrades: 20,
        status: 'stopped',
        stopReason: 'Take-profit target hit',
        stopDetail: 'Locked +15.00 USD profit.'
      },
      run: {
        runNumber: 3,
        totalRuns: 5,
        startedAt: 1776255600,
        endedAt: 1776256200,
        tradesCount: 2,
        wins: 1,
        losses: 1,
        winRatePct: 50,
        netPnl: 1.82,
        peakPnl: 3.82,
        startingStake: 2,
        finalStake: 3.5,
        lifetimeTrades: 14,
        lifetimeWins: 9,
        lifetimeLosses: 5,
        lifetimePnl: 12.4
      },
      riskControls: {
        lossLimit: 25,
        maxPositions: 6,
        minStakeLimit: 1,
        maxStakeLimit: 10,
        takeProfit: 15,
        trailingStop: 5,
        maxConsecutiveLosses: 4
      },
      trades: [
        {
          index: 1,
          contractId: '99001122',
          leg: 'A',
          contractType: 'CALL',
          symbol: 'stpRNG',
          duration: 2,
          durationUnit: 't',
          stake: 2,
          payout: 3.82,
          profit: 1.82,
          status: 'won',
          entrySpot: 8500.1,
          exitSpot: 8500.3,
          purchaseTime: 1776255610,
          sellTime: 1776255614,
          longcode: 'Win payout if Step Index 100 after 2 ticks is strictly higher.'
        },
        {
          index: 2,
          contractId: '99001123',
          leg: 'B',
          contractType: 'PUT',
          symbol: 'stpRNG',
          duration: 2,
          durationUnit: 't',
          stake: 2,
          payout: 0,
          profit: -2,
          status: 'lost',
          entrySpot: 8500.1,
          exitSpot: 8500.3,
          purchaseTime: 1776255610,
          sellTime: 1776255614,
          longcode: ''
        }
      ]
    };

    it('formats detailed human-readable txt logs with bot settings, risk controls, stake range, stop reason, and trades', () => {
      const txt = OrbitLogSaver.formatBotRunLog(samplePayload, 'txt');

      assert.match(txt, /=== ORBIT BOT RUN LOG ===/);
      assert.match(txt, /Step 100 Dual-Leg \(bot-42\)/);
      assert.match(txt, /Run #\s+: 3 of 5/);
      assert.match(txt, /Stop Reason\s+: Take-profit target hit — Locked \+15\.00 USD profit\./);
      assert.match(txt, /Market\s+: Step Index 100 \(stpRNG\)/);
      assert.match(txt, /Bot Stake Range\s+: 1\.50 USD -> 12\.00 USD/);
      assert.match(txt, /Global Stake Range\s+: 1\.00 USD -> 10\.00 USD/);
      assert.match(txt, /Take Profit\s+: 15\.00 USD/);
      assert.match(txt, /Trailing Profit Lock\s+: 5\.00 USD/);
      assert.match(txt, /Max Streak Losses\s+: 4/);
      assert.match(txt, /--- TRADES \(2\) ---/);
      assert.match(txt, /#001 \| ID:99001122 \| Leg:A \| CALL \(stpRNG, 2t\) \| Stake:2\.00 USD \| Payout:3\.82 USD \| P&L:\+1\.82 USD \| WON \| Spots:8500\.1->8500\.3/);
      assert.match(txt, /Note: Win payout if Step Index 100/);
      assert.match(txt, /#002 \| ID:99001123 \| Leg:B \| PUT \(stpRNG, 2t\) \| Stake:2\.00 USD \| Payout:0\.00 USD \| P&L:-2\.00 USD \| LOST/);
    });

    it('formats valid JSON preserving run metadata, stake ranges, stop reason, and trades', () => {
      const raw = OrbitLogSaver.formatBotRunLog(samplePayload, 'json');
      const parsed = JSON.parse(raw);

      assert.equal(parsed.bot.name, 'Step 100 Dual-Leg');
      assert.equal(parsed.bot.stopReason, 'Take-profit target hit');
      assert.equal(parsed.bot.minStakeLimit, 1.5);
      assert.equal(parsed.bot.maxStakeLimit, 12);
      assert.equal(parsed.run.runNumber, 3);
      assert.equal(parsed.run.totalRuns, 5);
      assert.equal(parsed.riskControls.minStakeLimit, 1);
      assert.equal(parsed.riskControls.maxStakeLimit, 10);
      assert.equal(parsed.trades.length, 2);
      assert.equal(parsed.trades[0].contractId, '99001122');
      assert.equal(parsed.trades[1].profit, -2);
    });

    it('formats CSV with proper quoting and formula-injection neutralization', () => {
      const trickyPayload = {
        ...samplePayload,
        bot: {
          ...samplePayload.bot,
          name: '=CMD("calc"), "Alpha"\nBot',
          stopReason: '+SUM(1,2) "Manual, Stop"'
        },
        trades: [
          {
            ...samplePayload.trades[0],
            contractId: '@12345',
            contractType: '-HYPERLINK("http://evil")',
            profit: -1.9
          }
        ]
      };

      const csv = OrbitLogSaver.formatBotRunLog(trickyPayload, 'csv');
      const lines = csv.split('\n');
      assert.equal(lines[0], 'Run,Trade#,BotName,ContractId,Leg,Symbol,ContractType,Duration,Stake,Payout,Profit,Status,EntrySpot,ExitSpot,OpenedAt,ClosedAt,StopReason');

      const body = lines.slice(1).join('\n');
      // Formula-starting fields must be prefixed with a single quote and properly CSV-quoted when containing commas/quotes/newlines
      assert.ok(body.includes('"\'=CMD(""calc""), ""Alpha""\nBot"'), 'BotName should neutralize = and quote commas/quotes/newlines');
      assert.ok(body.includes("'@12345"), 'ContractId starting with @ should be neutralized');
      assert.ok(body.includes("'-HYPERLINK(\"\"http://evil\"\")"), 'ContractType starting with - formula should be neutralized');
      assert.ok(body.includes('"\'+SUM(1,2) ""Manual, Stop"""'), 'StopReason starting with + formula should be neutralized and quoted');
      // Pure signed numeric profit values should stay plain numeric (not prefixed with ')
      assert.ok(body.includes(',-1.90,'), 'Numeric negative profit should remain unprefixed');
    });
  });
});
