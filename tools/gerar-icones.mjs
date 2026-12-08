// Gera os ícones do app (public/) a partir de um desenho só: frasco branco (logo "3C · Sólido") sobre azul do acento.
// Usa o Google Chrome já instalado, pelo playwright-core que o projeto já tem (o mesmo do e2e);
// não baixa navegador nem instala nada.
//   node tools/gerar-icones.mjs
// Saída (mesmos arquivos e tamanhos de antes):
//   favicon.svg                 aba do navegador (cantos arredondados)
//   pwa-192.png, pwa-512.png    ícone "any" do manifesto (cantos arredondados, fundo transparente fora)
//   pwa-maskable-512.png        ícone "maskable" (quadrado cheio; o frasco cabe no círculo seguro de 80%)
//   apple-touch-icon.png 180    iPhone (quadrado cheio, sem transparência; o iOS arredonda sozinho)
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const AZUL = '#0B5FCC' // acento do tema (src/dominio/paleta.ts); branco sobre ele: 5,9:1
const BRANCO = '#FFFFFF'
// Frasco em 48×48 (tampa, gargalo e corpo com a janela vazada por fill-rule evenodd); centro x=24, y=23,75.
const FRASCO =
  `<rect x="15" y="3" width="18" height="6" rx="2"/><rect x="17" y="9" width="14" height="3.5" rx="1"/>` +
  `<path fill-rule="evenodd" d="M19.5 13.5 H28.5 V15.5 C28.5 18 36 18.5 36 22.5 V39 Q36 44.5 30.5 44.5 H17.5 Q12 44.5 12 39 V22.5 C12 18.5 19.5 18 19.5 15.5 Z M16 22 H32 V28.5 Q24 31 16 28.5 Z"/>`
const LADO = 0.62 * 64 / 41.5 // frasco (41,5 de altura) ocupa 62% do lado do quadrado

/** Desenho em 64×64. `canto`: raio do fundo (0 = quadrado cheio). `escala`: tamanho do frasco. */
const desenho = ({ canto, escala }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"${canto ? ` rx="${canto}"` : ''} fill="${AZUL}"/>` +
  `<g fill="${BRANCO}" transform="translate(32 32) scale(${(LADO * escala).toFixed(4)}) translate(-24 -23.75)">${FRASCO}</g></svg>`

const ARREDONDADO = desenho({ canto: 14, escala: 1 })
const SAIDAS = [
  { arquivo: 'pwa-192.png', tam: 192, svg: ARREDONDADO, transparente: true },
  { arquivo: 'pwa-512.png', tam: 512, svg: ARREDONDADO, transparente: true },
  { arquivo: 'pwa-maskable-512.png', tam: 512, svg: desenho({ canto: 0, escala: 0.8 }), transparente: false },
  { arquivo: 'apple-touch-icon.png', tam: 180, svg: desenho({ canto: 0, escala: 0.9 }), transparente: false },
]

const pasta = fileURLToPath(new URL('../public/', import.meta.url))
await writeFile(pasta + 'favicon.svg', ARREDONDADO + '\n')
const navegador = await chromium.launch({ channel: process.env.E2E_CANAL ?? 'chrome', headless: true })
try {
  for (const s of SAIDAS) {
    const page = await navegador.newPage({ viewport: { width: s.tam, height: s.tam }, deviceScaleFactor: 1 })
    const svg = s.svg.replace('<svg ', `<svg width="${s.tam}" height="${s.tam}" `)
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`)
    await page.screenshot({ path: pasta + s.arquivo, omitBackground: s.transparente, clip: { x: 0, y: 0, width: s.tam, height: s.tam } })
    await page.close()
    console.log(`ok ${s.arquivo} ${s.tam}x${s.tam}`)
  }
} finally {
  await navegador.close()
}
console.log('ok favicon.svg')
