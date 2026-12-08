import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Btn, Card, Muted, s, T } from '@/components/ui'
import { theme } from '@/constants/theme'
import { resolveToMint } from '@/lib/resolve'
import { formatError } from '@/utils/format-error'

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions()
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lastScan = useRef<string>('')

  if (!permission) return <View style={s.screen} />
  if (!permission.granted) {
    return (
      <View style={[s.screen, s.pad]}>
        <Card>
          <T>
            TailWatch uses the camera only to read token QR codes (a mint address, a Solana Pay link or a DEX link).
          </T>
          <Btn title="Allow camera" onPress={requestPermission} />
        </Card>
      </View>
    )
  }

  return (
    <View style={s.screen}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={async ({ data }) => {
          if (busy || data === lastScan.current) return
          lastScan.current = data
          setBusy(true)
          setStatus('Looking up on CoinGecko…')
          try {
            const hit = await resolveToMint(data)
            if (!hit) {
              setStatus('No Solana token found in that code. Try another.')
              return
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
            router.replace({ pathname: '/token/[address]', params: { address: hit.mint } })
          } catch (e) {
            setStatus(formatError(e))
          } finally {
            setBusy(false)
          }
        }}
      />
      <View style={[s.pad, { backgroundColor: theme.bg }]}>
        {busy ? <ActivityIndicator color={theme.accent} /> : null}
        <Muted>
          {status || 'Point at a QR code with a token mint, a Solana Pay link or a GeckoTerminal / explorer link.'}
        </Muted>
        <Btn title="Type or paste instead" kind="ghost" onPress={() => router.replace('/add')} />
      </View>
    </View>
  )
}
