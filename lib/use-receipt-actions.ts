import { Connection, PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { proxyHealth } from './cg'
import {
  buildMemoTx,
  MIN_FEE_LAMPORTS,
  receiptMemo,
  receiptMessage,
  signatureToB58,
  Snapshot,
  splitSignature,
  sponsorPrepare,
  sponsorSubmit,
  verifyReceipt,
} from './receipts'
import { addReceipt, Receipt, updateReceipt } from './store'

export const NO_DEVNET_SOL =
  'Posting needs devnet SOL, in this wallet or in the TailWatch fee sponsor, and neither has any right now. Your signed receipt is saved. Get devnet SOL at faucet.solana.com, then post again.'

/** Whether the proxy's devnet fee sponsor can pay a fee: off, empty, funded, or unknown (lookup failed). */
export async function getSponsorState(connection: Connection): Promise<'off' | 'empty' | 'funded' | 'unknown'> {
  const health = await proxyHealth()
  if (!health.ok || !health.sponsor) return 'off'
  try {
    const lamports = await connection.getBalance(new PublicKey(health.sponsor))
    return lamports >= MIN_FEE_LAMPORTS ? 'funded' : 'empty'
  } catch {
    return 'unknown'
  }
}

export function useReceiptActions() {
  const wallet = useMobileWallet()
  const { connection } = wallet

  // Connect and sign are separate taps: starting a second MWA session right after authorize
  // can be cancelled by the wallet while its first screen is still closing.
  async function ensureAccount(): Promise<PublicKey> {
    if (wallet.account) return wallet.account.publicKey
    throw new Error('Connect a wallet first.')
  }

  /** Step 1: sign the receipt text with the wallet (MWA sign_messages). Needs no SOL. */
  async function signReceipt(snap: Snapshot): Promise<Receipt> {
    const owner = await ensureAccount()
    const message = receiptMessage(snap, owner.toBase58())
    const signed = await wallet.signMessages(new TextEncoder().encode(message))
    const sig = splitSignature(signed as Uint8Array)
    const r: Receipt = {
      id: `${snap.mint}-${snap.checkedAt}`,
      mint: snap.mint,
      symbol: snap.symbol,
      priceUsd: snap.priceUsd,
      liquidityUsd: snap.liquidityUsd,
      checkedAt: snap.checkedAt,
      signer: owner.toBase58(),
      message,
      signatureB58: signatureToB58(sig),
      verified: verifyReceipt(message, sig, owner.toBase58()),
      txSig: null,
      txVia: null,
    }
    await addReceipt(r)
    return r
  }

  /**
   * Step 2: post the receipt to devnet as a Memo signed by the wallet.
   * If the wallet holds devnet SOL it signs and sends itself (MWA sign_and_send_transactions).
   * Otherwise the TailWatch proxy can pay the fee: the wallet signs (MWA sign_transactions), the
   * proxy adds the fee-payer signature and submits.
   */
  async function postReceipt(r: Receipt): Promise<{ signature: string; via: 'wallet' | 'sponsor' }> {
    const owner = await ensureAccount()
    const snap: Snapshot = {
      mint: r.mint,
      symbol: r.symbol,
      priceUsd: r.priceUsd,
      liquidityUsd: r.liquidityUsd,
      checkedAt: r.checkedAt,
    }
    const memo = receiptMemo(snap)
    const balance = await connection.getBalance(owner)
    if (balance >= MIN_FEE_LAMPORTS) {
      const { tx, minContextSlot, latestBlockhash } = await buildMemoTx(connection, owner, memo)
      const signature = await wallet.signAndSendTransactions(tx, minContextSlot)
      // The wallet already sent it; a failed confirm (for example a socket closed while the wallet
      // was in front) should not lose the signature.
      await updateReceipt(r.id, { txSig: signature, txVia: 'wallet' })
      for (let i = 0; i < 2; i++) {
        try {
          await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed')
          break
        } catch {
          await new Promise((res) => setTimeout(res, 800))
        }
      }
      return { signature, via: 'wallet' }
    }
    const sponsorState = await getSponsorState(connection)
    if (sponsorState !== 'funded' && sponsorState !== 'unknown') {
      throw new Error(NO_DEVNET_SOL)
    }
    const tx = await sponsorPrepare(owner.toBase58(), memo)
    const signed = await wallet.signTransactions(tx)
    const signature = await sponsorSubmit(signed)
    await updateReceipt(r.id, { txSig: signature, txVia: 'sponsor' })
    return { signature, via: 'sponsor' }
  }

  return { wallet, signReceipt, postReceipt, ensureAccount }
}
