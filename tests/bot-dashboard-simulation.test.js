'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadTypeScriptModule(fileName) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'dashboard', fileName), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }).outputText.concat(
    '\nmodule.exports = { createId, validateConfiguration, zonedDateTimeToUtc, getScheduledStart, createSimulationSession, activateScheduledSession, pauseSimulation, resumeSimulation, stopSimulation, tickSimulation };'
  );

  const sandbox = {
    module: { exports: {} },
    exports: {},
    globalThis: globalThis,
    Date,
    Intl,
    Math,
    Number,
    Object,
    Array,
    String,
    Set,
    console
  };
  vm.runInNewContext(transpiled, sandbox, { filename: fileName });
  return sandbox.module.exports;
}

const engine = loadTypeScriptModule('simulation.ts');

function configuration(overrides = {}) {
  return {
    id: 'bot-test',
    name: 'Test bot',
    marketCategory: 'synthetic',
    submarket: 'Volatility',
    symbol: 'R_10',
    tradeType: 'rise_fall',
    duration: 5,
    durationUnit: 'ticks',
    stake: 10,
    currency: 'USD',
    barrier: '',
    prediction: '',
    scheduleEnabled: true,
    scheduleMode: 'scheduled',
    startDate: '2026-01-15',
    startHour: 9,
    startMinute: 30,
    timeFormat: '24h',
    timezone: 'Africa/Johannesburg',
    onceOnly: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

test('timezone-aware scheduler converts Johannesburg start time to UTC', () => {
  const utc = engine.zonedDateTimeToUtc('2026-01-15', 9, 30, 'Africa/Johannesburg');
  assert.equal(utc.toISOString(), '2026-01-15T07:30:00.000Z');
});

test('scheduled session does not start before the configured time', () => {
  const config = configuration();
  const session = engine.createSimulationSession(config, new Date('2026-01-15T07:00:00.000Z'));
  assert.equal(session.status, 'scheduled');
  assert.equal(engine.activateScheduledSession(session, new Date('2026-01-15T07:29:59.999Z')).status, 'scheduled');
  assert.equal(engine.activateScheduledSession(session, new Date('2026-01-15T07:30:00.000Z')).status, 'running');
});

test('validation rejects incomplete contract parameters', () => {
  const errors = engine.validateConfiguration(configuration({
    name: '',
    stake: 0,
    tradeType: 'higher_lower',
    barrier: ''
  }));
  assert.ok(errors.includes('Bot name is required.'));
  assert.ok(errors.includes('Stake must be greater than zero.'));
  assert.ok(errors.includes('Barrier is required for this trade type.'));
});

test('pause, resume and stop transitions preserve session identity', () => {
  const session = engine.createSimulationSession(configuration({ scheduleEnabled: false }), new Date('2026-01-15T07:00:00.000Z'));
  const paused = engine.pauseSimulation(session);
  assert.equal(paused.status, 'paused');
  assert.equal(engine.resumeSimulation(paused).status, 'running');
  assert.equal(engine.stopSimulation(paused).status, 'stopped');
  assert.equal(paused.id, session.id);
});
