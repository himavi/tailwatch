// Run: npx tsx --test tests/logic.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractAddresses } from '../lib/parse-address'
import { ageFrom, formatUsd } from '../lib/format'
import { buildFacts } from '../lib/facts'

const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const POOL = 'VY1ZQXjqBwvuWgVfTfhqanJe96GGoQrX7xZZDrWPGiT'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

test('extracts a bare mint', () => assert.deepEqual(extractAddresses(` ${SKR}\n`), [SKR]))
test('Solana Pay link: spl-token first, then recipient', () =>
  assert.deepEqual(extractAddresses(`solana:${POOL}?amount=1&spl-token=${USDC}`), [USDC, POOL]))
test('GeckoTerminal pool link', () =>
  assert.deepEqual(extractAddresses(`https://www.geckoterminal.com/solana/pools/${POOL}?utm=x`), [POOL]))
test('rejects junk', () => assert.deepEqual(extractAddresses('hello world 0xdeadbeef'), []))

test('formats long-tail prices', () => {
  assert.equal(formatUsd(0.0000123456), '$0.00001235')
  assert.equal(formatUsd(469570.7), '$469.6k')
  assert.equal(formatUsd(null), '—')
  assert.equal(formatUsd(5263.59), '$5.26k')
})
test('ageFrom', () => assert.equal(ageFrom('2026-12-01T00:00:00Z', Date.parse('2026-12-08T00:00:00Z')), '7 days'))

test('facts flag mint authority, thin liquidity and holder concentration, with no advice words', () => {
  const now = Date.parse('2026-12-08T00:00:00Z')
  const facts = buildFacts(
    {
      address: SKR,
      name: 'X',
      symbol: 'X',
      imageUrl: null,
      priceUsd: 1,
      fdvUsd: null,
      marketCapUsd: null,
      liquidityUsd: 20_000,
      volume24hUsd: null,
      coingeckoCoinId: null,
      pools: [
        {
          address: POOL,
          name: 'X / SOL',
          dex: 'raydium',
          createdAt: '2026-12-06T00:00:00Z',
          liquidityUsd: 20_000,
          volume24hUsd: 1,
          change24hPct: 1,
          buys24h: 10,
          sells24h: 30,
          baseToken: SKR,
        },
      ],
    },
    {
      gtScore: 40,
      mintAuthority: 'yes',
      freezeAuthority: 'no',
      isHoneypot: 'unknown',
      holdersCount: 900,
      top10Pct: 71.2,
      websites: [],
      twitter: null,
      description: null,
      gtVerified: false,
    },
    now,
  )
  const byId = Object.fromEntries(facts.map((f) => [f.id, f]))
  assert.equal(byId.liquidity.tone, 'caution')
  assert.equal(byId.age.tone, 'caution')
  assert.equal(byId.mint.tone, 'caution')
  assert.equal(byId.freeze.tone, 'good')
  assert.equal(byId.holders.label, 'Top 10 holders: 71.2%')
  const text = facts
    .map((f) => `${f.label} ${f.detail}`)
    .join(' ')
    .toLowerCase()
  for (const w of ['buy now', 'sell now', 'should', 'recommend', 'safe to']) assert.ok(!text.includes(w), w)
})

test('wallet and network errors read as plain sentences', async () => {
  const { formatError } = await import('../utils/format-error')
  assert.equal(formatError(new Error('-3/sign request declined')), 'Declined in the wallet. Nothing was signed.')
  assert.match(formatError(new Error('fetch failed: java.net.UnknownHostException: Unable to resolve host "x"')), /^No connection/)
  assert.equal(formatError(new Error('Not found on CoinGecko')), 'Not found on CoinGecko')
})
