import type { DerivAccount, DerivConnection } from '../types';

interface AccountBarProps {
  accounts: DerivAccount[];
  connection: DerivConnection;
  selectedAccountId: string;
  onSelectAccount: (id: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
}

function formatBalance(connection: DerivConnection): string {
  if (connection.balance === null) return '—';
  return `${connection.balance.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${connection.currency}`;
}

export function AccountBar({
  accounts,
  connection,
  selectedAccountId,
  onSelectAccount,
  onConnect,
  onDisconnect
}: AccountBarProps) {
  return (
    <div className="account-bar">
      <div className="balance-display">
        <span>ACCOUNT BALANCE</span>
        <strong>{formatBalance(connection)}</strong>
      </div>
      <div className="account-selector">
        <label htmlFor="deriv-account">Deriv account</label>
        <select
          id="deriv-account"
          value={selectedAccountId}
          disabled={connection.connected || connection.connecting || accounts.length === 0}
          onChange={(event) => onSelectAccount(event.target.value)}
        >
          {accounts.length === 0 && <option value="">Sign in to load accounts</option>}
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>{account.label} · {account.currency}</option>
          ))}
        </select>
      </div>
      {connection.connected ? (
        <button type="button" className="button secondary" onClick={onDisconnect}>Disconnect</button>
      ) : accounts.length === 0 ? (
        <a className="button primary" href="/api/oauth/start">Sign in with Deriv</a>
      ) : (
        <button
          type="button"
          className="button primary"
          disabled={connection.connecting || !selectedAccountId}
          onClick={onConnect}
        >
          {connection.connecting ? 'Connecting…' : 'Connect account'}
        </button>
      )}
      {connection.error && <span className="account-error">{connection.error}</span>}
    </div>
  );
}
