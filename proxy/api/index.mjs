// Vercel Node function: every path is rewritten here (see vercel.json).
import { handle } from '../lib/handler.mjs'

export default async function handler(req, res) {
  let body = req.body
  if (req.method === 'POST' && (body === undefined || typeof body === 'string' || Buffer.isBuffer(body))) {
    const raw = typeof body === 'string' || Buffer.isBuffer(body) ? String(body) : await readStream(req)
    try {
      body = raw ? JSON.parse(raw) : {}
    } catch {
      body = null
    }
  }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'
  const out = await handle({ method: req.method, url: req.url, body, ip })
  for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v)
  res.status(out.status).send(out.body)
}

function readStream(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (c) => (data += c))
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}
