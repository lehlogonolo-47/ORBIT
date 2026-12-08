# Orbit — Deriv Bot Studio

A browser-based prototype for configuring multiple Deriv trading bots. Markets and expiring contract choices are loaded from Deriv's public API and grouped in the builder. Each bot uses either one selected contract type or a paired Higher/Lower hedge.

## Run locally

Serve this folder with a local static web server (for example, VS Code Live Server) and open its local URL in a modern browser. No build step or package installation is required. Serving over localhost avoids the browser restrictions that can apply to API requests from `file://` pages.

## Standalone execution drawer demo

Open `execution-drawer.html` through the same local server to view the independent execution-monitor demo. Its Run button generates simulated trades and updates the Summary, Transactions, and Journal tabs; Reset clears the simulation. This page does not connect to Deriv or place real orders.

## Connect with Deriv OAuth

The preferred sign-in redirects to Deriv. Users enter their email and password only on Deriv's website and approve the requested `trade` access there.

1. Register an OAuth 2.0 app in [Deriv for Developers](https://developers.deriv.com/). Add this exact redirect URI: `https://orbit-mu-one-87.vercel.app/`. Do not include a `#` fragment. Request only the `trade` scope.
2. In the Vercel project settings, add these environment variables:
   - `DERIV_CLIENT_ID`: the client ID for the registered OAuth app.
   - `DERIV_REDIRECT_URI`: `https://orbit-mu-one-87.vercel.app/` (must exactly match Deriv).
   - `SESSION_SECRET`: a newly generated 32-byte secret encoded as 64 hexadecimal characters. For PowerShell, generate one with:
     ```powershell
     $bytes = New-Object byte[] 32
     [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
     [BitConverter]::ToString($bytes).Replace('-', '').ToLower()
     ```
     Keep this secret in Vercel environment settings; never commit it.
3. Redeploy the Vercel project so the static app and its `/api` functions are deployed together.
4. Open the hosted site, choose **Continue with Deriv**, authorize on Deriv, and select a **demo account** before testing bots.

OAuth access tokens are encrypted into a `Secure`, `HttpOnly`, `SameSite=Lax` cookie by the serverless API. The browser never stores the token in local storage and the app proxies authenticated account-list/OTP requests through its backend. The session survives page reloads until the token expires or you sign out. Deriv does not issue refresh tokens, so expired sessions require signing in again.

The **Personal Access Token** option remains available as a fallback. Enter the numeric App ID for the registered Deriv application; do not use its name or OAuth client ID. A `401 invalid application` response means Deriv does not recognize the supplied App ID for this PAT request. When “Remember App ID and token until this tab closes” is checked, the App ID and token are stored in `sessionStorage` and account loading resumes after a reload in that tab. The values are cleared when the tab session ends or you choose **Forget saved PAT**. Page scripts can read session storage, so use this only on a trusted device and never enter a PAT on a public/shared computer. The checkbox can be disabled to keep credentials in memory only.

If an account request receives a non-JSON response, the app reports the responding service, HTTP status, content type, and a short sanitized response excerpt to help distinguish an authentication problem from a missing deployment endpoint. Never share your PAT when asking for help.

## Trading behavior and safeguards

- Starting a bot immediately requests and buys its configured contract; it does not wait for a technical-analysis signal.
- **Single** mode buys the selected available contract type. **Hedge** mode opens Higher and Lower contracts together, splitting the configured total stake equally. When required by Deriv's metadata, Higher and Lower use independently entered barriers; each value is sent only with its matching contract leg.
- The builder requests live Deriv proposals to show each contract's possible payout and estimated profit. In Hedge mode the combined figure assumes both legs win; it is not a guaranteed or typical hedge outcome. Estimates can change before purchase.
- **Manual trade** buttons place a confirmed one-off purchase without creating or starting a bot. Single buys the selected contract once. Hedge offers Higher once, Lower once, or both once; one-leg orders use half the configured pair stake, and a two-leg order splits it equally. Manual positions count toward the global position limit and session P&L/loss guard, and are not replenished.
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
