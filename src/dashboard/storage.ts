import type { BotConfiguration, DashboardState, SimulationSession } from './types';

export const CONFIG_STORAGE_KEY = 'orbit_bot_dashboard_v1';

export function loadDashboardState(): DashboardState {
  const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
  if (!raw) return { configurations: [], sessions: [], activeConfigurationId: null };
  const parsed = JSON.parse(raw) as Partial<DashboardState>;
  if (!Array.isArray(parsed.configurations) || !Array.isArray(parsed.sessions)) {
    throw new Error('Saved dashboard data has an invalid format.');
  }
  return {
    configurations: parsed.configurations.map((configuration) => ({
      ...configuration,
      digitPrediction: Number.isInteger(configuration.digitPrediction) ? configuration.digitPrediction : 5
    })),
    sessions: parsed.sessions,
    activeConfigurationId: parsed.activeConfigurationId ?? null
  };
}

export function saveDashboardState(state: DashboardState): void {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(state));
}

export function cloneConfiguration(config: BotConfiguration): BotConfiguration {
  return {
    ...config,
    id: `${config.id}-copy-${Date.now()}`,
    name: `${config.name} Copy`,
    updatedAt: new Date().toISOString()
  };
}

export function getConfigurationSession(
  sessions: SimulationSession[],
  configurationId: string
): SimulationSession | undefined {
  return sessions
    .filter((session) => session.configurationId === configurationId)
    .sort((a, b) => b.id.localeCompare(a.id))[0];
}
