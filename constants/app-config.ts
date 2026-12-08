import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'TailWatch'
  static uri = 'https://github.com/himavi/tailwatch'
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
