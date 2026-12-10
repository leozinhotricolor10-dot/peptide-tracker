// Chamada ao servidor que confirma compras: sem URL não chama; se falhar, o Pago local fica e a próxima
// abertura (iniciarLoja → atualizarPlano) tenta de novo; quando ele responde, a resposta dele vale.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repo } from '../dados/index.ts'
import { atualizarPlano } from './loja.ts'

const COMPRA = { itemId: 'pep_anual', purchaseToken: 'tok-1' }
const URL_SERVIDOR = 'https://exemplo.supabase.co/functions/v1/confirmar-compra'

beforeEach(async () => {
  await repo.delConfig('plano')
  vi.stubGlobal('window', { getDigitalGoodsService: async () => ({ getDetails: async () => [], listPurchases: async () => [COMPRA] }) })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('confirmação da compra no servidor', () => {
  it('sem URL: não chama o servidor e vale a loja', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await atualizarPlano()).toBe('anual')
    expect(f).not.toHaveBeenCalled()
  })

  it('servidor falha: não perde o Pago e a próxima abertura tenta de novo com o mesmo token', async () => {
    vi.stubEnv('VITE_CONFIRMAR_COMPRA', URL_SERVIDOR)
    const f = vi.fn().mockRejectedValueOnce(new TypeError('sem rede')).mockResolvedValueOnce(Response.json({ ok: false, ativo: false }, { status: 502 }))
    vi.stubGlobal('fetch', f)
    expect(await atualizarPlano()).toBe('anual')
    expect(await atualizarPlano()).toBe('anual') // 2ª abertura: servidor com erro, segue Pago
    expect((await repo.getConfig('plano'))?.tipo).toBe('anual')
    expect(f).toHaveBeenCalledTimes(2)
    expect(JSON.parse(f.mock.calls[1][1].body)).toEqual({ packageName: 'io.github.leozinhotricolor10dot.peptracker', productId: 'pep_anual', purchaseToken: 'tok-1', tipo: 'assinatura' })
  })

  it('servidor responde: confirma o Pago ou tira a compra que não vale', async () => {
    vi.stubEnv('VITE_CONFIRMAR_COMPRA', URL_SERVIDOR)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: true, ativo: true })))
    expect(await atualizarPlano()).toBe('anual')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: true, ativo: false })))
    expect(await atualizarPlano()).toBeNull()
    expect(await repo.getConfig('plano')).toBeUndefined()
  })
})
