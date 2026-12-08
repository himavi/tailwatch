import { useQuery } from '@tanstack/react-query'
import { Image } from 'expo-image'
import * as Linking from 'expo-linking'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ActionBtn, Attribution, Card, H, Muted, Pill, s, Stat, Status, T } from '@/components/ui'
import { explorerTx } from '@/constants/app-config'
import { theme } from '@/constants/theme'
import { CgError, getTokenInfo, getTokenOverview, getTopHolders } from '@/lib/cg'
import { buildFacts } from '@/lib/facts'
import { ageFrom, formatPct, formatUsd, short } from '@/lib/format'
import { AlertRule, removeWatch, upsertWatch, useReceipts, useWatchlist } from '@/lib/store'
import { ensureNotificationSetup } from '@/lib/alerts'
import { useReceiptActions } from '@/lib/use-receipt-actions'

export default function TokenScreen() {
  const { address } = useLocalSearchParams<{ address: string }>()
  const overview = useQuery({
    queryKey: ['overview', address],
    queryFn: () => getTokenOverview(address),
    refetchInterval: 60_000,
  })
  const info = useQuery({ queryKey: ['info', address], queryFn: () => getTokenInfo(address) })
  const holders = useQuery({ queryKey: ['holders', address], queryFn: () => getTopHolders(address), retry: false })
  const [list] = useWatchlist()
  const watched = list.find((w) => w.mint === address)
  const [receipts] = useReceipts()
  const mine = receipts.filter((r) => r.mint === address)
  const { signReceipt, postReceipt, wallet } = useReceiptActions()
  // Kept here, not in WatchCard: saving re-keys (remounts) the card, which would drop its own status line.
  const [watchNote, setWatchNote] = useState<Status | null>(null)

  const o = overview.data
  if (overview.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />
  if (!o) {
    return (
      <View style={[s.screen, s.pad]}>
        <Card>
          <T>
            {overview.error instanceof CgError && overview.error.status === 404
              ? 'CoinGecko has no Solana token at this address.'
              : String((overview.error as Error)?.message || 'Could not load token.')}
          </T>
          <Muted>{address}</Muted>
        </Card>
      </View>
    )
  }
  const facts = buildFacts(o, info.data ?? null)
  const main = o.pools[0]

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: o.symbol }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {o.imageUrl ? <Image source={{ uri: o.imageUrl }} style={{ width: 48, height: 48, borderRadius: 24 }} /> : null}
        <View style={{ flex: 1 }}>
          <H>
            {o.name} <Text style={{ color: theme.muted }}>{o.symbol}</Text>
          </H>
          <Muted>{short(o.address, 6)}</Muted>
        </View>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Stat label="Price" value={formatUsd(o.priceUsd)} />
          <Stat
            label="24h (main pool)"
            value={formatPct(main?.change24hPct)}
            color={main?.change24hPct == null ? undefined : main.change24hPct >= 0 ? theme.up : theme.down}
          />
          <Stat label="Liquidity" value={formatUsd(o.liquidityUsd)} />
          <Stat label="Volume 24h" value={formatUsd(o.volume24hUsd)} />
          <Stat label="Market cap" value={formatUsd(o.marketCapUsd)} />
          <Stat label="FDV" value={formatUsd(o.fdvUsd)} />
        </View>
        <Attribution />
      </Card>

      <Card>
        <T style={{ fontWeight: '700' }}>What the data says</T>
        {info.isLoading ? <ActivityIndicator color={theme.accent} /> : null}
        {facts.map((f) => (
          <View key={f.id} style={{ gap: 2, paddingVertical: 4 }}>
            <Pill
              text={f.label}
              color={f.tone === 'caution' ? theme.caution : f.tone === 'good' ? theme.good : theme.muted}
            />
            <Muted>{f.detail}</Muted>
          </View>
        ))}
        <Muted style={{ fontSize: 11 }}>
          These labels are TailWatch&apos;s plain-language reading of CoinGecko fields, not CoinGecko&apos;s. Not
          financial advice.
        </Muted>
        <Attribution />
      </Card>

      {o.pools.length ? (
        <Card>
          <T style={{ fontWeight: '700' }}>Top pools</T>
          {o.pools.slice(0, 5).map((p) => (
            <Pressable
              key={p.address}
              onPress={() =>
                Linking.openURL(
                  `https://www.geckoterminal.com/solana/pools/${p.address}?utm_source=tailwatch&utm_medium=referral`,
                )
              }
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}
            >
              <View style={{ flex: 1 }}>
                <T>{p.name}</T>
                <Muted>
                  {p.dex} · age {ageFrom(p.createdAt)}
                </Muted>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T style={{ fontFamily: 'monospace' }}>{formatUsd(p.liquidityUsd)}</T>
                <Muted>vol {formatUsd(p.volume24hUsd)}</Muted>
              </View>
            </Pressable>
          ))}
          <Attribution />
        </Card>
      ) : null}

      {holders.data?.length ? (
        <Card>
          <T style={{ fontWeight: '700' }}>Top holders</T>
          {holders.data.slice(0, 10).map((h, i) => (
            <View key={h.address} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Muted>
                {i + 1}. {h.label || short(h.address, 5)}
              </Muted>
              <T style={{ fontFamily: 'monospace' }}>{h.percentage == null ? '—' : `${h.percentage.toFixed(2)}%`}</T>
            </View>
          ))}
          <Attribution />
        </Card>
      ) : null}

      <WatchCard
        key={`${!!watched}-${JSON.stringify(watched?.alert ?? null)}`}
        watched={!!watched}
        alert={watched?.alert}
        priceUsd={o.priceUsd}
        onSave={async (alert) => {
          await upsertWatch({ mint: o.address, symbol: o.symbol, name: o.name, imageUrl: o.imageUrl, alert, armed: {} })
        }}
        onRemove={() => removeWatch(o.address)}
        note={watchNote}
        setNote={setWatchNote}
      />

      <Card>
        <T style={{ fontWeight: '700' }}>Watch receipt (Solana)</T>
        <Muted>
          Sign what you see right now with your wallet. TailWatch keeps the signed receipt, and can post it to Solana
          devnet as a memo so it has a public timestamp.
        </Muted>
        {wallet.account ? (
          <ActionBtn
            title="Sign watch receipt"
            run={async () => {
              const r = await signReceipt({
                mint: o.address,
                symbol: o.symbol,
                priceUsd: o.priceUsd,
                liquidityUsd: o.liquidityUsd,
                checkedAt: new Date().toISOString(),
              })
              return {
                tone: r.verified ? 'ok' : 'err',
                text: r.verified
                  ? `Signed by ${short(r.signer)}. Signature checked on the phone (ed25519).`
                  : 'Wallet returned a signature that does not verify.',
              }
            }}
          />
        ) : (
          <ActionBtn
            title="Connect wallet"
            run={async () => {
              const a = await wallet.connect()
              return { tone: 'ok', text: `Connected ${short(a.publicKey.toBase58())}. Now sign the receipt.` }
            }}
          />
        )}
        {mine.slice(0, 3).map((r) => (
          <View key={r.id} style={{ borderTopColor: theme.border, borderTopWidth: 1, paddingTop: 8, gap: 4 }}>
            <Muted>
              {new Date(r.checkedAt).toLocaleString()} · {formatUsd(r.priceUsd)} ·{' '}
              {r.verified ? 'signature valid' : 'invalid'}
            </Muted>
            {r.txSig ? (
              <Pressable onPress={() => Linking.openURL(explorerTx(r.txSig!))}>
                <Text style={{ color: theme.accent }}>
                  On devnet: {short(r.txSig, 6)} ({r.txVia === 'sponsor' ? 'fee sponsored' : 'wallet paid'}) ↗
                </Text>
              </Pressable>
            ) : (
              <ActionBtn
                title="Post to Solana devnet"
                kind="ghost"
                run={async () => {
                  const { signature, via } = await postReceipt(r)
                  return {
                    tone: 'ok',
                    text: `Confirmed on devnet: ${short(signature, 6)} (${via === 'sponsor' ? 'fee sponsored' : 'wallet paid'})`,
                  }
                }}
              />
            )}
          </View>
        ))}
      </Card>
    </ScrollView>
  )
}

function WatchCard({
  watched,
  alert,
  priceUsd,
  onSave,
  onRemove,
  note,
  setNote,
}: {
  watched: boolean
  alert?: AlertRule
  priceUsd: number | null
  onSave: (a: AlertRule) => Promise<void>
  onRemove: () => Promise<void>
  note: Status | null
  setNote: (s: Status | null) => void
}) {
  const init = (v: number | null | undefined, dflt = '') => (v != null ? String(v) : dflt)
  const [above, setAbove] = useState(init(alert?.above))
  const [below, setBelow] = useState(init(alert?.below))
  const [liq, setLiq] = useState(init(alert?.liquidityBelow))
  const [move, setMove] = useState(init(alert?.move24hPct, watched ? '' : '10'))
  const n = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v))
  const field = (label: string, v: string, set: (x: string) => void, ph: string) => (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 4 }}>
      <Muted>{label}</Muted>
      <TextInput
        style={s.input}
        keyboardType="decimal-pad"
        value={v}
        onChangeText={set}
        placeholder={ph ? `e.g. ${ph}` : ''}
        placeholderTextColor={theme.muted}
      />
    </View>
  )
  return (
    <Card>
      <T style={{ fontWeight: '700' }}>{watched ? 'Watching · alerts' : 'Watch this token'}</T>
      <Muted>You get a phone notification when a rule is crossed. Leave a box empty to skip it.</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {field('Price above ($)', above, setAbove, priceUsd ? String(+(priceUsd * 1.2).toPrecision(3)) : '')}
        {field('Price below ($)', below, setBelow, priceUsd ? String(+(priceUsd * 0.8).toPrecision(3)) : '')}
        {field('Liquidity below ($)', liq, setLiq, '50000')}
        {field('24h move ≥ (%)', move, setMove, '10')}
      </View>
      <ActionBtn
        title={watched ? 'Save alert rules' : 'Watch with these alerts'}
        run={async () => {
          await onSave({ above: n(above), below: n(below), liquidityBelow: n(liq), move24hPct: n(move) })
          setNote(null)
          const allowed = await ensureNotificationSetup(true)
          setNote(
            allowed
              ? { tone: 'ok', text: 'Saved. Checked in the background about every 15 minutes.' }
              : { tone: 'info', text: 'Saved. Notifications are off for TailWatch, so alerts show only in the app.' },
          )
        }}
      />
      {note ? (
        <Text style={{ color: note.tone === 'err' ? theme.down : note.tone === 'ok' ? theme.up : theme.muted }}>
          {note.text}
        </Text>
      ) : null}
      {watched ? (
        <ActionBtn
          title="Stop watching"
          kind="ghost"
          run={async () => {
            await onRemove()
            setNote({ tone: 'info', text: 'Removed from your watchlist.' })
          }}
        />
      ) : null}
    </Card>
  )
}
