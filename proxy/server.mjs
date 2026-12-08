// Plain Node server for running the proxy anywhere (local tests, a VM, Docker).
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { handle } from './lib/handler.mjs'
import { originalUrl } from './api/index.mjs'

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
}

const port = Number(process.env.PORT || 8787)
createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  let body = null
  try {
    body = raw ? JSON.parse(raw) : {}
  } catch {
    body = null
  }
  const out = await handle({ method: req.method, url: originalUrl(req.url), body, ip: req.socket.remoteAddress || 'local' })
  res.writeHead(out.status, out.headers)
  res.end(out.body)
}).listen(port, '0.0.0.0', () => console.log(`tailwatch-proxy on :${port}`))
