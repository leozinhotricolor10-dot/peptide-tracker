// Compra pela Google Play dentro do app Android (TWA): Digital Goods API + Payment Request, como em
// https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing
// No site (sem a API) nada aqui roda: o app segue liberado.
import { repo } from '../dados/index.ts'
import { locale } from '../i18n.ts'
import { MARCA_APP, PRODUTOS, ehApp, planoDasCompras, type EstadoPlano, type Plano, type TipoPlano } from '../plano.ts'

const PLAY = 'https://play.google.com/billing'
const PACOTE = 'io.github.leozinhotricolor10dot.peptracker'

interface ItemLoja {
  itemId: string
  price: { currency: string; value: string }
}
interface CompraLoja {
  itemId: string
  purchaseToken: string
}
interface ServicoLoja {
  getDetails(ids: string[]): Promise<ItemLoja[]>
  listPurchases(): Promise<CompraLoja[]>
}

/** Lê o referrer da 1ª carga e guarda a marca na sessão. Chamar uma vez, ao abrir. */
export function marcarApp(): void {
  try {
    if (ehApp(document.referrer, sessionStorage.getItem(MARCA_APP))) sessionStorage.setItem(MARCA_APP, '1')
  } catch {
    /* sem sessionStorage: fica como site (liberado) */
  }
}

export function noApp(): boolean {
  try {
    return sessionStorage.getItem(MARCA_APP) === '1'
  } catch {
    return false
  }
}

export function estadoPlano(plano: Plano | undefined): EstadoPlano {
  return { app: noApp(), plano }
}

async function servico(): Promise<ServicoLoja | null> {
  const w = window as Window & { getDigitalGoodsService?: (metodo: string) => Promise<ServicoLoja> }
  if (!w.getDigitalGoodsService) return null
  try {
    return await w.getDigitalGoodsService(PLAY)
  } catch {
    return null
  }
}

/**
 * Valida e confirma (acknowledge) a compra no servidor (pasta servidor/ na raiz do projeto, fora do repo
 * público). A URL vem do build: VITE_CONFIRMAR_COMPRA (vazia = não chama).
 * Devolve a resposta do servidor (a compra vale?) ou undefined se não há servidor ou ele falhou: aí vale
 * o que a loja disse, e a próxima abertura tenta de novo (a Play dá 3 dias para confirmar).
 */
export async function confirmarNoServidor(c: CompraLoja): Promise<boolean | undefined> {
  const url = import.meta.env.VITE_CONFIRMAR_COMPRA
  if (!url) return undefined
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ packageName: PACOTE, productId: c.itemId, purchaseToken: c.purchaseToken, tipo: c.itemId === PRODUTOS.vitalicio ? 'unica' : 'assinatura' }),
    })
    const d = (await r.json()) as { ok?: boolean; ativo?: boolean }
    return d.ok ? d.ativo === true : undefined
  } catch {
    return undefined
  }
}

export type Precos = Record<TipoPlano, { valor: number; moeda: string }>

export function fmtPreco(valor: number, moeda: string): string {
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: moeda }).format(valor)
}

/** Preços reais da loja; null se a loja não respondeu (sem internet ou fora do app da Play). */
export async function lerPrecos(): Promise<Precos | null> {
  const s = await servico()
  if (!s) return null
  try {
    const itens = await s.getDetails(Object.values(PRODUTOS))
    const precos = {} as Precos
    for (const tipo of Object.keys(PRODUTOS) as TipoPlano[]) {
      const it = itens.find((i) => i.itemId === PRODUTOS[tipo])
      if (!it) return null
      precos[tipo] = { valor: Number(it.price.value), moeda: it.price.currency }
    }
    return precos
  } catch {
    return null
  }
}

/**
 * Pergunta à loja o que a pessoa comprou e guarda no aparelho (serve também para "Restaurar compra").
 * Devolve o plano, null se não há compra ativa, ou undefined se a loja não respondeu (aí o último
 * status guardado continua valendo: quem é Pago segue Pago sem internet).
 */
export async function atualizarPlano(): Promise<TipoPlano | null | undefined> {
  const s = await servico()
  if (!s) return undefined
  try {
    const compras = await s.listPurchases()
    // o servidor confirma cada compra; só sai da conta a que ele disse que não vale
    const vale = await Promise.all(compras.map(confirmarNoServidor))
    const tipo = planoDasCompras(compras.filter((_, i) => vale[i] !== false))
    if (tipo) await repo.setConfig('plano', { tipo, em: new Date().toISOString() })
    else await repo.delConfig('plano')
    return tipo ?? null
  } catch {
    return undefined
  }
}

/** Ao abrir dentro do app: grava quando o limite entrou (1ª vez) e atualiza o plano com a loja. */
export async function iniciarLoja(): Promise<void> {
  if (!noApp()) return
  if (!(await repo.getConfig('limiteDesde'))) await repo.setConfig('limiteDesde', new Date().toISOString())
  await atualizarPlano()
}

export type ResultadoCompra = 'ok' | 'cancelado' | 'falha' | 'sem-loja'

export async function comprar(tipo: TipoPlano): Promise<ResultadoCompra> {
  if (!navigator.onLine || !(await servico())) return 'sem-loja'
  try {
    const pedido = new PaymentRequest(
      [{ supportedMethods: PLAY, data: { sku: PRODUTOS[tipo] } }],
      // exigido pela Payment Request, ignorado pela Play (o preço vem da Play Console)
      { total: { label: 'Total', amount: { currency: 'BRL', value: '0' } } },
    )
    const resposta = await pedido.show()
    const { purchaseToken } = resposta.details as { purchaseToken?: string }
    if (!purchaseToken) {
      await resposta.complete('fail')
      return 'falha'
    }
    if ((await confirmarNoServidor({ itemId: PRODUTOS[tipo], purchaseToken })) === false) {
      await resposta.complete('fail')
      return 'falha'
    }
    // shortcut: o servidor só é consultado quando o app abre ou compra; reembolso, estorno ou cancelamento
    // só tiram o Pago na próxima abertura, e sem o servidor (URL vazia ou fora do ar) vale o que a loja do
    // aparelho disse. Ligar as notificações em tempo real da Play (RTDN) se o reembolso virar abuso.
    await repo.setConfig('plano', { tipo, em: new Date().toISOString() })
    await resposta.complete('success')
    return 'ok'
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'cancelado' : 'falha'
  }
}

export const GERENCIAR_ASSINATURA = 'https://play.google.com/store/account/subscriptions'
