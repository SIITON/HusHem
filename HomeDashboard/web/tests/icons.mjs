import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
const svg = fs
  .readFileSync('public/mark.svg', 'utf8')
  .replace('><path', '><rect width="48" height="48" fill="#f7f6f1"/><path')
for (const width of [180, 512])
  fs.writeFileSync(
    width === 180 ? 'public/apple-touch-icon.png' : 'public/icon.png',
    new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng(),
  )
