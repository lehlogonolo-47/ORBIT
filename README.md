# Orbit — Deriv Bot Studio

A browser-based prototype for configuring multiple Deriv trading bots. Markets and expiring contract choices are loaded from Deriv's public API and grouped in the builder. Each bot uses either one selected contract type or a paired Higher/Lower hedge.

## Run locally

Serve this folder with a local static web server (for example, VS Code Live Server or `vercel dev` when testing `/api` OAuth endpoints) and open its local URL in a modern browser. Serving over localhost avoids the browser restrictions that can apply to API requests from `file://` pages.

Run the backend unit tests with Node.js (>= 18):

```sh
npm test
```

## Standalone execution drawer demo

Open `execution-drawer.html` through the same local server (or via the **Simulator** link in the sidebar) to view the independent execution-monitor demo. Its Run button generates simulated trades and updates the Summary, Transactions, and Journal tabs; Reset clears the simulation. This page does not connect to Deriv or place real orders.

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
- **Single** mode buys the selected available contract type. **Hedge** mode opens Higher and Lower contracts together, splitting the configured total stake equally. When required by Deriv's metadata, Higher and Lower use independently entered barriers; each value is sent only with its matching contract leg.
- The **Manual Trades** tab shows a live tick chart for the market selected in Bot Builder, the configured price barrier, and entry markers/open-contract barriers when available. It displays the recent 100 ticks only; the chart is visual context, not a trading signal. Digit barriers are not price levels and are not drawn.
- The Manual Trades tab requests live Deriv proposals to show each contract's possible payout and estimated profit. In Hedge mode the combined figure assumes both legs win; it is not a guaranteed or typical hedge outcome. Estimates can change before purchase.
- **Manual trade** buttons in the Manual Trades tab place a confirmed one-off purchase without creating or starting a bot. Single buys the selected contract once. Hedge offers Higher once, Lower once, or both once; one-leg orders use half the configured pair stake, and a two-leg order splits it equally. Manual positions count toward the global position limit and session P&L/loss guard, and are not replenished.
- While running, a single bot buys a replacement after settlement. A hedge bot replaces the settled leg to maintain the pair. Stop the bot to prevent future purchases; existing contracts remain open until they expire or are closed in Deriv.
- Contract types are grouped by category and loaded for the selected market. Duration and barrier inputs follow the metadata returned by Deriv; advanced expiring types the bot cannot configure and non-expiring products needing separate management controls are listed but disabled.
- The default global open-position limit is two. A hedge requires two free slots to start; the per-bot limit counts every contract purchased, including each hedge leg.
- If an order fails, the bot stops and reports the error. If only one hedge leg was confirmed, that position remains open; check the open-contract monitor and verify it in Deriv.
- A session loss guard stops new bot and manual orders after the observed realized P&L reaches the configured limit. It does not close positions and is not a daily account-wide loss limit.
- Bots run only while this tab and the Deriv WebSocket remain open. A browser disconnect may prevent the page from observing a contract settlement; supervise positions in Deriv.

Automated trading is risky and can lose the full stake. A Higher/Lower pair does not guarantee a profit. This is an independent third-party prototype, not affiliated with or endorsed by Deriv. Test on a demo account before considering any real account.

## API references

- [Authentication](https://developers.deriv.com/docs/intro/authentication/)
- [Options account and WebSocket setup](https://developers.deriv.com/docs/options/)
- [Public market data and active symbols](https://developers.deriv.com/docs/data/active-symbols/)
- [Complete API workflows](https://developers.deriv.com/docs/workflows/)
- [Trading operations](https://developers.deriv.com/docs/trading/)
