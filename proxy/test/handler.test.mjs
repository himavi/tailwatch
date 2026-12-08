import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction, SystemProgram } from '@solana/web3.js'
import { buildSponsoredMemo, checkSponsoredTx, forwardCg, handle, mode } from '../lib/handler.mjs'

const MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const BH = '11111111111111111111111111111111'

test('mode picks pro, then demo, then public', () => {
  assert.equal(mode({ COINGECKO_API_KEY: 'k' }), 'pro')
  assert.equal(mode({ COINGECKO_DEMO_API_KEY: 'k' }), 'demo')
  assert.equal(mode({}), 'public')
})

test('forwardCg adds the pro key server-side and drops unknown params', async () => {
  let seen
  const fake = async (url, init) => {
    seen = { url, init }
    return new Response('{"data":{}}', { status: 200 })
  }
  const r = await forwardCg(`/onchain/networks/solana/tokens/${MINT}/info`, '?include=top_pools&evil=1', { COINGECKO_API_KEY: 'SECRET' }, fake)
  assert.equal(r.status, 200)
  assert.equal(seen.url, `https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${MINT}/info?include=top_pools`)
  assert.equal(seen.init.headers['x-cg-pro-api-key'], 'SECRET')
  assert.ok(!r.body.includes('SECRET'))
})

test('forwardCg maps to the keyless public onchain API without a key', async () => {
  let seen
  const fake = async (url) => {
    seen = url
    return new Response('{}', { status: 200 })
  }
  await forwardCg(`/onchain/networks/solana/pools/${MINT}`, '', {}, fake)
  assert.equal(seen, `https://api.geckoterminal.com/api/v2/networks/solana/pools/${MINT}`)
})

test('forwardCg refuses endpoints outside the allow-list', async () => {
  const r = await forwardCg('/coins/list', '', { COINGECKO_API_KEY: 'k' }, async () => assert.fail('should not fetch'))
  assert.equal(r.status, 403)
  const r2 = await forwardCg('/onchain/networks/eth/tokens/0xabc', '', {}, async () => assert.fail('should not fetch'))
  assert.equal(r2.status, 403)
})

test('health reports mode and sponsor off', async () => {
  const r = await handle({ method: 'GET', url: '/health', env: {} })
  assert.equal(r.status, 200)
  assert.deepEqual(JSON.parse(r.body), { ok: true, service: 'tailwatch-proxy', mode: 'public', sponsor: null })
})

function signedByUser(tx, user) {
  tx.sign([user])
  return tx
}

test('checkSponsoredTx accepts a user-signed TailWatch memo', () => {
  const sponsor = Keypair.generate()
  const user = Keypair.generate()
  const tx = signedByUser(buildSponsoredMemo(sponsor.publicKey, user.publicKey, `tailwatch:v1 SKR ${MINT} p=0.0084 liq=469570 t=1765170000 src=coingecko`, BH), user)
  assert.equal(checkSponsoredTx(tx, sponsor.publicKey), null)
})

test('checkSponsoredTx rejects unsigned, foreign memos and transfers', () => {
  const sponsor = Keypair.generate()
  const user = Keypair.generate()
  const unsigned = buildSponsoredMemo(sponsor.publicKey, user.publicKey, `tailwatch:v1 x`, BH)
  assert.equal(checkSponsoredTx(unsigned, sponsor.publicKey), 'user signature missing')
  const foreign = signedByUser(buildSponsoredMemo(sponsor.publicKey, user.publicKey, 'gm', BH), user)
  assert.equal(checkSponsoredTx(foreign, sponsor.publicKey), 'memo is not a TailWatch receipt')
  const drain = new VersionedTransaction(
    new TransactionMessage({
      payerKey: sponsor.publicKey,
      recentBlockhash: BH,
      instructions: [SystemProgram.transfer({ fromPubkey: sponsor.publicKey, toPubkey: user.publicKey, lamports: 1e9 })],
    }).compileToLegacyMessage(),
  )
  assert.notEqual(checkSponsoredTx(drain, sponsor.publicKey), null)
  const notPayer = signedByUser(buildSponsoredMemo(user.publicKey, sponsor.publicKey, 'tailwatch:v1 x', BH), user)
  assert.equal(checkSponsoredTx(notPayer, sponsor.publicKey), 'fee payer is not the sponsor')
})

test('vercel adapter restores the original path and query', async () => {
  const { originalUrl } = await import('../api/index.mjs')
  assert.equal(
    originalUrl('/api/index?__path=%2Fcg%2Fonchain%2Fsearch%2Fpools&query=bonk&network=solana'),
    '/cg/onchain/search/pools?query=bonk&network=solana',
  )
  assert.equal(originalUrl('/health'), '/health')
  assert.equal(originalUrl('/api/index?__path=health'), '/health')
})

test('accepts a wallet-signed legacy Transaction re-serialized without the sponsor signature (MWA web3js path)', async () => {
  const { Transaction } = await import('@solana/web3.js')
  const sponsor = Keypair.generate()
  const user = Keypair.generate()
  const unsigned = buildSponsoredMemo(sponsor.publicKey, user.publicKey, `tailwatch:v1 SKR ${MINT} p=1 liq=2 t=3 src=coingecko`, BH)
  // What the wallet adapter hands back: a legacy Transaction carrying the user's signature.
  const legacy = Transaction.from(unsigned.serialize())
  legacy.partialSign(user)
  const wire = legacy.serialize({ requireAllSignatures: false, verifySignatures: false })
  const back = VersionedTransaction.deserialize(wire)
  assert.equal(checkSponsoredTx(back, sponsor.publicKey), null)
  back.sign([sponsor])
  assert.equal(back.signatures.filter((s) => s.some((b) => b !== 0)).length, 2)
})

test('serves Digital Asset Links for the app identity', async () => {
  const r = await handle({ method: 'GET', url: '/.well-known/assetlinks.json', env: {} })
  assert.equal(r.status, 200)
  assert.equal(r.headers['content-type'], 'application/json')
  const [stmt] = JSON.parse(r.body)
  assert.equal(stmt.target.package_name, 'com.himavi.tailwatch')
  assert.match(stmt.target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
})

test('an unfunded sponsor refuses at prepare, before the wallet is asked to sign', async () => {
  const { createServer } = await import('node:http')
  const { _resetSponsor } = await import('../lib/handler.mjs')
  const srv = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const { id, method } = JSON.parse(raw)
      const result = method === 'getBalance' ? { context: { slot: 1 }, value: 0 } : null
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result }))
    })
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  try {
    _resetSponsor()
    const env = {
      SPONSOR_SECRET_KEY: JSON.stringify(Array.from(Keypair.generate().secretKey)),
      SPONSOR_RPC: `http://127.0.0.1:${srv.address().port}`,
    }
    const r = await handle({
      method: 'POST',
      url: '/sponsor/prepare',
      body: { owner: Keypair.generate().publicKey.toBase58(), memo: `tailwatch:v1 SKR ${MINT} p=1 liq=2 t=3 src=coingecko` },
      env,
    })
    assert.equal(r.status, 503)
    const j = JSON.parse(r.body)
    assert.equal(j.code, 'sponsor_empty')
    assert.match(j.error, /devnet SOL/)
  } finally {
    _resetSponsor()
    srv.close()
  }
})
