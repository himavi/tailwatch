import { useQuery } from '@tanstack/react-query'
import * as Linking from 'expo-linking'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ActionBtn, Attribution, Btn, Card, Muted, s, T } from '@/components/ui'
import { explorerTx } from '@/constants/app-config'
import { theme } from '@/constants/theme'
import { DEFAULT_PROXY_URL, getPrices, getProxyUrl, proxyHealth, setProxyUrl } from '@/lib/cg'
import { formatUsd, short } from '@/lib/format'
import { findSeekerGenesisTokens, getMainnetHoldings } from '@/lib/holdings'
import { fetchOnchainReceipts } from '@/lib/receipts'
import { upsertWatch, useReceipts } from '@/lib/store'
import { getSponsorState, useReceiptActions } from '@/lib/use-receipt-actions'

export default function WalletScreen() {
  const { wallet } = useReceiptActions()
  const { account, connection } = wallet
  const [receipts] = useReceipts()
  const [holdings, setHoldings] = useState<{ mint: string; amount: number; priceUsd: number | null }[]>([])

  const balance = useQuery({
    queryKey: ['devnet-balance', account?.publicKey.toBase58()],
    queryFn: () => connection.getBalance(account!.publicKey),
    enabled: !!account,
  })
  const sponsorState = useQuery({
    queryKey: ['sponsor-state'],
    queryFn: () => getSponsorState(connection),
    enabled: !!account && balance.data === 0,
  })
  const onchain = useQuery({
    queryKey: ['onchain-receipts', account?.publicKey.toBase58()],
    queryFn: () => fetchOnchainReceipts(connection, account!.publicKey),
    enabled: !!account,
  })

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        <T style={{ fontWeight: '700' }}>Wallet</T>
        {account ? (
          <>
            <T style={{ fontFamily: 'monospace' }}>{short(account.publicKey.toBase58(), 8)}</T>
            <Muted>
              Devnet balance: {balance.data == null ? '…' : `${(balance.data / 1e9).toFixed(4)} SOL`}
              {balance.data === 0
                ? sponsorState.data === 'funded'
                  ? ' · receipts can still be posted: the TailWatch fee sponsor pays'
                  : sponsorState.data === 'empty' || sponsorState.data === 'off'
                    ? ' · posting a receipt needs devnet SOL (faucet.solana.com); the fee sponsor has none right now'
                    : ''
                : ''}
            </Muted>
            <Btn title="Disconnect" kind="ghost" onPress={() => wallet.disconnect()} />
          </>
        ) : (
          <>
            <Muted>
              Connect with Mobile Wallet Adapter (Seed Vault, Phantom, Solflare, or the Fake Wallet for testing).
            </Muted>
            <ActionBtn
              title="Connect wallet"
              run={async () => {
                const a = await wallet.connect()
                return { tone: 'ok', text: `Connected ${short(a.publicKey.toBase58())}` }
              }}
            />
          </>
        )}
      </Card>

      {account ? (
        <Card>
          <T style={{ fontWeight: '700' }}>Seeker Genesis Token</T>
          <Muted>
            Checks mainnet for a Seeker Genesis Token in this wallet (verified by its on-chain group membership).
          </Muted>
          <ActionBtn
            title="Check for SGT"
            kind="ghost"
            run={async () => {
              const r = await findSeekerGenesisTokens(account.publicKey.toBase58())
              return r.mints.length
                ? { tone: 'ok', text: `Seeker owner: holds SGT #${r.memberNumbers.join(', #')} (${short(r.mints[0])})` }
                : { tone: 'info', text: 'No Seeker Genesis Token in this wallet.' }
            }}
          />
        </Card>
      ) : null}

      {account ? (
        <Card>
          <T style={{ fontWeight: '700' }}>Watch my holdings</T>
          <Muted>Reads this address&apos;s token balances on Solana mainnet and prices them with CoinGecko.</Muted>
          <ActionBtn
            title="Load mainnet holdings"
            kind="ghost"
            run={async () => {
              const h = await getMainnetHoldings(account.publicKey.toBase58())
              if (!h.length) {
                setHoldings([])
                return { tone: 'info', text: 'No SPL tokens on mainnet for this address.' }
              }
              const p = await getPrices(h.map((x) => x.mint))
              setHoldings(h.map((x) => ({ ...x, priceUsd: p[x.mint]?.priceUsd ?? null })))
              return { tone: 'ok', text: `${h.length} tokens found.` }
            }}
          />
          {holdings.map((h) => (
            <View key={h.mint} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/token/[address]', params: { address: h.mint } })}
              >
                <T>{short(h.mint, 5)}</T>
                <Muted>
                  {h.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} ·{' '}
                  {h.priceUsd == null ? 'no CoinGecko price' : formatUsd(h.priceUsd * h.amount)}
                </Muted>
              </Pressable>
              <Btn
                title="Watch"
                kind="ghost"
                onPress={() =>
                  upsertWatch({ mint: h.mint, symbol: short(h.mint, 3), name: 'From my wallet', imageUrl: null })
                }
              />
            </View>
          ))}
          {holdings.length ? <Attribution /> : null}
        </Card>
      ) : null}

      <Card>
        <T style={{ fontWeight: '700' }}>My watch receipts</T>
        {receipts.length === 0 ? <Muted>None yet. Open a token and tap &quot;Sign watch receipt&quot;.</Muted> : null}
        {receipts.slice(0, 20).map((r) => (
          <View key={r.id} style={{ borderTopColor: theme.border, borderTopWidth: 1, paddingTop: 6 }}>
            <T>
              {r.symbol} at {formatUsd(r.priceUsd)}
            </T>
            <Muted>
              {new Date(r.checkedAt).toLocaleString()} · signer {short(r.signer)} ·{' '}
              {r.verified ? 'signature valid' : 'invalid'}
            </Muted>
            {r.txSig ? (
              <Pressable onPress={() => Linking.openURL(explorerTx(r.txSig!))}>
                <Text style={{ color: theme.accent }}>devnet tx {short(r.txSig, 6)} ↗</Text>
              </Pressable>
            ) : (
              <Muted>Not posted on-chain</Muted>
            )}
          </View>
        ))}
        {account ? (
          <>
            <T style={{ fontWeight: '700', marginTop: 8 }}>Found on Solana devnet</T>
            {onchain.isLoading ? <Muted>Reading devnet…</Muted> : null}
            {onchain.data?.length === 0 ? <Muted>No TailWatch memos from this wallet yet.</Muted> : null}
            {onchain.data?.map((r) => (
              <Pressable key={r.signature} onPress={() => Linking.openURL(explorerTx(r.signature))}>
                <Muted>{r.memo}</Muted>
                <Text style={{ color: theme.accent }}>
                  {short(r.signature, 6)} · {r.blockTime ? new Date(r.blockTime * 1000).toLocaleString() : ''} ↗
                </Text>
              </Pressable>
            ))}
            <Btn title="Refresh from devnet" kind="ghost" onPress={() => onchain.refetch()} />
          </>
        ) : null}
      </Card>

      <ProxySettings />
    </ScrollView>
  )
}

function ProxySettings() {
  const [url, setUrl] = useState('')
  useEffect(() => {
    getProxyUrl().then(setUrl)
  }, [])
  return (
    <Card>
      <T style={{ fontWeight: '700' }}>Data proxy</T>
      <Muted>
        TailWatch calls CoinGecko through a small proxy so no API key ships in the app. If the proxy is down it falls
        back to CoinGecko&apos;s keyless public onchain API.
      </Muted>
      <TextInput
        style={s.input}
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={DEFAULT_PROXY_URL}
        placeholderTextColor={theme.muted}
      />
      <ActionBtn
        title="Save & test proxy"
        kind="ghost"
        run={async () => {
          await setProxyUrl(url && url !== DEFAULT_PROXY_URL ? url : null)
          const h = await proxyHealth()
          return h.ok
            ? { tone: 'ok', text: `Proxy OK · mode ${h.mode} · fee sponsor ${h.sponsor ? short(h.sponsor) : 'off'}` }
            : { tone: 'err', text: `Proxy not reachable (${h.error}). Using the public fallback.` }
        }}
      />
    </Card>
  )
}
