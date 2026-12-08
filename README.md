# TailWatch

**A pocket watch for long-tail Solana tokens.** Scan a token QR code, see what CoinGecko's onchain data says about it in plain language, set alerts that arrive as phone notifications, and sign a "watch receipt" with your wallet that can be posted to Solana devnet.

Built for the Long Tail hackathon (CoinGecko API x Superteam), Seeker Mobile Apps track. Native Android app (Expo / React Native), started from the official Solana Mobile template `expo-web3js-minimal`.

- **APK:** `tailwatch-release.apk` on the [Releases page](../../releases) (Android 7+, arm64 and x86_64)
- **Demo video:** _link added at submission_

> TailWatch shows facts, not advice. It never tells you to buy or sell. Labels such as "Mint authority: enabled" are TailWatch's plain-language reading of CoinGecko fields, and the app says so on screen.

## Why a phone

Long-tail tokens move while you are away from a desk, and you usually meet them on a phone: a QR code on a poster, a link in a chat, a friend's screen. TailWatch uses what the phone has:

| Phone feature | What TailWatch does with it |
|---|---|
| Camera | Scan a QR code holding a mint address, a Solana Pay link (`solana:...?spl-token=<mint>`) or a GeckoTerminal / explorer link. Pool addresses are resolved to their base token. |
| Notifications + background work | Alert rules per token (price above / below, liquidity below, 24h move). Checked in the background by Android WorkManager about every 15 minutes, and on demand with "Check alerts now". Tapping a notification opens the token. |
| Wallet on the device (MWA) | Connect, sign a watch receipt, and post it to devnet without leaving the app. |
| Haptics, clipboard | Haptic tick on a good scan; paste a mint or link from the clipboard. |

## Screenshots

Captured on 8 Dec 2026 from a release build of this code on an Android 15 emulator with the Fake Wallet, using a local copy of the proxy and live CoinGecko onchain data.

| Watchlist | Token facts | Alert notification | Signed with MWA |
|---|---|---|---|
| ![Watchlist](docs/screenshots/1-watchlist.png) | ![Token facts](docs/screenshots/2-token-facts.png) | ![Alert](docs/screenshots/3-alert-notification.png) | ![Signed receipt](docs/screenshots/4-mwa-signed-receipt.png) |

## How CoinGecko API is used

CoinGecko onchain data is the core of every screen. All calls go through a small proxy (`proxy/`), so the API key never ships in the APK.

| Screen | Endpoint (CoinGecko API, `/api/v3`) | Used for |
|---|---|---|
| Watchlist, alerts, background check | `/onchain/simple/networks/solana/token_price/{addresses}` with `include_24hr_price_change` and `include_total_reserve_in_usd` | One call prices the whole watchlist; alert rules compare price, 24h change and liquidity |
| Token page | `/onchain/networks/solana/tokens/{address}?include=top_pools` | Price, liquidity, volume, market cap, FDV, top pools with age, 24h buys and sells |
| Token page, "What the data says" | `/onchain/networks/solana/tokens/{address}/info` | Mint and freeze authority, holder count and top-10 share, GT Score, honeypot flag |
| Token page (Analyst key) | `/onchain/networks/solana/tokens/{address}/top_holders` | Top 10 holders, shown only when the proxy has an Analyst key (runs on the deployed proxy) |
| Find | `/onchain/search/pools?network=solana` | Search by name or symbol |
| Scan | `/onchain/networks/solana/pools/{address}` | A scanned pool address is turned into its base token |
| Wallet, "Watch my holdings" | `/onchain/simple/.../token_price` | Prices the connected wallet's mainnet token balances |

Attribution: every screen that shows CoinGecko data carries "On-chain data powered by CoinGecko API", linked to coingecko.com/en/api, following the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

**Proxy modes** (`proxy/lib/handler.mjs`): with `COINGECKO_API_KEY` it calls `pro-api.coingecko.com` with the key added server-side; with `COINGECKO_DEMO_API_KEY` it uses the Demo API; with neither it uses CoinGecko's keyless public onchain API (GeckoTerminal). Only an allow-list of Solana onchain endpoints is forwarded, unknown query parameters are dropped, and answers are cached for 30 seconds. If the proxy cannot be reached, the app falls back to the keyless public onchain API directly, so it keeps working at lower rate limits.

## How Solana Mobile is used

- **Mobile Wallet Adapter** via `@wallet-ui/react-native-web3js` (from the template), chain `solana:devnet`.
- **Connect**: MWA `authorize`.
- **Sign a watch receipt**: MWA `sign_messages`. The receipt is human-readable text (token, price, liquidity, time, "Data: CoinGecko API", signer). The app checks the ed25519 signature on the phone and stores the receipt. Needs no SOL.
- **Post to devnet**: an SPL Memo transaction (`tailwatch:v1 <symbol> <mint> p=<price> liq=<liquidity> t=<unix> src=coingecko`) with the user's wallet as a required signer.
  - If the wallet holds devnet SOL: MWA `sign_and_send_transactions`.
  - If it does not (for example a fresh Fake Wallet): the proxy's optional devnet fee sponsor builds the transaction with itself as fee payer, the wallet signs it with MWA `sign_transactions`, and the proxy co-signs and submits. The sponsor only co-signs a transaction that is exactly one TailWatch memo signed by the user (`checkSponsoredTx`), and is rate-limited.
- **Read back from chain**: the Wallet screen lists the wallet's TailWatch memos found on devnet (`getSignaturesForAddress`) with explorer links.
- **Seeker features**: SKR (the Seeker token) is on the watchlist from first launch, and "Check for SGT" verifies a Seeker Genesis Token in the connected wallet on mainnet by its token-group membership (group `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`).
- **Mainnet holdings**: "Watch my holdings" reads the connected address's SPL and Token-2022 balances from mainnet RPC and prices them with CoinGecko.

## Setup

Requirements: Node 22, an Android device or emulator, and a wallet app that supports Mobile Wallet Adapter (on an emulator, the [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases)).

```bash
npm install
cp .env.example .env            # set EXPO_PUBLIC_CG_PROXY_URL to your proxy
npx expo run:android            # dev build on a device or emulator
```

Release APK (JS bundle embedded, no Metro needed), built in Docker:

```bash
EXPO_PUBLIC_CG_PROXY_URL=https://<your-proxy>.vercel.app scripts/build-apk.sh   # on a Linux host with Docker
# or, from a Mac, build on a remote Linux Docker host:
EXPO_PUBLIC_CG_PROXY_URL=https://<your-proxy>.vercel.app scripts/build-apk-remote.sh
```

### Proxy

```bash
cd proxy
npm install
cp .env.example .env      # COINGECKO_API_KEY=..., optional SPONSOR_SECRET_KEY (throwaway devnet key)
npm test                  # unit tests (allow-list, key handling, sponsor checks)
npm start                 # local server on :8787
```

Deploy to Vercel: `cd proxy && vercel deploy --prod`, then set `COINGECKO_API_KEY` (and optionally `SPONSOR_SECRET_KEY`) as environment variables. Endpoints: `GET /health`, `GET /cg/onchain/...`, `POST /sponsor/prepare`, `POST /sponsor/submit`.

Make a throwaway sponsor key with `node scripts/make-sponsor-key.mjs` and fund its public key with devnet SOL from https://faucet.solana.com. `node scripts/e2e-sponsor.mjs` runs the whole sponsored-receipt path against a proxy and a cluster.

## Tests

- `proxy/`: `npm test` (9 tests: mode selection, key stays server-side, allow-list, Vercel path rewrite, sponsor transaction checks including the wallet adapter's legacy transaction format).
- App logic: `npx tsx --test tests/logic.test.ts` (address extraction from QR payloads, number formatting, facts with no advice wording).
- End to end: see "Verification" below.

## Verification

What was run on 8 Dec 2026 (Android 15 x86_64 emulator in Docker, Fake Wallet v2.2.1 from the MWA releases):

- APK: `aapt dump badging` shows `com.himavi.tailwatch`, minSdk 24, targetSdk 36, arm64-v8a + x86_64, and `assets/index.android.bundle` is inside (runs without Metro).
- Launch → watchlist priced with live data; token page shows price, liquidity, volume, FDV, facts and top pools for SKR.
- Alert: rule "24h move ≥ 1%" → "Check alerts now" → Android notification "SKR moved +2.61% in 24h"; tapping it opens the token.
- Background: the WorkManager job is registered; forcing it with `cmd jobscheduler run` while the app was in the background ran the check and posted the notification.
- Scan and Find: camera permission prompt and camera preview open without errors; search "bonk" lists Solana tokens; a pasted GeckoTerminal pool link resolves to its token (SKR).
- MWA: Connect (authorize, cluster devnet) → Sign watch receipt (sign_messages) → signature verified on the phone.
- Sponsored post: the wallet signed with sign_transactions, the proxy co-signed and submitted, and the Wallet screen read the memo back from chain. This run used a local `solana-test-validator` in place of devnet (the public devnet faucet was closed to scripts), with the same proxy code; the release APK posts to devnet.
- Mainnet reads: "Check for SGT" and "Load mainnet holdings" answered correctly for an empty wallet; the SGT parser was checked against the documented SGT mint `5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj`.
- 9 Dec 2026, release APK against the deployed Vercel proxy (mode pro, Analyst key): watchlist prices match the proxy; top holders shown; offline mode shows the last saved prices; a forced landscape rotation keeps the app in portrait; a 720x1280 screen lays out fine; no crashes in logcat.
- MWA identity: the app's identity uri is the proxy, which serves `/.well-known/assetlinks.json` for `com.himavi.tailwatch`; the Fake Wallet shows "Verification successful". Declining in the wallet shows "Declined in the wallet. Nothing was signed."
- Post with no devnet SOL anywhere: the app checks the sponsor's devnet balance first and says plainly that posting needs devnet SOL; the wallet is not asked to sign. The proxy refuses the same way at `/sponsor/prepare`.
- Not tested yet: decoding a real QR code with a camera (the emulator's virtual camera could not be pointed at a QR image; the parser behind it is unit-tested, and the same links work through Find), an arm64 phone (all runs were x86_64), a real Seed Vault / Phantom wallet, a wallet that pays its own devnet fee, and a real devnet transaction (the fee sponsor needs devnet SOL from faucet.solana.com, which needs a GitHub login).
- Without the proxy, the keyless public fallback allows about 30 calls a minute, so heavy tapping can show "Rate limited… try again in a minute".

## Project status and what was built when

New project, built from 8 Dec 2026 during the hackathon. The first commit is the untouched `npx solana-mobile@latest create --template expo-web3js-minimal` scaffold; everything after it is TailWatch.

## License

Apache-2.0, the license of the Solana Mobile template this app started from (`LICENSE`).
