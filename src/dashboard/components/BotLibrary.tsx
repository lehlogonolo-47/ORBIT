import { TRADE_TYPES } from '../data';
import type { BotConfiguration, SimulationSession } from '../types';

interface BotLibraryProps {
  configurations: BotConfiguration[];
  marketOptions: import('../types').MarketOption[];
  sessions: SimulationSession[];
  activeId: string | null;
  executionMode: 'simulation' | 'live';
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onRun: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onStop: (id: string) => void;
}

function statusLabel(session?: SimulationSession): string {
  if (!session) return 'Ready';
  return session.status.charAt(0).toUpperCase() + session.status.slice(1);
}

export function BotLibrary({
  configurations,
  marketOptions,
  sessions,
  activeId,
  executionMode,
  onSelect,
  onCreate,
  onDuplicate,
  onDelete,
  onRun,
  onPause,
  onResume,
  onStop
}: BotLibraryProps) {
  return (
    <section className="bot-library">
      <div className="library-header">
        <div>
          <p className="panel-eyebrow">Bot library</p>
          <h2>Configurations <span>{configurations.length}</span></h2>
        </div>
        <button type="button" className="icon-button" onClick={onCreate} aria-label="Create configuration">+</button>
      </div>
      <div className="bot-list">
        {configurations.length === 0 && (
          <div className="empty-library">
            <span>◎</span>
            <strong>No configurations yet</strong>
            <p>Create your first simulation configuration.</p>
          </div>
        )}
        {configurations.map((config) => {
          const session = sessions.find((item) => item.configurationId === config.id);
          const symbol = marketOptions.find((item) => item.value === config.symbol)?.label ?? config.symbol;
          const tradeType = TRADE_TYPES.find((item) => item.value === config.tradeType)?.label ?? config.tradeType;
          const canRun = !session || (session.status === 'stopped' && !config.onceOnly);
          return (
            <article key={config.id} className={`bot-card ${activeId === config.id ? 'active' : ''}`}>
              <button type="button" className="bot-card-main" onClick={() => onSelect(config.id)}>
                <span className={`status-indicator ${session?.status ?? 'ready'}`} />
                <span>
                  <strong>{config.name}</strong>
                  <small>{symbol} · {tradeType}</small>
                </span>
                <span className={`session-state ${session?.status ?? 'ready'}`}>{statusLabel(session)}</span>
              </button>
              <div className="bot-card-actions">
                {session?.status === 'running' && (
                  <button type="button" onClick={() => onPause(config.id)}>Pause</button>
                )}
                {session?.status === 'paused' && (
                  <button type="button" onClick={() => onResume(config.id)}>Resume</button>
                )}
                {canRun && (
                  <button type="button" onClick={() => onRun(config.id)}>
                    {executionMode === 'live' ? 'Execute live trade' : 'Run simulation'}
                  </button>
                )}
                {session && ['running', 'paused', 'scheduled'].includes(session.status) && (
                  <button type="button" onClick={() => onStop(config.id)}>Stop</button>
                )}
                <button type="button" onClick={() => onDuplicate(config.id)}>Duplicate</button>
                <button type="button" className="danger" onClick={() => onDelete(config.id)}>Delete</button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
