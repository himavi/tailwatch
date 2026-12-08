function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  if (typeof error === 'string' && error.trim().length > 0) return error
  return ''
}

/** Turn wallet, network and RPC errors into one plain sentence for the screen. */
export function formatError(error: unknown) {
  const msg = rawMessage(error)
  // Mobile Wallet Adapter: the user tapped Decline, or closed the wallet sheet.
  if (/declined|-3\/|user rejected|ERROR_AUTHORIZATION_FAILED|authorization request failed/i.test(msg))
    return 'Declined in the wallet. Nothing was signed.'
  if (/no installed wallet|ERROR_WALLET_NOT_FOUND|found no wallet/i.test(msg))
    return 'No Mobile Wallet Adapter wallet found on this phone. Install one (Seed Vault, Phantom, Solflare) and try again.'
  if (/CancellationException|session.*(closed|cancel)|ERROR_SESSION_CLOSED/i.test(msg))
    return 'The wallet closed before answering. Try again.'
  if (
    /UnknownHostException|Unable to resolve host|Network request failed|fetch failed|timed? ?out|AbortError|aborted/i.test(
      msg,
    )
  )
    return 'No connection. Check the network and try again.'
  if (/429|rate limit/i.test(msg) && !/Rate limited by the public API/.test(msg))
    return 'Too many requests right now. Try again in a minute.'
  return msg || 'Unknown error occurred'
}
