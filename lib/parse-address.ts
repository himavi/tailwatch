import { PublicKey } from '@solana/web3.js'

const BASE58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g

export function isSolanaAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false
  try {
    new PublicKey(s)
    return true
  } catch {
    return false
  }
}

/**
 * Pull a Solana address out of whatever a QR code or the clipboard holds:
 * a bare address, a Solana Pay URL (`solana:<recipient>?spl-token=<mint>`), or an explorer / DEX
 * link such as geckoterminal.com/solana/pools/<pool>, coingecko, solscan, birdeye, dexscreener, pump.fun.
 * Returns candidates in priority order (spl-token first, then path segments, then anything base58).
 */
export function extractAddresses(raw: string): string[] {
  const text = (raw || '').trim()
  const out: string[] = []
  const push = (a?: string | null) => {
    if (a && isSolanaAddress(a) && !out.includes(a)) out.push(a)
  }
  if (/^solana:/i.test(text)) {
    const [recipient, query = ''] = text.replace(/^solana:/i, '').split('?')
    const params = new URLSearchParams(query)
    push(params.get('spl-token'))
    push(decodeURIComponent(recipient))
  }
  try {
    if (/^https?:\/\//i.test(text)) {
      const u = new URL(text)
      for (const seg of u.pathname.split('/')) push(seg)
      u.searchParams.forEach((v) => push(v))
    }
  } catch {
    // not a URL
  }
  for (const m of text.match(BASE58) || []) push(m)
  return out
}
