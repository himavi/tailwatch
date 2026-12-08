// TailWatch proxy core. Two jobs:
//  1. /cg/onchain/...  Forward an allow-listed set of CoinGecko onchain endpoints, adding the API key
//     server-side, with a short in-memory cache. The phone app never sees the key.
//  2. /sponsor/*       Optional devnet fee sponsor for "watch receipt" memo transactions, so a judge's
//     empty Fake Wallet can still post one. The user's wallet always signs the memo itself.
import {
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import bs58 from 'bs58'

const PRO = 'https://pro-api.coingecko.com/api/v3'
const DEMO = 'https://api.coingecko.com/api/v3'
const PUBLIC_ONCHAIN = 'https://api.geckoterminal.com/api/v2'
const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
const MEMO_PREFIX = 'tailwatch:v1 '
const MAX_MEMO_BYTES = 220

const B58 = '[1-9A-HJ-NP-Za-km-z]'
const ALLOW = [
  new RegExp(`^/onchain/simple/networks/solana/token_price/${B58}{32,44}(,${B58}{32,44}){0,29}$`),
  new RegExp(`^/onchain/networks/solana/tokens/${B58}{32,44}(/info|/top_holders|/pools)?$`),
  new RegExp(`^/onchain/networks/solana/pools/${B58}{32,44}$`),
  /^\/onchain\/search\/pools$/,
]
const ALLOWED_PARAMS = new Set([
  'include',
  'include_24hr_price_change',
  'include_total_reserve_in_usd',
  'query',
  'network',
  'holders',
  'page',
])

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'x-tailwatch-proxy': '1',
}
// Digital Asset Links for Mobile Wallet Adapter: lets wallets verify that the app calling them with
// identity uri https://tailwatch-proxy.vercel.app is the TailWatch APK (package + signing cert).
export const ASSET_LINKS = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.himavi.tailwatch',
      sha256_cert_fingerprints: [
        'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C',
      ],
    },
  },
]

const reply = (status, obj, extra = {}) => ({
  status,
  headers: { ...JSON_HEADERS, ...extra },
  body: typeof obj === 'string' ? obj : JSON.stringify(obj),
})

export function mode(env = process.env) {
  if (env.COINGECKO_API_KEY) return 'pro'
  if (env.COINGECKO_DEMO_API_KEY) return 'demo'
  return 'public'
}

const cache = new Map()
const CACHE_TTL = 30_000

export async function forwardCg(pathname, search, env = process.env, fetchImpl = fetch) {
  if (!ALLOW.some((re) => re.test(pathname))) return reply(403, { error: 'endpoint_not_allowed' })
  const params = new URLSearchParams()
  for (const [k, v] of new URLSearchParams(search)) if (ALLOWED_PARAMS.has(k)) params.set(k, v.slice(0, 200))
  const qs = params.toString() ? `?${params}` : ''
  const key = pathname + qs
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL) return { ...hit.res, headers: { ...hit.res.headers, 'x-cache': 'hit' } }

  const m = mode(env)
  let url
  const headers = { accept: 'application/json' }
  if (m === 'pro') {
    url = PRO + key
    headers['x-cg-pro-api-key'] = env.COINGECKO_API_KEY
  } else if (m === 'demo') {
    url = DEMO + key
    headers['x-cg-demo-api-key'] = env.COINGECKO_DEMO_API_KEY
  } else {
    url = PUBLIC_ONCHAIN + key.replace(/^\/onchain/, '')
  }
  let upstream
  try {
    upstream = await fetchImpl(url, { headers })
  } catch (e) {
    return reply(502, { error: 'upstream_unreachable' })
  }
  const text = await upstream.text()
  const res = reply(upstream.status, text, { 'x-cg-mode': m, 'cache-control': 'public, max-age=30' })
  if (upstream.status === 200) {
    cache.set(key, { at: Date.now(), res })
    if (cache.size > 500) cache.delete(cache.keys().next().value)
  }
  return res
}

// ---------------- devnet fee sponsor ----------------
const SPONSOR_MIN_LAMPORTS = 10_000
export const SPONSOR_EMPTY_MSG =
  'Posting needs devnet SOL, and the TailWatch fee sponsor has none right now. Your signed receipt is saved. Add devnet SOL to your wallet (faucet.solana.com) and post again.'

let sponsorKp
export function sponsor(env = process.env) {
  if (sponsorKp !== undefined) return sponsorKp
  const raw = (env.SPONSOR_SECRET_KEY || '').trim()
  if (!raw) return (sponsorKp = null)
  try {
    const bytes = raw.startsWith('[') ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw)
    sponsorKp = Keypair.fromSecretKey(bytes)
  } catch {
    sponsorKp = null
  }
  return sponsorKp
}
export function _resetSponsor() {
  sponsorKp = undefined
}

const rpc = (env = process.env) => new Connection(env.SPONSOR_RPC || 'https://api.devnet.solana.com', 'confirmed')

const hits = new Map()
function rateLimited(ip, limit = 20, windowMs = 3_600_000) {
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs)
  if (list.length >= limit) return true
  list.push(now)
  hits.set(ip, list)
  return false
}

function validMemo(memo) {
  return (
    typeof memo === 'string' &&
    memo.startsWith(MEMO_PREFIX) &&
    Buffer.byteLength(memo, 'utf8') <= MAX_MEMO_BYTES &&
    /^[\x20-\x7E]+$/.test(memo)
  )
}

export function buildSponsoredMemo(sponsorPk, owner, memo, blockhash) {
  const ix = new TransactionInstruction({
    programId: MEMO_PROGRAM,
    keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
    data: Buffer.from(memo, 'utf8'),
  })
  const message = new TransactionMessage({
    payerKey: sponsorPk,
    recentBlockhash: blockhash,
    instructions: [ix],
  }).compileToLegacyMessage()
  return new VersionedTransaction(message)
}

/** Only co-sign a transaction that is exactly: sponsor pays, one memo ix, signed by one other wallet. */
export function checkSponsoredTx(tx, sponsorPk) {
  const msg = tx.message
  const keys = msg.staticAccountKeys
  if (!keys[0].equals(sponsorPk)) return 'fee payer is not the sponsor'
  if (msg.header.numRequiredSignatures !== 2) return 'expected exactly two signers'
  if (msg.compiledInstructions.length !== 1) return 'expected exactly one instruction'
  const ix = msg.compiledInstructions[0]
  if (!keys[ix.programIdIndex].equals(MEMO_PROGRAM)) return 'only memo instructions are sponsored'
  const memo = Buffer.from(ix.data).toString('utf8')
  if (!validMemo(memo)) return 'memo is not a TailWatch receipt'
  if (ix.accountKeyIndexes.length !== 1 || ix.accountKeyIndexes[0] !== 1) return 'memo must be signed by the user wallet'
  const userSig = tx.signatures[1]
  if (!userSig || userSig.every((b) => b === 0)) return 'user signature missing'
  return null
}

async function sponsorPrepare(body, env) {
  const kp = sponsor(env)
  if (!kp) return reply(503, { error: 'sponsor_off' })
  let owner
  try {
    owner = new PublicKey(body?.owner)
  } catch {
    return reply(400, { error: 'bad owner' })
  }
  if (owner.equals(kp.publicKey)) return reply(400, { error: 'bad owner' })
  if (!validMemo(body?.memo)) return reply(400, { error: 'memo is not a TailWatch receipt' })
  const conn = rpc(env)
  // Refuse before the wallet is asked to sign anything if the sponsor cannot pay the fee.
  let funded = true
  try {
    funded = (await conn.getBalance(kp.publicKey, 'confirmed')) >= SPONSOR_MIN_LAMPORTS
  } catch {
    // Balance lookup failed: let the submit step report the real outcome.
  }
  if (!funded) return reply(503, { error: SPONSOR_EMPTY_MSG, code: 'sponsor_empty' })
  const { blockhash } = await conn.getLatestBlockhash('confirmed')
  const tx = buildSponsoredMemo(kp.publicKey, owner, body.memo, blockhash)
  return reply(200, { tx: Buffer.from(tx.serialize()).toString('base64'), feePayer: kp.publicKey.toBase58() })
}

async function sponsorSubmit(body, env, ip) {
  const kp = sponsor(env)
  if (!kp) return reply(503, { error: 'sponsor_off' })
  if (rateLimited(ip)) return reply(429, { error: 'too many sponsored receipts from this address, try later' })
  let tx
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(String(body?.tx || ''), 'base64'))
  } catch {
    return reply(400, { error: 'bad transaction' })
  }
  const problem = checkSponsoredTx(tx, kp.publicKey)
  if (problem) return reply(400, { error: problem })
  tx.sign([kp])
  const conn = rpc(env)
  // The fee payer's signature is the transaction id; ed25519 signing is deterministic, so a retried
  // request for the same transaction maps to the same id. That makes submit idempotent.
  const signature = bs58.encode(tx.signatures[0])
  try {
    await conn.sendRawTransaction(tx.serialize(), { preflightCommitment: 'confirmed' })
  } catch (e) {
    const msg = String(e?.message || e)
    if (/may not be used to pay transaction fees|no record of a prior credit|insufficient (funds|lamports)/i.test(msg))
      return reply(503, { error: SPONSOR_EMPTY_MSG, code: 'sponsor_empty' })
    if (!/already been processed/i.test(msg)) return reply(400, { error: `send failed: ${msg.slice(0, 300)}` })
  }
  try {
    const bh = await conn.getLatestBlockhash('confirmed')
    await conn.confirmTransaction({ signature, ...bh }, 'confirmed')
  } catch (e) {
    return reply(502, { error: `not confirmed yet: ${String(e?.message || e).slice(0, 200)}`, signature })
  }
  return reply(200, { signature })
}

export async function handle({ method, url, body, ip = 'unknown', env = process.env }) {
  const u = new URL(url, 'http://local')
  const path = u.pathname.replace(/\/+$/, '') || '/'
  try {
    if (method === 'OPTIONS') return reply(204, '', { 'access-control-allow-headers': 'content-type' })
    if (path === '/health' || path === '/') {
      const kp = sponsor(env)
      return reply(200, { ok: true, service: 'tailwatch-proxy', mode: mode(env), sponsor: kp ? kp.publicKey.toBase58() : null })
    }
    // The Solana Mobile asset-links verifier wants this exact content type, without a charset.
    if (method === 'GET' && path === '/.well-known/assetlinks.json')
      return reply(200, ASSET_LINKS, { 'content-type': 'application/json' })
    if (method === 'GET' && path.startsWith('/cg/')) return await forwardCg(path.slice(3), u.search, env)
    if (method === 'POST' && path === '/sponsor/prepare') return await sponsorPrepare(body, env)
    if (method === 'POST' && path === '/sponsor/submit') return await sponsorSubmit(body, env, ip)
    return reply(404, { error: 'not_found' })
  } catch (e) {
    return reply(500, { error: 'internal', detail: String(e?.message || e).slice(0, 200) })
  }
}
