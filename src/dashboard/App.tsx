import { useEffect, useMemo, useState } from 'react';
import { AccountBar } from './components/AccountBar';
import { BotLibrary } from './components/BotLibrary';
import { ConfigurationForm } from './components/ConfigurationForm';
import { ConfigurationSummary } from './components/ConfigurationSummary';
import { SessionActivity } from './components/SessionActivity';
import {
  activateScheduledSession,
  createId,
  createSimulationSession,
  pauseSimulation,
  resumeSimulation,
  stopSimulation,
  tickSimulation,
  validateConfiguration
} from './simulation';
import {
  DerivTradingConnection,
  fetchActiveSymbols,
  loadDerivAccounts,
  type AuthContext
} from './deriv';
import { cloneConfiguration, loadDashboardState, saveDashboardState } from './storage';
import type { BotConfiguration, DashboardState, DerivAccount, DerivConnection, MarketOption, SimulationSession } from './types';

function todayString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function createDefaultConfiguration(): BotConfiguration {
  return {
    id: createId('bot'),
    name: 'New simulation bot',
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
    digitPrediction: 5,
    scheduleEnabled: false,
    scheduleMode: 'immediate',
    startDate: todayString(),
    startHour: 9,
    startMinute: 0,
    timeFormat: '24h',
    timezone: 'Africa/Johannesburg',
    onceOnly: true,
    updatedAt: new Date().toISOString()
  };
}

function findSession(sessions: SimulationSession[], configurationId: string): SimulationSession | undefined {
  return sessions.find((session) => session.configurationId === configurationId);
}

export default function App() {
  const initial = useMemo(() => {
    try {
      return { state: loadDashboardState(), error: '' };
    } catch {
      return {
        state: { configurations: [], sessions: [], activeConfigurationId: null } satisfies DashboardState,
        error: 'Saved dashboard data could not be read. A fresh workspace was opened.'
      };
    }
  }, []);
  const initialState = initial.state;
  const [state, setState] = useState<DashboardState>(initialState);
  const [draft, setDraft] = useState<BotConfiguration>(() => {
    const active = initialState.configurations.find((item) => item.id === initialState.activeConfigurationId);
    return active ? { ...active } : createDefaultConfiguration();
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [storageError, setStorageError] = useState(initial.error);
  const [marketOptions, setMarketOptions] = useState<MarketOption[]>([]);
  const [marketError, setMarketError] = useState('');
  const [accounts, setAccounts] = useState<DerivAccount[]>([]);
  const [auth, setAuth] = useState<AuthContext | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [connection, setConnection] = useState<DerivConnection>({
    account: { id: '', accountType: 'demo', currency: 'USD', label: '' },
    balance: null,
    currency: 'USD',
    connected: false,
    connecting: false,
    error: ''
  });
  const [executionMode, setExecutionMode] = useState<'simulation' | 'live'>('simulation');
  const [liveConnection, setLiveConnection] = useState<DerivTradingConnection | null>(null);
  const [pendingLiveConfig, setPendingLiveConfig] = useState<BotConfiguration | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchActiveSymbols(), loadDerivAccounts()])
      .then(([symbols, accountData]) => {
        if (!active) return;
        setMarketOptions(symbols);
        setAccounts(accountData.accounts);
        setAuth(accountData.auth);
        const demo = accountData.accounts.find((account) => account.accountType === 'demo');
        setSelectedAccountId(demo?.id ?? accountData.accounts[0]?.id ?? '');
        setDraft((current) => {
          if (symbols.some((symbol) => symbol.value === current.symbol)) return current;
          const first = symbols.find((symbol) => symbol.category === current.marketCategory) ?? symbols[0];
          if (!first) return current;
          return {
            ...current,
            marketCategory: first.category,
            submarket: first.submarket,
            symbol: first.value
          };
        });
      })
      .catch((error) => {
        if (active) setMarketError(error instanceof Error ? error.message : 'Could not load Deriv markets.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => liveConnection?.disconnect(), [liveConnection]);

  useEffect(() => {
    try {
      saveDashboardState(state);
      setStorageError('');
    } catch {
      setStorageError('Changes could not be saved in this browser.');
    }
  }, [state]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((current) => {
        let changed = false;
        const sessions = current.sessions.map((session) => {
          const activated = activateScheduledSession(session);
          const next = activated.status === 'running' ? tickSimulation(activated) : activated;
          if (next !== session) changed = true;
          return next;
        });
        return changed ? { ...current, sessions } : current;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, []);

  const selectConfiguration = (id: string) => {
    const config = state.configurations.find((item) => item.id === id);
    if (!config) return;
    setDraft({ ...config });
    setErrors([]);
    setState((current) => ({ ...current, activeConfigurationId: id }));
  };

  const createConfiguration = () => {
    const config = createDefaultConfiguration();
    setDraft(config);
    setErrors([]);
    setState((current) => ({ ...current, activeConfigurationId: null }));
  };

  const saveConfiguration = () => {
    const validationErrors = validateConfiguration(draft);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;

    const saved = { ...draft, updatedAt: new Date().toISOString() };
    setState((current) => {
      const exists = current.configurations.some((item) => item.id === saved.id);
      return {
        ...current,
        activeConfigurationId: saved.id,
        configurations: exists
          ? current.configurations.map((item) => item.id === saved.id ? saved : item)
          : [...current.configurations, saved]
      };
    });
    setDraft(saved);
  };

  const deleteConfiguration = (id: string) => {
    const session = findSession(state.sessions, id);
    if (session && ['running', 'paused', 'scheduled'].includes(session.status)) return;
    setState((current) => ({
      ...current,
      configurations: current.configurations.filter((item) => item.id !== id),
      sessions: current.sessions.filter((item) => item.configurationId !== id),
      activeConfigurationId: current.activeConfigurationId === id ? null : current.activeConfigurationId
    }));
    if (state.activeConfigurationId === id) createConfiguration();
  };

  const duplicateConfiguration = (id: string) => {
    const config = state.configurations.find((item) => item.id === id);
    if (!config) return;
    const duplicate = cloneConfiguration(config);
    setState((current) => ({
      ...current,
      configurations: [...current.configurations, duplicate],
      activeConfigurationId: duplicate.id
    }));
    setDraft(duplicate);
    setErrors([]);
  };

  const runSession = (configurationId: string) => {
    const config = state.configurations.find((item) => item.id === configurationId);
    if (!config) return;
    const validationErrors = validateConfiguration(config);
    if (validationErrors.length > 0) {
      selectConfiguration(configurationId);
      setErrors(validationErrors);
      return;
    }
    const existing = findSession(state.sessions, configurationId);
    if (existing && config.onceOnly) return;
    if (executionMode === 'live') {
      if (!connection.connected) {
        setConnection((current) => ({ ...current, error: 'Connect a demo or real Deriv account before executing a live trade.' }));
        return;
      }
      if (config.currency !== connection.currency) {
        setConnection((current) => ({
          ...current,
          error: `Set the configuration currency to ${connection.currency} for this account.`
        }));
        return;
      }
      setPendingLiveConfig(config);
      return;
    }
    const session = createSimulationSession(config);
    setState((current) => ({
      ...current,
      sessions: [...current.sessions.filter((item) => item.configurationId !== configurationId), session]
    }));
  };

  const connectAccount = async () => {
    const account = accounts.find((item) => item.id === selectedAccountId);
    if (!account || !auth) return;
    liveConnection?.disconnect();
    setConnection({
      account,
      balance: null,
      currency: account.currency,
      connected: false,
      connecting: true,
      error: ''
    });
    try {
      const nextConnection = new DerivTradingConnection(
        auth,
        account,
        (balance, currency) => setConnection((current) => ({ ...current, balance, currency })),
        (message) => setConnection((current) => ({ ...current, error: message }))
      );
      await nextConnection.connect();
      setLiveConnection(nextConnection);
      setConnection((current) => ({ ...current, connected: true, connecting: false }));
    } catch (error) {
      setConnection((current) => ({
        ...current,
        connecting: false,
        error: error instanceof Error ? error.message : 'Could not connect to Deriv.'
      }));
    }
  };

  const disconnectAccount = () => {
    liveConnection?.disconnect();
    setLiveConnection(null);
    setConnection((current) => ({
      ...current,
      balance: null,
      connected: false,
      connecting: false,
      error: ''
    }));
  };

  const executeLiveTrade = async () => {
    if (!pendingLiveConfig || !liveConnection || !connection.connected) return;
    setLiveBusy(true);
    try {
      const result = await liveConnection.executeContract(pendingLiveConfig);
      const now = new Date().toISOString();
      const session: SimulationSession = {
        id: createId('live-session'),
        configurationId: pendingLiveConfig.id,
        status: 'completed',
        startedAt: now,
        scheduledFor: null,
        pausedAt: null,
        stoppedAt: now,
        iterations: 1,
        hypotheticalPnl: 0,
        logs: [{
          id: createId('log'),
          timestamp: now,
          level: 'success',
          message: `Live contract confirmed: #${result.contractId}. Payout ${result.payout.toFixed(2)} ${connection.currency}.`
        }]
      };
      setState((current) => ({
        ...current,
        sessions: [...current.sessions.filter((item) => item.configurationId !== pendingLiveConfig.id), session]
      }));
      setPendingLiveConfig(null);
    } catch (error) {
      setConnection((current) => ({
        ...current,
        error: error instanceof Error ? error.message : 'The live trade could not be completed.'
      }));
      setPendingLiveConfig(null);
    } finally {
      setLiveBusy(false);
    }
  };

  const updateSession = (configurationId: string, updater: (session: SimulationSession) => SimulationSession) => {
    setState((current) => ({
      ...current,
      sessions: current.sessions.map((session) => (
        session.configurationId === configurationId ? updater(session) : session
      ))
    }));
  };

  const activeConfiguration = state.configurations.find((item) => item.id === state.activeConfigurationId);
  const savedConfiguration = activeConfiguration
    ? JSON.stringify(activeConfiguration) === JSON.stringify(draft)
    : false;
  const runningCount = state.sessions.filter((session) => ['running', 'paused', 'scheduled'].includes(session.status)).length;

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <a className="dashboard-brand" href="/index.html" aria-label="Orbit home">
          <span className="brand-symbol">O</span>
          <span><strong>ORBIT</strong><small>BOT STUDIO</small></span>
        </a>
        <nav aria-label="Dashboard navigation">
          <a className="nav-item active" href="#workspace"><span>⌘</span> Bot workspace</a>
          <a className="nav-item" href="#activity"><span>↗</span> Activity</a>
          <a className="nav-item" href="/index.html"><span>‹</span> Main dashboard</a>
        </nav>
        <div className="sidebar-status">
          <span className="live-dot" />
          <div><strong>Simulation engine</strong><small>{runningCount} active session{runningCount === 1 ? '' : 's'}</small></div>
        </div>
      </aside>

      <main className="dashboard-main" id="workspace">
        <header className="dashboard-topbar">
          <div>
            <p>WORKSPACE / BOT CONFIGURATION</p>
            <h1>Configuration dashboard<span>.</span></h1>
          </div>
          <div className="topbar-actions">
            <div className="execution-mode" aria-label="Execution mode">
              <button
                type="button"
                className={executionMode === 'simulation' ? 'selected' : ''}
                onClick={() => setExecutionMode('simulation')}
              >Simulation</button>
              <button
                type="button"
                className={executionMode === 'live' ? 'selected' : ''}
                onClick={() => setExecutionMode('live')}
              >Live trade</button>
            </div>
            <a href="/index.html" className="button secondary">Exit dashboard</a>
          </div>
        </header>
        <AccountBar
          accounts={accounts}
          connection={connection}
          selectedAccountId={selectedAccountId}
          onSelectAccount={setSelectedAccountId}
          onConnect={connectAccount}
          onDisconnect={disconnectAccount}
        />

        <div className="dashboard-content">
          {storageError && <div className="storage-error" role="alert">{storageError}</div>}
          {marketError && <div className="storage-error" role="alert">{marketError}</div>}
          <div className="workspace-layout">
            <BotLibrary
              configurations={state.configurations}
              marketOptions={marketOptions}
              sessions={state.sessions}
              activeId={state.activeConfigurationId}
              executionMode={executionMode}
              onSelect={selectConfiguration}
              onCreate={createConfiguration}
              onDuplicate={duplicateConfiguration}
              onDelete={deleteConfiguration}
              onRun={runSession}
              onPause={(id) => updateSession(id, pauseSimulation)}
              onResume={(id) => updateSession(id, resumeSimulation)}
              onStop={(id) => updateSession(id, stopSimulation)}
            />
            <div className="configuration-workspace">
              <div className="workspace-heading">
                <div>
                  <p className="panel-eyebrow">{activeConfiguration ? 'Editing saved configuration' : 'New configuration'}</p>
                  <input
                    className="bot-name-input"
                    aria-label="Bot name"
                    value={draft.name}
                    maxLength={48}
                    onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                  />
                </div>
                <span className="draft-status">{savedConfiguration ? 'Saved' : 'Unsaved changes'}</span>
              </div>
              <ConfigurationForm
                config={draft}
                marketOptions={marketOptions}
                errors={errors}
                isEditing={Boolean(activeConfiguration)}
                onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
                onSave={saveConfiguration}
                onReset={createConfiguration}
              />
            </div>
            <ConfigurationSummary config={draft} marketOptions={marketOptions} />
          </div>
          <div id="activity">
            <SessionActivity configurations={state.configurations} sessions={state.sessions} />
          </div>
        </div>
      </main>
      {pendingLiveConfig && (
        <div className="modal-backdrop" role="presentation">
          <div className="live-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="live-confirm-title">
            <p className="panel-eyebrow">Confirm live execution</p>
            <h2 id="live-confirm-title">Execute on {connection.account.accountType} account?</h2>
            <p>
              This will request one {pendingLiveConfig.tradeType.replaceAll('_', ' ')} contract for
              {' '}{pendingLiveConfig.stake.toFixed(2)} {pendingLiveConfig.currency} on {pendingLiveConfig.symbol}.
              {connection.account.accountType === 'real' && ' Real funds can be lost.'}
            </p>
            <div className="modal-actions">
              <button type="button" className="button secondary" disabled={liveBusy} onClick={() => setPendingLiveConfig(null)}>Cancel</button>
              <button type="button" className="button primary" disabled={liveBusy} onClick={executeLiveTrade}>
                {liveBusy ? 'Submitting…' : connection.account.accountType === 'real' ? 'Confirm real trade' : 'Confirm demo trade'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
