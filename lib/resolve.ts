import { CgError, getTokenOverview, poolBaseToken } from './cg'
import { extractAddresses } from './parse-address'

/** Turn scanned / pasted text into a token mint CoinGecko knows about. */
export async function resolveToMint(raw: string): Promise<{ mint: string; from: 'token' | 'pool' } | null> {
  const candidates = extractAddresses(raw).slice(0, 3)
  for (const addr of candidates) {
    try {
      await getTokenOverview(addr)
      return { mint: addr, from: 'token' }
    } catch (e) {
      if (!(e instanceof CgError) || e.status !== 404) throw e
    }
    const base = await poolBaseToken(addr)
    if (base) return { mint: base, from: 'pool' }
  }
  return null
}
