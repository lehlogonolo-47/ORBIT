import { TRADE_TYPES } from '../data';
import type { BotConfiguration, MarketOption } from '../types';

interface ConfigurationSummaryProps {
  config: BotConfiguration;
  marketOptions: MarketOption[];
}

export function ConfigurationSummary({ config, marketOptions }: ConfigurationSummaryProps) {
  const symbol = marketOptions.find((item) => item.value === config.symbol)?.label ?? 'Not selected';
  const tradeType = TRADE_TYPES.find((item) => item.value === config.tradeType)?.label ?? 'Not selected';
  const schedule = !config.scheduleEnabled || config.scheduleMode === 'immediate'
    ? 'Start immediately'
    : `${config.startDate || 'Date not set'} · ${String(config.startHour).padStart(2, '0')}:${String(config.startMinute).padStart(2, '0')} · ${config.timezone}`;

  return (
    <aside className="summary-panel">
      <p className="panel-eyebrow">Configuration summary</p>
      <h2>{config.name || 'Untitled bot'}</h2>
      <dl>
        <div><dt>Market</dt><dd>{symbol}</dd></div>
        <div><dt>Trade type</dt><dd>{tradeType}</dd></div>
        <div><dt>Contract</dt><dd>{config.duration} {config.durationUnit}</dd></div>
        <div><dt>Stake</dt><dd>{config.stake.toFixed(2)} {config.currency}</dd></div>
        <div><dt>Schedule</dt><dd>{schedule}</dd></div>
      </dl>
      <div className="summary-note">
        <span>i</span>
        <p>Runs as a hypothetical simulation only. No real orders or financial transactions are created.</p>
      </div>
    </aside>
  );
}
