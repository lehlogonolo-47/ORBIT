import { normalizeMarketOptions } from './data';
import type { BotConfiguration, DerivAccount, MarketOption } from './types';

const API_BASE = 'https://api.derivws.com';
const PUBLIC_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';

interface PendingRequest {
  resolve: (value: Record<string, unknown>) => void;
  reject: (error: Error) => void;
  timeout: number;
}

export interface AuthContext {
  mode: 'oauth' | 'pat';
  appId: string;
  token: string;
}

function getAccountsFromResponse(payload: Record<string, unknown>): Array<Record<string, unknown>> {
  const data = payload.data as Record<string, unknown> | undefined;
  const accounts = (data && (data.accounts || data)) || payload.accounts;
  if (Array.isArray(accounts)) return accounts as Array<Record<string, unknown>>;
  if (accounts && typeof accounts === 'object') return Object.values(accounts) as Array<Record<string, unknown>>;
  return [];
}

function accountId(account: Record<string, unknown>): string {
  return String(account.account_id || account.id || account.loginid || '');
}

function accountType(account: Record<string, unknown>): 'demo' | 'real' {
  const type = String(account.account_type || account.type || '').toLowerCase();
  if (type.includes('demo') || type.includes('virtual') || account.is_virtual === true || account.is_virtual === 1 ||
      accountId(account).startsWith('VRTC')) {
    return 'demo';
  }
  return 'real';
}

function normalizeAccounts(payload: Record<string, unknown>): DerivAccount[] {
  return getAccountsFromResponse(payload)
    .map((account) => {
      const id = accountId(account);
      const type = accountType(account);
      return {
        id,
        accountType: type,
        currency: String(account.currency || account.account_currency || 'USD'),
        label: `${type === 'demo' ? 'Demo' : 'Real'} · ${id}`
      };
    })
    .filter((account) => account.id)
    .sort((a, b) => Number(a.accountType === 'real') - Number(b.accountType === 'real') || a.id.localeCompare(b.id));
}

function readPatAuth(): AuthContext | null {
  const appId = sessionStorage.getItem('orbit_pat_app_id')?.trim() ?? '';
  const token = sessionStorage.getItem('orbit_pat_token')?.trim().replace(/^bearer\s+/i, '') ?? '';
  return appId && token ? { mode: 'pat', appId, token } : null;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload.error;
    throw new Error(typeof error === 'string' ? error : 'Deriv request failed.');
  }
  return payload;
}

async function getAuthContext(): Promise<AuthContext | null> {
  if (window.location.hostname === 'localhost' && window.location.port === '4173') {
    return readPatAuth();
  }
  try {
    const response = await fetch('/api/deriv/accounts', { credentials: 'same-origin' });
    if (response.ok) return { mode: 'oauth', appId: '', token: '' };
  } catch {
    // Fall through to a saved PAT session.
  }
  return readPatAuth();
}

export async function loadDerivAccounts(): Promise<{ accounts: DerivAccount[]; auth: AuthContext | null }> {
  const auth = await getAuthContext();
  if (!auth) return { accounts: [], auth: null };
  let response: Response;
  if (auth.mode === 'oauth') {
    response = await fetch('/api/deriv/accounts', { credentials: 'same-origin' });
  } else {
    response = await fetch(`${API_BASE}/trading/v1/options/accounts`, {
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Deriv-App-ID': auth.appId
      }
    });
  }
  const payload = await readJson(response);
  return { accounts: normalizeAccounts(payload), auth };
}

export async function fetchActiveSymbols(): Promise<MarketOption[]> {
  const socket = await openPublicSocket();
  const response = await request(socket, { active_symbols: 'brief' }, 'active_symbols');
  const symbols = response.active_symbols;
  if (!Array.isArray(symbols)) throw new Error('Deriv did not return active symbols.');
  socket.close();
  return normalizeMarketOptions(symbols as Array<Record<string, unknown>>);
}

function openPublicSocket(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(PUBLIC_WS);
    const timeout = window.setTimeout(() => {
      socket.close();
      reject(new Error('Deriv market-data connection timed out.'));
    }, 12000);
    socket.onopen = () => {
      window.clearTimeout(timeout);
      resolve(socket);
    };
    socket.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('Could not connect to Deriv market data.'));
    };
  });
}

function request(socket: WebSocket, payload: Record<string, unknown>, responseType: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const requestId = `dashboard-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const timeout = window.setTimeout(() => {
      socket.removeEventListener('message', onMessage);
      reject(new Error(`Deriv ${responseType} request timed out.`));
    }, 15000);
    const onMessage = (event: MessageEvent<string>) => {
      const message = JSON.parse(event.data) as Record<string, unknown>;
      if (message.error) {
        window.clearTimeout(timeout);
        socket.removeEventListener('message', onMessage);
        const error = message.error as Record<string, unknown>;
        reject(new Error(String(error.message || 'Deriv request failed.')));
        return;
      }
      if (message.msg_type === responseType) {
        window.clearTimeout(timeout);
        socket.removeEventListener('message', onMessage);
        resolve(message);
      }
    };
    socket.addEventListener('message', onMessage);
    socket.send(JSON.stringify({ ...payload, req_id: requestId }));
  });
}

export class DerivTradingConnection {
  private socket: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private requestSequence = 0;

  constructor(
    private readonly auth: AuthContext,
    private readonly account: DerivAccount,
    private readonly onBalance: (balance: number, currency: string) => void,
    private readonly onError: (message: string) => void
  ) {}

  async connect(): Promise<void> {
    const accountId = encodeURIComponent(this.account.id);
    let response: Record<string, unknown>;
    if (this.auth.mode === 'oauth') {
      const result = await fetch('/api/deriv/otp', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: this.account.id })
      });
      response = await readJson(result);
    } else {
      const result = await fetch(`${API_BASE}/trading/v1/options/accounts/${accountId}/otp`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.auth.token}`,
          'Deriv-App-ID': this.auth.appId
        }
      });
      response = await readJson(result);
    }
    const data = response.data as Record<string, unknown> | undefined;
    const url = String(data?.url || response.url || '');
    if (!url.startsWith('wss://api.derivws.com/trading/v1/options/ws/')) {
      throw new Error('Deriv returned an unexpected WebSocket URL.');
    }
    await this.openSocket(url);
    await this.request({ balance: 1, subscribe: 1 });
  }

  private openSocket(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      this.socket = socket;
      const timeout = window.setTimeout(() => {
        socket.close();
        reject(new Error('Deriv account connection timed out.'));
      }, 15000);
      socket.onopen = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      socket.onmessage = (event) => this.handleMessage(event);
      socket.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Could not establish the Deriv account connection.'));
      };
      socket.onclose = () => {
        window.clearTimeout(timeout);
        for (const pending of this.pending.values()) {
          window.clearTimeout(pending.timeout);
          pending.reject(new Error('Deriv account connection closed.'));
        }
        this.pending.clear();
      };
    });
  }

  private handleMessage(event: MessageEvent<string>): void {
    const message = JSON.parse(event.data) as Record<string, unknown>;
    const requestId = String(message.req_id || '');
    if (requestId && this.pending.has(requestId)) {
      const pending = this.pending.get(requestId)!;
      window.clearTimeout(pending.timeout);
      this.pending.delete(requestId);
      if (message.error) {
        const error = message.error as Record<string, unknown>;
        pending.reject(new Error(String(error.message || 'Deriv request failed.')));
      } else {
        pending.resolve(message);
      }
    }
    if (message.msg_type === 'balance') {
      const balance = message.balance as Record<string, unknown> | undefined;
      const amount = Number(balance?.balance);
      if (balance && Number.isFinite(amount)) {
        this.onBalance(amount, String(balance.currency || this.account.currency));
      }
    }
  }

  private request(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Deriv account is not connected.'));
    }
    const requestId = `dashboard-${++this.requestSequence}`;
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('Deriv request timed out.'));
      }, 15000);
      this.pending.set(requestId, { resolve, reject, timeout });
      this.socket?.send(JSON.stringify({ ...payload, req_id: requestId }));
    });
  }

  async executeContract(config: BotConfiguration): Promise<{ contractId: string; payout: number }> {
    const contractType = contractTypeFor(config);
    const durationUnit = { ticks: 't', seconds: 's', minutes: 'm', hours: 'h', days: 'd' }[config.durationUnit];
    const payload: Record<string, unknown> = {
      proposal: 1,
      amount: config.stake,
      basis: 'stake',
      contract_type: contractType,
      currency: config.currency,
      symbol: config.symbol,
      duration: config.duration,
      duration_unit: durationUnit
    };
    if (config.barrier) payload.barrier = config.barrier;
    if (['matches_differs', 'over_under'].includes(config.tradeType)) {
      payload.barrier = String(config.digitPrediction);
    }

    const proposalResponse = await this.request(payload);
    const proposal = proposalResponse.proposal as Record<string, unknown> | undefined;
    const proposalId = String(proposal?.id || '');
    const askPrice = Number(proposal?.ask_price);
    if (!proposalId || !Number.isFinite(askPrice)) throw new Error('Deriv did not return a valid proposal.');
    const buyResponse = await this.request({ buy: proposalId, price: askPrice });
    const buy = buyResponse.buy as Record<string, unknown> | undefined;
    const contractId = String(buy?.contract_id || '');
    if (!contractId) throw new Error('Deriv did not confirm the contract purchase.');
    return {
      contractId,
      payout: Number(buy?.payout || proposal?.payout || 0)
    };
  }

  disconnect(): void {
    this.socket?.close();
    this.socket = null;
  }
}

function contractTypeFor(config: BotConfiguration): string {
  const mapping: Record<BotConfiguration['tradeType'], Record<string, string>> = {
    rise_fall: { rise: 'CALL', fall: 'PUT' },
    higher_lower: { higher: 'HIGHER', lower: 'LOWER' },
    touch_no_touch: { touch: 'ONETOUCH', no_touch: 'NOTOUCH' },
    matches_differs: { matches: 'DIGITMATCH', differs: 'DIGITDIFF' },
    even_odd: { even: 'DIGITEVEN', odd: 'DIGITODD' },
    over_under: { over: 'DIGITOVER', under: 'DIGITUNDER' }
  };
  const type = mapping[config.tradeType][config.prediction];
  if (!type) throw new Error('Select a valid prediction for this trade type.');
  return type;
}
