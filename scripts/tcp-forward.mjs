// Forward localhost:<port> to <host>:<port> inside the emulator container, so the Android
// emulator can reach a local proxy / validator at http://10.0.2.2:<port>. Test use only.
// Usage: node tcp-forward.mjs 8787=tw-proxy:8787 8899=tw-validator:8899
import net from 'node:net'
for (const spec of process.argv.slice(2)) {
  const [local, target] = spec.split('=')
  const [host, port] = target.split(':')
  net
    .createServer((c) => {
      const u = net.connect(Number(port), host)
      c.pipe(u).pipe(c)
      u.on('error', () => c.destroy())
      c.on('error', () => u.destroy())
    })
    .listen(Number(local), '127.0.0.1', () => console.log(`forward 127.0.0.1:${local} -> ${target}`))
}
