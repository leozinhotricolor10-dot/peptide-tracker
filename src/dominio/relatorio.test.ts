// Dados do relatório do protocolo: aderência, dose com e sem unidades, período sem fim, peso no período.
import { describe, expect, it } from 'vitest'
import { montarRelatorio, type BaseRelatorio } from './relatorio.ts'
import type { Aplicacao, Frasco, ItemProtocolo, Medicao, Protocolo, Substancia } from './tipos.ts'

// Horários sem "Z": locais, para o teste não depender do fuso.
const AGORA = new Date('2026-11-05T12:00:00')
const sub: Substancia = { id: 's1', nome: 'BPC-157', tipo: 'simples', origem: 'usuario', arquivada: false, criadaEm: '2026-11-01T00:00:00' }
const prot: Protocolo = { id: 'p1', nome: 'Meu protocolo', inicio: '2026-11-01', estado: 'ativo', lembretes: false, criadoEm: '2026-11-01T00:00:00' }
const item: ItemProtocolo = { id: 'i1', protocoloId: 'p1', substanciaId: 's1', doseValor: 250, doseUnidade: 'mcg', frequencia: { tipo: 'diaria' }, horarios: ['08:00'], frascoId: 'f1', ordem: 0 }
const frasco: Frasco = { id: 'f1', substanciaId: 's1', mgTotal: 5, diluenteMl: 2, status: 'reconstituido', reconstituidoEm: '2026-11-01', lote: 'L9', criadoEm: '2026-11-01T00:00:00' }
const ap = (dia: number, mais: Partial<Aplicacao> = {}): Aplicacao => ({
  id: `a${dia}${mais.status ?? ''}`, protocoloId: 'p1', itemId: 'i1', substanciaId: 's1', previsto: `2026-11-0${dia} 08:00`,
  dataHora: `2026-11-0${dia}T08:10:00`, doseValor: 250, doseUnidade: 'mcg', frascoId: 'f1', unidadesSeringa: 10, status: 'feita', ...mais,
})
const base = (mais: Partial<BaseRelatorio> = {}): BaseRelatorio => ({
  subs: new Map([[sub.id, sub]]), protocolos: [prot], itens: [item], frascos: [frasco], medicoes: [], aplicacoes: [], ...mais,
})

describe('montarRelatorio', () => {
  it('protocolo que não existe: nada', () => {
    expect(montarRelatorio(base(), 'x', AGORA)).toBeNull()
  })

  it('aderência: dias 1 e 2 feitos, 3 pulado, 4 perdido, 5 (08:00 já passou) perdido = 2 de 5', () => {
    const r = montarRelatorio(base({ aplicacoes: [ap(1), ap(2), ap(3, { status: 'pulada', motivo: 'viagem' })] }), 'p1', AGORA)!
    expect(r.aderencia).toMatchObject({ previstas: 5, feitas: 2, puladas: 1, perdidas: 2, percentual: 40, foraDaAgenda: 0 })
    expect(r.linhas[0].aderencia).toEqual({ previstas: 5, feitas: 2, puladas: 1, perdidas: 2 })
    // horário que ainda não chegou não conta como previsto
    const cedo = montarRelatorio(base({ aplicacoes: [ap(1)] }), 'p1', new Date('2026-11-02T07:00:00'))!
    expect(cedo.aderencia).toMatchObject({ previstas: 1, feitas: 1, perdidas: 0, percentual: 100 })
    // antes do início: sem previstas, sem porcentagem
    expect(montarRelatorio(base(), 'p1', new Date('2026-10-30T12:00:00'))!.aderencia).toMatchObject({ previstas: 0, percentual: null })
  })

  it('doses registradas em ordem, com e sem unidades da seringa; pulada vem sem dose', () => {
    const semDiluicao: Frasco = { ...frasco, id: 'f2', status: 'fechado', diluenteMl: undefined }
    const avulsa = ap(4, { id: 'av', previsto: undefined, dataHora: '2026-11-04T21:30:00', frascoId: 'f2', unidadesSeringa: undefined, local: 'abdômen' })
    const r = montarRelatorio(base({ frascos: [frasco, semDiluicao], aplicacoes: [avulsa, ap(2), ap(3, { status: 'pulada', motivo: 'viagem' })] }), 'p1', AGORA)!
    expect(r.doses.map((d) => `${d.dia} ${d.hora} ${d.status}`)).toEqual(['2026-11-02 08:10 feita', '2026-11-03 08:10 pulada', '2026-11-04 21:30 feita'])
    expect(r.doses[0]).toMatchObject({ dose: '250 mcg', unidades: 10, substancia: 'BPC-157' })
    expect(r.doses[1]).toMatchObject({ dose: '', unidades: null, nota: 'viagem' })
    expect(r.doses[2]).toMatchObject({ dose: '250 mcg', unidades: null, local: 'abdômen' })
    expect(r.aderencia.foraDaAgenda).toBe(1)
    // a linha do protocolo mostra a dose cadastrada com as unidades do frasco diluído (5 mg em 2 mL: 250 mcg = 10 un)
    expect(r.linhas[0].dose).toMatch(/^250\s*mcg · 10\s*un$/)
  })

  it('período sem fim vai até hoje; com fim vencido, vai até o fim; com fim futuro, até hoje', () => {
    const sem = montarRelatorio(base(), 'p1', AGORA)!
    expect(sem).toMatchObject({ inicio: '2026-11-01', ate: '2026-11-05', emAndamento: true, fim: undefined, estado: 'ativo' })
    const acabou = montarRelatorio(base({ protocolos: [{ ...prot, fim: '2026-11-03' }] }), 'p1', AGORA)!
    expect(acabou).toMatchObject({ ate: '2026-11-03', emAndamento: false, fim: '2026-11-03', estado: 'encerrado' })
    expect(acabou.aderencia.previstas).toBe(3)
    const futuro = montarRelatorio(base({ protocolos: [{ ...prot, fim: '2026-12-01' }] }), 'p1', AGORA)!
    expect(futuro).toMatchObject({ ate: '2026-11-05', emAndamento: true })
  })

  it('peso e medidas só do período; frascos usados e estoque', () => {
    const m = (data: string, pesoKg?: number): Medicao => ({ id: data, data, pesoKg, medidas: { cintura: 90 } })
    const r = montarRelatorio(base({ medicoes: [m('2026-11-04', 80.5), m('2026-10-30', 82), m('2026-11-01', 81), m('2026-11-09', 79)], aplicacoes: [ap(1), ap(2)] }), 'p1', AGORA)!
    expect(r.medicoes.map((x) => [x.data, x.pesoKg])).toEqual([['2026-11-01', 81], ['2026-11-04', 80.5]])
    expect(r.frascos).toEqual([expect.objectContaining({ nome: 'BPC-157 · 5 mg', lote: 'L9', concentracao: 2.5, diluenteMl: 2, dosesNoProtocolo: 2, mgRestante: 4.5 })])
    expect(r.linhas[0].estoque).toMatch(/^Frasco: 18 doses restantes/)
    expect(montarRelatorio(base(), 'p1', AGORA)!.medicoes).toEqual([])
  })
})
