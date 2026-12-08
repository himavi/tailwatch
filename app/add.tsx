import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { ActionBtn, Attribution, Btn, Card, Muted, s } from '@/components/ui'
import { theme } from '@/constants/theme'
import { searchSolana, SearchHit } from '@/lib/cg'
import { formatUsd } from '@/lib/format'
import { extractAddresses } from '@/lib/parse-address'
import { resolveToMint } from '@/lib/resolve'
import { formatError } from '@/utils/format-error'

export default function AddScreen() {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  // Result line for the keyboard's search key (the buttons show their own).
  const [note, setNote] = useState<string | null>(null)

  async function go(text: string) {
    const query = text.trim()
    if (!query) return { tone: 'info' as const, text: 'Type a name, symbol or address.' }
    if (extractAddresses(query).length) {
      const hit = await resolveToMint(query)
      if (!hit) return { tone: 'err' as const, text: 'CoinGecko has no Solana token or pool at that address.' }
      router.replace({ pathname: '/token/[address]', params: { address: hit.mint } })
      return
    }
    const res = await searchSolana(query)
    setHits(res)
    return { tone: 'info' as const, text: `${res.length} Solana token${res.length === 1 ? '' : 's'} found.` }
  }

  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        data={hits}
        keyExtractor={(h) => h.mint}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <TextInput
              style={s.input}
              placeholder="Name, symbol, mint or link"
              placeholderTextColor={theme.muted}
              value={q}
              onChangeText={setQ}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => {
                setNote('Searching CoinGecko…')
                go(q)
                  .then((r) => setNote(r ? r.text : null))
                  .catch((e) => setNote(formatError(e)))
              }}
            />
            {note ? <Muted>{note}</Muted> : null}
            <ActionBtn title="Search" run={() => go(q)} />
            <ActionBtn
              title="Paste from clipboard"
              kind="ghost"
              run={async () => {
                const text = await Clipboard.getString()
                setQ(text)
                return go(text)
              }}
            />
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.replace({ pathname: '/token/[address]', params: { address: item.mint } })}>
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{item.poolName}</Text>
                <Muted>
                  {item.dex} · {item.mint.slice(0, 6)}…{item.mint.slice(-4)}
                </Muted>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: theme.text, fontFamily: 'monospace' }}>{formatUsd(item.priceUsd)}</Text>
                <Muted>liq {formatUsd(item.liquidityUsd)}</Muted>
              </View>
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={{ marginTop: 12, gap: 8 }}>
            <Btn title="Scan a QR code instead" kind="ghost" onPress={() => router.replace('/scan')} />
            <Attribution />
          </View>
        }
      />
    </View>
  )
}
