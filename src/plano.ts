// Freemium: responde "tem Pago?". Regras puras (testadas em plano.test.ts); a loja fica em sistema/loja.ts.
// O limite só existe dentro do app Android (TWA, compra pela Google Play). No site tudo continua liberado.
import { estadoEfetivo } from './dominio/agenda.ts'
import type { Protocolo } from './dominio/tipos.ts'

/** IDs dos produtos na Play Console (único lugar). */
export const PRODUTOS = { mensal: 'pep_mensal', anual: 'pep_anual', vitalicio: 'pep_vitalicio' } as const
export type TipoPlano = keyof typeof PRODUTOS

/** Último status da loja guardado no aparelho (sem ele: grátis). `em` = quando a loja confirmou. */
export interface Plano {
  tipo: TipoPlano
  em: string
}

export interface EstadoPlano {
  /** aberto dentro do app Android (TWA) */
  app: boolean
  plano?: Plano
}

export type Recurso = 'protocolos-ilimitados' | 'relatorio-completo' | 'antes-depois'

/** Fora do app (site) tudo é liberado; no app, os recursos pagos pedem um plano ativo. */
export function temAcesso(recurso: Recurso, e: EstadoPlano): boolean {
  void recurso // hoje os três recursos pagos seguem a mesma regra
  return !e.app || !!e.plano
}

/** Protocolos que contam no limite: os não encerrados (pausado conta; encerrado ou terminado não). */
export function ativos(protocolos: Protocolo[], hoje: string): number {
  return protocolos.filter((p) => estadoEfetivo(p, hoje) !== 'encerrado').length
}

/**
 * Só CRIAR (novo ou duplicar) passa pelo limite de 1 ativo. Os protocolos que já existem (de antes do
 * limite, de um backup antigo ou de quando a pessoa tinha o Pago) nunca são travados: ver, registrar,
 * editar, pausar e encerrar seguem livres, mesmo que sejam vários.
 */
export function podeCriarProtocolo(e: EstadoPlano, protocolos: Protocolo[], hoje: string): boolean {
  return temAcesso('protocolos-ilimitados', e) || ativos(protocolos, hoje) === 0
}

/** Marca da sessão do app Android: o TWA abre o site com document.referrer "android-app://<pacote>/". */
export const MARCA_APP = 'pt-app'

/**
 * Está dentro do app Android? O referrer só vem na primeira carga, por isso a marca fica na sessão
 * (sessionStorage: sobrevive a recarregar dentro do app, mas não vale para uma aba do navegador, que
 * divide o mesmo banco com o app e precisa continuar liberada).
 */
export function ehApp(referrer: string, marca: string | null): boolean {
  return marca === '1' || referrer.startsWith('android-app://')
}

/** Plano das compras da loja (o maior vence: vitalício > anual > mensal). */
export function planoDasCompras(compras: { itemId: string }[]): TipoPlano | undefined {
  const ids = new Set(compras.map((c) => c.itemId))
  return (['vitalicio', 'anual', 'mensal'] as const).find((t) => ids.has(PRODUTOS[t]))
}
