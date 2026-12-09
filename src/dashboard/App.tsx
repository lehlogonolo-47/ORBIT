import { useEffect, useMemo, useState } from 'react';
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
import { cloneConfiguration, loadDashboardState, saveDashboardState } from './storage';
import type { BotConfiguration, DashboardState, SimulationSession } from './types';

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
    const session = createSimulationSession(config);
    setState((current) => ({
      ...current,
      sessions: [...current.sessions.filter((item) => item.configurationId !== configurationId), session]
    }));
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
            <span className="environment-chip">SIMULATION MODE</span>
            <a href="/index.html" className="button secondary">Exit dashboard</a>
          </div>
        </header>

        <div className="dashboard-content">
          {storageError && <div className="storage-error" role="alert">{storageError}</div>}
          <div className="workspace-layout">
            <BotLibrary
              configurations={state.configurations}
              sessions={state.sessions}
              activeId={state.activeConfigurationId}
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
                errors={errors}
                isEditing={Boolean(activeConfiguration)}
                onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
                onSave={saveConfiguration}
                onReset={createConfiguration}
              />
            </div>
            <ConfigurationSummary config={draft} />
          </div>
          <div id="activity">
            <SessionActivity configurations={state.configurations} sessions={state.sessions} />
          </div>
        </div>
      </main>
    </div>
  );
}
