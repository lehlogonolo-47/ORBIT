# Orbit — Deriv Bot Studio

A browser-based studio for configuring and supervising Deriv trading bots. Markets and expiring contract choices are loaded from Deriv's public API and grouped in the builder. Bots support single-contract execution as well as the Universal Dual-Leg Engine (Rise + Fall, Higher + Lower, Even + Odd, and Over + Under), backed by a real Deriv historical tick backtester.

## Run locally

Serve this folder with a local static web server (for example, VS Code Live Server or `vercel dev` when testing `/api` OAuth endpoints) and open its local URL in a modern browser. Serving over localhost avoids the browser restrictions that can apply to API requests from `file://` pages.

Run the backend unit tests with Node.js (>= 18):

```sh
npm test
```

## Historical tick backtester & execution drawer

Open `execution-drawer.html` through the same local server (or via the **Simulator** link in the sidebar) to launch the **Deriv Historical Tick Backtester** and offline demo monitor:

- **Live Historical Backtest**: Connects to Deriv's public WebSocket (`wss://api.derivws.com/trading/v1/options/ws/public`) with zero login required, fetches `500–5,000` real past ticks (`stpRNG`, `R_10`, `R_25`, `R_50`, `R_75`, `R_100`), and replays your chosen strategy (`Dual Rise + Fall`, `Dual Higher + Lower`, `Dual Even + Odd`, `Single Rise`, `Single Fall`), tick duration, payout multiplier (defaulting to `3.815` for Step 100 2-tick pairs), batch size (`1–10`), entry trigger, and stake engine.
- **Exact Backtest Metrics**: Reports Total Cycles, Total Contracts, Single-Leg Wins, Both-Wins, Ties / Dead-Zone Losses, Win Rate %, Net P&L, Max Drawdown, plus a 100-row Transactions table and Execution Journal.
- **Offline Demo**: Streams simulated ticks locally so you can test the monitor and strategy flow without network access; **Reset** clears all results.

## Bot Configuration Dashboard

The dedicated **Bot Dashboard** link in the sidebar opens a React + TypeScript configuration workspace without changing the existing live-trading builder or OAuth flow.

- Configure cascading market, submarket and symbol options, trade types, contract parameters, barriers and predictions.
- Schedule simulations in `Africa/Johannesburg` by default with timezone-aware date/time handling and once-only execution.
- Create, edit, duplicate, delete and independently run multiple saved configurations.
- Pause, resume and stop simulations while viewing hypothetical outcomes and execution logs.
- Persist configurations in the separate `orbit_bot_dashboard_v1` local-storage namespace.
- Loads every currently active Deriv symbol from the public market-data endpoint.
- Shows live demo/real account balances and supports explicit one-contract live execution.
- Live execution requires account connection and confirmation; real-account trades can lose funds.

Run the dashboard locally with:

```sh
npm run dashboard:dev
```

Build the production dashboard and existing static app with:

```sh
npm run dashboard:build
```

## Connect with Deriv OAuth

The primary sign-in uses a mobile-safe server-side OAuth redirect via `/api/oauth/start`. Users enter their credentials only on Deriv's website and approve the requested `trade` access there—working reliably across both desktop and mobile browsers.

1. Register an OAuth 2.0 app in [Deriv for Developers](https://developers.deriv.com/). Add your exact redirect URI (for example `https://orbit-mu-one-87.vercel.app/` in production, or `http://localhost:3000/` locally). Do not include a `#` fragment. Request only the `trade` scope.
2. In your Vercel project settings (or `.env` locally, see `.env.example`), configure these environment variables:
   - `DERIV_CLIENT_ID`: the client ID for the registered OAuth app.
   - `DERIV_REDIRECT_URI`: the exact redirect URI registered with Deriv (no `#` fragment).
   - `SESSION_SECRET`: a newly generated 32-byte secret encoded as 64 hexadecimal characters (used for AES-256-GCM encryption of the session and PKCE state cookies). Generate one with:
     ```sh
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
     Or in PowerShell:
     ```powershell
     $bytes = New-Object byte[] 32
     [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
     [BitConverter]::ToString($bytes).Replace('-', '').ToLower()
     ```
     Keep this secret in Vercel environment settings; never commit it.
3. Redeploy the Vercel project so the static app and its `/api` functions are deployed together.
4. Open the site, choose **Continue with Deriv**, authorize on Deriv, and select a **demo account** before testing bots.

PKCE state and OAuth access tokens are encrypted into `Secure`, `HttpOnly`, `SameSite=Lax` cookies by the serverless API (`/api/oauth/start` and the callback/session handlers). The browser never stores the OAuth token in `localStorage` or `sessionStorage`, and the app proxies authenticated account-list/OTP requests through its backend. The session survives page reloads until the token expires or you choose **Sign out**. Deriv does not issue refresh tokens, so expired sessions require signing in again.

## Optional Personal Access Token (PAT) fallback

Expand **Use a Personal Access Token instead** in the Connection panel if you prefer connecting directly with an App ID and PAT:

- Enter the numeric App ID for your registered Deriv application (not its name or OAuth client ID) and a trade-scoped PAT, then select **Load my accounts**.
- Storing credentials in `sessionStorage` is **opt-in** (unchecked by default). When “Remember App ID and token until this tab closes” is checked, the values are stored in `sessionStorage` until the tab closes or you choose **Forget saved PAT**. Page scripts can read session storage, so use this only on a trusted device and never enter a PAT on a public/shared computer. Leave it unchecked to keep credentials in memory only.
- A `401 invalid application` response means Deriv does not recognize the supplied App ID for that PAT request. Never share your PAT when asking for help.

## Trading behavior and safeguards

- The sidebar opens dedicated **Bot Trades** and **Manual Trades** views. **Overview** and **Activity** remain together in the Overview dashboard, with Activity linking to the feed. Switching between the trade views stays within the current page runtime so it does not tear down the WebSocket session or stop a running bot.
- Starting a bot immediately requests and buys its configured contract; it does not wait for a technical-analysis signal.
- **Universal Dual-Leg Engine**: In **Dual-Leg Hedge · 2 Simultaneous Trades** mode, choose between **Rise + Fall** (suited for Step Index even-tick `>200%` payouts), **Higher + Lower** (custom independent barriers), **Even + Odd** (digits), or **Over + Under** (digit strangle). Choose **Synchronized pairs** (wait for both legs to settle), **Rolling hedge** (replace each leg immediately), or **Staggered Gap-Lock** (corridor trigger offset & max wait ticks), with optional **Asymmetric stakes** for Leg A / Leg B.
- **Auto-Scanner & Profit Gate**: Set a **Min net profit % per win** threshold, enable **Auto-find profitable ticks (>200%) before each bot cycle**, or click **Scan ticks for >200% payout** to inspect tick durations and click-to-apply profitable duration pills.
- **Simultaneous Batch Multiplier (`1–10`)**: Place `1–10` identical orders (or dual-leg pairs) per cycle in either Single or Dual-Leg mode, paired with an adjustable global open-position cap of up to `20`.
- **Custom Entry Triggers & Stake Engines**: Expand **Advanced Bot Customization** to select an entry trigger (**Immediate**, **Step / Tick streak**, **Volatility squeeze**, or **Even/Odd digit streak**) and a stake engine (**Fixed stake**, **Paroli · Profit compounding**, or **Capped Smart Recovery**).
- **Bot Presets**: Save, load, delete, export (`.json`), and import bot configurations directly in the Bot Builder preset bar.
- **3-Scenario Payoff Preview & Manual Trades**: Live Deriv proposals in the Manual Trades panel display Leg A only wins P&L, Leg B only wins P&L, Both-lose (tie/dead-zone) P&L, and a Profitable (`>200%`) vs Unprofitable (`<200%`) status badge. Manual trade buttons place one-off confirmed orders without creating a repeating bot.
- **Session Risk Controls**: Combine **Session loss limit** and **Maximum open positions** (up to `20`) with optional **Take profit**, **Trailing profit lock**, and **Max streak losses** guards. A session loss guard stops new bot and manual orders after observed realized P&L reaches the configured limit. It does not close positions and is not a daily account-wide loss limit.
- Bots run only while this tab and the Deriv WebSocket remain open. A browser disconnect may prevent the page from observing a contract settlement; supervise positions in Deriv.

Automated trading is risky and can lose the full stake. A Higher/Lower pair does not guarantee a profit. This is an independent third-party prototype, not affiliated with or endorsed by Deriv. Test on a demo account before considering any real account.

## API references

- [Authentication](https://developers.deriv.com/docs/intro/authentication/)
- [Options account and WebSocket setup](https://developers.deriv.com/docs/options/)
- [Public market data and active symbols](https://developers.deriv.com/docs/data/active-symbols/)
- [Complete API workflows](https://developers.deriv.com/docs/workflows/)
- [Trading operations](https://developers.deriv.com/docs/trading/)
