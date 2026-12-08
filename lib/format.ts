export function formatUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(2)}M`
  if (abs >= 1e4) return `$${(n / 1e3).toFixed(1)}k`
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(2)}k`
  if (abs >= 1) return `$${n.toFixed(2)}`
  if (abs === 0) return '$0'
  // Long-tail prices: keep 4 significant digits, e.g. $0.00001234
  return `$${n.toPrecision(4).replace(/(\.\d*?[1-9])0+$/, '$1')}`
}

export function formatPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return n.toLocaleString('en-US')
}

export function ageFrom(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—'
  const ms = now - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 0) return '—'
  const h = ms / 3_600_000
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))} min`
  if (h < 48) return `${Math.round(h)} h`
  const d = h / 24
  if (d < 60) return `${Math.round(d)} days`
  if (d < 730) return `${Math.round(d / 30)} months`
  return `${(d / 365).toFixed(1)} years`
}

export function short(addr: string, n = 4): string {
  return addr.length > n * 2 + 3 ? `${addr.slice(0, n)}…${addr.slice(-n)}` : addr
}
