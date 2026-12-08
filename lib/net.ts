// fetch with one retry on a network error and no connection reuse.
// After a Mobile Wallet Adapter hand-off the app has been in the background, and Android may have
// closed its pooled sockets; reusing one fails with "Software caused connection abort".
export async function fetchRetry(url: string, init: RequestInit = {}, tries = 2): Promise<Response> {
  const headers = { ...(init.headers as Record<string, string> | undefined), Connection: 'close' }
  let lastErr: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fetch(url, { ...init, headers })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e
      lastErr = e
      await new Promise((r) => setTimeout(r, 400))
    }
  }
  throw lastErr
}
