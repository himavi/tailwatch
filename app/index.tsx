import { useQuery } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ActionBtn, Attribution, Btn, Card, H, Muted, s } from '@/components/ui'
import { theme } from '@/constants/theme'
import { ensureNotificationSetup, runAlertCheck } from '@/lib/alerts'
import { getLastSource, getPrices } from '@/lib/cg'
import { formatPct, formatUsd } from '@/lib/format'
import { useWatchlist, WatchItem } from '@/lib/store'
import { formatError } from '@/utils/format-error'

export default function WatchlistScreen() {
  const [list] = useWatchlist()
  const mints = list.map((w) => w.mint)
  const prices = useQuery({
    queryKey: ['prices', mints.join(',')],
    // Record which path answered (proxy or public fallback) together with the data.
    queryFn: async () => ({ prices: await getPrices(mints), source: getLastSource() }),
    enabled: mints.length > 0,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    // Create the channel only; permission is asked when the user sets or checks an alert.
    ensureNotificationSetup(false).catch(() => {})
  }, [])

  return (
    <SafeAreaView style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        data={list}
        keyExtractor={(w) => w.mint}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View>
              <H style={{ fontSize: 28 }}>TailWatch</H>
              <Muted>Long-tail Solana tokens, watched from your pocket.</Muted>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Btn title="Scan QR" onPress={() => router.push('/scan')} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title="Find" kind="ghost" onPress={() => router.push('/add')} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title="Wallet" kind="ghost" onPress={() => router.push('/wallet')} />
              </View>
            </View>
            <Muted>
              Watching {list.length} token{list.length === 1 ? '' : 's'}
              {prices.isFetching ? ' · updating…' : ''}
              {prices.error ? ` · ${formatError(prices.error)} Showing the last saved prices.` : ''}
            </Muted>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => <Row item={item} p={prices.data?.prices[item.mint]} />}
        ListEmptyComponent={
          <Card>
            <Muted>Nothing watched yet. Scan a token QR code or search by name.</Muted>
          </Card>
        }
        ListFooterComponent={
          <View style={{ gap: 10, marginTop: 12 }}>
            <ActionBtn
              title="Check alerts now"
              kind="ghost"
              run={async () => {
                await ensureNotificationSetup(true)
                const r = await runAlertCheck({ notify: true })
                prices.refetch()
                const n = r.triggered.length
                return {
                  tone: 'ok',
                  text:
                    `Checked ${r.checked} token${r.checked === 1 ? '' : 's'}. ` +
                    (n
                      ? `${n} alert${n === 1 ? '' : 's'} fired: ${r.triggered.map((t) => t.title).join('; ')}`
                      : 'No new alerts.') +
                    (r.stillOn
                      ? ` ${r.stillOn} rule${r.stillOn === 1 ? '' : 's'} still crossed (already notified).`
                      : ''),
                }
              }}
            />
            <Muted style={{ textAlign: 'center' }}>
              Alerts also run in the background about every 15 minutes (Android decides the exact time).
            </Muted>
            <Attribution />
            <Muted style={{ textAlign: 'center', fontSize: 11 }}>
              {prices.data?.source === 'public'
                ? 'Source: CoinGecko public onchain API (proxy offline)'
                : prices.data
                  ? 'Source: TailWatch proxy → CoinGecko API'
                  : ''}
            </Muted>
          </View>
        }
      />
    </SafeAreaView>
  )
}

function Row({
  item,
  p,
}: {
  item: WatchItem
  p?: { priceUsd: number | null; change24hPct: number | null; liquidityUsd: number | null }
}) {
  const price = p?.priceUsd ?? item.last?.priceUsd ?? null
  const ch = p?.change24hPct ?? item.last?.change24hPct ?? null
  const liq = p?.liquidityUsd ?? item.last?.liquidityUsd ?? null
  const rules = Object.entries(item.alert || {}).filter(([, v]) => v != null).length
  return (
    <Pressable onPress={() => router.push({ pathname: '/token/[address]', params: { address: item.mint } })}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={{ width: 36, height: 36, borderRadius: 18 }} />
        ) : (
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: theme.cardAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: theme.accent, fontWeight: '700' }}>{item.symbol.slice(0, 2)}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>{item.symbol}</Text>
          <Muted>
            {item.name}
            {rules ? ` · ${rules} alert${rules === 1 ? '' : 's'}` : ''}
          </Muted>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: theme.text, fontFamily: 'monospace', fontSize: 15 }}>{formatUsd(price)}</Text>
          <Text style={{ color: ch === null ? theme.muted : ch >= 0 ? theme.up : theme.down, fontFamily: 'monospace' }}>
            {formatPct(ch)}
          </Text>
          <Muted style={{ fontSize: 11 }}>liq {formatUsd(liq)}</Muted>
        </View>
      </Card>
    </Pressable>
  )
}
