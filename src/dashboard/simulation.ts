import type { BotConfiguration, SessionLog, SimulationSession } from './types';

const MINUTE_MS = 60_000;

export function createId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${random}`;
}

export function validateConfiguration(config: BotConfiguration): string[] {
  const errors: string[] = [];
  if (!config.name.trim()) errors.push('Bot name is required.');
  if (!config.symbol) errors.push('Select a trading symbol.');
  if (!config.tradeType) errors.push('Select a trade type.');
  if (!Number.isFinite(config.duration) || config.duration < 1) errors.push('Duration must be at least 1.');
  if (!Number.isFinite(config.stake) || config.stake <= 0) errors.push('Stake must be greater than zero.');
  if (config.scheduleEnabled && config.scheduleMode === 'scheduled') {
    if (!config.startDate) errors.push('Select a start date.');
    if (!Number.isInteger(config.startHour) || config.startHour < 0 || config.startHour > 23) {
      errors.push('Select a valid start hour.');
    }
    if (!Number.isInteger(config.startMinute) || config.startMinute < 0 || config.startMinute > 59) {
      errors.push('Select a valid start minute.');
    }
    if (!config.timezone) errors.push('Select a timezone.');
  }
  if (['higher_lower', 'touch_no_touch'].includes(config.tradeType) && !config.barrier.trim()) {
    errors.push('Barrier is required for this trade type.');
  }
  if (config.tradeType === 'rise_fall' && !['rise', 'fall'].includes(config.prediction)) {
    errors.push('Select a Rise or Fall direction.');
  }
  if (config.tradeType === 'touch_no_touch' && !['touch', 'no_touch'].includes(config.prediction)) {
    errors.push('Select Touch or No Touch.');
  }
  if (config.tradeType === 'even_odd' && !['even', 'odd'].includes(config.prediction)) {
    errors.push('Select Even or Odd.');
  }
  if (['matches_differs', 'over_under'].includes(config.tradeType) && config.prediction === '') {
    errors.push('Prediction is required for this trade type.');
  }
  if (['matches_differs', 'over_under'].includes(config.tradeType) &&
      (!Number.isInteger(config.digitPrediction) || config.digitPrediction < 0 || config.digitPrediction > 9)) {
    errors.push('Target digit must be between 0 and 9.');
  }
  return errors;
}

export function zonedDateTimeToUtc(
  dateValue: string,
  hour: number,
  minute: number,
  timezone: string
): Date {
  const [year, month, day] = dateValue.split('-').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });

  let guess = desired;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = formatter.formatToParts(new Date(guess));
    const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second)
    );
    const correction = desired - represented;
    if (correction === 0) return new Date(guess);
    guess += correction;
  }
  return new Date(guess);
}

export function getScheduledStart(config: BotConfiguration, now = new Date()): Date {
  if (!config.scheduleEnabled || config.scheduleMode === 'immediate') return now;
  return zonedDateTimeToUtc(config.startDate, config.startHour, config.startMinute, config.timezone);
}

function log(level: SessionLog['level'], message: string): SessionLog {
  return { id: createId('log'), timestamp: new Date().toISOString(), level, message };
}

export function createSimulationSession(config: BotConfiguration, now = new Date()): SimulationSession {
  const scheduledFor = getScheduledStart(config, now);
  const isImmediate = !config.scheduleEnabled || config.scheduleMode === 'immediate';
  return {
    id: createId('session'),
    configurationId: config.id,
    status: isImmediate ? 'running' : 'scheduled',
    startedAt: isImmediate ? now.toISOString() : null,
    scheduledFor: isImmediate ? null : scheduledFor.toISOString(),
    pausedAt: null,
    stoppedAt: null,
    iterations: 0,
    hypotheticalPnl: 0,
    logs: [
      log(
        isImmediate ? 'success' : 'info',
        isImmediate ? 'Simulation started immediately.' : `Simulation scheduled for ${scheduledFor.toISOString()}.`
      )
    ]
  };
}

export function tickSimulation(session: SimulationSession): SimulationSession {
  if (session.status !== 'running') return session;
  const outcome = Math.random() >= 0.48;
  const amount = outcome ? 0.75 : -0.35;
  return {
    ...session,
    iterations: session.iterations + 1,
    hypotheticalPnl: Number((session.hypotheticalPnl + amount).toFixed(2)),
    logs: [
      ...session.logs.slice(-49),
      log(outcome ? 'success' : 'warning', `Hypothetical cycle ${session.iterations + 1}: ${outcome ? 'win' : 'loss'} (${amount > 0 ? '+' : ''}${amount.toFixed(2)}).`)
    ]
  };
}

export function activateScheduledSession(session: SimulationSession, now = new Date()): SimulationSession {
  if (session.status !== 'scheduled' || !session.scheduledFor || new Date(session.scheduledFor).getTime() > now.getTime()) {
    return session;
  }
  return {
    ...session,
    status: 'running',
    startedAt: now.toISOString(),
    logs: [...session.logs, log('success', 'Scheduled start time reached. Simulation started.')]
  };
}

export function pauseSimulation(session: SimulationSession): SimulationSession {
  if (session.status !== 'running') return session;
  return {
    ...session,
    status: 'paused',
    pausedAt: new Date().toISOString(),
    logs: [...session.logs, log('warning', 'Simulation paused.')]
  };
}

export function resumeSimulation(session: SimulationSession): SimulationSession {
  if (session.status !== 'paused') return session;
  return {
    ...session,
    status: 'running',
    pausedAt: null,
    logs: [...session.logs, log('info', 'Simulation resumed.')]
  };
}

export function stopSimulation(session: SimulationSession): SimulationSession {
  if (session.status === 'stopped' || session.status === 'completed') return session;
  return {
    ...session,
    status: 'stopped',
    stoppedAt: new Date().toISOString(),
    logs: [...session.logs, log('info', 'Simulation stopped by user.')]
  };
}
