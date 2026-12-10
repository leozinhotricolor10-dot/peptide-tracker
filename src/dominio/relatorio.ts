// Dados do relatório "Exportar protocolo": só reorganiza o que a pessoa registrou (doses, frascos,
// medições, escalas, locais) e usa as contas que o app já tem. Puro e testado (relatorio.test.ts).
// Não avalia nem sugere dose: sem faixa "ideal", sem nota e sem classificação (o IMC é só o número).
// As seções dependem do que existe no período: sem peso registrado, não há seção de peso.
import { acompanharDe } from './acompanhar.ts'
import { descreverFrequencia, estadoEfetivo, slotsDoDia, terminouEm } from './agenda.ts'
import { concentracaoDoFrasco, fmtDose, saldoFrasco } from './calculos.ts'
import { corDe, type CorProtocolo } from './cores.ts'
import { diaDe, horaDe, instante, somaDias } from './datas.ts'
import { estoqueDoItem, resumoEstoque } from './estoque.ts'
import { contarLocais, type ContagemLocal } from './locais.ts'
import { nomeComMg, nomeProtocolo, nomeSubstancia } from './nomes.ts'
import type { Aplicacao, EstadoProtocolo, Frasco, ItemProtocolo, Medicao, NotaEscala, Pessoa, Protocolo, Substancia, UnidadeDose } from './tipos.ts'
import { doseComUnidades, doseDoRegistro, textoDoseUn } from './unidades.ts'
import { t, tSe } from '../i18n.ts'

/** O que o relatório precisa da base (a `Base` das telas serve). */
export interface BaseRelatorio {
  subs: Map<string, Substancia>
  protocolos: Protocolo[]
  itens: ItemProtocolo[]
  aplicacoes: Aplicacao[]
  frascos: Frasco[]
  medicoes: Medicao[]
  notas?: NotaEscala[]
}

/** O que vem das configurações: meta de peso e dados da pessoa (altura para o IMC, nascimento para a idade). */
export interface OpcoesRelatorio {
  metaPesoKg?: number
  pessoa?: Pessoa
}

export interface Contagem {
  previstas: number
  feitas: number
  puladas: number
  perdidas: number
}

export interface LinhaRelatorio {
  substancia: string
  blend: boolean
  /** "2 mg · 10 un" (a dose que a pessoa cadastrou, com as unidades quando há diluição) */
  dose: string
  frequencia: string
  estoque: string
  aderencia: Contagem
}

export interface DoseRelatorio {
  /** 'AAAA-MM-DD' e 'HH:MM' (horário local do registro) */
  dia: string
  hora: string
  substancia: string
  /** "2 mg" (a unidade que a pessoa registrou); vazio se foi pulada */
  dose: string
  /** unidades da seringa gravadas no registro; null sem diluição (ou pulada) */
  unidades: number | null
  status: 'feita' | 'pulada'
  local?: string
  nota?: string
}

export interface FrascoRelatorio {
  nome: string
  status: Frasco['status']
  lote?: string
  validade?: string
  reconstituidoEm?: string
  diluenteMl?: number
  /** mg/mL, quando o frasco tem a diluição informada */
  concentracao: number | null
  mgRestante: number
  /** doses feitas deste protocolo com este frasco */
  dosesNoProtocolo: number
}

/** Dose registrada da 1ª linha, em fases: cada troca de dose abre uma fase nova. */
export interface Fase {
  /** "2,5 mg" */
  dose: string
  valor: number
  unidade: UnidadeDose
  de: string
  ate: string
  doses: number
}

export interface Casa {
  dia: string
  status: 'feita' | 'pulada' | 'perdida'
}

export interface LinhaEvolucao {
  medida: string
  unidade: string
  inicio: number
  fim: number
  /** fim - início */
  dif: number
  /** valores na ordem do tempo (mini linha de tendência) */
  valores: number[]
}

export interface Semana {
  /** último dia da semana (rótulo) */
  fim: string
  /** peso no fim da semana menos no fim da anterior */
  variacao: number
  /** índice da fase de dose em que a semana começou (-1 sem fase) */
  fase: number
}

export interface SecaoPeso {
  serie: { dia: string; valor: number }[]
  evolucao: LinhaEvolucao[]
  semanas: Semana[]
  /** média da variação semanal de cada fase (null se nenhuma semana caiu nela) */
  mediasFase: { media: number | null; semanas: number }[]
  meta: ProgressoMeta | null
}

export interface SecaoEscala {
  id: string
  nome: string
  dezMelhor: boolean
  pontos: { dia: string; valor: number }[]
  inicio: number
  fim: number
  dif: number
  /** a escala foi para o lado que a pessoa marcou como melhor */
  melhorou: boolean
  mediasFase: (number | null)[]
}

export interface ProgressoMeta {
  meta: number
  /** quanto falta (0 quando chegou ou passou) */
  faltam: number
  /** 0 a 1, do primeiro peso até a meta */
  fracao: number
}

export interface Relatorio {
  nome: string
  cor: CorProtocolo
  estado: EstadoProtocolo
  inicio: string
  /** data de fim cadastrada */
  fim?: string
  /** último dia do período analisado: o fim/encerramento, ou hoje se segue em andamento */
  ate: string
  emAndamento: boolean
  ciclo?: { diasOn: number; diasOff: number }
  linhas: LinhaRelatorio[]
  aderencia: Contagem & { percentual: number | null; foraDaAgenda: number }
  doses: DoseRelatorio[]
  frascos: FrascoRelatorio[]
  medicoes: Medicao[]
  /** uma casa por dose prevista, em ordem */
  casas: Casa[]
  /** todas as linhas são diárias: a aderência vira uma grade de dias */
  diaria: boolean
  fases: Fase[]
  /** frasco da 1ª linha (o ligado a ela, ou o último usado) */
  frascoAtual: FrascoRelatorio | null
  /** saldo do frasco atual, 0 a 100 */
  frascoAtualPct: number | null
  anotacoes: { dia: string; texto: string }[]
  locais: ContagemLocal[]
  peso: SecaoPeso | null
  escalas: SecaoEscala[]
  idade: number | null
}

const zero = (): Contagem => ({ previstas: 0, feitas: 0, puladas: 0, perdidas: 0 })

/** Monta o relatório do protocolo; `agora` define até onde as doses já eram previstas. Null se o protocolo não existe. */
export function montarRelatorio(base: BaseRelatorio, protocoloId: string, agora: Date, opcoes: OpcoesRelatorio = {}): Relatorio | null {
  const p = base.protocolos.find((x) => x.id === protocoloId)
  if (!p) return null
  const hoje = diaDe(agora)
  const itens = base.itens.filter((i) => i.protocoloId === p.id).sort((a, b) => a.ordem - b.ordem)
  const regs = base.aplicacoes.filter((a) => a.protocoloId === p.id)
  const terminou = terminouEm(p, hoje)
  const ate = terminou && terminou < hoje ? terminou : hoje

  // Previstas: horários já vencidos de cada linha. Feitas/puladas: registros com horário previsto
  // daquela linha (mesma regra do histórico: editar o horário depois não faz a dose virar "perdida").
  const previstas = new Map(itens.map((i) => [i.id, 0]))
  const casas: Casa[] = []
  for (let dia = p.inicio, n = 0; dia <= ate && n < 20000; n++, dia = somaDias(dia, 1)) {
    for (const s of slotsDoDia([p], itens, dia)) {
      if (instante(s.dia, s.horario) > agora) continue
      previstas.set(s.itemId, (previstas.get(s.itemId) ?? 0) + 1)
      const doSlot = regs.filter((a) => a.itemId === s.itemId && a.previsto === s.chave)
      casas.push({ dia, status: doSlot.some((a) => a.status === 'feita') ? 'feita' : doSlot.length ? 'pulada' : 'perdida' })
    }
  }
  const chaves = (itemId: string, status: Aplicacao['status']) => new Set(regs.filter((a) => a.itemId === itemId && a.status === status && a.previsto).map((a) => a.previsto)).size

  const linhas: LinhaRelatorio[] = itens.map((i) => {
    const blend = base.subs.get(i.substanciaId)?.tipo === 'blend'
    const prev = previstas.get(i.id) ?? 0
    const feitas = Math.min(prev, chaves(i.id, 'feita'))
    const puladas = Math.min(prev - feitas, chaves(i.id, 'pulada'))
    return {
      substancia: nomeSubstancia(i.substanciaId, base.subs),
      blend,
      dose: textoDoseUn(doseComUnidades(i, base.frascos, base.aplicacoes, hoje, blend)),
      frequencia: descreverFrequencia(i.frequencia, i.horarios),
      estoque: resumoEstoque(estoqueDoItem(i, base.frascos, base.aplicacoes, hoje)),
      aderencia: { previstas: prev, feitas, puladas, perdidas: prev - feitas - puladas },
    }
  })
  const total = linhas.reduce((t, l) => ({ previstas: t.previstas + l.aderencia.previstas, feitas: t.feitas + l.aderencia.feitas, puladas: t.puladas + l.aderencia.puladas, perdidas: t.perdidas + l.aderencia.perdidas }), zero())

  const doses: DoseRelatorio[] = regs
    .map((a) => {
      const d = new Date(a.dataHora)
      const un = a.status === 'feita' ? doseDoRegistro(a, base.frascos, base.subs.get(a.substanciaId)?.tipo === 'blend') : null
      return {
        dia: diaDe(d),
        hora: horaDe(d),
        substancia: nomeSubstancia(a.substanciaId, base.subs),
        dose: un ? fmtDose(a.doseValor, a.doseUnidade) : '',
        unidades: un?.unidades ?? null,
        status: a.status,
        local: a.local || undefined,
        nota: (a.status === 'pulada' ? a.motivo || a.observacao : a.observacao) || undefined,
        t: a.dataHora,
      }
    })
    .sort((a, b) => a.t.localeCompare(b.t))
    .map(({ t: _t, ...d }) => d)

  const idsFrascos = new Set([...regs.filter((a) => a.status === 'feita' && a.frascoId).map((a) => a.frascoId!), ...itens.map((i) => i.frascoId).filter((x): x is string => !!x)])
  const frascos: FrascoRelatorio[] = base.frascos
    .filter((f) => idsFrascos.has(f.id))
    .sort((a, b) => (a.reconstituidoEm ?? a.compradoEm ?? a.criadoEm).localeCompare(b.reconstituidoEm ?? b.compradoEm ?? b.criadoEm))
    .map((f) => ({
      nome: nomeComMg(nomeSubstancia(f.substanciaId, base.subs), f.mgTotal),
      status: f.status,
      lote: f.lote || undefined,
      validade: f.validade,
      reconstituidoEm: f.reconstituidoEm,
      diluenteMl: f.diluenteMl,
      concentracao: concentracaoDoFrasco(f),
      mgRestante: saldoFrasco(f, base.aplicacoes).mgRestante,
      dosesNoProtocolo: regs.filter((a) => a.frascoId === f.id && a.status === 'feita').length,
    }))

  const medicoes = base.medicoes.filter((m) => m.data >= p.inicio && m.data <= ate).sort((a, b) => a.data.localeCompare(b.data))
  const principal = itens[0]
  const fases = principal ? fasesDeDose(regs.filter((a) => a.itemId === principal.id && a.status === 'feita'), p.inicio, ate) : []
  const ultimoUsado = principal && regs.filter((a) => a.itemId === principal.id && a.frascoId).sort((a, b) => a.dataHora.localeCompare(b.dataHora)).pop()?.frascoId
  const idAtual = principal?.frascoId ?? ultimoUsado
  const iAtual = base.frascos.filter((f) => idsFrascos.has(f.id)).sort((a, b) => (a.reconstituidoEm ?? a.compradoEm ?? a.criadoEm).localeCompare(b.reconstituidoEm ?? b.compradoEm ?? b.criadoEm)).findIndex((f) => f.id === idAtual)
  const frascoAtual = iAtual >= 0 ? frascos[iAtual] : null
  const mgAtual = base.frascos.find((f) => f.id === idAtual)?.mgTotal
  const noPeriodo = (a: Aplicacao) => diaDe(new Date(a.dataHora)) >= p.inicio && diaDe(new Date(a.dataHora)) <= ate

  return {
    nome: nomeProtocolo(p, base.itens, base.subs),
    cor: corDe(p),
    estado: estadoEfetivo(p, hoje),
    inicio: p.inicio,
    fim: p.fim,
    ate,
    emAndamento: !terminou,
    ciclo: p.ciclo,
    linhas,
    aderencia: {
      ...total,
      percentual: total.previstas > 0 ? Math.round((total.feitas / total.previstas) * 100) : null,
      foraDaAgenda: regs.filter((a) => a.status === 'feita' && !a.previsto).length,
    },
    doses,
    frascos,
    medicoes,
    casas,
    diaria: itens.length > 0 && itens.every((i) => i.frequencia.tipo === 'diaria' || (i.frequencia.tipo === 'cadaN' && i.frequencia.n === 1)),
    fases,
    frascoAtual,
    frascoAtualPct: frascoAtual && mgAtual ? Math.max(0, Math.min(100, Math.round((frascoAtual.mgRestante / mgAtual) * 100))) : null,
    anotacoes: regs
      .filter((a) => a.observacao || (a.status === 'pulada' && a.motivo))
      .sort((a, b) => a.dataHora.localeCompare(b.dataHora))
      .map((a) => ({ dia: diaDe(new Date(a.dataHora)), texto: [a.status === 'pulada' ? `${t('Pulada')}${a.motivo ? ` (${tSe(a.motivo).toLowerCase()})` : ''}` : '', a.observacao].filter(Boolean).join(': ') })),
    locais: contarLocais(regs.filter(noPeriodo)),
    peso: acompanharDe(p).peso ? secaoPeso(medicoes, fases, p.inicio, ate, opcoes) : null,
    escalas: secaoEscalas(p, base.notas ?? [], fases, ate),
    idade: opcoes.pessoa?.nascimento ? idadeEm(opcoes.pessoa.nascimento, hoje) : null,
  }
}

/** Resumo grátis: aderência só dos últimos 30 dias do período (até `ate`). */
export function ultimos30(r: Relatorio): { casas: Casa[]; feitas: number; previstas: number; percentual: number | null } {
  const desde = somaDias(r.ate, -29)
  const casas = r.casas.filter((c) => c.dia >= desde)
  const feitas = casas.filter((c) => c.status === 'feita').length
  return { casas, feitas, previstas: casas.length, percentual: casas.length ? Math.round((feitas / casas.length) * 100) : null }
}

/** Idade completa no dia. */
export function idadeEm(nascimento: string, dia: string): number {
  const [a, m, d] = nascimento.split('-').map(Number)
  const [a2, m2, d2] = dia.split('-').map(Number)
  return a2 - a - (m2 < m || (m2 === m && d2 < d) ? 1 : 0)
}

/** Fases da dose registrada (doses feitas de uma linha, em ordem): a 1ª começa no início do protocolo. */
export function fasesDeDose(feitas: Aplicacao[], inicio: string, ate: string): Fase[] {
  const fases: Fase[] = []
  for (const a of [...feitas].sort((x, y) => x.dataHora.localeCompare(y.dataHora))) {
    const ult = fases[fases.length - 1]
    if (ult && ult.valor === a.doseValor && ult.unidade === a.doseUnidade) ult.doses++
    else fases.push({ dose: fmtDose(a.doseValor, a.doseUnidade), valor: a.doseValor, unidade: a.doseUnidade, de: fases.length ? diaDe(new Date(a.dataHora)) : inicio, ate, doses: 1 })
  }
  fases.forEach((f, k) => k > 0 && (fases[k - 1].ate = somaDias(f.de, -1)))
  return fases
}

/** Índice da fase de um dia (-1 sem fases). */
export function faseDoDia(fases: Fase[], dia: string): number {
  if (!fases.length) return -1
  for (let k = fases.length - 1; k >= 0; k--) if (fases[k].de <= dia) return k
  return 0
}

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

/**
 * Variação semanal do peso: semanas a partir do início (a última pode ser parcial, até `ate`). Cada
 * semana compara o último peso até o fim dela com o último até o fim da anterior, só se houve pesagem
 * na semana. A fase da semana é a do primeiro dia dela.
 */
export function semanasDePeso(serie: { dia: string; valor: number }[], fases: Fase[], inicio: string, ate: string): Semana[] {
  const ultimoAte = (dia: string) => serie.filter((p) => p.dia <= dia).pop()
  const out: Semana[] = []
  for (let k = 1, antes = inicio; antes < ate && k < 2000; k++) {
    const fim = somaDias(inicio, 7 * k) < ate ? somaDias(inicio, 7 * k) : ate
    const a = ultimoAte(antes)
    const b = ultimoAte(fim)
    if (a && b && b.dia > antes) out.push({ fim, variacao: b.valor - a.valor, fase: faseDoDia(fases, somaDias(antes, 1)) })
    antes = fim
  }
  return out
}

/** Média da variação semanal em cada fase. */
export function mediasPorFase(semanas: Semana[], fases: Fase[]): { media: number | null; semanas: number }[] {
  return fases.map((_, k) => {
    const v = semanas.filter((s) => s.fase === k).map((s) => s.variacao)
    return { media: media(v), semanas: v.length }
  })
}

/** Quanto falta para a meta que a pessoa definiu, e a fração do caminho desde o primeiro peso. */
export function progressoMeta(inicial: number, atual: number, meta: number): ProgressoMeta {
  const sinal = inicial >= meta ? 1 : -1
  const total = Math.abs(inicial - meta)
  return { meta, faltam: Math.max(0, (atual - meta) * sinal), fracao: total ? Math.max(0, Math.min(1, ((inicial - atual) * sinal) / total)) : 1 }
}

const MEDIDAS = [
  { t: 'Cintura', c: 'cintura' },
  { t: 'Quadril', c: 'quadril' },
  { t: 'Braço', c: 'braco' },
  { t: 'Coxa', c: 'coxa' },
] as const

function evolucao(medida: string, unidade: string, valores: number[]): LinhaEvolucao | null {
  if (!valores.length) return null
  return { medida, unidade, inicio: valores[0], fim: valores[valores.length - 1], dif: valores[valores.length - 1] - valores[0], valores }
}

/** Seção de peso: só existe se houver peso registrado no período. */
function secaoPeso(medicoes: Medicao[], fases: Fase[], inicio: string, ate: string, o: OpcoesRelatorio): SecaoPeso | null {
  const serie = medicoes.filter((m) => m.pesoKg !== undefined).map((m) => ({ dia: m.data, valor: m.pesoKg! }))
  if (!serie.length) return null
  const altura = o.pessoa?.alturaCm ? o.pessoa.alturaCm / 100 : null
  const semanas = semanasDePeso(serie, fases, inicio, ate)
  return {
    serie,
    evolucao: [
      evolucao('Peso', 'kg', serie.map((p) => p.valor)),
      ...MEDIDAS.map((k) => evolucao(k.t, 'cm', medicoes.map((m) => m.medidas[k.c]).filter((v): v is number => v !== undefined))),
      altura ? evolucao('IMC (calculado)', '', serie.map((p) => p.valor / (altura * altura))) : null,
    ].filter((x): x is LinhaEvolucao => !!x),
    semanas,
    mediasFase: mediasPorFase(semanas, fases),
    meta: o.metaPesoKg ? progressoMeta(serie[0].valor, serie[serie.length - 1].valor, o.metaPesoKg) : null,
  }
}

/** Escalas do protocolo com nota no período (as sem nota não aparecem). */
function secaoEscalas(p: Protocolo, notas: NotaEscala[], fases: Fase[], ate: string): SecaoEscala[] {
  return (p.escalas ?? []).flatMap((e) => {
    const pontos = notas
      .filter((n) => n.protocoloId === p.id && n.escalaId === e.id && n.data >= p.inicio && n.data <= ate)
      .sort((a, b) => a.data.localeCompare(b.data))
      .map((n) => ({ dia: n.data, valor: n.valor }))
    if (!pontos.length) return []
    const dif = pontos[pontos.length - 1].valor - pontos[0].valor
    return [{
      id: e.id,
      nome: e.nome,
      dezMelhor: e.dezMelhor,
      pontos,
      inicio: pontos[0].valor,
      fim: pontos[pontos.length - 1].valor,
      dif,
      melhorou: e.dezMelhor ? dif > 0 : dif < 0,
      mediasFase: fases.map((_, k) => media(pontos.filter((x) => faseDoDia(fases, x.dia) === k).map((x) => x.valor))),
    }]
  })
}

/**
 * Quantas páginas a impressão terá: blocos que não se partem (`break-inside: avoid`) vão para a página
 * seguinte quando não cabem; bloco maior que a página se parte; `quebra` força página nova.
 * shortcut: estimativa pela altura medida na largura do papel, conferida por e2e com o PDF do Chrome.
 */
export function contarPaginas(blocos: { altura: number; quebra?: boolean }[], util: number): number {
  let paginas = 0
  let livre = 0
  for (const b of blocos) {
    if (b.quebra || paginas === 0 || (b.altura > livre && b.altura <= util)) {
      paginas++
      livre = util
    }
    if (b.altura <= livre) livre -= b.altura
    else {
      const resto = b.altura - livre
      paginas += Math.ceil(resto / util)
      livre = util - (resto % util || util)
    }
  }
  return paginas
}


/** Último valor de uma medida até o dia. */
function valorAte(medicoes: Medicao[], dia: string, ler: (m: Medicao) => number | undefined): number | undefined {
  return medicoes.filter((m) => m.data <= dia && ler(m) !== undefined).sort((a, b) => a.data.localeCompare(b.data)).map(ler).pop()
}

export interface AntesDepois {
  pesoAntes?: number
  pesoDepois?: number
  /** diferenças (depois - antes), só das medidas que têm valor nas duas datas */
  difs: { medida: string; unidade: string; dif: number }[]
  meta: ProgressoMeta | null
}

/** Números da página "antes e depois": o último registro até a data de cada foto. */
export function antesDepois(medicoes: Medicao[], antes: string, depois: string, metaPesoKg?: number): AntesDepois {
  const campos: [string, string, (m: Medicao) => number | undefined][] = [
    ['Peso', 'kg', (m) => m.pesoKg],
    ['Cintura', 'cm', (m) => m.medidas.cintura],
    ['Quadril', 'cm', (m) => m.medidas.quadril],
  ]
  const difs = campos.flatMap(([medida, unidade, ler]) => {
    const a = valorAte(medicoes, antes, ler)
    const d = valorAte(medicoes, depois, ler)
    return a !== undefined && d !== undefined ? [{ medida, unidade, dif: d - a }] : []
  })
  const pesoAntes = valorAte(medicoes, antes, (m) => m.pesoKg)
  const pesoDepois = valorAte(medicoes, depois, (m) => m.pesoKg)
  return { pesoAntes, pesoDepois, difs, meta: metaPesoKg && pesoAntes !== undefined && pesoDepois !== undefined ? progressoMeta(pesoAntes, pesoDepois, metaPesoKg) : null }
}
