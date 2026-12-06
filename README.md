# Orbit — Deriv Bot Studio

A browser-based prototype for configuring multiple Deriv trading bots. Markets and expiring contract choices are loaded from Deriv's public API and grouped in the builder. Each bot uses either one selected contract type or a paired Higher/Lower hedge.

## Run locally

Serve this folder with a local static web server (for example, VS Code Live Server) and open its local URL in a modern browser. No build step or package installation is required. Serving over localhost avoids the browser restrictions that can apply to API requests from `file://` pages.

## Standalone execution drawer demo

Open `execution-drawer.html` through the same local server to view the independent execution-monitor demo. Its Run button generates simulated trades and updates the Summary, Transactions, and Journal tabs; Reset clears the simulation. This page does not connect to Deriv or place real orders.

## Connect a Deriv account

1. Register an application at [developers.deriv.com](https://developers.deriv.com/).
2. Create a Personal Access Token with the `trade` scope and note the application's App ID.
3. Load your accounts, choose a **demo account** first, and connect.
4. Choose a market, contract, duration, and stake. Review the confirmation before starting a bot.

The token is held in page memory only while loading accounts and requesting the short-lived WebSocket OTP; it is cleared after the socket connects and is never written to local storage, cookies, or files. The app ID and bot settings are also session-only. This prototype does not implement OAuth or a backend, so do not deploy it as a public multi-user website or enter tokens on a shared device.

## Trading behavior and safeguards

- Starting a bot immediately requests and buys its configured contract; it does not wait for a technical-analysis signal.
- **Single** mode buys the selected available contract type. **Hedge** mode opens Higher and Lower contracts together, splitting the configured total stake equally.
- While running, a single bot buys a replacement after settlement. A hedge bot replaces the settled leg to maintain the pair. Stop the bot to prevent future purchases; existing contracts remain open until they expire or are closed in Deriv.
- Contract types are grouped by category and loaded for the selected market. Duration and barrier inputs follow the metadata returned by Deriv; advanced expiring types the bot cannot configure and non-expiring products needing separate management controls are listed but disabled.
- The default global open-position limit is two. A hedge requires two free slots to start; the per-bot limit counts every contract purchased, including each hedge leg.
- If an order fails, the bot stops and reports the error. If only one hedge leg was confirmed, that position remains open; check the open-contract monitor and verify it in Deriv.
- A session loss guard stops bots from opening new contracts after the observed realized P&L reaches the configured limit. It does not close positions and is not a daily account-wide loss limit.
- Bots run only while this tab and the Deriv WebSocket remain open. A browser disconnect may prevent the page from observing a contract settlement; supervise positions in Deriv.

Automated trading is risky and can lose the full stake. A Higher/Lower pair does not guarantee a profit. This is an independent third-party prototype, not affiliated with or endorsed by Deriv. Test on a demo account before considering any real account.

## API references

- [Authentication](https://developers.deriv.com/docs/intro/authentication/)
- [Options account and WebSocket setup](https://developers.deriv.com/docs/options/)
- [Public market data and active symbols](https://developers.deriv.com/docs/data/active-symbols/)
- [Complete API workflows](https://developers.deriv.com/docs/workflows/)
- [Trading operations](https://developers.deriv.com/docs/trading/)
