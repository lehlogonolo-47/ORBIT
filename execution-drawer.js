(() => {
  'use strict';

  const MAX_VISIBLE_ROWS = 100;
  const CONTRACT_NAMES = ['Rise / Fall', 'Higher / Lower', 'Digit Match', 'Touch / No Touch'];
  const state = {
    running: false,
    timer: null,
    runNumber: 0,
    journalCount: 0,
    metrics: {
      stake: 0,
      payout: 0,
      runs: 0,
      lost: 0,
      won: 0,
      profitLoss: 0
    }
  };

  const elements = {
    drawer: document.querySelector('#execution-drawer'),
    content: document.querySelector('#drawer-content'),
    collapseToggle: document.querySelector('#collapse-toggle'),
    resetButton: document.querySelector('#reset-button'),
    runToggle: document.querySelector('#run-toggle'),
    statusText: document.querySelector('#execution-status-text'),
    progress: document.querySelector('#execution-progress'),
    transactionRows: document.querySelector('#transaction-rows'),
    transactionCount: document.querySelector('#transaction-count'),
    journalEntries: document.querySelector('#journal-entries'),
    journalCount: document.querySelector('#journal-count'),
    infoButton: document.querySelector('#metrics-info-button'),
    tooltip: document.querySelector('#metrics-tooltip')
  };

  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => document.querySelector(`#${tab.getAttribute('aria-controls')}`));

  function formatMoney(amount) {
    return `${amount.toFixed(2)} USD`;
  }

  function timeStamp() {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(new Date());
  }

  function setRunning(running) {
    state.running = running;
    elements.drawer.classList.toggle('is-running', running);
    elements.runToggle.classList.toggle('is-stop', running);
    elements.runToggle.setAttribute('aria-pressed', String(running));
    elements.runToggle.querySelector('.button-label').textContent = running ? 'Stop' : 'Run';
    elements.statusText.textContent = running ? 'Bot is running' : 'Bot is not running';
    elements.progress.setAttribute('aria-valuetext', running ? 'Bot is running; progress is active' : 'Bot is not running');
    if (running) elements.progress.removeAttribute('aria-valuenow');
    else elements.progress.setAttribute('aria-valuenow', '0');
  }

  function renderMetrics() {
    document.querySelector('#metric-stake').textContent = formatMoney(state.metrics.stake);
    document.querySelector('#metric-payout').textContent = formatMoney(state.metrics.payout);
    document.querySelector('#metric-runs').textContent = String(state.metrics.runs);
    document.querySelector('#metric-lost').textContent = String(state.metrics.lost);
    document.querySelector('#metric-won').textContent = String(state.metrics.won);
    const profitLoss = document.querySelector('#metric-profit-loss');
    profitLoss.textContent = formatMoney(state.metrics.profitLoss);
    profitLoss.classList.toggle('is-negative', state.metrics.profitLoss < 0);
    profitLoss.classList.toggle('is-positive', state.metrics.profitLoss > 0);
  }

  function prependRow(container, row, emptySelector) {
    const empty = container.querySelector(emptySelector);
    if (empty) empty.remove();
    container.prepend(row);
    while (container.children.length > MAX_VISIBLE_ROWS) container.lastElementChild.remove();
  }

  function addTransaction({ timestamp, contract, stake, payout, won }) {
    const row = document.createElement('tr');
    const values = [timestamp, contract, formatMoney(stake), formatMoney(payout)];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const resultCell = document.createElement('td');
    const result = document.createElement('span');
    result.className = `result-pill ${won ? 'won' : 'lost'}`;
    result.textContent = won ? 'Won' : 'Lost';
    resultCell.append(result);
    row.append(resultCell);
    prependRow(elements.transactionRows, row, '.empty-row');
    elements.transactionCount.textContent = String(state.metrics.runs);
  }

  function addJournalEntry(title, detail, tone = 'default') {
    const entry = document.createElement('li');
    entry.className = `journal-entry${tone === 'trade' ? ' is-trade' : tone === 'warning' ? ' is-warning' : ''}`;
    const time = document.createElement('time');
    time.className = 'journal-time';
    time.dateTime = new Date().toISOString();
    time.textContent = timeStamp();
    const dot = document.createElement('span');
    dot.className = 'journal-dot';
    dot.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.className = 'journal-copy';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const description = document.createElement('span');
    description.textContent = detail;
    copy.append(heading, description);
    entry.append(time, dot, copy);
    prependRow(elements.journalEntries, entry, '.journal-empty');
    state.journalCount += 1;
    elements.journalCount.textContent = String(state.journalCount);
  }

  function simulateExecution() {
    if (!state.running) return;
    const timestamp = timeStamp();
    const stake = [0.35, 0.5, 1, 2][Math.floor(Math.random() * 4)];
    const won = Math.random() >= 0.42;
    const payout = won ? Number((stake * 1.82).toFixed(2)) : 0;
    const profitLoss = Number((payout - stake).toFixed(2));
    const contract = CONTRACT_NAMES[Math.floor(Math.random() * CONTRACT_NAMES.length)];
    state.runNumber += 1;
    state.metrics.stake = Number((state.metrics.stake + stake).toFixed(2));
    state.metrics.payout = Number((state.metrics.payout + payout).toFixed(2));
    state.metrics.runs += 1;
    state.metrics.won += Number(won);
    state.metrics.lost += Number(!won);
    state.metrics.profitLoss = Number((state.metrics.profitLoss + profitLoss).toFixed(2));
    renderMetrics();
    addTransaction({ timestamp, contract, stake, payout, won });
    addJournalEntry(
      `Run #${state.runNumber} ${won ? 'won' : 'lost'}`,
      `${contract} · stake ${formatMoney(stake)} · payout ${formatMoney(payout)} · P/L ${formatMoney(profitLoss)}.`,
      won ? 'trade' : 'warning'
    );
  }

  function startSimulation() {
    if (state.running) return;
    setRunning(true);
    addJournalEntry('Bot started', 'Simulated execution is active.', 'trade');
    simulateExecution();
    state.timer = window.setInterval(simulateExecution, 2200);
  }

  function stopSimulation(logEvent = true) {
    if (!state.running) return;
    window.clearInterval(state.timer);
    state.timer = null;
    setRunning(false);
    if (logEvent) addJournalEntry('Bot stopped', 'No further simulated contracts will be opened.');
  }

  function resetSimulation() {
    stopSimulation(false);
    state.runNumber = 0;
    state.journalCount = 0;
    state.metrics = { stake: 0, payout: 0, runs: 0, lost: 0, won: 0, profitLoss: 0 };
    elements.transactionRows.replaceChildren();
    const transactionEmpty = document.createElement('tr');
    transactionEmpty.className = 'empty-row';
    const transactionEmptyCell = document.createElement('td');
    transactionEmptyCell.colSpan = 5;
    transactionEmptyCell.textContent = 'No simulated transactions yet. Press Run to begin.';
    transactionEmpty.append(transactionEmptyCell);
    elements.transactionRows.append(transactionEmpty);
    elements.journalEntries.replaceChildren();
    const journalEmpty = document.createElement('li');
    journalEmpty.className = 'journal-empty';
    journalEmpty.textContent = 'Execution events will appear here when you run the simulation.';
    elements.journalEntries.append(journalEmpty);
    elements.transactionCount.textContent = '0';
    elements.journalCount.textContent = '0';
    renderMetrics();
  }

  function selectTab(selectedIndex, moveFocus = false) {
    tabs.forEach((tab, index) => {
      const active = index === selectedIndex;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
    if (moveFocus) tabs[selectedIndex].focus();
  }

  elements.runToggle.addEventListener('click', () => {
    if (state.running) stopSimulation();
    else startSimulation();
  });

  elements.resetButton.addEventListener('click', resetSimulation);

  elements.collapseToggle.addEventListener('click', () => {
    const expanded = elements.collapseToggle.getAttribute('aria-expanded') === 'true';
    elements.drawer.classList.toggle('is-collapsed', expanded);
    elements.collapseToggle.setAttribute('aria-expanded', String(!expanded));
    elements.collapseToggle.setAttribute('aria-label', expanded ? 'Expand drawer' : 'Collapse drawer');
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      selectTab((index + offset + tabs.length) % tabs.length, true);
    });
  });

  elements.infoButton.addEventListener('click', () => {
    const open = elements.infoButton.getAttribute('aria-expanded') === 'true';
    elements.infoButton.setAttribute('aria-expanded', String(!open));
    elements.tooltip.hidden = open;
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.metrics-info')) return;
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || elements.tooltip.hidden) return;
    elements.tooltip.hidden = true;
    elements.infoButton.setAttribute('aria-expanded', 'false');
    elements.infoButton.focus();
  });

  window.addEventListener('pagehide', () => {
    if (state.timer !== null) window.clearInterval(state.timer);
  });

  renderMetrics();
})();
