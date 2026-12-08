// "O que você quer acompanhar?" de cada protocolo (peso e medidas, fotos).
import { SUGESTOES, normalizar } from './sugestoes.ts'
import type { Acompanhar, Protocolo, Substancia } from './tipos.ts'

/**
 * Padrão dos botões de um protocolo NOVO, pelas tags internas do catálogo: peso e medidas se alguma
 * substância é de "Perda de peso" ou tem a tag gh; fotos se tem pele ou cabelo. Nome fora do catálogo
 * (digitado pela pessoa): os dois ligados.
 */
export function acompanharPadrao(subs: Pick<Substancia, 'nome' | 'listaId'>[]): Acompanhar {
  const a: Acompanhar = { peso: false, fotos: false }
  for (const s of subs) {
    const item = SUGESTOES.find((x) => (s.listaId ? x.id === s.listaId : normalizar(x.nome) === normalizar(s.nome)))
    if (!item) return { peso: true, fotos: true }
    if (item.grupo === 'Perda de peso' || item.tags?.includes('gh')) a.peso = true
    if (item.tags?.some((t) => t === 'pele' || t === 'cabelo')) a.fotos = true
  }
  return a
}

/** Protocolo sem escolha salva (criado antes da regra por tags) segue ligado: o relatório já trazia o peso e as fotos. */
export function acompanharDe(p: Protocolo): Acompanhar {
  return p.acompanhar ?? { peso: true, fotos: true }
}
