// Versão 4 do banco (notas das escalas) e backup dos dados novos: meta de peso, dados da pessoa,
// "acompanhar" e escalas do protocolo, notas das escalas e local da dose. Banco da versão 3 abre
// sem perder nada; backup antigo (formato 1, sem esses campos) continua importando.
import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { BancoLocal } from './db.ts'
import { criarRepo, type Repo } from './repo.ts'
import { aplicarBackup, lerBackup, montarBackup } from './backup.ts'
import type { Aplicacao, Protocolo } from '../dominio/tipos.ts'

let repo: Repo
let n = 0
beforeEach(() => {
  repo = criarRepo(new BancoLocal(`escalas-${n++}`))
})

const prot: Protocolo = { id: 'p1', inicio: '2026-11-02', estado: 'ativo', lembretes: true, criadoEm: '', cor: 'azul' }
const dose: Aplicacao = { id: 'a1', protocoloId: 'p1', itemId: 'i1', substanciaId: 's1', dataHora: '2026-11-02T08:00:00.000Z', doseValor: 1, doseUnidade: 'mg', status: 'feita', local: 'Abdômen esq.' }

describe('banco versão 4', () => {
  it('banco da versão 3 abre na 4 sem perder dados e ganha a tabela de notas', async () => {
    const nome = `v3-${n++}`
    const velho = new Dexie(nome)
    velho.version(3).stores({
      substancias: 'id, nome, listaId', protocolos: 'id, estado, inicio', itens: 'id, protocoloId, substanciaId',
      aplicacoes: 'id, protocoloId, itemId, substanciaId, frascoId, dataHora, previsto', medicoes: 'id, data',
      fotos: 'id, data, angulo', frascos: 'id, substanciaId, status', config: 'chave',
    })
    await velho.table('protocolos').put(prot)
    await velho.table('aplicacoes').put(dose)
    await velho.table('medicoes').put({ id: 'm1', data: '2026-11-02', pesoKg: 90, medidas: {} })
    await velho.table('config').bulkPut([{ chave: 'onboarding', valor: true }, { chave: 'canais', valor: { agenda: false, notificacao: true } }])
    velho.close()

    const novo = new BancoLocal(nome)
    await novo.open()
    expect(novo.verno).toBe(4)
    expect(await novo.protocolos.get('p1')).toEqual(prot)
    expect(await novo.aplicacoes.get('a1')).toEqual(dose)
    expect(await novo.medicoes.count()).toBe(1)
    expect(await novo.config.count()).toBe(2)
    expect(await novo.notas.count()).toBe(0)
    const r = criarRepo(novo)
    await r.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 7 })
    expect(await r.listarNotas()).toMatchObject([{ escalaId: 'e1', valor: 7 }])
    novo.close()
  })
})

describe('notas das escalas', () => {
  it('uma nota por escala por dia: gravar de novo troca o valor', async () => {
    await repo.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 4 })
    await repo.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 6 })
    await repo.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-04', valor: 7 })
    expect((await repo.listarNotas()).map((x) => `${x.data} ${x.valor}`)).toEqual(['2026-11-03 6', '2026-11-04 7'])
  })

  it('apagar o protocolo apaga as notas dele', async () => {
    await repo.salvarProtocolo(prot, [])
    await repo.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 4 })
    await repo.salvarNota({ protocoloId: 'p2', escalaId: 'e2', data: '2026-11-03', valor: 4 })
    await repo.apagarProtocolo('p1')
    expect((await repo.listarNotas()).map((x) => x.protocoloId)).toEqual(['p2'])
  })
})

describe('backup dos dados novos', () => {
  it('exporta e importa meta, dados da pessoa, acompanhar, escalas, notas e local da dose', async () => {
    const escalas = [{ id: 'e1', nome: 'Pele', dezMelhor: true }, { id: 'e2', nome: 'Dor', dezMelhor: false }]
    await repo.salvarProtocolo(prot, [])
    await repo.atualizarProtocolo('p1', { acompanhar: { peso: false, fotos: true }, escalas })
    await repo.salvarNota({ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 7 })
    await repo.registrarAplicacao(dose)
    await repo.setConfig('metaPesoKg', 86)
    await repo.setConfig('pessoa', { nome: 'Ana', nascimento: '1990-05-01', alturaCm: 165, sexo: 'feminino' })
    const texto = JSON.stringify(await montarBackup(repo, false))

    const outro = criarRepo(new BancoLocal(`destino-${n++}`))
    await aplicarBackup(outro, lerBackup(texto))
    const p = (await outro.obterProtocolo('p1'))!.protocolo
    expect(p.acompanhar).toEqual({ peso: false, fotos: true })
    expect(p.escalas).toEqual(escalas)
    expect(await outro.listarNotas()).toMatchObject([{ protocoloId: 'p1', escalaId: 'e1', data: '2026-11-03', valor: 7 }])
    expect((await outro.listarAplicacoes())[0].local).toBe('Abdômen esq.')
    expect(await outro.getConfig('metaPesoKg')).toBe(86)
    expect(await outro.getConfig('pessoa')).toEqual({ nome: 'Ana', nascimento: '1990-05-01', alturaCm: 165, sexo: 'feminino' })
  })

  it('backup antigo (formato 1, sem escalas, notas, meta nem pessoa) importa', async () => {
    const antigo = {
      app: 'peptide-tracker', formato: 1, exportadoEm: '2026-11-01T10:00:00.000Z',
      tabelas: { substancias: [], protocolos: [{ ...prot, cor: undefined }], itens: [], aplicacoes: [{ ...dose, local: undefined }], medicoes: [], frascos: [], config: [] },
      fotos: [],
    }
    await aplicarBackup(repo, lerBackup(JSON.stringify(antigo)))
    const p = (await repo.obterProtocolo('p1'))!.protocolo
    expect(p.escalas).toBeUndefined()
    expect(p.acompanhar).toBeUndefined()
    expect(await repo.listarNotas()).toEqual([])
    expect(await repo.getConfig('metaPesoKg')).toBeUndefined()
  })

  it('nota fora de 0 a 10 ou meta inválida: nota recusa o arquivo, meta é ignorada', async () => {
    const base = JSON.parse(JSON.stringify(await montarBackup(repo, false)))
    const ruim = { ...base, tabelas: { ...base.tabelas, notas: [{ id: 'n', protocoloId: 'p', escalaId: 'e', data: '2026-11-03', valor: 11 }] } }
    expect(() => lerBackup(JSON.stringify(ruim))).toThrow()
    const meta = { ...base, tabelas: { ...base.tabelas, config: [{ chave: 'metaPesoKg', valor: -3 }, { chave: 'pessoa', valor: { alturaCm: 'alto' } }] } }
    expect(lerBackup(JSON.stringify(meta)).arquivo.tabelas.config).toEqual([])
  })
})
