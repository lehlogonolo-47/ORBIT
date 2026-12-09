export type MarketCategory =
  | 'synthetic'
  | 'forex'
  | 'stock'
  | 'commodity'
  | 'crypto';

export type TradeType =
  | 'rise_fall'
  | 'higher_lower'
  | 'touch_no_touch'
  | 'matches_differs'
  | 'even_odd'
  | 'over_under';

export type DurationUnit = 'ticks' | 'seconds' | 'minutes' | 'hours' | 'days';
export type ScheduleMode = 'immediate' | 'scheduled';
export type ScheduleFormat = '24h' | '12h';
export type SessionStatus = 'draft' | 'scheduled' | 'running' | 'paused' | 'stopped' | 'completed';

export interface MarketOption {
  value: string;
  label: string;
  category: MarketCategory;
  submarket: string;
  exchangeOpen: boolean;
}

export interface DerivAccount {
  id: string;
  accountType: 'demo' | 'real';
  currency: string;
  label: string;
}

export interface DerivConnection {
  account: DerivAccount;
  balance: number | null;
  currency: string;
  connected: boolean;
  connecting: boolean;
  error: string;
}

export interface BotConfiguration {
  id: string;
  name: string;
  marketCategory: MarketCategory;
  submarket: string;
  symbol: string;
  tradeType: TradeType;
  duration: number;
  durationUnit: DurationUnit;
  stake: number;
  currency: 'USD' | 'EUR' | 'GBP' | 'AUD';
  barrier: string;
  prediction: string;
  digitPrediction: number;
  scheduleEnabled: boolean;
  scheduleMode: ScheduleMode;
  startDate: string;
  startHour: number;
  startMinute: number;
  timeFormat: ScheduleFormat;
  timezone: string;
  onceOnly: boolean;
  updatedAt: string;
}

export interface SessionLog {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface SimulationSession {
  id: string;
  configurationId: string;
  status: SessionStatus;
  startedAt: string | null;
  scheduledFor: string | null;
  pausedAt: string | null;
  stoppedAt: string | null;
  iterations: number;
  hypotheticalPnl: number;
  logs: SessionLog[];
}

export interface DashboardState {
  configurations: BotConfiguration[];
  sessions: SimulationSession[];
  activeConfigurationId: string | null;
}
