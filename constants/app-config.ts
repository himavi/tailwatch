import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'TailWatch'
  // MWA identity. The proxy serves /.well-known/assetlinks.json for com.himavi.tailwatch, so wallets
  // can verify that requests with this identity come from this app (Digital Asset Links).
  static uri = 'https://tailwatch-proxy.vercel.app'
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: process.env.EXPO_PUBLIC_DEVNET_RPC || clusterApiUrl('devnet'),
    },
  ]
}

export function explorerTx(sig: string) {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`
}
