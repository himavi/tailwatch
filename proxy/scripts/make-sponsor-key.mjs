// Make a THROWAWAY devnet fee-sponsor keypair for the proxy. Never reuse a real wallet here.
// Prints the public key (fund it at https://faucet.solana.com, devnet) and writes sponsor-devnet-keypair.json.
import { Keypair } from '@solana/web3.js'
import fs from 'node:fs'
const file = process.argv[2] || 'sponsor-devnet-keypair.json'
if (fs.existsSync(file)) {
  console.log('exists:', file)
} else {
  fs.writeFileSync(file, JSON.stringify(Array.from(Keypair.generate().secretKey)), { mode: 0o600 })
}
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, 'utf8'))))
console.log('sponsor public key:', kp.publicKey.toBase58())
console.log('set SPONSOR_SECRET_KEY to the JSON array in', file)
