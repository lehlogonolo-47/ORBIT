'use strict';

const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild-wasm');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dashboard-dist');
const files = [
  'index.html',
  'styles.css',
  'app.js',
  'heartbeat-worker.js',
  'strategy-engine.js',
  'bot-log-saver.js',
  'dtrader-chart.js',
  'execution-drawer.html',
  'execution-drawer.css',
  'execution-drawer.js',
  'privacy.html',
  'safety.html',
  'robots.txt',
  'security.txt',
  'sitemap.xml',
  'trust.css',
  'favicon.svg'
];

async function buildDashboard() {
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });

  for (const file of [...files, 'bot-dashboard.html']) {
    fs.copyFileSync(path.join(root, file), path.join(output, file));
  }
}

buildDashboard().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
