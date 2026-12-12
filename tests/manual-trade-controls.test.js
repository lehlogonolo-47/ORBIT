'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('manual trade exposes hedge and auto-trade controls', () => {
  assert.match(html, /id="dt-hedge-button"/);
  assert.match(html, /id="dt-auto-button"/);
  assert.match(html, /id="dt-auto-runs"/);
  assert.match(html, /id="dt-auto-take-profit"/);
  assert.match(html, /id="dt-auto-stop-loss"/);
});

test('manual trade handlers use a shared execution path', () => {
  assert.match(app, /els\.dtHedgeButton\)\s+els\.dtHedgeButton\.addEventListener\('click', executeDTraderHedge\)/);
  assert.match(app, /els\.dtAutoButton\)\s+els\.dtAutoButton\.addEventListener\('click', runManualAutoTrade\)/);
  assert.match(app, /async function executeDTraderOrders\(plans, isHedge = false, options = \{\}\)/);
  assert.doesNotMatch(app, /executeDTraderBuyLegacy/);
});
