import { useMemo } from 'react';
import { getAvailableTradeTypes, MARKET_CATEGORIES, TIMEZONES } from '../data';
import type { BotConfiguration, DurationUnit, MarketCategory, MarketOption, ScheduleFormat, ScheduleMode, TradeType } from '../types';
import { Field } from './Field';
import { Panel } from './Panel';
import { Toggle } from './Toggle';

interface ConfigurationFormProps {
  config: BotConfiguration;
  marketOptions: MarketOption[];
  errors: string[];
  isEditing: boolean;
  onChange: (patch: Partial<BotConfiguration>) => void;
  onSave: () => void;
  onReset: () => void;
}

const needsBarrier = (tradeType: TradeType) => ['higher_lower', 'touch_no_touch'].includes(tradeType);
const needsPrediction = (tradeType: TradeType) => ['matches_differs', 'over_under'].includes(tradeType);

function formatHour(hour: number, format: ScheduleFormat): number {
  if (format === '24h') return hour;
  return hour % 12 || 12;
}

function to24Hour(hour: number, meridiem: 'AM' | 'PM', format: ScheduleFormat): number {
  if (format === '24h') return hour;
  if (meridiem === 'AM') return hour === 12 ? 0 : hour;
  return hour === 12 ? 12 : hour + 12;
}

export function ConfigurationForm({
  config,
  marketOptions,
  errors,
  isEditing,
  onChange,
  onSave,
  onReset
}: ConfigurationFormProps) {
  const submarkets = useMemo(
    () => [...new Set(marketOptions.filter((item) => item.category === config.marketCategory).map((item) => item.submarket))],
    [config.marketCategory, marketOptions]
  );
  const symbols = useMemo(
    () => marketOptions.filter(
      (item) => item.category === config.marketCategory && item.submarket === config.submarket
    ),
    [config.marketCategory, config.submarket, marketOptions]
  );
  const availableTradeTypes = useMemo(() => getAvailableTradeTypes(config.marketCategory), [config.marketCategory]);

  const updateCategory = (marketCategory: MarketCategory) => {
    const nextSubmarkets = [...new Set(marketOptions.filter((item) => item.category === marketCategory).map((item) => item.submarket))];
    const submarket = nextSubmarkets[0] ?? '';
    const symbol = marketOptions.find((item) => item.category === marketCategory && item.submarket === submarket)?.value ?? '';
    const available = getAvailableTradeTypes(marketCategory);
    const tradeType = available.some((item) => item.value === config.tradeType)
      ? config.tradeType
      : available[0].value;
    onChange({ marketCategory, submarket, symbol, tradeType, barrier: '', prediction: '' });
  };

  const updateSubmarket = (submarket: string) => {
    const symbol = marketOptions.find(
      (item) => item.category === config.marketCategory && item.submarket === submarket
    )?.value ?? '';
    onChange({ submarket, symbol });
  };

  const hourValue = formatHour(config.startHour, config.timeFormat);
  const meridiem = config.startHour >= 12 ? 'PM' : 'AM';

  return (
    <div className="configuration-grid">
      <Panel
        eyebrow="01 · Market"
        title="Market settings"
        description="Choose the market, submarket and instrument for this configuration."
      >
        <div className="field-grid">
          <Field label="Market category" htmlFor="market-category">
            <select
              id="market-category"
              value={config.marketCategory}
              onChange={(event) => updateCategory(event.target.value as MarketCategory)}
            >
              {MARKET_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>{category.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Submarket" htmlFor="submarket">
            <select id="submarket" value={config.submarket} onChange={(event) => updateSubmarket(event.target.value)}>
              {submarkets.map((submarket) => <option key={submarket} value={submarket}>{submarket}</option>)}
            </select>
          </Field>
          <Field label="Trading symbol" htmlFor="symbol">
            <select id="symbol" value={config.symbol} onChange={(event) => onChange({ symbol: event.target.value })}>
              {symbols.map((symbol) => (
                <option key={symbol.value} value={symbol.value} disabled={!symbol.exchangeOpen}>
                  {symbol.label} ({symbol.value}){symbol.exchangeOpen ? '' : ' · Closed'}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Panel>

      <Panel
        eyebrow="02 · Strategy"
        title="Trade settings"
        description="Select the contract type and configure the parameters that apply."
      >
        <div className="trade-type-grid">
          {availableTradeTypes.map((tradeType) => (
            <button
              type="button"
              key={tradeType.value}
              className={`trade-option ${config.tradeType === tradeType.value ? 'selected' : ''}`}
              onClick={() => onChange({ tradeType: tradeType.value, barrier: '', prediction: '', digitPrediction: 5 })}
            >
              <span>{tradeType.label}</span>
              <small>{tradeType.description}</small>
            </button>
          ))}
        </div>
        {needsBarrier(config.tradeType) && (
          <div className="conditional-fields">
            <Field label="Barrier" htmlFor="barrier" hint="Use a relative value such as +0.50 or -0.50.">
              <input
                id="barrier"
                value={config.barrier}
                onChange={(event) => onChange({ barrier: event.target.value })}
                placeholder="+0.50"
              />
            </Field>
          </div>
        )}
        {needsPrediction(config.tradeType) && (
          <div className="conditional-fields">
            <div className="field-grid">
              <Field label={config.tradeType === 'matches_differs' ? 'Match type' : 'Prediction'} htmlFor="prediction">
                <select id="prediction" value={config.prediction} onChange={(event) => onChange({ prediction: event.target.value })}>
                  <option value="">Select prediction</option>
                  {config.tradeType === 'matches_differs' ? (
                    <>
                      <option value="matches">Matches</option>
                      <option value="differs">Differs</option>
                    </>
                  ) : (
                    <>
                      <option value="over">Over</option>
                      <option value="under">Under</option>
                    </>
                  )}
                </select>
              </Field>
              <Field label="Target digit" htmlFor="digit-prediction">
                <select
                  id="digit-prediction"
                  value={config.digitPrediction}
                  onChange={(event) => onChange({ digitPrediction: Number(event.target.value) })}
                >
                  {Array.from({ length: 10 }, (_, digit) => <option key={digit} value={digit}>{digit}</option>)}
                </select>
              </Field>
            </div>
          </div>
        )}
        {config.tradeType === 'rise_fall' && (
          <div className="conditional-fields">
            <Field label="Direction" htmlFor="prediction">
              <select id="prediction" value={config.prediction} onChange={(event) => onChange({ prediction: event.target.value })}>
                <option value="">Select direction</option>
                <option value="rise">Rise</option>
                <option value="fall">Fall</option>
              </select>
            </Field>
          </div>
        )}
        {config.tradeType === 'touch_no_touch' && (
          <div className="conditional-fields">
            <Field label="Outcome" htmlFor="prediction">
              <select id="prediction" value={config.prediction} onChange={(event) => onChange({ prediction: event.target.value })}>
                <option value="">Select outcome</option>
                <option value="touch">Touch</option>
                <option value="no_touch">No Touch</option>
              </select>
            </Field>
          </div>
        )}
        {config.tradeType === 'even_odd' && (
          <div className="conditional-fields">
            <Field label="Prediction" htmlFor="prediction">
              <select id="prediction" value={config.prediction} onChange={(event) => onChange({ prediction: event.target.value })}>
                <option value="">Select prediction</option>
                <option value="even">Even</option>
                <option value="odd">Odd</option>
              </select>
            </Field>
          </div>
        )}
      </Panel>

      <Panel
        eyebrow="03 · Contract"
        title="Contract parameters"
        description="Set duration, simulation stake and account currency."
      >
        <div className="field-grid three-columns">
          <Field label="Duration" htmlFor="duration">
            <input
              id="duration"
              type="number"
              min="1"
              max="1000"
              value={config.duration}
              onChange={(event) => onChange({ duration: Number(event.target.value) })}
            />
          </Field>
          <Field label="Duration unit" htmlFor="duration-unit">
            <select
              id="duration-unit"
              value={config.durationUnit}
              onChange={(event) => onChange({ durationUnit: event.target.value as DurationUnit })}
            >
              <option value="ticks">Ticks</option>
              <option value="seconds">Seconds</option>
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
              <option value="days">Days</option>
            </select>
          </Field>
          <Field label="Simulation stake" htmlFor="stake">
            <input
              id="stake"
              type="number"
              min="0.01"
              step="0.01"
              value={config.stake}
              onChange={(event) => onChange({ stake: Number(event.target.value) })}
            />
          </Field>
          <Field label="Currency" htmlFor="currency">
            <select
              id="currency"
              value={config.currency}
              onChange={(event) => onChange({ currency: event.target.value as BotConfiguration['currency'] })}
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="AUD">AUD</option>
            </select>
          </Field>
        </div>
      </Panel>

      <Panel
        eyebrow="04 · Schedule"
        title="Scheduled start"
        description="Schedule a timezone-aware simulation start or run immediately."
      >
        <Toggle
          checked={config.scheduleEnabled}
          onChange={(scheduleEnabled) => onChange({ scheduleEnabled })}
          label="Enable scheduled start"
          description="The simulation waits until the selected local time."
        />
        {config.scheduleEnabled && (
          <div className="schedule-content">
            <div className="segmented-control" aria-label="Start mode">
              {(['immediate', 'scheduled'] as ScheduleMode[]).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  className={config.scheduleMode === mode ? 'selected' : ''}
                  onClick={() => onChange({ scheduleMode: mode })}
                >
                  {mode === 'immediate' ? 'Start immediately' : 'Select date & time'}
                </button>
              ))}
            </div>
            {config.scheduleMode === 'scheduled' && (
              <div className="field-grid schedule-grid">
                <Field label="Start date" htmlFor="start-date">
                  <input
                    id="start-date"
                    type="date"
                    value={config.startDate}
                    onChange={(event) => onChange({ startDate: event.target.value })}
                  />
                </Field>
                <Field label="Hour" htmlFor="start-hour">
                  <select
                    id="start-hour"
                    value={hourValue}
                    onChange={(event) => onChange({
                      startHour: to24Hour(Number(event.target.value), meridiem, config.timeFormat)
                    })}
                  >
                    {Array.from(
                      { length: config.timeFormat === '24h' ? 24 : 12 },
                      (_, index) => config.timeFormat === '24h' ? index : index + 1
                    ).map((hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}</option>)}
                  </select>
                </Field>
                <Field label="Minute" htmlFor="start-minute">
                  <select
                    id="start-minute"
                    value={config.startMinute}
                    onChange={(event) => onChange({ startMinute: Number(event.target.value) })}
                  >
                    {Array.from({ length: 60 }, (_, minute) => (
                      <option key={minute} value={minute}>{String(minute).padStart(2, '0')}</option>
                    ))}
                  </select>
                </Field>
                {config.timeFormat === '12h' && (
                  <Field label="Period" htmlFor="start-period">
                    <select
                      id="start-period"
                      value={meridiem}
                      onChange={(event) => onChange({
                        startHour: to24Hour(hourValue, event.target.value as 'AM' | 'PM', config.timeFormat)
                      })}
                    >
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </Field>
                )}
                <Field label="Timezone" htmlFor="timezone">
                  <select id="timezone" value={config.timezone} onChange={(event) => onChange({ timezone: event.target.value })}>
                    {TIMEZONES.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}
                  </select>
                </Field>
                <Field label="Time format" htmlFor="time-format">
                  <select
                    id="time-format"
                    value={config.timeFormat}
                    onChange={(event) => onChange({ timeFormat: event.target.value as ScheduleFormat })}
                  >
                    <option value="24h">24-hour</option>
                    <option value="12h">12-hour (AM/PM)</option>
                  </select>
                </Field>
              </div>
            )}
            <Toggle
              checked={config.onceOnly}
              onChange={(onceOnly) => onChange({ onceOnly })}
              label="Once-only execution"
              description="Prevent this configuration from starting another session after it has run."
            />
          </div>
        )}
      </Panel>

      <div className="configuration-actions">
        <div>
          {errors.length > 0 && (
            <div className="validation-errors" role="alert">
              <strong>Review this configuration</strong>
              <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </div>
          )}
        </div>
        <div className="action-buttons">
          <button type="button" className="button secondary" onClick={onReset}>Reset</button>
          <button type="button" className="button primary" onClick={onSave}>
            {isEditing ? 'Save changes' : 'Create configuration'}
          </button>
        </div>
      </div>
    </div>
  );
}
