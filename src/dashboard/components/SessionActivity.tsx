import type { BotConfiguration, SimulationSession } from '../types';

interface SessionActivityProps {
  configurations: BotConfiguration[];
  sessions: SimulationSession[];
}

export function SessionActivity({ configurations, sessions }: SessionActivityProps) {
  const orderedSessions = [...sessions].sort((a, b) => {
    const aTime = a.startedAt ?? a.scheduledFor ?? '';
    const bTime = b.startedAt ?? b.scheduledFor ?? '';
    return bTime.localeCompare(aTime);
  });

  return (
    <section className="activity-panel">
      <header className="activity-header">
        <div>
          <p className="panel-eyebrow">Execution monitor</p>
          <h2>Simulation activity</h2>
        </div>
        <span className="simulation-badge">Simulation only</span>
      </header>
      {orderedSessions.length === 0 ? (
        <div className="activity-empty">
          <span>↗</span>
          <strong>No simulation sessions</strong>
          <p>Run a configuration to see scheduled starts, cycles and hypothetical outcomes.</p>
        </div>
      ) : (
        <div className="session-stack">
          {orderedSessions.map((session) => {
            const configuration = configurations.find((item) => item.id === session.configurationId);
            return (
              <article className="session-card" key={session.id}>
                <div className="session-summary">
                  <div>
                    <strong>{configuration?.name ?? 'Deleted configuration'}</strong>
                    <small>{session.status} · {session.iterations} cycles</small>
                  </div>
                  <span className={session.hypotheticalPnl >= 0 ? 'positive' : 'negative'}>
                    {session.hypotheticalPnl >= 0 ? '+' : ''}{session.hypotheticalPnl.toFixed(2)}
                  </span>
                </div>
                <div className="log-list" aria-label={`${configuration?.name ?? 'Session'} execution logs`}>
                  {[...session.logs].reverse().slice(0, 5).map((entry) => (
                    <div className={`log-entry ${entry.level}`} key={entry.id}>
                      <time>{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
                      <span>{entry.message}</span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
