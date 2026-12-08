import * as Notifications from 'expo-notifications'
import { router, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { theme } from '@/constants/theme'
// Importing this module also defines the background task (must happen at startup).
import { registerBackgroundAlerts } from '@/lib/background'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

export default function RootLayout() {
  useEffect(() => {
    registerBackgroundAlerts().catch(() => {})
    const open = (mint?: unknown) => {
      if (typeof mint === 'string') router.push({ pathname: '/token/[address]', params: { address: mint } })
    }
    const last = Notifications.getLastNotificationResponse()
    if (last) open(last.notification.request.content.data?.mint)
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data?.mint),
    )
    return () => sub.remove()
  }, [])

  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="scan" options={{ title: 'Scan a token QR' }} />
        <Stack.Screen name="add" options={{ title: 'Find a token' }} />
        <Stack.Screen name="token/[address]" options={{ title: 'Token' }} />
        <Stack.Screen name="wallet" options={{ title: 'Wallet & receipts' }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
