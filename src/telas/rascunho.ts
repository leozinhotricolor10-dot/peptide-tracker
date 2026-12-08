// Rascunho do protocolo em criação/edição, guardado na sessão (sobrevive a recarregar a página).
import { useSyncExternalStore } from 'react'
import type { Frasco, Frequencia, ItemProtocolo, Protocolo, UnidadeDose } from '../dominio/tipos.ts'
import { difDias, hojeStr, somaDias } from '../dominio/datas.ts'
import { fmtDose, fmtNum, lerNumero } from '../dominio/calculos.ts'
import { descreverFrequencia } from '../dominio/agenda.ts'
import { novoId } from '../dados/repo.ts'
import { t } from '../i18n.ts'

export interface ItemRascunho {
  id: string
  substanciaId?: string
  doseTxt: string
  doseUnidade?: UnidadeDose
  /** Unidade posta pelo app (padrão mg ou a já conhecida da substância); vira false quando a pessoa toca numa unidade. */
  unidadeAuto?: boolean
  freqTipo: 'diaria' | 'cadaN' | 'semana'
  cadaN: string
  dias: number[]
  horarios: string[]
  frascoId?: string
  /** Calculadora do passo da dose (opcional): mg no frasco e mL de diluente, como digitados. */
  calcMgTxt?: string
  calcMlTxt?: string
}

export interface Rascunho {
  modo: 'novo' | 'editar' | 'duplicar'
  protocoloId: string
  base?: Protocolo
  nome: string
  inicio: string
  duracaoTipo: 'semanas' | 'dias' | 'sem-fim'
  duracaoValor: string
  ciclo: boolean
  diasOn: string
  diasOff: string
  itens: ItemRascunho[]
  atual: number
  antes?: string
  /** Cadastro já salvo ou descartado: os passos não abrem mais e levam para cá. */
  fechado?: { destino: string }
  /** Para onde ir ao sair sem salvar quando não há tela anterior útil (fim do primeiro acesso). */
  saida?: string
  /** Cor escolhida (id da paleta). Vazio = automática ao salvar. */
  cor?: string
}

const CHAVE = 'pt-rascunho'
let estado: Rascunho | null = (() => {
  try {
    const t = sessionStorage.getItem(CHAVE)
    return t ? (JSON.parse(t) as Rascunho) : null
  } catch {
    return null
  }
})()
const ouvintes = new Set<() => void>()

function gravar(r: Rascunho | null) {
  estado = r
  try {
    if (r) sessionStorage.setItem(CHAVE, JSON.stringify(r))
    else sessionStorage.removeItem(CHAVE)
  } catch {
    /* sem sessionStorage: segue só em memória */
  }
  ouvintes.forEach((f) => f())
}

export function itemVazio(): ItemRascunho {
  // Unidade já marcada (mg) e um horário (08:00): o caminho padrão não para em "Escolha a unidade".
  return { id: novoId(), doseTxt: '', doseUnidade: 'mg', unidadeAuto: true, freqTipo: 'diaria', cadaN: '2', dias: [], horarios: ['08:00'] }
}

export function novoRascunho(): Rascunho {
  return {
    modo: 'novo',
    protocoloId: novoId(),
    nome: '',
    inicio: hojeStr(),
    // Padrão: começa hoje e sem data de fim (fim, ciclo, nome e cor ficam em "Mais opções").
    duracaoTipo: 'sem-fim',
    duracaoValor: '8',
    ciclo: false,
    diasOn: '5',
    diasOff: '2',
    itens: [itemVazio()],
    atual: 0,
  }
}

function paraItemRascunho(i: ItemProtocolo, manterId: boolean): ItemRascunho {
  return {
    id: manterId ? i.id : novoId(),
    substanciaId: i.substanciaId,
    doseTxt: fmtNum(i.doseValor).replace(/\./g, ''),
    doseUnidade: i.doseUnidade,
    unidadeAuto: false,
    freqTipo: i.frequencia.tipo,
    cadaN: i.frequencia.tipo === 'cadaN' ? String(i.frequencia.n) : '2',
    dias: i.frequencia.tipo === 'semana' ? i.frequencia.dias : [],
    horarios: [...i.horarios],
    frascoId: i.frascoId,
  }
}

export function rascunhoDe(p: Protocolo, itens: ItemProtocolo[], modo: 'editar' | 'duplicar', antes: string): Rascunho {
  const dur = p.fim ? difDias(p.inicio, p.fim) + 1 : 0
  return {
    modo,
    protocoloId: modo === 'editar' ? p.id : novoId(),
    base: modo === 'editar' ? p : undefined,
    nome: p.nome ?? '',
    inicio: modo === 'duplicar' ? hojeStr() : p.inicio,
    duracaoTipo: !p.fim ? 'sem-fim' : dur % 7 === 0 ? 'semanas' : 'dias',
    duracaoValor: !p.fim ? '8' : String(dur % 7 === 0 ? dur / 7 : dur),
    ciclo: !!p.ciclo,
    diasOn: String(p.ciclo?.diasOn ?? 5),
    diasOff: String(p.ciclo?.diasOff ?? 2),
    itens: itens.map((i) => paraItemRascunho(i, modo === 'editar')),
    atual: 0,
    antes,
    cor: p.cor,
  }
}

export function useRascunho(): Rascunho | null {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => estado,
    () => estado,
  )
}

export const rascunho = {
  get: () => estado,
  iniciar: (r: Rascunho) => gravar(r),
  limpar: () => gravar(null),
  /**
   * Fecha o cadastro (salvo ou descartado) sem apagar o rascunho no meio da troca de tela:
   * qualquer passo que ainda apareça (voltar, F5, link antigo) leva para `destino`.
   * Um rascunho novo (`iniciar`) substitui este.
   */
  fechar: (destino: string) => {
    if (estado) gravar({ ...estado, fechado: { destino } })
  },
  mudar: (f: (r: Rascunho) => Partial<Rascunho>) => {
    if (estado) gravar({ ...estado, ...f(estado) })
  },
  mudarItem: (f: (i: ItemRascunho) => Partial<ItemRascunho>) => {
    if (!estado) return
    const itens = estado.itens.map((i, k) => (k === estado!.atual ? { ...i, ...f(i) } : i))
    gravar({ ...estado, itens })
  },
}

/** O que um passo do assistente deve fazer com o rascunho que existe agora. */
export type SituacaoPasso = { tipo: 'ok'; r: Rascunho } | { tipo: 'sem-rascunho'; para: string } | { tipo: 'fechado'; para: string }

export const LISTA_PROTOCOLOS = '/protocolos'

export function situacaoPasso(r: Rascunho | null): SituacaoPasso {
  if (!r) return { tipo: 'sem-rascunho', para: LISTA_PROTOCOLOS }
  if (r.fechado) return { tipo: 'fechado', para: r.fechado.destino || LISTA_PROTOCOLOS }
  return { tipo: 'ok', r }
}

/**
 * Frasco que a calculadora do passo da dose põe no Estoque ao salvar (regra: todo frasco informado
 * vai para o Estoque). Precisa dos mg do frasco; com a água informada entra como reconstituído hoje,
 * sem a água entra lacrado. Nada é criado quando a linha já tem um frasco usável ligado (editar um
 * protocolo não duplica o frasco) ou quando os números não valem.
 */
export function frascoDoCalculo(i: ItemRascunho, hoje: string, jaTemFrascoLigado = false): Omit<Frasco, 'id' | 'criadoEm'> | null {
  if (jaTemFrascoLigado || !i.substanciaId) return null
  const mg = lerNumero(i.calcMgTxt ?? '')
  if (mg === null || !(mg > 0)) return null
  const mlTxt = (i.calcMlTxt ?? '').trim()
  if (!mlTxt) return { substanciaId: i.substanciaId, mgTotal: mg, status: 'fechado', compradoEm: hoje }
  const ml = lerNumero(mlTxt)
  if (ml === null || !(ml > 0)) return null
  return { substanciaId: i.substanciaId, mgTotal: mg, diluenteMl: ml, status: 'reconstituido', reconstituidoEm: hoje, compradoEm: hoje }
}

/** Digitou algo na calculadora, mas não dá para montar o frasco (ex.: "1.000", zero, água sem os mg). */
export function calculoInvalido(i: ItemRascunho): boolean {
  const mg = (i.calcMgTxt ?? '').trim()
  const ml = (i.calcMlTxt ?? '').trim()
  if (!mg && !ml) return false
  const vmg = lerNumero(mg)
  if (vmg === null || !(vmg > 0)) return true
  if (!ml) return false
  const vml = lerNumero(ml)
  return vml === null || !(vml > 0)
}

export function frequenciaDe(i: ItemRascunho): Frequencia {
  if (i.freqTipo === 'cadaN') return { tipo: 'cadaN', n: Math.max(1, Math.floor(lerNumero(i.cadaN) ?? 1)) }
  if (i.freqTipo === 'semana') return { tipo: 'semana', dias: [...i.dias].sort() }
  return { tipo: 'diaria' }
}

export function fimDe(r: Rascunho): string | undefined {
  if (r.duracaoTipo === 'sem-fim') return undefined
  const n = Math.max(1, Math.floor(lerNumero(r.duracaoValor) ?? 1))
  return somaDias(r.inicio, (r.duracaoTipo === 'semanas' ? n * 7 : n) - 1)
}

export interface Validacao {
  ok: boolean
  erros: string[]
}

export function validarRascunho(r: Rascunho): Validacao {
  const erros: string[] = []
  if (!r.inicio) erros.push(t('Informe quando começa.'))
  if (r.duracaoTipo !== 'sem-fim' && !((lerNumero(r.duracaoValor) ?? 0) >= 1)) erros.push(t('A duração precisa ser 1 ou mais.'))
  if (r.ciclo && (!((lerNumero(r.diasOn) ?? 0) >= 1) || !((lerNumero(r.diasOff) ?? -1) >= 0))) erros.push(t('Confira os dias do ciclo.'))
  r.itens.forEach((i, k) => {
    const p = r.itens.length > 1 ? t('Linha {n}: ', { n: k + 1 }) : ''
    if (!i.substanciaId) erros.push(p + t('escolha a substância.'))
    if (!((lerNumero(i.doseTxt) ?? 0) > 0) || !i.doseUnidade) erros.push(p + t('informe a dose e a unidade.'))
    const horas = i.horarios.filter(horaValida)
    if (!horas.length) erros.push(p + t('adicione pelo menos um horário.'))
    else if (horas.length < i.horarios.length) erros.push(p + t('preencha ou remova o horário vazio.'))
    if (i.freqTipo === 'semana' && !i.dias.length) erros.push(p + t('escolha os dias da semana.'))
    if (calculoInvalido(i)) erros.push(p + t('confira os números do frasco na calculadora (mg do frasco e mL de água) ou apague-os.'))
  })
  if ([...r.nome].length > 40) erros.push(t('O nome pode ter até 40 caracteres.'))
  return { ok: erros.length === 0, erros }
}

export function montarProtocolo(r: Rascunho): { protocolo: Protocolo; itens: ItemProtocolo[] } {
  const b = r.base
  const protocolo: Protocolo = {
    id: r.protocoloId,
    nome: r.nome.trim() || undefined,
    inicio: r.inicio,
    fim: fimDe(r),
    ciclo: r.ciclo ? { diasOn: Math.floor(lerNumero(r.diasOn) ?? 1), diasOff: Math.floor(lerNumero(r.diasOff) ?? 0) } : undefined,
    estado: b?.estado ?? 'ativo',
    pausadoDesde: b?.pausadoDesde,
    pausadoAte: b?.pausadoAte,
    pausas: b?.pausas,
    encerradoEm: b?.encerradoEm,
    lembretes: b?.lembretes ?? true,
    notas: b?.notas,
    criadoEm: b?.criadoEm ?? new Date().toISOString(),
    cor: r.cor ?? b?.cor,
    acompanhar: b?.acompanhar,
    escalas: b?.escalas,
  }
  const itens: ItemProtocolo[] = r.itens.map((i, ordem) => ({
    id: i.id,
    protocoloId: r.protocoloId,
    substanciaId: i.substanciaId!,
    doseValor: lerNumero(i.doseTxt) ?? 0,
    doseUnidade: i.doseUnidade ?? 'mg',
    frequencia: frequenciaDe(i),
    horarios: [...new Set(i.horarios.filter(horaValida))].sort(),
    frascoId: i.frascoId,
    ordem,
  }))
  return { protocolo, itens }
}

const horaValida = (h: string) => /^\d{2}:\d{2}$/.test(h)

/**
 * Unidade que já vem marcada ao escolher a substância: a última usada com ela num protocolo; sem
 * histórico, "unidades" para blend (a conta de blend é só de volume) e "mg" para o resto.
 * Só escolhe a unidade, nunca o número da dose.
 */
export function unidadeInicial(sub: { id: string; tipo: 'simples' | 'blend' }, itens: { substanciaId: string; doseUnidade: UnidadeDose }[]): UnidadeDose {
  const usadas = itens.filter((i) => i.substanciaId === sub.id)
  if (usadas.length) return usadas[usadas.length - 1].doseUnidade
  return sub.tipo === 'blend' ? 'unidades' : 'mg'
}

/**
 * Algum campo de "Mais opções" fora do padrão: nome, data de fim, ciclo ou mais de uma substância
 * (editar abre a seção já aberta). A data de início só conta num cadastro novo: todo protocolo
 * salvo tem uma, e abrir sempre esconderia o caso simples. A cor não conta (sempre tem uma).
 */
export function temOpcoesAvancadas(r: Rascunho): boolean {
  return !!r.nome.trim() || r.duracaoTipo !== 'sem-fim' || r.ciclo || r.itens.length > 1 || (r.modo === 'novo' && r.inicio !== hojeStr())
}

/** Texto do botão de salvar: o resumo do que vai ser salvo ("2 mg, 1x por semana, sex às 08:00"). */
export function resumoDoSalvar(r: Rascunho): string {
  if (r.itens.length > 1) return t('{n} substâncias', { n: r.itens.length })
  const i = r.itens[0]
  const v = lerNumero(i.doseTxt)
  const dose = v !== null && v > 0 && i.doseUnidade ? fmtDose(v, i.doseUnidade) : ''
  const f = frequenciaDe(i)
  const vezes = f.tipo === 'semana' && f.dias.length ? t('{n}x por semana, ', { n: f.dias.length * Math.max(1, i.horarios.filter(horaValida).length) }) : ''
  return [dose, `${vezes}${descreverFrequencia(f, i.horarios.filter(horaValida))}`].filter(Boolean).join(', ')
}
