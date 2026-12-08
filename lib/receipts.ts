// Watch receipts: a wallet-signed note of what CoinGecko showed for a token at a moment in time,
// optionally posted to Solana devnet as an SPL Memo transaction signed through Mobile Wallet Adapter.
import { ed25519 } from '@noble/curves/ed25519.js'
import { createMemoInstruction } from '@solana/spl-memo'
import { Connection, PublicKey, Transaction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import bs58 from 'bs58'
import { fromUint8Array, toUint8Array } from '@wallet-ui/react-native-web3js'
import { getProxyUrl } from './cg'
import { formatUsd } from './format'
import { fetchRetry } from './net'

export const MEMO_PREFIX = 'tailwatch:v1'
export const MIN_FEE_LAMPORTS = 10_000

export interface Snapshot {
  mint: string
  symbol: string
  priceUsd: number | null
  liquidityUsd: number | null
  checkedAt: string
}

export function receiptMessage(s: Snapshot, signer: string): string {
  return [
    'TailWatch watch receipt',
    `Token: ${s.symbol} ${s.mint}`,
    `Price: ${formatUsd(s.priceUsd)} (${s.priceUsd ?? 'n/a'})`,
    `Liquidity: ${formatUsd(s.liquidityUsd)}`,
    `Checked: ${s.checkedAt}`,
    'Data: CoinGecko API',
    `Signer: ${signer}`,
    'A note that I checked this token. Not a trade.',
  ].join('\n')
}

export function receiptMemo(s: Snapshot): string {
  const t = Math.floor(new Date(s.checkedAt).getTime() / 1000)
  const liq = s.liquidityUsd === null ? 'na' : Math.round(s.liquidityUsd)
  return `${MEMO_PREFIX} ${s.symbol} ${s.mint} p=${s.priceUsd ?? 'na'} liq=${liq} t=${t} src=coingecko`
}

/** MWA sign_messages returns message||signature; some wallets return the 64-byte signature only. */
export function splitSignature(signed: Uint8Array): Uint8Array {
  return signed.length === 64 ? signed : signed.slice(signed.length - 64)
}

export function verifyReceipt(message: string, signature: Uint8Array, signer: string): boolean {
  try {
    return ed25519.verify(signature, new TextEncoder().encode(message), new PublicKey(signer).toBytes())
  } catch {
    return false
  }
}

export function signatureToB58(sig: Uint8Array) {
  return bs58.encode(sig)
}

export async function buildMemoTx(connection: Connection, payer: PublicKey, memo: string) {
  const {
    context: { slot: minContextSlot },
    value: latestBlockhash,
  } = await connection.getLatestBlockhashAndContext()
  const message = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: latestBlockhash.blockhash,
    instructions: [createMemoInstruction(memo, [payer])],
  }).compileToLegacyMessage()
  return { tx: new VersionedTransaction(message), minContextSlot, latestBlockhash }
}

// ---- Sponsored path: the proxy pays the devnet fee, the user's wallet still signs the memo. ----

export async function sponsorPrepare(owner: string, memo: string): Promise<VersionedTransaction> {
  const base = await getProxyUrl()
  const res = await fetchRetry(`${base}/sponsor/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ owner, memo }),
  })
  const j = await res.json()
  if (!res.ok) throw new Error(j?.error || `Sponsor prepare failed (HTTP ${res.status})`)
  return VersionedTransaction.deserialize(toUint8Array(j.tx))
}

/**
 * MWA returns a legacy `Transaction` for a legacy message. Its serialize() refuses to run while the
 * sponsor's signature is still missing, so serialize without that check; the proxy adds it.
 */
export function serializePartiallySigned(tx: Transaction | VersionedTransaction): Uint8Array {
  if (tx instanceof VersionedTransaction) return tx.serialize()
  return new Uint8Array(tx.serialize({ requireAllSignatures: false, verifySignatures: false }))
}

export async function sponsorSubmit(signed: Transaction | VersionedTransaction): Promise<string> {
  const base = await getProxyUrl()
  const res = await fetchRetry(`${base}/sponsor/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tx: fromUint8Array(serializePartiallySigned(signed)) }),
  })
  const j = await res.json()
  if (!res.ok) throw new Error(j?.error || `Sponsor submit failed (HTTP ${res.status})`)
  return j.signature as string
}

// ---- Read receipts back from devnet ----

export interface OnchainReceipt {
  signature: string
  memo: string
  blockTime: number | null
}

export async function fetchOnchainReceipts(connection: Connection, owner: PublicKey): Promise<OnchainReceipt[]> {
  const sigs = await connection.getSignaturesForAddress(owner, { limit: 25 })
  const memoSigs = sigs.filter((s) => (s.memo || '').includes(MEMO_PREFIX))
  return memoSigs.map((s) => ({
    signature: s.signature,
    memo: (s.memo || '').replace(/^\[\d+\]\s*/, ''),
    blockTime: s.blockTime ?? null,
  }))
}
