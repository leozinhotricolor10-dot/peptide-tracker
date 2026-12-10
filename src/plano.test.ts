// Freemium: o site fica sempre liberado; no app Android o grátis tem 1 protocolo ativo (encerrados não
// contam) e nada que já existe é travado, nem o que chega por backup antigo. O plano vem da loja,
// nunca de um arquivo de backup.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BancoLocal } from './dados/db.ts'
import { criarRepo } from './dados/repo.ts'
import { aplicarBackup, lerBackup, montarBackup } from './dados/backup.ts'
import type { Protocolo } from './dominio/tipos.ts'
import { ultimos30, type Relatorio } from './dominio/relatorio.ts'
import { ehApp, planoDasCompras, podeCriarProtocolo, temAcesso, type EstadoPlano, type Recurso } from './plano.ts'

const HOJE = '2026-12-09'
const prot = (id: string, p: Partial<Protocolo> = {}): Protocolo => ({ id, inicio: '2026-11-01', estado: 'ativo', lembretes: false, criadoEm: '2026-11-01T00:00:00', ...p })
const RECURSOS: Recurso[] = ['protocolos-ilimitados', 'relatorio-completo', 'antes-depois']
const SITE: EstadoPlano = { app: false }
const GRATIS: EstadoPlano = { app: true }
const PAGO: EstadoPlano = { app: true, plano: { tipo: 'anual', em: '2026-12-09T10:00:00Z' } }

describe('onde o limite vale', () => {
  it('app Android: referrer android-app:// na 1ª carga ou a marca da sessão', () => {
    expect(ehApp('android-app://io.github.leozinhotricolor10dot.peptracker/', null)).toBe(true)
    expect(ehApp('', '1')).toBe(true) // recarregou dentro do app: o referrer some, a marca fica
  })

  it('site (navegador comum): sem referrer do app e sem marca', () => {
    for (const r of ['', 'https://www.google.com/', 'https://leozinhotricolor10-dot.github.io/peptide-tracker/']) expect(ehApp(r, null)).toBe(false)
  })

  it('site: tudo liberado, mesmo sem plano e com vários protocolos ativos', () => {
    for (const r of RECURSOS) expect(temAcesso(r, SITE)).toBe(true)
    expect(podeCriarProtocolo(SITE, [prot('a'), prot('b'), prot('c')], HOJE)).toBe(true)
  })
})

describe('limite de 1 protocolo ativo no grátis (app)', () => {
  it('sem nenhum ativo, cria o primeiro', () => {
    expect(podeCriarProtocolo(GRATIS, [], HOJE)).toBe(true)
  })

  it('com 1 ativo (ou pausado), criar outro pede o Pago', () => {
    expect(podeCriarProtocolo(GRATIS, [prot('a')], HOJE)).toBe(false)
    expect(podeCriarProtocolo(GRATIS, [prot('a', { estado: 'pausado' })], HOJE)).toBe(false)
  })

  it('encerrados e terminados não contam', () => {
    const fora = [prot('a', { estado: 'encerrado', encerradoEm: '2026-11-30' }), prot('b', { fim: '2026-11-30' })]
    expect(podeCriarProtocolo(GRATIS, fora, HOJE)).toBe(true)
  })

  it('com o Pago, cria quantos quiser e tem tudo', () => {
    expect(podeCriarProtocolo(PAGO, [prot('a'), prot('b')], HOJE)).toBe(true)
    for (const r of RECURSOS) expect(temAcesso(r, PAGO)).toBe(true)
    for (const r of RECURSOS) expect(temAcesso(r, GRATIS)).toBe(false)
  })
})

describe('quem já usa não perde nada', () => {
  it('protocolos antigos (vários ativos) ficam como estão: só criar um novo pede o Pago', () => {
    const antigos = [prot('a'), prot('b'), prot('c')]
    expect(podeCriarProtocolo(GRATIS, antigos, HOJE)).toBe(false)
    // nenhuma regra recebe um protocolo existente: ver, registrar, editar, pausar e encerrar não passam pelo plano
  })

  it('backup feito antes da mudança: os protocolos voltam todos; o plano e a data do limite do aparelho ficam; plano do arquivo é ignorado', async () => {
    const site = criarRepo(new BancoLocal('plano-site'))
    await site.db.protocolos.bulkAdd([prot('a'), prot('b'), prot('c')])
    // arquivo adulterado tentando trazer o Pago
    const arq = JSON.parse(JSON.stringify(await montarBackup(site, false)))
    arq.tabelas.config.push({ chave: 'plano', valor: { tipo: 'vitalicio', em: '2026-01-01T00:00:00Z' } })
    expect(arq.tabelas.config.some((c: { chave: string }) => c.chave === 'limiteDesde')).toBe(false)

    const app = criarRepo(new BancoLocal('plano-app'))
    await app.setConfig('limiteDesde', '2026-12-01T00:00:00Z')
    await aplicarBackup(app, lerBackup(JSON.stringify(arq)))
    expect((await app.listarProtocolos()).map((p) => p.id).sort()).toEqual(['a', 'b', 'c'])
    expect(await app.getConfig('limiteDesde')).toBe('2026-12-01T00:00:00Z')
    expect(await app.getConfig('plano')).toBeUndefined()

    // quem tinha o Pago no aparelho não perde ao restaurar
    await app.setConfig('plano', { tipo: 'mensal', em: '2026-12-09T00:00:00Z' })
    await aplicarBackup(app, lerBackup(JSON.stringify(arq)))
    expect((await app.getConfig('plano'))?.tipo).toBe('mensal')
  })

  it('o plano e a data do limite não vão no backup', async () => {
    const r = criarRepo(new BancoLocal('plano-local'))
    await r.setConfig('plano', { tipo: 'anual', em: '2026-12-09T00:00:00Z' })
    await r.setConfig('limiteDesde', '2026-12-01T00:00:00Z')
    const chaves = (await montarBackup(r, false)).tabelas.config.map((c) => c.chave)
    expect(chaves).not.toContain('plano')
    expect(chaves).not.toContain('limiteDesde')
  })
})

describe('loja', () => {
  it('plano das compras: o maior vence; sem compra, grátis', () => {
    expect(planoDasCompras([{ itemId: 'pep_mensal' }, { itemId: 'pep_vitalicio' }])).toBe('vitalicio')
    expect(planoDasCompras([{ itemId: 'pep_anual' }])).toBe('anual')
    expect(planoDasCompras([{ itemId: 'outro' }])).toBeUndefined()
    expect(planoDasCompras([])).toBeUndefined()
  })
})

describe('resumo grátis do relatório', () => {
  it('aderência só dos últimos 30 dias', () => {
    const casas = [
      { dia: '2026-10-01', status: 'perdida' as const },
      { dia: '2026-11-09', status: 'perdida' as const }, // 31 dias antes de 09/12: fora
      { dia: '2026-11-10', status: 'feita' as const },
      { dia: '2026-12-09', status: 'pulada' as const },
    ]
    const r = { ate: HOJE, casas } as unknown as Relatorio
    expect(ultimos30(r)).toEqual({ casas: casas.slice(2), feitas: 1, previstas: 2, percentual: 50 })
  })
})
