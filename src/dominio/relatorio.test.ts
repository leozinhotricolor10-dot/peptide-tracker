// Dados do relatório do protocolo: aderência, dose com e sem unidades, período sem fim, peso no período.
import { describe, expect, it } from 'vitest'
import { antesDepois, contarPaginas, fasesDeDose, idadeEm, mediasPorFase, montarRelatorio, progressoMeta, semanasDePeso, type BaseRelatorio } from './relatorio.ts'
import { contarLocais, ladoDoPoligono, pintarVista } from './locais.ts'
import { COSTAS, FRENTE } from './musculos.ts'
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

  it('seções condicionais: com peso no período há seção de peso; sem peso (ou com "peso e medidas" desligado) não há', () => {
    const m = (data: string, pesoKg?: number, cintura?: number): Medicao => ({ id: data, data, pesoKg, medidas: { cintura } })
    const comPeso = montarRelatorio(base({ medicoes: [m('2026-11-01', 81, 90), m('2026-11-04', 80, 88)], aplicacoes: [ap(1)] }), 'p1', AGORA, { metaPesoKg: 78, pessoa: { alturaCm: 180 } })!
    expect(comPeso.peso).not.toBeNull()
    expect(comPeso.peso!.evolucao.map((l) => [l.medida, l.inicio, l.fim, l.dif])).toEqual([['Peso', 81, 80, -1], ['Cintura', 90, 88, -2], ['IMC (calculado)', 81 / 3.24, 80 / 3.24, 80 / 3.24 - 81 / 3.24]])
    expect(comPeso.peso!.meta).toEqual({ meta: 78, faltam: 2, fracao: 1 / 3 })
    // só medidas (sem peso), peso fora do período ou "peso e medidas" desligado: sem seção
    expect(montarRelatorio(base({ medicoes: [m('2026-11-02', undefined, 90)] }), 'p1', AGORA)!.peso).toBeNull()
    expect(montarRelatorio(base({ medicoes: [m('2026-10-20', 85)] }), 'p1', AGORA)!.peso).toBeNull()
    expect(montarRelatorio(base({ protocolos: [{ ...prot, acompanhar: { peso: false, fotos: true } }], medicoes: [m('2026-11-02', 81)] }), 'p1', AGORA)!.peso).toBeNull()
    // sem altura não há IMC
    expect(montarRelatorio(base({ medicoes: [m('2026-11-02', 81)] }), 'p1', AGORA)!.peso!.evolucao.map((l) => l.medida)).toEqual(['Peso'])
  })

  it('escalas: só as que têm nota no período; "melhor" segue o lado que a pessoa marcou', () => {
    const p = { ...prot, escalas: [{ id: 'pele', nome: 'Pele', dezMelhor: true }, { id: 'dor', nome: 'Dor', dezMelhor: false }, { id: 'vazia', nome: 'Sono', dezMelhor: true }] }
    const nota = (escalaId: string, data: string, valor: number) => ({ id: escalaId + data, protocoloId: 'p1', escalaId, data, valor })
    const notas = [nota('pele', '2026-11-01', 4), nota('pele', '2026-11-04', 7), nota('dor', '2026-11-01', 3), nota('dor', '2026-11-04', 5), nota('pele', '2026-10-01', 1)]
    const r = montarRelatorio(base({ protocolos: [p], notas, aplicacoes: [ap(1)] }), 'p1', AGORA)!
    expect(r.escalas.map((e) => [e.nome, e.inicio, e.fim, e.dif, e.melhorou])).toEqual([['Pele', 4, 7, 3, true], ['Dor', 3, 5, 2, false]])
    expect(r.peso).toBeNull()
  })

  it('casas de aderência: uma por dose prevista, feita, pulada ou sem registro; grade diária', () => {
    const r = montarRelatorio(base({ aplicacoes: [ap(1), ap(3, { status: 'pulada' })] }), 'p1', AGORA)!
    expect(r.casas.map((c) => c.status)).toEqual(['feita', 'perdida', 'pulada', 'perdida', 'perdida'])
    expect(r.diaria).toBe(true)
    expect(montarRelatorio(base({ itens: [{ ...item, frequencia: { tipo: 'semana', dias: [1] } }] }), 'p1', AGORA)!.diaria).toBe(false)
  })

  it('anotações das doses e idade', () => {
    const r = montarRelatorio(base({ aplicacoes: [ap(1, { observacao: 'Enjoo leve' }), ap(3, { status: 'pulada', motivo: 'Viagem' })] }), 'p1', AGORA, { pessoa: { nascimento: '1988-11-06' } })!
    expect(r.anotacoes).toEqual([{ dia: '2026-11-01', texto: 'Enjoo leve' }, { dia: '2026-11-03', texto: 'Pulada (viagem)' }])
    expect(r.idade).toBe(37) // faz 38 no dia seguinte
    expect(idadeEm('1988-11-05', '2026-11-05')).toBe(38)
  })
})

describe('fases de dose e médias por fase', () => {
  const feita = (dia: string, doseValor: number): Aplicacao => ({ ...ap(1), id: dia, dataHora: `${dia}T08:00:00`, doseValor, doseUnidade: 'mg' })
  // 2,5 mg nas semanas que começam em 05/10, 12/10, 19/10, 26/10; troca para 3,75 mg em 02/11
  const fases = fasesDeDose([feita('2026-10-05', 2.5), feita('2026-10-12', 2.5), feita('2026-10-19', 2.5), feita('2026-10-26', 2.5), feita('2026-11-02', 3.75), feita('2026-11-09', 3.75)], '2026-10-05', '2026-11-15')

  it('cada troca de dose abre uma fase; a 1ª começa no início do protocolo', () => {
    expect(fases.map((f) => [f.dose, f.de, f.ate, f.doses])).toEqual([['2,5 mg', '2026-10-05', '2026-11-01', 4], ['3,75 mg', '2026-11-02', '2026-11-15', 2]])
  })

  it('variação semanal do peso e a média de cada fase (semana sem pesagem não entra)', () => {
    const serie = [
      { dia: '2026-10-05', valor: 92 }, { dia: '2026-10-12', valor: 91.6 }, { dia: '2026-10-19', valor: 91.1 },
      { dia: '2026-10-26', valor: 90.9 }, // semana até 02/11 sem pesagem
      { dia: '2026-11-09', valor: 90.1 }, { dia: '2026-11-15', valor: 89.5 },
    ]
    const semanas = semanasDePeso(serie, fases, '2026-10-05', '2026-11-15')
    expect(semanas.map((s) => [s.fim, +s.variacao.toFixed(2), s.fase])).toEqual([
      ['2026-10-12', -0.4, 0], ['2026-10-19', -0.5, 0], ['2026-10-26', -0.2, 0], ['2026-11-09', -0.8, 1], ['2026-11-15', -0.6, 1],
    ])
    const medias = mediasPorFase(semanas, fases)
    expect(medias.map((m) => [+m.media!.toFixed(3), m.semanas])).toEqual([[-0.367, 3], [-0.7, 2]])
    expect(mediasPorFase([], fases)).toEqual([{ media: null, semanas: 0 }, { media: null, semanas: 0 }])
  })

  it('no relatório, as médias das escalas por fase', () => {
    const p = { ...prot, inicio: '2026-10-05', escalas: [{ id: 'pele', nome: 'Pele', dezMelhor: true }] }
    const nota = (data: string, valor: number) => ({ id: data, protocoloId: 'p1', escalaId: 'pele', data, valor })
    const aps = [feita('2026-10-05', 1), feita('2026-10-12', 1), feita('2026-10-19', 1.5)]
    const r = montarRelatorio(base({ protocolos: [p], aplicacoes: aps, notas: [nota('2026-10-05', 4), nota('2026-10-12', 5), nota('2026-10-19', 6), nota('2026-10-26', 8)] }), 'p1', new Date('2026-10-27T12:00:00'))!
    expect(r.fases.map((f) => f.dose)).toEqual(['1 mg', '1,5 mg'])
    expect(r.escalas[0].mediasFase).toEqual([4.5, 7])
  })
})

describe('locais de aplicação', () => {
  const dose = (local: string | undefined, status: 'feita' | 'pulada' = 'feita'): Aplicacao => ({ ...ap(1), id: `${local}${Math.random()}`, local, status })

  it('conta por local (pulada e sem local não contam), com região e lado da pessoa', () => {
    const c = contarLocais([dose('Abdômen esq.'), dose('Abdômen esq.'), dose('Coxa dir.'), dose('Glúteo esq.'), dose('Outro'), dose(undefined), dose('Coxa dir.', 'pulada')])
    expect(c).toEqual([
      { local: 'Abdômen esq.', regiao: 'abdomen', lado: 'E', n: 2 },
      { local: 'Coxa dir.', regiao: 'coxa', lado: 'D', n: 1 },
      { local: 'Glúteo esq.', regiao: 'gluteo', lado: 'E', n: 1 },
      { local: 'Outro', regiao: null, lado: null, n: 1 },
    ])
  })

  it('lado da pessoa: de frente, o lado esquerdo dela fica à direita de quem olha; de costas, à esquerda', () => {
    expect(ladoDoPoligono('60,10 70,20 65,30', 'frente')).toBe('E')
    expect(ladoDoPoligono('30,10 40,20 35,30', 'frente')).toBe('D')
    expect(ladoDoPoligono('60,10 70,20 65,30', 'costas')).toBe('D')
    expect(ladoDoPoligono('30,10 40,20 35,30', 'costas')).toBe('E')
  })

  it('pinta só os músculos do local, do lado certo, nas duas vistas', () => {
    const c = contarLocais([dose('Abdômen esq.'), dose('Abdômen esq.'), dose('Abdômen esq.'), dose('Glúteo dir.')])
    const frente = pintarVista(c, 'frente')
    const abs = FRENTE.find(([m]) => m === 'abs')![1]
    const centro = (p: string) => p.split(' ').reduce((s, xy) => s + Number(xy.split(',')[0]), 0) / p.split(' ').length
    const absPessoaEsq = abs.find((p) => centro(p) > 50)!
    const absPessoaDir = abs.find((p) => centro(p) < 50)!
    expect(frente.find((p) => p.pontos === absPessoaEsq)!.n).toBe(3)
    expect(frente.find((p) => p.pontos === absPessoaDir)!.n).toBe(0)
    expect(frente.filter((p) => p.n > 0).length).toBe(2) // abdômen + oblíquo do lado esquerdo
    const gluteo = COSTAS.find(([m]) => m === 'gluteal')![1]
    const costas = pintarVista(c, 'costas')
    expect(costas.find((p) => p.pontos === gluteo.find((x) => centro(x) > 50))!.n).toBe(1) // de costas, direita de quem olha = direita da pessoa
    expect(costas.find((p) => p.pontos === gluteo.find((x) => centro(x) < 50))!.n).toBe(0)
  })
})

describe('meta e páginas', () => {
  it('meta: quanto falta e fração do caminho, para perder e para ganhar peso', () => {
    expect(progressoMeta(92, 87.8, 86)).toEqual({ meta: 86, faltam: expect.closeTo(1.8, 5), fracao: expect.closeTo(0.7, 5) })
    expect(progressoMeta(92, 85, 86)).toMatchObject({ faltam: 0, fracao: 1 })
    expect(progressoMeta(60, 62, 65)).toMatchObject({ faltam: 3, fracao: 0.4 })
    expect(progressoMeta(92, 93, 86)).toMatchObject({ faltam: 7, fracao: 0 })
  })

  it('páginas: bloco que não cabe vai para a próxima; bloco maior que a página se parte; quebra força página', () => {
    expect(contarPaginas([], 1000)).toBe(0)
    expect(contarPaginas([{ altura: 400 }, { altura: 500 }], 1000)).toBe(1)
    expect(contarPaginas([{ altura: 400 }, { altura: 700 }], 1000)).toBe(2)
    expect(contarPaginas([{ altura: 2500 }], 1000)).toBe(3)
    expect(contarPaginas([{ altura: 2500 }, { altura: 400 }], 1000)).toBe(3)
    expect(contarPaginas([{ altura: 100 }, { altura: 100, quebra: true }], 1000)).toBe(2)
  })
})

describe('antes e depois', () => {
  const m = (data: string, pesoKg?: number, cintura?: number): Medicao => ({ id: data, data, pesoKg, medidas: { cintura } })
  it('usa o último registro até a data de cada foto; cada diferença só se houver as duas', () => {
    const r = antesDepois([m('2026-10-05', 92, 101), m('2026-11-01', 90), m('2026-12-07', 87.8, 96)], '2026-10-05', '2026-12-07', 86)
    expect(r).toMatchObject({ pesoAntes: 92, pesoDepois: 87.8, meta: { meta: 86 } })
    expect(r.difs.map((d) => [d.medida, +d.dif.toFixed(1)])).toEqual([['Peso', -4.2], ['Cintura', -5]])
    const sem = antesDepois([m('2026-11-01', 90)], '2026-10-05', '2026-12-07', 86)
    expect(sem).toEqual({ pesoAntes: undefined, pesoDepois: 90, difs: [], meta: null })
  })
})
