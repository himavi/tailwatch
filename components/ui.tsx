import * as Linking from 'expo-linking'
import { PropsWithChildren, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native'
import { theme } from '@/constants/theme'
import { formatError } from '@/utils/format-error'

export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[s.card, style]}>{children}</View>
}

export function H({ children, style }: PropsWithChildren<{ style?: TextStyle }>) {
  return <Text style={[s.h, style]}>{children}</Text>
}

export function Muted({ children, style }: PropsWithChildren<{ style?: TextStyle }>) {
  return <Text style={[s.muted, style]}>{children}</Text>
}

export function T({ children, style }: PropsWithChildren<{ style?: TextStyle }>) {
  return <Text style={[s.t, style]}>{children}</Text>
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  disabled,
  testID,
}: {
  title: string
  onPress: () => void
  kind?: 'primary' | 'ghost'
  disabled?: boolean
  testID?: string
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        kind === 'ghost' ? s.btnGhost : s.btnPrimary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[s.btnText, kind === 'ghost' && { color: theme.text }]}>{title}</Text>
    </Pressable>
  )
}

export type Status = { tone: 'ok' | 'err' | 'info'; text: string }

/** Button that runs an async action, shows a spinner and the result or error inline. */
export function ActionBtn({
  title,
  run,
  kind,
  disabled,
}: {
  title: string
  run: () => Promise<Status | void>
  kind?: 'primary' | 'ghost'
  disabled?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  return (
    <View style={{ gap: 6 }}>
      <Btn
        title={busy ? 'Working…' : title}
        kind={kind}
        disabled={disabled || busy}
        onPress={async () => {
          setBusy(true)
          setStatus(null)
          try {
            setStatus((await run()) ?? null)
          } catch (e) {
            setStatus({ tone: 'err', text: formatError(e) })
          } finally {
            setBusy(false)
          }
        }}
      />
      {busy ? <ActivityIndicator color={theme.accent} /> : null}
      {status ? (
        <Text style={{ color: status.tone === 'err' ? theme.down : status.tone === 'ok' ? theme.up : theme.muted }}>
          {status.text}
        </Text>
      ) : null}
    </View>
  )
}

/** CoinGecko attribution, per https://brand.coingecko.com/resources/attribution-guide */
export function Attribution({ onchain = true }: { onchain?: boolean }) {
  return (
    <Pressable
      onPress={() => Linking.openURL('https://www.coingecko.com/en/api?utm_source=tailwatch&utm_medium=referral')}
    >
      <Text style={s.attr}>
        {onchain ? 'On-chain data powered by ' : 'Price data provided by '}
        <Text style={{ color: theme.accent, textDecorationLine: 'underline' }}>CoinGecko API</Text>
      </Text>
    </Pressable>
  )
}

export function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[s.pill, { borderColor: color }]}>
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{text}</Text>
    </View>
  )
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, color ? { color } : null]}>{value}</Text>
    </View>
  )
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  pad: { padding: 16, gap: 12 },
  card: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  h: { color: theme.text, fontSize: 20, fontWeight: '700' },
  t: { color: theme.text, fontSize: 15 },
  muted: { color: theme.muted, fontSize: 13 },
  btn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  btnPrimary: { backgroundColor: theme.accent },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.border },
  btnText: { color: theme.accentText, fontWeight: '700', fontSize: 15 },
  attr: { color: theme.muted, fontSize: 12, textAlign: 'center', paddingVertical: 6 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: theme.cardAlt, borderRadius: 10, padding: 10 },
  statLabel: { color: theme.muted, fontSize: 12 },
  statValue: { color: theme.text, fontSize: 17, fontWeight: '700', fontFamily: 'monospace', marginTop: 2 },
  input: {
    backgroundColor: theme.cardAlt,
    color: theme.text,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
})
