import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
const mark = fs.readFileSync('mark.svg', 'utf8')
const inner = mark.replace(/<svg[^>]*>/, '').replace('</svg>', '')
const wrap = (size, bg, scale, color) => {
  const s = (512 * scale)
  const off = (512 - s) / 2
  let body = inner
  if (color) body = body.replaceAll('#8DC63F', color).replaceAll('#E6EDF3', color)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${bg ? `<rect width="512" height="512" fill="${bg}"/>` : ''}<g transform="translate(${off} ${off}) scale(${scale})">${body}</g></svg>`
}
const out = (name, svg) => fs.writeFileSync(`../images/${name}`, new Resvg(svg).render().asPng())
out('icon.png', wrap(1024, '#0E1116', 0.78))
out('android-icon-foreground.png', wrap(512, null, 0.55))
out('android-icon-background.png', wrap(512, '#0E1116', 0.0001).replace('', ''))
out('android-icon-monochrome.png', wrap(432, null, 0.55, '#FFFFFF'))
out('splash-icon.png', wrap(1024, null, 0.6))
out('favicon.png', wrap(48, '#0E1116', 0.8))
console.log('ok')
