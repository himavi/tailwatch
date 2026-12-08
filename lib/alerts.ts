// Alert checks. Runs in the foreground ("Check now") and from the Android background task.
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { getPrices } from './cg'
import { formatPct, formatUsd } from './format'
import { getWatchlist, saveWatchlist, WatchItem } from './store'

export const ALERT_CHANNEL = 'tailwatch-alerts'

export async function ensureNotificationSetup(ask = true): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
      name: 'Token alerts',
      importance: Notifications.AndroidImportance.HIGH,
    })
  }
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  if (!ask) return false
  const asked = await Notifications.requestPermissionsAsync()
  return asked.granted
}

interface Triggered {
  item: WatchItem
  title: string
  body: string
}

function conditions(
  item: WatchItem,
  p: { priceUsd: number | null; change24hPct: number | null; liquidityUsd: number | null },
) {
  const a = item.alert || {}
  const c: Record<string, { on: boolean; text: string }> = {}
  if (a.above != null && p.priceUsd != null)
    c.above = { on: p.priceUsd >= a.above, text: `above ${formatUsd(a.above)} (now ${formatUsd(p.priceUsd)})` }
  if (a.below != null && p.priceUsd != null)
    c.below = { on: p.priceUsd <= a.below, text: `below ${formatUsd(a.below)} (now ${formatUsd(p.priceUsd)})` }
  if (a.liquidityBelow != null && p.liquidityUsd != null)
    c.liq = {
      on: p.liquidityUsd <= a.liquidityBelow,
      text: `liquidity under ${formatUsd(a.liquidityBelow)} (now ${formatUsd(p.liquidityUsd)})`,
    }
  if (a.move24hPct != null && p.change24hPct != null)
    c.move = {
      on: Math.abs(p.change24hPct) >= a.move24hPct,
      text: `moved ${formatPct(p.change24hPct)} in 24h`,
    }
  return c
}

/** Fetch prices for the whole watchlist in one CoinGecko call and notify on newly-crossed thresholds. */
export async function runAlertCheck(
  opts: { notify: boolean },
): Promise<{ checked: number; triggered: Triggered[]; stillOn: number }> {
  const list = await getWatchlist()
  if (!list.length) return { checked: 0, triggered: [], stillOn: 0 }
  let stillOn = 0
  const prices = await getPrices(list.map((w) => w.mint))
  const triggered: Triggered[] = []
  const next = list.map((item) => {
    const p = prices[item.mint]
    if (!p) return item
    const conds = conditions(item, p)
    const armed: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(conds)) {
      armed[k] = v.on
      if (v.on && item.armed?.[k]) stillOn++
      if (v.on && !item.armed?.[k]) {
        triggered.push({
          item,
          title: `${item.symbol} ${v.text.split(' (')[0]}`,
          body: `${item.symbol} ${v.text}. Data: CoinGecko API`,
        })
      }
    }
    return { ...item, armed, last: { ...p, at: Date.now() } }
  })
  await saveWatchlist(next)
  if (opts.notify && triggered.length && (await ensureNotificationSetup(false))) {
    for (const t of triggered) {
      await Notifications.scheduleNotificationAsync({
        content: { title: t.title, body: t.body, data: { mint: t.item.mint } },
        trigger: Platform.OS === 'android' ? { channelId: ALERT_CHANNEL } : null,
      })
    }
  }
  return { checked: list.length, triggered, stillOn }
}

/** Re-arm every rule so the next check can fire again (used by the demo "Test alert" path). */
export async function resetArmed() {
  const list = await getWatchlist()
  await saveWatchlist(list.map((w) => ({ ...w, armed: {} })))
}
