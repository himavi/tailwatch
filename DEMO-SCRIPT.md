# TailWatch demo video: shot list (max 3:00)

Record on an Android phone you own or on the Android emulator with the Fake Wallet installed
(`adb install fakewallet-v1-debug.apk` from https://github.com/solana-mobile/mobile-wallet-adapter/releases).
Screen-record the phone (Android's built-in recorder, or `adb shell screenrecord /sdcard/demo.mp4`, 3-minute cap).
Use the final release APK (the one built against the deployed proxy). Have a printed or on-screen QR code of a
token mint ready (for example SKR: `SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`, or any
`https://www.geckoterminal.com/solana/pools/<pool>` link).

| Time | Shot | Say (short) |
|---|---|---|
| 0:00–0:15 | Home screen, tap the TailWatch icon. Watchlist opens with SKR priced. | "Long-tail Solana tokens move while you're away from a desk. TailWatch is a pocket watch for them, built on CoinGecko onchain data." |
| 0:15–0:40 | Tap **Scan QR**, point at the QR code. Haptic tick, token page opens. | "Scan a mint, a Solana Pay link or a GeckoTerminal link. A pool address resolves to its token." |
| 0:40–1:10 | Scroll the token page: price, liquidity, volume, FDV; **What the data says** (mint and freeze authority, top-10 holders, oldest pool age, 24h buys vs sells); top pools. Point at "On-chain data powered by CoinGecko API". | "Each label is a plain reading of CoinGecko fields: token info, top pools, holders. Facts, not advice." |
| 1:10–1:35 | In **Watch this token**, set "24h move ≥ 1" (or a price above/below the current price) and tap **Watch with these alerts**. Go back, tap **Check alerts now**. Pull down the notification shade: the alert is there. Tap it: the token opens. | "Alerts run in the background with Android WorkManager and arrive as notifications. One CoinGecko call prices the whole watchlist." |
| 1:35–2:20 | On the token page tap **Connect wallet** and approve in the wallet sheet (Fake Wallet / Seed Vault). Then tap **Sign watch receipt** and approve the sign request. Back in TailWatch: "Signed by … Signature checked on the phone (ed25519)". | "Mobile Wallet Adapter: connect, then sign a watch receipt, a note of what CoinGecko showed at this moment." |
| 2:20–2:45 | Tap **Post to Solana devnet**, approve in the wallet. "Confirmed on devnet: … (fee sponsored)". Tap the link: Solana Explorer shows the memo `tailwatch:v1 …`. | "The receipt goes on chain as a memo the wallet signs. If the wallet has no devnet SOL, our proxy pays the fee; it only co-signs TailWatch memos." |
| 2:45–3:00 | Open **Wallet**: receipts list, "Found on Solana devnet", **Check for SGT** (on a Seeker: shows the Seeker Genesis Token). End on the attribution line. | "SKR on the watchlist, Seeker Genesis Token check, and the CoinGecko key never ships in the APK. TailWatch." |

Tips
- Keep the phone in portrait, large font off, Do Not Disturb off (so the notification shows).
- If the public fallback is rate-limited during recording, wait a minute; with the deployed proxy and the Analyst key this does not happen.
- Do not show the Vercel dashboard or any key on screen.
