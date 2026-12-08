// Read a wallet's SPL token balances from Solana mainnet RPC, then price them with CoinGecko.
import { Connection, PublicKey } from '@solana/web3.js'

const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const TOKEN_2022 = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
export const MAINNET_RPC = process.env.EXPO_PUBLIC_MAINNET_RPC || 'https://api.mainnet-beta.solana.com'

export interface Holding {
  mint: string
  amount: number
}

export async function getMainnetHoldings(owner: string): Promise<Holding[]> {
  const conn = new Connection(MAINNET_RPC, 'confirmed')
  const pk = new PublicKey(owner)
  const out: Holding[] = []
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022]) {
    const res = await conn.getParsedTokenAccountsByOwner(pk, { programId })
    for (const a of res.value) {
      const info = (a.account.data as any)?.parsed?.info
      const amt = Number(info?.tokenAmount?.uiAmount || 0)
      if (info?.mint && amt > 0) out.push({ mint: info.mint, amount: amt })
    }
  }
  return out.sort((a, b) => b.amount - a.amount).slice(0, 30)
}
