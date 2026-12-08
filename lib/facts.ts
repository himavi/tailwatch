// Plain-language facts that TailWatch derives from CoinGecko fields.
// These are TailWatch's own reading, not CoinGecko fields, and never a buy/sell call.
import type { TokenInfo, TokenOverview } from './cg'
import { ageFrom, formatCount, formatUsd } from './format'

export type FactTone = 'neutral' | 'caution' | 'good'
export interface Fact {
  id: string
  label: string
  detail: string
  tone: FactTone
}

export function buildFacts(o: TokenOverview, info: TokenInfo | null, now = Date.now()): Fact[] {
  const facts: Fact[] = []
  const liq = o.liquidityUsd
  if (liq !== null) {
    facts.push({
      id: 'liquidity',
      label: `Liquidity ${formatUsd(liq)}`,
      detail:
        liq < 50_000
          ? 'Under $50k in pools. Small trades can move the price a lot.'
          : liq < 500_000
            ? 'Between $50k and $500k in pools.'
            : 'Over $500k in pools.',
      tone: liq < 50_000 ? 'caution' : 'neutral',
    })
  }
  const created = o.pools.map((p) => p.createdAt).filter(Boolean) as string[]
  if (created.length) {
    const oldest = created.sort()[0]
    const days = (now - new Date(oldest).getTime()) / 86_400_000
    facts.push({
      id: 'age',
      label: `Oldest top pool: ${ageFrom(oldest, now)}`,
      detail:
        days < 7 ? 'Created in the last 7 days.' : `First pool seen ${new Date(oldest).toISOString().slice(0, 10)}.`,
      tone: days < 7 ? 'caution' : 'neutral',
    })
  }
  if (info) {
    if (info.mintAuthority === 'yes') {
      facts.push({
        id: 'mint',
        label: 'Mint authority: enabled',
        detail: 'New supply can still be minted.',
        tone: 'caution',
      })
    } else if (info.mintAuthority === 'no') {
      facts.push({
        id: 'mint',
        label: 'Mint authority: renounced',
        detail: 'Supply cannot be increased.',
        tone: 'good',
      })
    }
    if (info.freezeAuthority === 'yes') {
      facts.push({
        id: 'freeze',
        label: 'Freeze authority: enabled',
        detail: 'The issuer can freeze token accounts.',
        tone: 'caution',
      })
    } else if (info.freezeAuthority === 'no') {
      facts.push({
        id: 'freeze',
        label: 'Freeze authority: renounced',
        detail: 'Accounts cannot be frozen.',
        tone: 'good',
      })
    }
    if (info.top10Pct !== null) {
      facts.push({
        id: 'holders',
        label: `Top 10 holders: ${info.top10Pct.toFixed(1)}%`,
        detail: `${formatCount(info.holdersCount)} holders in total.`,
        tone: info.top10Pct > 50 ? 'caution' : 'neutral',
      })
    }
    if (info.isHoneypot === 'yes') {
      facts.push({ id: 'honeypot', label: 'Flagged as honeypot', detail: 'Selling may be blocked.', tone: 'caution' })
    }
    if (info.gtScore !== null) {
      facts.push({
        id: 'gtscore',
        label: `GT Score ${Math.round(info.gtScore)}/100`,
        detail: 'GeckoTerminal trust score (CoinGecko field).',
        tone: 'neutral',
      })
    }
  }
  const main = o.pools[0]
  if (main && main.buys24h !== null && main.sells24h !== null) {
    facts.push({
      id: 'flow',
      label: `24h trades: ${formatCount(main.buys24h)} buys / ${formatCount(main.sells24h)} sells`,
      detail: `Main pool ${main.name}.`,
      tone: 'neutral',
    })
  }
  return facts
}
