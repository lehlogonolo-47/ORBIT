import type { MarketCategory, MarketOption, TradeType } from './types';

export const MARKET_CATEGORIES: Array<{ value: MarketCategory; label: string }> = [
  { value: 'synthetic', label: 'Synthetic Indices' },
  { value: 'forex', label: 'Forex' },
  { value: 'stock', label: 'Stock Indices' },
  { value: 'commodity', label: 'Commodities' },
  { value: 'crypto', label: 'Cryptocurrencies' }
];

export const TRADE_TYPES: Array<{ value: TradeType; label: string; description: string }> = [
  { value: 'rise_fall', label: 'Rise/Fall', description: 'Predict whether the exit price is higher or lower.' },
  { value: 'higher_lower', label: 'Higher/Lower', description: 'Predict whether the exit price is above or below a barrier.' },
  { value: 'touch_no_touch', label: 'Touch/No Touch', description: 'Predict whether the price reaches a barrier.' },
  { value: 'matches_differs', label: 'Matches/Differs', description: 'Predict the final digit.' },
  { value: 'even_odd', label: 'Even/Odd', description: 'Predict whether the final digit is even or odd.' },
  { value: 'over_under', label: 'Over/Under', description: 'Predict whether the final digit is over or under a target.' }
];

const CATEGORY_TRADE_TYPES: Record<MarketCategory, TradeType[]> = {
  synthetic: ['rise_fall', 'higher_lower', 'touch_no_touch', 'matches_differs', 'even_odd', 'over_under'],
  forex: ['rise_fall', 'higher_lower', 'touch_no_touch'],
  stock: ['rise_fall', 'higher_lower', 'touch_no_touch'],
  commodity: ['rise_fall', 'higher_lower', 'touch_no_touch'],
  crypto: ['rise_fall', 'higher_lower', 'touch_no_touch']
};

export function getAvailableTradeTypes(category: MarketCategory): typeof TRADE_TYPES {
  const allowed = new Set(CATEGORY_TRADE_TYPES[category]);
  return TRADE_TYPES.filter((tradeType) => allowed.has(tradeType.value));
}

export function categorizeMarket(item: Record<string, unknown>): MarketCategory {
  const value = [
    item.market,
    item.market_display_name,
    item.submarket,
    item.submarket_display_name,
    item.symbol
  ].filter(Boolean).join(' ').toLowerCase();
  if (/synthetic|volatility|boom|crash|jump|step index|range break|dex/.test(value)) return 'synthetic';
  if (/crypto|bitcoin|ethereum|btc|eth|litecoin|ripple/.test(value)) return 'crypto';
  if (/commodity|metal|gold|silver|oil|palladium/.test(value)) return 'commodity';
  if (/stock|index|hang seng|german|us 500|uk 100|japan|france|spain/.test(value)) return 'stock';
  return 'forex';
}

export function normalizeMarketOptions(items: Array<Record<string, unknown>>): MarketOption[] {
  return items
    .filter((item) => item.underlying_symbol || item.symbol)
    .map((item) => {
      const value = String(item.underlying_symbol || item.symbol || '');
      const label = String(item.underlying_symbol_name || item.display_name || item.name || value);
      const submarket = String(item.submarket_display_name || item.submarket || 'Other');
      return {
        value,
        label,
        category: categorizeMarket(item),
        submarket,
        exchangeOpen: item.exchange_is_open !== false && item.exchange_open !== false
      };
    })
    .filter((item) => item.value && item.label)
    .filter((item, index, values) => values.findIndex((other) => other.value === item.value) === index)
    .sort((a, b) => a.category.localeCompare(b.category) || a.submarket.localeCompare(b.submarket) || a.label.localeCompare(b.label));
}

export const TIMEZONES = [
  'Africa/Johannesburg',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Singapore',
  'Australia/Sydney'
];
