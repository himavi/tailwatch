// CoinGecko API client.
// The app never holds an API key. It calls a small proxy we control (proxy/), which adds the key
// server-side and calls https://pro-api.coingecko.com/api/v3. If the proxy is not reachable, the app
// falls back to CoinGecko's keyless public onchain API (GeckoTerminal, api.geckoterminal.com/api/v2),
// which serves the same onchain endpoints at lower rate limits.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fetchRetry } from './net'

export const DEFAULT_PROXY_URL = (process.env.EXPO_PUBLIC_CG_PROXY_URL || 'https://tailwatch-proxy.vercel.app').replace(
  /\/+$/,
  '',
)
const PUBLIC_ONCHAIN = 'https://api.geckoterminal.com/api/v2'
const PROXY_KEY = 'tailwatch.proxyUrl'

export type DataSource = 'proxy' | 'public'
let lastSource: DataSource = 'proxy'
export function getLastSource(): DataSource {
  return lastSource
}

let proxyOverride: string | null | undefined
export async function getProxyUrl(): Promise<string> {
  if (proxyOverride === undefined) {
    proxyOverride = await AsyncStorage.getItem(PROXY_KEY)
  }
  return (proxyOverride || DEFAULT_PROXY_URL).replace(/\/+$/, '')
}
export async function setProxyUrl(url: string | null) {
  proxyOverride = url ? url.trim().replace(/\/+$/, '') : null
  if (proxyOverride) await AsyncStorage.setItem(PROXY_KEY, proxyOverride)
  else await AsyncStorage.removeItem(PROXY_KEY)
  proxyDownUntil = 0
}

const cache = new Map<string, { at: number; json: any }>()
const TTL_MS = 45_000
let proxyDownUntil = 0

async function fetchJson(url: string, timeoutMs = 9000): Promise<{ status: number; json: any; fromProxy: boolean }> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchRetry(url, { headers: { Accept: 'application/json' }, signal: ctrl.signal })
    const text = await res.text()
    let json: any = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = { raw: text.slice(0, 200) }
    }
    return { status: res.status, json, fromProxy: res.headers.get('x-tailwatch-proxy') === '1' }
  } finally {
    clearTimeout(t)
  }
}

export class CgError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

/** GET a CoinGecko onchain path, e.g. `/onchain/networks/solana/tokens/<mint>/info`. */
export async function cgGet(path: string): Promise<any> {
  const hit = cache.get(path)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.json

  if (Date.now() > proxyDownUntil) {
    try {
      const base = await getProxyUrl()
      const { status, json, fromProxy } = await fetchJson(`${base}/cg${path}`)
      // Only trust answers that really come from our proxy (a missing deployment also returns 404).
      if (fromProxy && status < 500 && status !== 429) {
        if (status === 404) throw new CgError('Not found on CoinGecko', 404)
        if (status >= 400) throw new CgError(json?.status?.error_message || json?.error || `HTTP ${status}`, status)
        lastSource = 'proxy'
        cache.set(path, { at: Date.now(), json })
        return json
      }
      proxyDownUntil = Date.now() + 60_000
    } catch (e) {
      if (e instanceof CgError) throw e
      proxyDownUntil = Date.now() + 60_000
    }
  }

  if (!path.startsWith('/onchain/')) throw new CgError('Proxy unavailable for this endpoint', 503)
  const { status, json } = await fetchJson(`${PUBLIC_ONCHAIN}${path.replace(/^\/onchain/, '')}`)
  if (status === 429) throw new CgError('Rate limited by the public API. Try again in a minute.', 429)
  if (status === 401) throw new CgError('This endpoint needs the CoinGecko API key (proxy).', 401)
  if (status === 404) throw new CgError('Not found on CoinGecko', 404)
  if (status >= 400) throw new CgError(`HTTP ${status}`, status)
  lastSource = 'public'
  cache.set(path, { at: Date.now(), json })
  return json
}

export async function proxyHealth(): Promise<{ ok: boolean; mode?: string; sponsor?: string | null; error?: string }> {
  try {
    const base = await getProxyUrl()
    const { status, json } = await fetchJson(`${base}/health`, 6000)
    if (status !== 200) return { ok: false, error: `HTTP ${status}` }
    return { ok: true, mode: json.mode, sponsor: json.sponsor ?? null }
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) }
  }
}

// ---------- Typed helpers ----------

const tokenAddr = (id?: string) => (id || '').replace(/^solana_/, '')

export interface PoolSummary {
  address: string
  name: string
  dex: string
  createdAt: string | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  change24hPct: number | null
  buys24h: number | null
  sells24h: number | null
  baseToken: string
}

export interface TokenOverview {
  address: string
  name: string
  symbol: string
  imageUrl: string | null
  priceUsd: number | null
  fdvUsd: number | null
  marketCapUsd: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  coingeckoCoinId: string | null
  pools: PoolSummary[]
}

export interface TokenInfo {
  gtScore: number | null
  mintAuthority: string | null
  freezeAuthority: string | null
  isHoneypot: string | null
  holdersCount: number | null
  top10Pct: number | null
  websites: string[]
  twitter: string | null
  description: string | null
  gtVerified: boolean
}

const num = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function toPool(p: any): PoolSummary {
  const a = p.attributes || {}
  return {
    address: a.address,
    name: a.name,
    dex: p.relationships?.dex?.data?.id || '',
    createdAt: a.pool_created_at || null,
    liquidityUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    change24hPct: num(a.price_change_percentage?.h24),
    buys24h: a.transactions?.h24?.buys ?? null,
    sells24h: a.transactions?.h24?.sells ?? null,
    baseToken: tokenAddr(p.relationships?.base_token?.data?.id),
  }
}

export async function getTokenOverview(mint: string): Promise<TokenOverview> {
  const j = await cgGet(`/onchain/networks/solana/tokens/${mint}?include=top_pools`)
  const a = j.data.attributes
  const pools = (j.included || []).filter((x: any) => x.type === 'pool').map(toPool)
  return {
    address: a.address,
    name: a.name,
    symbol: a.symbol,
    imageUrl: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    marketCapUsd: num(a.market_cap_usd),
    liquidityUsd: num(a.total_reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    coingeckoCoinId: a.coingecko_coin_id || null,
    pools,
  }
}

export async function getTokenInfo(mint: string): Promise<TokenInfo> {
  const j = await cgGet(`/onchain/networks/solana/tokens/${mint}/info`)
  const a = j.data.attributes
  return {
    gtScore: num(a.gt_score),
    mintAuthority: a.mint_authority ?? null,
    freezeAuthority: a.freeze_authority ?? null,
    isHoneypot: a.is_honeypot ?? null,
    holdersCount: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    websites: a.websites || [],
    twitter: a.twitter_handle || null,
    description: a.description || null,
    gtVerified: !!a.gt_verified,
  }
}

export interface TopHolder {
  address: string
  percentage: number | null
  label: string | null
}
/** Analyst-plan endpoint: only works through the proxy with a key. */
export async function getTopHolders(mint: string): Promise<TopHolder[]> {
  const j = await cgGet(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`)
  const list = j?.data?.attributes?.holders || []
  return list.map((h: any) => ({ address: h.address, percentage: num(h.percentage), label: h.label || null }))
}

export interface SimplePrice {
  priceUsd: number | null
  change24hPct: number | null
  liquidityUsd: number | null
}
export async function getPrices(mints: string[]): Promise<Record<string, SimplePrice>> {
  const out: Record<string, SimplePrice> = {}
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30)
    const j = await cgGet(
      `/onchain/simple/networks/solana/token_price/${chunk.join(',')}?include_24hr_price_change=true&include_total_reserve_in_usd=true`,
    )
    const a = j?.data?.attributes || {}
    for (const m of chunk) {
      const key = Object.keys(a.token_prices || {}).find((k) => k.toLowerCase() === m.toLowerCase()) || m
      out[m] = {
        priceUsd: num(a.token_prices?.[key]),
        change24hPct: num(a.h24_price_change_percentage?.[key]),
        liquidityUsd: num(a.total_reserve_in_usd?.[key]),
      }
    }
  }
  return out
}

export interface SearchHit {
  mint: string
  poolName: string
  dex: string
  liquidityUsd: number | null
  priceUsd: number | null
}
export async function searchSolana(query: string): Promise<SearchHit[]> {
  const j = await cgGet(`/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana`)
  const seen = new Set<string>()
  const hits: SearchHit[] = []
  for (const p of j.data || []) {
    const pool = toPool(p)
    if (!pool.baseToken || seen.has(pool.baseToken)) continue
    seen.add(pool.baseToken)
    hits.push({
      mint: pool.baseToken,
      poolName: pool.name,
      dex: pool.dex,
      liquidityUsd: pool.liquidityUsd,
      priceUsd: num(p.attributes?.base_token_price_usd),
    })
  }
  return hits.slice(0, 12)
}

/** A scanned address may be a pool, not a token. Returns the pool's base token or null. */
export async function poolBaseToken(poolAddress: string): Promise<string | null> {
  try {
    const j = await cgGet(`/onchain/networks/solana/pools/${poolAddress}`)
    return tokenAddr(j?.data?.relationships?.base_token?.data?.id) || null
  } catch {
    return null
  }
}
