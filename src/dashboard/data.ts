import type { MarketCategory, MarketOption, TradeType } from './types';

export const MARKET_CATEGORIES: Array<{ value: MarketCategory; label: string }> = [
  { value: 'synthetic', label: 'Synthetic Indices' },
  { value: 'forex', label: 'Forex' },
  { value: 'stock', label: 'Stock Indices' },
  { value: 'commodity', label: 'Commodities' },
  { value: 'crypto', label: 'Cryptocurrencies' }
];

export const MARKET_OPTIONS: MarketOption[] = [
  { value: 'R_10', label: 'Volatility 10 Index', category: 'synthetic', submarket: 'Volatility' },
  { value: 'R_25', label: 'Volatility 25 Index', category: 'synthetic', submarket: 'Volatility' },
  { value: 'R_50', label: 'Volatility 50 Index', category: 'synthetic', submarket: 'Volatility' },
  { value: 'R_75', label: 'Volatility 75 Index', category: 'synthetic', submarket: 'Volatility' },
  { value: 'R_100', label: 'Volatility 100 Index', category: 'synthetic', submarket: 'Volatility' },
  { value: '1HZ100V', label: 'Volatility 100 (1s) Index', category: 'synthetic', submarket: '1-second' },
  { value: 'frxEURUSD', label: 'EUR/USD', category: 'forex', submarket: 'Major pairs' },
  { value: 'frxGBPUSD', label: 'GBP/USD', category: 'forex', submarket: 'Major pairs' },
  { value: 'frxUSDJPY', label: 'USD/JPY', category: 'forex', submarket: 'Major pairs' },
  { value: 'OTC_HANG', label: 'Hong Kong 50', category: 'stock', submarket: 'Asia' },
  { value: 'OTC_GDAXI', label: 'Germany 40', category: 'stock', submarket: 'Europe' },
  { value: 'OTC_SPC', label: 'US 500', category: 'stock', submarket: 'Americas' },
  { value: 'WLDAUD', label: 'Gold/USD', category: 'commodity', submarket: 'Metals' },
  { value: 'frxXAGUSD', label: 'Silver/USD', category: 'commodity', submarket: 'Metals' },
  { value: 'cryBTCUSD', label: 'Bitcoin/USD', category: 'crypto', submarket: 'Digital assets' },
  { value: 'cryETHUSD', label: 'Ethereum/USD', category: 'crypto', submarket: 'Digital assets' }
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
