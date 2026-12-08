// End-to-end check of the sponsored watch-receipt path, the same calls the app makes:
// health -> /sponsor/prepare -> user signs (here a throwaway keypair stands in for the MWA wallet)
// -> /sponsor/submit -> read the memo back from the cluster.
// Usage: PROXY=http://localhost:8787 RPC=http://localhost:8899 node scripts/e2e-sponsor.mjs
import { Connection, Keypair, VersionedTransaction } from '@solana/web3.js'

const PROXY = process.env.PROXY || 'http://localhost:8787'
const RPC = process.env.RPC || 'https://api.devnet.solana.com'
const user = Keypair.generate()
const health = await (await fetch(`${PROXY}/health`)).json()
console.log('health', health)
if (!health.sponsor) throw new Error('sponsor is off')

const memo = `tailwatch:v1 SKR SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3 p=0.0084 liq=469570 t=${Math.floor(Date.now() / 1000)} src=coingecko`
const prep = await (
  await fetch(`${PROXY}/sponsor/prepare`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ owner: user.publicKey.toBase58(), memo }),
  })
).json()
if (!prep.tx) throw new Error(JSON.stringify(prep))
const tx = VersionedTransaction.deserialize(Buffer.from(prep.tx, 'base64'))
tx.sign([user])
const sub = await (
  await fetch(`${PROXY}/sponsor/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tx: Buffer.from(tx.serialize()).toString('base64') }),
  })
).json()
console.log('submit', sub)
if (!sub.signature) process.exit(1)
const conn = new Connection(RPC, 'confirmed')
const sigs = await conn.getSignaturesForAddress(user.publicKey, { limit: 5 })
console.log('memo read back from chain:', sigs[0]?.memo)
console.log(sigs[0]?.memo?.includes(memo) ? 'E2E OK' : 'E2E MISMATCH')
