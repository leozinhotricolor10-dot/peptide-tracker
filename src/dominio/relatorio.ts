// Dados do relatório "Exportar protocolo": só reorganiza o que a pessoa registrou (doses, frascos,
// medições) e usa as contas que o app já tem. Puro e testado (relatorio.test.ts). Não avalia nem sugere dose.
import { descreverFrequencia, estadoEfetivo, slotsDoDia, terminouEm } from './agenda.ts'
import { concentracaoDoFrasco, fmtDose, saldoFrasco } from './calculos.ts'
import { corDe, type CorProtocolo } from './cores.ts'
import { diaDe, horaDe, instante, somaDias } from './datas.ts'
import { estoqueDoItem, resumoEstoque } from './estoque.ts'
import { nomeComMg, nomeProtocolo, nomeSubstancia } from './nomes.ts'
import type { Aplicacao, EstadoProtocolo, Frasco, ItemProtocolo, Medicao, Protocolo, Substancia } from './tipos.ts'
import { doseComUnidades, doseDoRegistro, textoDoseUn } from './unidades.ts'

/** O que o relatório precisa da base (a `Base` das telas serve). */
export interface BaseRelatorio {
  subs: Map<string, Substancia>
  protocolos: Protocolo[]
  itens: ItemProtocolo[]
  aplicacoes: Aplicacao[]
  frascos: Frasco[]
  medicoes: Medicao[]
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
}

const zero = (): Contagem => ({ previstas: 0, feitas: 0, puladas: 0, perdidas: 0 })

/** Monta o relatório do protocolo; `agora` define até onde as doses já eram previstas. Null se o protocolo não existe. */
export function montarRelatorio(base: BaseRelatorio, protocoloId: string, agora: Date): Relatorio | null {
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
  for (let dia = p.inicio, n = 0; dia <= ate && n < 20000; n++, dia = somaDias(dia, 1)) {
    for (const s of slotsDoDia([p], itens, dia)) if (instante(s.dia, s.horario) <= agora) previstas.set(s.itemId, (previstas.get(s.itemId) ?? 0) + 1)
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
    medicoes: base.medicoes.filter((m) => m.data >= p.inicio && m.data <= ate).sort((a, b) => a.data.localeCompare(b.data)),
  }
}
