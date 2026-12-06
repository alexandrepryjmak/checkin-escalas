// Gera os ícones neutros do app (fundo cinza-azulado e um sinal de visto branco). Sem dependências.
// Uso: node scripts/gerar-icones.mjs   (grava em public/icons)
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const FUNDO = [0x33, 0x41, 0x55]
const TRACO = [0xff, 0xff, 0xff]

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function bloco(tipo, dados) {
  const t = Buffer.from(tipo)
  const len = Buffer.alloc(4); len.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])))
  return Buffer.concat([len, t, dados, crc])
}

function png(tam, pixel) {
  const linhas = Buffer.alloc(tam * (tam * 4 + 1))
  for (let y = 0; y < tam; y++) {
    linhas[y * (tam * 4 + 1)] = 0
    for (let x = 0; x < tam; x++) {
      const [r, g, b, a] = pixel(x, y)
      const o = y * (tam * 4 + 1) + 1 + x * 4
      linhas[o] = r; linhas[o + 1] = g; linhas[o + 2] = b; linhas[o + 3] = a
    }
  }
  const cab = Buffer.alloc(13)
  cab.writeUInt32BE(tam, 0); cab.writeUInt32BE(tam, 4); cab[8] = 8; cab[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cab), bloco('IDAT', deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))])
}

function distSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** escala: parte do lado ocupada pelo visto (o maskable usa menos, para caber na zona segura). */
function icone(tam, { arredondado, escala }) {
  const raioCanto = arredondado ? tam * 0.22 : 0
  const espessura = tam * 0.075 * escala
  const p1 = [0.5 - 0.27 * escala, 0.5 + 0.02 * escala].map((v) => v * tam)
  const p2 = [0.5 - 0.07 * escala, 0.5 + 0.22 * escala].map((v) => v * tam)
  const p3 = [0.5 + 0.28 * escala, 0.5 - 0.2 * escala].map((v) => v * tam)
  const amostras = 3
  return png(tam, (x, y) => {
    let dentro = 0, traco = 0
    for (let sy = 0; sy < amostras; sy++) {
      for (let sx = 0; sx < amostras; sx++) {
        const px = x + (sx + 0.5) / amostras, py = y + (sy + 0.5) / amostras
        const cx = Math.min(Math.max(px, raioCanto), tam - raioCanto), cy = Math.min(Math.max(py, raioCanto), tam - raioCanto)
        if (Math.hypot(px - cx, py - cy) <= raioCanto + (raioCanto === 0 ? 1e9 : 0)) dentro++
        const d = Math.min(distSegmento(px, py, ...p1, ...p2), distSegmento(px, py, ...p2, ...p3))
        if (d <= espessura / 2) traco++
      }
    }
    const total = amostras * amostras
    const a = dentro / total
    const k = dentro === 0 ? 0 : traco / dentro
    return [Math.round(FUNDO[0] * (1 - k) + TRACO[0] * k), Math.round(FUNDO[1] * (1 - k) + TRACO[1] * k), Math.round(FUNDO[2] * (1 - k) + TRACO[2] * k), Math.round(255 * a)]
  })
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icone-192.png', icone(192, { arredondado: true, escala: 1 }))
writeFileSync('public/icons/icone-512.png', icone(512, { arredondado: true, escala: 1 }))
writeFileSync('public/icons/icone-maskable-512.png', icone(512, { arredondado: false, escala: 0.7 }))
// o iPhone arredonda sozinho e não aceita transparência: fundo cheio
writeFileSync('public/icons/apple-touch-icon.png', icone(180, { arredondado: false, escala: 0.85 }))
console.log('Ícones gravados em public/icons')
