// Local, on-device state: watchlist, alert rules and signed receipts (AsyncStorage).
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'

export interface AlertRule {
  above?: number | null // price USD
  below?: number | null // price USD
  liquidityBelow?: number | null // USD
  move24hPct?: number | null // absolute 24h % move
}

export interface WatchItem {
  mint: string
  symbol: string
  name: string
  imageUrl: string | null
  addedAt: number
  alert: AlertRule
  /** Which alert conditions were true at the last check, so we only notify on crossing. */
  armed?: Record<string, boolean>
  last?: { priceUsd: number | null; change24hPct: number | null; liquidityUsd: number | null; at: number }
}

export interface Receipt {
  id: string
  mint: string
  symbol: string
  priceUsd: number | null
  liquidityUsd: number | null
  checkedAt: string
  signer: string
  message: string
  signatureB58: string
  verified: boolean
  /** Devnet memo transaction, if posted. */
  txSig?: string | null
  txVia?: 'wallet' | 'sponsor' | null
}

const WATCH_KEY = 'tailwatch.watchlist.v1'
const RECEIPT_KEY = 'tailwatch.receipts.v1'

// SKR is the Seeker ecosystem token; seed it so a fresh install has something live to show.
export const SEED: WatchItem[] = [
  {
    mint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    symbol: 'SKR',
    name: 'Seeker',
    imageUrl: 'https://coin-images.coingecko.com/coins/images/70974/small/seeker-logo.jpg?1764922774',
    addedAt: 0,
    alert: { move24hPct: 10 },
  },
]

type Listener = () => void
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((l) => l())

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export async function getWatchlist(): Promise<WatchItem[]> {
  const raw = await AsyncStorage.getItem(WATCH_KEY)
  if (raw === null) return SEED
  return readJson<WatchItem[]>(WATCH_KEY, [])
}
export async function saveWatchlist(items: WatchItem[]) {
  await AsyncStorage.setItem(WATCH_KEY, JSON.stringify(items))
  emit()
}
export async function upsertWatch(item: Omit<WatchItem, 'addedAt' | 'alert'> & Partial<WatchItem>) {
  const list = await getWatchlist()
  const i = list.findIndex((w) => w.mint === item.mint)
  if (i >= 0) list[i] = { ...list[i], ...item }
  else list.unshift({ addedAt: Date.now(), alert: { move24hPct: 10 }, ...item } as WatchItem)
  await saveWatchlist(list)
}
export async function removeWatch(mint: string) {
  await saveWatchlist((await getWatchlist()).filter((w) => w.mint !== mint))
}

export async function getReceipts(): Promise<Receipt[]> {
  return readJson<Receipt[]>(RECEIPT_KEY, [])
}
export async function addReceipt(r: Receipt) {
  const list = await getReceipts()
  await AsyncStorage.setItem(RECEIPT_KEY, JSON.stringify([r, ...list.filter((x) => x.id !== r.id)].slice(0, 100)))
  emit()
}
export async function updateReceipt(id: string, patch: Partial<Receipt>) {
  const list = await getReceipts()
  await AsyncStorage.setItem(RECEIPT_KEY, JSON.stringify(list.map((r) => (r.id === id ? { ...r, ...patch } : r))))
  emit()
}

function useStored<T>(load: () => Promise<T>, initial: T): [T, () => void] {
  const [value, setValue] = useState<T>(initial)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    load().then((v) => alive && setValue(v))
    const l = () => setTick((t) => t + 1)
    listeners.add(l)
    return () => {
      alive = false
      listeners.delete(l)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])
  return [value, () => setTick((t) => t + 1)]
}

export const useWatchlist = () => useStored(getWatchlist, [] as WatchItem[])
export const useReceipts = () => useStored(getReceipts, [] as Receipt[])
