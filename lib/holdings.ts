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

// ---- Seeker Genesis Token (SGT) ----
// SGT is a Token-2022 NFT whose mint is a member of this token group
// (https://docs.solanamobile.com/solana-mobile-stack/seeker-genesis-token).
export const SGT_GROUP = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'

export interface SgtResult {
  mints: string[]
  memberNumbers: number[]
}

/** Returns the SGT mints this wallet holds on mainnet (verified by group membership), or []. */
export async function findSeekerGenesisTokens(owner: string, rpcUrl = MAINNET_RPC): Promise<SgtResult> {
  const conn = new Connection(rpcUrl, 'confirmed')
  const res = await conn.getParsedTokenAccountsByOwner(new PublicKey(owner), { programId: TOKEN_2022 })
  const candidates = res.value
    .map((a) => (a.account.data as any)?.parsed?.info)
    .filter((i) => i && i.tokenAmount?.decimals === 0 && i.tokenAmount?.amount === '1')
    .map((i) => i.mint as string)
  const out: SgtResult = { mints: [], memberNumbers: [] }
  for (let i = 0; i < candidates.length; i += 100) {
    const chunk = candidates.slice(i, i + 100)
    const infos = await conn.getMultipleParsedAccounts(chunk.map((m) => new PublicKey(m)))
    infos.value.forEach((acc, idx) => {
      const exts: any[] = (acc?.data as any)?.parsed?.info?.extensions || []
      const member = exts.find((e) => e.extension === 'tokenGroupMember')?.state
      if (member && member.group === SGT_GROUP && member.mint === chunk[idx]) {
        out.mints.push(chunk[idx])
        out.memberNumbers.push(Number(member.memberNumber))
      }
    })
  }
  return out
}
