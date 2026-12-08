# TailWatch

**A pocket watch for long-tail Solana tokens.** Scan a token QR code, see what CoinGecko's onchain data says about it in plain language, set alerts that arrive as phone notifications, and sign a "watch receipt" with your wallet that can be posted to Solana devnet.

Built for the Long Tail hackathon (CoinGecko API x Superteam), Seeker Mobile Apps track. Native Android app (Expo / React Native), started from the official Solana Mobile template `expo-web3js-minimal`.

- **APK:** [tailwatch-release.apk](https://github.com/himavi/tailwatch/releases/download/v1.0.0/tailwatch-release.apk) ([release v1.0.0](https://github.com/himavi/tailwatch/releases/tag/v1.0.0), Android 7+, arm64 and x86_64, sha256 `bd0ea0e2…db47`)
- **Demo video:** _link added at submission_
- **Data proxy (live):** https://tailwatch-proxy.vercel.app/health
- **A receipt this APK posted to devnet:** [`PjCfeasi…jdibzi`](https://explorer.solana.com/tx/PjCfeasi247qbqxz4jyxPWZjZtcAcEcZvUjZSMwC1m4EboWkoNQFEReYtkgP3GSJxZ9dPqMxCgPc8FDuSjdibzi?cluster=devnet) (SPL Memo signed by the Fake Wallet over MWA, fee paid by the TailWatch sponsor)

## Judge in 60 seconds

1. On an Android phone or emulator, install the [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases/download/v2.2.1/fakewallet-v1-debug.apk) (or any Mobile Wallet Adapter wallet, such as Seed Vault on a Seeker) and the [TailWatch APK](https://github.com/himavi/tailwatch/releases/download/v1.0.0/tailwatch-release.apk). No account, key or SOL needed.
2. Open TailWatch. **SKR** is already on the watchlist, priced live from CoinGecko. Tap it for the token page: price, liquidity, volume, FDV, "What the data says" (mint and freeze authority, top-10 holder share, GT Score) and the top holders list.
3. In the **Watching · alerts** card on the SKR page, set "24h move ≥ (%)" to 0.1, tap **Save alert rules**, go back and tap **Check alerts now** (allow notifications when Android asks). An Android notification arrives; tapping it opens the token. The same check runs in the background about every 15 minutes.
4. On the token page, scroll to **Watch receipt (Solana)**: **Connect wallet** (MWA authorize), **Sign watch receipt** (MWA sign_messages, checked on the phone), then **Post to Solana devnet**. The wallet signs a memo transaction, the TailWatch fee sponsor pays the devnet fee, and the receipt turns into an "On devnet: … (fee sponsored)" link to the Solana Explorer.
5. **Find** searches any Solana token by name; **Scan QR** reads a mint, a Solana Pay link or a GeckoTerminal link. **Wallet** → **Check for SGT** looks for a Seeker Genesis Token.

Every data screen carries "On-chain data powered by CoinGecko API". The CoinGecko key lives only on the proxy, never in the APK.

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

What was run on 8 and 9 Dec 2026 (Android 15 x86_64 emulator in Docker, `fakewallet-v1-debug.apk` from MWA release v2.2.1):

- APK: `aapt dump badging` shows `com.himavi.tailwatch`, minSdk 24, targetSdk 36, arm64-v8a + x86_64, and `assets/index.android.bundle` is inside (runs without Metro).
- Launch → watchlist priced with live data; token page shows price, liquidity, volume, FDV, facts and top pools for SKR.
- Alert: rule "24h move ≥ 1%" → "Check alerts now" → Android notification "SKR moved +2.61% in 24h"; tapping it opens the token.
- Background: the WorkManager job is registered; forcing it with `cmd jobscheduler run` while the app was in the background ran the check and posted the notification.
- Scan and Find: camera permission prompt and camera preview open without errors; search "bonk" lists Solana tokens; a pasted GeckoTerminal pool link resolves to its token (SKR).
- MWA: Connect (authorize, cluster devnet) → Sign watch receipt (sign_messages) → signature verified on the phone.
- Sponsored post on real devnet, 9 Dec 2026: the release APK (sha256 `bd0ea0e2…db47`) on the emulator, Fake Wallet signing over MWA `sign_transactions`, the deployed proxy co-signing as fee payer. Transaction [`PjCfeasi…jdibzi`](https://explorer.solana.com/tx/PjCfeasi247qbqxz4jyxPWZjZtcAcEcZvUjZSMwC1m4EboWkoNQFEReYtkgP3GSJxZ9dPqMxCgPc8FDuSjdibzi?cluster=devnet) is finalized with the memo `tailwatch:v1 PENGUIN 8Jx8…pump p=0.0002513… liq=112262 t=… src=coingecko`, and the token page swapped the button for its explorer link. The same path also passed `proxy/scripts/e2e-sponsor.mjs` against the deployed proxy (prepare, sign, submit, read back): [`5zwP3bB1…ZiGeh`](https://explorer.solana.com/tx/5zwP3bB1hWMKnGXxjeL115vZWx7Hs8CVd9KwE9WmP5wpzc56eA6G8HbFHgc3suvxDT7eDAbJN9KYWExJAT9ZiGeh?cluster=devnet).
- Mainnet reads: "Check for SGT" and "Load mainnet holdings" answered correctly for an empty wallet; the SGT parser was checked against the documented SGT mint `5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj`.
- 9 Dec 2026, release APK against the deployed Vercel proxy (mode pro, Analyst key): watchlist prices match the proxy; top holders shown; offline mode shows the last saved prices; a forced landscape rotation keeps the app in portrait; a 720x1280 screen lays out fine; no crashes in logcat.
- MWA identity: the app's identity uri is the proxy, which serves `/.well-known/assetlinks.json` for `com.himavi.tailwatch`; the Fake Wallet shows "Verification successful". Declining in the wallet shows "Declined in the wallet. Nothing was signed."
- If the sponsor ever runs dry (each receipt costs it 10,000 lamports of devnet SOL), the app checks its balance first and says plainly that posting needs devnet SOL; the wallet is not asked to sign. The proxy refuses the same way at `/sponsor/prepare`.
- Not tested yet: decoding a real QR code with a camera (the emulator's virtual camera could not be pointed at a QR image; the parser behind it is unit-tested, and the same links work through Find), an arm64 phone (all runs were x86_64), a real Seed Vault / Phantom wallet, and a wallet that pays its own devnet fee.
- Without the proxy, the keyless public fallback allows about 30 calls a minute, so heavy tapping can show "Rate limited… try again in a minute".

## Project status and what was built when

New project, built during the hackathon. The first commit (7 Dec 2026, 23:59 UTC; 8 Dec in India) is the untouched `npx solana-mobile@latest create --template expo-web3js-minimal` scaffold; everything after it is TailWatch.

## License

Apache-2.0, the license of the Solana Mobile template this app started from (`LICENSE`).
