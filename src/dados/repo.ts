// Repositório: única porta de entrada para ler e gravar dados. A UI não conhece o Dexie.
// Hoje grava no IndexedDB do aparelho; no futuro dá para trocar por uma versão com sincronização.
import type { BancoLocal } from './db.ts'
import { TABELAS } from './db.ts'
import type {
  Aplicacao,
  Foto,
  Frasco,
  ItemProtocolo,
  Medicao,
  NotaEscala,
  Pessoa,
  Protocolo,
  Substancia,
} from '../dominio/tipos.ts'
import type { Sugestao } from '../dominio/sugestoes.ts'
import { normalizar } from '../dominio/sugestoes.ts'
import { hojeStr } from '../dominio/datas.ts'
import { fecharPausa } from '../dominio/agenda.ts'
import { corValida, proximaCor } from '../dominio/cores.ts'
import { t, type Idioma } from '../i18n.ts'
import type { Plano } from '../plano.ts'

export function novoId(): string {
  return crypto.randomUUID()
}

export const EVENTO_ARMAZENAMENTO_CHEIO = 'pt:armazenamento-cheio'

export function ehCotaCheia(e: unknown): boolean {
  let atual: unknown = e
  for (let i = 0; i < 4 && atual; i++) {
    const nome = (atual as { name?: string }).name ?? ''
    if (nome.includes('Quota')) return true
    atual = (atual as { inner?: unknown }).inner
  }
  return false
}

/** Teto de uma gravação. Passou disso, o app avisa em vez de deixar o botão "morto". */
export const TETO_GRAVACAO_MS = 10_000

/** A gravação não terminou no teto (ex.: o app aberto em outra janela/aba segurando o banco). */
export class BancoDemorou extends Error {
  constructor() {
    super('A gravação não terminou a tempo')
    this.name = 'BancoDemorou'
  }
}

/** Espera `p`, mas no máximo `ms`: depois disso rejeita com BancoDemorou. */
export function comTeto<T>(p: Promise<T>, ms = TETO_GRAVACAO_MS): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined
  const teto = new Promise<never>((_, falha) => {
    t = setTimeout(() => falha(new BancoDemorou()), ms)
  })
  return Promise.race([p, teto]).finally(() => clearTimeout(t))
}

/** Texto em pt-BR para qualquer falha ao gravar (nunca falhar calado). */
export function mensagemDeErro(e: unknown): string {
  if (e instanceof BancoDemorou) return t('O aparelho está demorando para gravar. Se o app estiver aberto em outra janela ou aba, feche-a e tente de novo. Se continuar, feche e abra o app.')
  if (ehCotaCheia(e)) return t('O espaço do app neste aparelho acabou. Nada do que já estava salvo foi perdido.')
  return t('Não deu para gravar. Tente de novo; se continuar, feche e abra o app.')
}

async function gravando<T>(fn: () => Promise<T>, teto = TETO_GRAVACAO_MS): Promise<T> {
  try {
    return await comTeto(fn(), teto)
  } catch (e) {
    if (ehCotaCheia(e) && typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_ARMAZENAMENTO_CHEIO))
    throw e
  }
}

/** O que foi apagado junto com um frasco, para poder desfazer. */
export interface FrascoApagado {
  frasco: Frasco
  aplicacoes: string[]
  itens: string[]
}

export interface ConfigMapa {
  aceite: { versao: string; em: string }
  /** Gravado pelo primeiro acesso antigo (instalar + lembretes) e ao restaurar backup: marca usuário antigo. */
  onboarding: boolean
  /** Pedido de avisos depois do primeiro protocolo (primeiro acesso curto). */
  pedidoAvisos: 'pendente' | 'respondido'
  /** Convite para instalar depois do primeiro registro de dose. */
  conviteInstalar: 'respondido'
  canais: { agenda: boolean; notificacao: boolean }
  ultimoBackup: string
  backupAdiadoAte: string
  /** Resumo dos dados no último backup (fica no aparelho, não vai no arquivo). */
  backupImpressao: string
  primeiroUso: string
  reativarAvisos: boolean
  sugestoesVersao: number
  notificados: string[]
  agendaGeradaEm: string
  avisoVencimentoDias: number
  /** Dados da pessoa (cabeçalho do relatório), todos opcionais. */
  pessoa: Pessoa
  /** Meta de peso que a pessoa definiu (o app não sugere). */
  metaPesoKg: number
  /** Idioma da interface escolhido em Configurações (fica no aparelho, não vai no backup). */
  idioma: Idioma
  /** Último status da loja (só no app Android; sem ele, grátis). Fica no aparelho, não vai no backup. */
  plano: Plano
  /** Quando o limite do grátis entrou neste aparelho (1ª abertura no app Android). Fica no aparelho. */
  limiteDesde: string
}

export interface UsoSubstancia {
  protocolos: number
  protocolosAtivos: string[]
  frascos: number
  aplicacoes: number
}

export interface Contagens {
  protocolos: number
  aplicacoes: number
  medicoes: number
  fotos: number
  frascos: number
  substancias: number
}

export function criarRepo(db: BancoLocal) {
  const repo = {
    db,

    // ---------- config ----------
    async getConfig<K extends keyof ConfigMapa>(chave: K): Promise<ConfigMapa[K] | undefined> {
      const it = await db.config.get(chave)
      return it?.valor as ConfigMapa[K] | undefined
    },
    async setConfig<K extends keyof ConfigMapa>(chave: K, valor: ConfigMapa[K]): Promise<void> {
      await gravando(() => db.config.put({ chave, valor }))
    },
    async delConfig(chave: keyof ConfigMapa): Promise<void> {
      await gravando(() => db.config.delete(chave))
    },

    // ---------- substâncias ----------
    listarSubstancias(): Promise<Substancia[]> {
      return db.substancias.toArray()
    },
    async criarSubstancia(dados: Omit<Substancia, 'id' | 'criadaEm' | 'arquivada'> & { arquivada?: boolean }): Promise<Substancia> {
      const s: Substancia = { arquivada: false, ...dados, nome: dados.nome.trim(), id: novoId(), criadaEm: new Date().toISOString() }
      await gravando(() => db.substancias.add(s))
      return s
    },
    async atualizarSubstancia(s: Substancia): Promise<void> {
      await gravando(() => db.substancias.put({ ...s, nome: s.nome.trim() }))
    },
    /** Usa um nome da lista: reaproveita a cópia que a pessoa já tem ou cria uma (origem = lista). */
    async usarSugestao(sug: Sugestao): Promise<Substancia> {
      const existente = await db.substancias.where('listaId').equals(sug.id).first()
      if (existente) {
        if (existente.arquivada) await gravando(() => db.substancias.update(existente.id, { arquivada: false }))
        return { ...existente, arquivada: false }
      }
      return repo.criarSubstancia({ nome: sug.nome, tipo: sug.tipo, origem: 'lista', listaId: sug.id, componentes: sug.tipo === 'blend' ? [] : undefined })
    },
    /** Acha substância da pessoa pelo nome (ignorando acento/hífen) ou cria uma nova. */
    async substanciaPorNome(nome: string, tipo: Substancia['tipo'] = 'simples'): Promise<Substancia> {
      const alvo = normalizar(nome)
      const todas = await db.substancias.toArray()
      const achou = todas.find((s) => normalizar(s.nome) === alvo && s.tipo === tipo)
      if (achou) return achou
      return repo.criarSubstancia({ nome, tipo, origem: 'usuario', componentes: tipo === 'blend' ? [] : undefined })
    },
    async usoSubstancia(id: string): Promise<UsoSubstancia> {
      const itens = await db.itens.where('substanciaId').equals(id).toArray()
      const protIds = [...new Set(itens.map((i) => i.protocoloId))]
      const prots = (await db.protocolos.bulkGet(protIds)).filter(Boolean) as Protocolo[]
      return {
        protocolos: prots.length,
        protocolosAtivos: prots.filter((p) => p.estado !== 'encerrado').map((p) => p.id),
        frascos: await db.frascos.where('substanciaId').equals(id).count(),
        aplicacoes: await db.aplicacoes.where('substanciaId').equals(id).count(),
      }
    },
    async arquivarSubstancia(id: string, arquivada = true): Promise<void> {
      await gravando(() => db.substancias.update(id, { arquivada }))
    },
    /** Só apaga se não estiver em uso (protocolo, frasco ou registro). */
    async apagarSubstancia(id: string): Promise<void> {
      const uso = await repo.usoSubstancia(id)
      if (uso.protocolos || uso.frascos || uso.aplicacoes) throw new Error(t('Substância em uso: só pode ser arquivada'))
      await gravando(() => db.substancias.delete(id))
    },

    // ---------- protocolos ----------
    listarProtocolos(): Promise<Protocolo[]> {
      return db.protocolos.toArray()
    },
    listarItens(): Promise<ItemProtocolo[]> {
      return db.itens.toArray()
    },
    async obterProtocolo(id: string): Promise<{ protocolo: Protocolo; itens: ItemProtocolo[] } | undefined> {
      const protocolo = await db.protocolos.get(id)
      if (!protocolo) return undefined
      const itens = (await db.itens.where('protocoloId').equals(id).toArray()).sort((a, b) => a.ordem - b.ordem)
      return { protocolo, itens }
    },
    /**
     * Cria ou substitui o protocolo e suas linhas. Linhas removidas somem; registros antigos ficam.
     * Sem cor escolhida, ganha a próxima cor livre da paleta.
     * `frascosNovos` (id da linha -> frasco): frascos informados na calculadora, que entram no Estoque
     * já ligados à linha, na MESMA transação (ou salva tudo, ou nada).
     */
    async salvarProtocolo(p: Protocolo, itens: ItemProtocolo[], frascosNovos: Record<string, Omit<Frasco, 'id' | 'criadoEm'>> = {}): Promise<{ frascos: Frasco[] }> {
      return gravando(() =>
        db.transaction('rw', db.protocolos, db.itens, db.frascos, async () => {
          const nome = p.nome?.trim()
          let cor = corValida(p.cor) ? p.cor : undefined
          if (!cor) {
            const antiga = (await db.protocolos.get(p.id))?.cor
            cor = corValida(antiga) ? antiga : proximaCor((await db.protocolos.toArray()).filter((x) => x.id !== p.id).map((x) => x.cor))
          }
          await db.protocolos.put({ ...p, nome: nome ? nome : undefined, cor })
          const criados: Frasco[] = []
          const ligados = itens.map((i) => {
            const novo = frascosNovos[i.id]
            if (!novo) return i
            const fr: Frasco = { ...novo, id: novoId(), criadoEm: new Date().toISOString() }
            criados.push(fr)
            return { ...i, frascoId: fr.id }
          })
          if (criados.length) await db.frascos.bulkAdd(criados)
          const atuais = await db.itens.where('protocoloId').equals(p.id).primaryKeys()
          const manter = new Set(ligados.map((i) => i.id))
          await db.itens.bulkDelete(atuais.filter((id) => !manter.has(id)))
          await db.itens.bulkPut(ligados.map((i, ordem) => ({ ...i, protocoloId: p.id, ordem })))
          return { frascos: criados }
        }),
      )
    },
    /** Liga um frasco a uma linha de protocolo (ex.: "Adicione o frasco" depois de criar o protocolo). */
    async ligarFrasco(itemId: string, frascoId: string): Promise<void> {
      await gravando(() => db.itens.update(itemId, { frascoId }))
    },
    async pausarProtocolo(id: string, ate?: string): Promise<void> {
      await gravando(() => db.protocolos.update(id, { estado: 'pausado', pausadoDesde: hojeStr(), pausadoAte: ate }))
    },
    /** Retoma. A pausa vai para o histórico (`pausas`), para os dias dela não aparecerem como perdidos. */
    async retomarProtocolo(id: string, hoje = hojeStr()): Promise<void> {
      await gravando(async () => {
        const p = await db.protocolos.get(id)
        if (!p) return
        const ate = p.pausadoAte && p.pausadoAte < hoje ? p.pausadoAte : hoje
        await db.protocolos.update(id, { estado: 'ativo', pausadoDesde: undefined, pausadoAte: undefined, pausas: fecharPausa(p, ate) })
      })
    },
    async encerrarProtocolo(id: string, hoje = hojeStr()): Promise<void> {
      await gravando(async () => {
        const p = await db.protocolos.get(id)
        if (!p) return
        const pausas = p.estado === 'pausado' ? fecharPausa(p, p.pausadoAte && p.pausadoAte < hoje ? p.pausadoAte : hoje) : p.pausas
        await db.protocolos.update(id, { estado: 'encerrado', encerradoEm: hoje, pausadoDesde: undefined, pausadoAte: undefined, pausas })
      })
    },
    /** Apaga o protocolo, suas linhas e todos os registros de dose dele. Frascos e substâncias ficam. */
    async apagarProtocolo(id: string): Promise<{ registros: number }> {
      return gravando(() =>
        db.transaction('rw', db.protocolos, db.itens, db.aplicacoes, db.notas, async () => {
          const registros = await db.aplicacoes.where('protocoloId').equals(id).delete()
          await db.notas.where('protocoloId').equals(id).delete()
          await db.itens.where('protocoloId').equals(id).delete()
          await db.protocolos.delete(id)
          return { registros }
        }),
      )
    },
    /** Muda só o "acompanhar" e as escalas do protocolo (as linhas e o resto ficam). */
    async atualizarProtocolo(id: string, campos: Pick<Protocolo, 'acompanhar' | 'escalas'>): Promise<void> {
      await gravando(() => db.protocolos.update(id, campos))
    },
    async lembretesProtocolo(id: string, ligado: boolean): Promise<void> {
      await gravando(() => db.protocolos.update(id, { lembretes: ligado }))
    },
    /** Pausas com data vencida voltam a ativo (chamado ao abrir o app). */
    async normalizarPausas(hoje = hojeStr()): Promise<void> {
      const pausados = await db.protocolos.where('estado').equals('pausado').toArray()
      for (const p of pausados) if (p.pausadoAte && p.pausadoAte <= hoje) await repo.retomarProtocolo(p.id, hoje)
    },

    // ---------- aplicações ----------
    listarAplicacoes(): Promise<Aplicacao[]> {
      return db.aplicacoes.toArray()
    },
    async registrarAplicacao(a: Omit<Aplicacao, 'id'> & { id?: string }): Promise<Aplicacao> {
      const ap: Aplicacao = { ...a, id: a.id ?? novoId() }
      await gravando(() =>
        db.transaction('rw', db.aplicacoes, async () => {
          // um registro por horário previsto: registrar de novo substitui o anterior
          if (ap.previsto) {
            const antigos = await db.aplicacoes.where('previsto').equals(ap.previsto).filter((x) => x.itemId === ap.itemId && x.id !== ap.id).primaryKeys()
            await db.aplicacoes.bulkDelete(antigos)
          }
          await db.aplicacoes.put(ap)
        }),
      )
      return ap
    },
    async apagarAplicacao(id: string): Promise<Aplicacao | undefined> {
      return gravando(async () => {
        const a = await db.aplicacoes.get(id)
        await db.aplicacoes.delete(id)
        return a
      })
    },
    async restaurarAplicacao(a: Aplicacao): Promise<void> {
      await gravando(() => db.aplicacoes.put(a))
    },

    // ---------- notas das escalas ----------
    listarNotas(): Promise<NotaEscala[]> {
      return db.notas.orderBy('data').toArray()
    },
    /** Uma nota por escala por dia: gravar de novo no mesmo dia troca o valor. */
    async salvarNota(n: Omit<NotaEscala, 'id'>): Promise<NotaEscala> {
      return gravando(() =>
        db.transaction('rw', db.notas, async () => {
          const antiga = await db.notas.where('escalaId').equals(n.escalaId).filter((x) => x.data === n.data).first()
          const nota: NotaEscala = { ...n, id: antiga?.id ?? novoId() }
          await db.notas.put(nota)
          return nota
        }),
      )
    },

    // ---------- medições e fotos ----------
    listarMedicoes(): Promise<Medicao[]> {
      return db.medicoes.orderBy('data').toArray()
    },
    async salvarMedicao(m: Omit<Medicao, 'id'> & { id?: string }): Promise<Medicao> {
      const med: Medicao = { ...m, id: m.id ?? novoId() }
      await gravando(() => db.medicoes.put(med))
      return med
    },
    async apagarMedicao(id: string): Promise<Medicao | undefined> {
      return gravando(async () => {
        const m = await db.medicoes.get(id)
        await db.medicoes.delete(id)
        return m
      })
    },
    async restaurarMedicao(m: Medicao): Promise<void> {
      await gravando(() => db.medicoes.put(m))
    },
    listarFotos(): Promise<Foto[]> {
      return db.fotos.orderBy('data').toArray()
    },
    async adicionarFoto(f: Omit<Foto, 'id'>): Promise<Foto> {
      const foto: Foto = { ...f, id: novoId() }
      await gravando(() => db.fotos.add(foto))
      return foto
    },
    async apagarFoto(id: string): Promise<void> {
      await gravando(() => db.fotos.delete(id))
    },

    // ---------- frascos ----------
    listarFrascos(): Promise<Frasco[]> {
      return db.frascos.toArray()
    },
    async salvarFrasco(f: Omit<Frasco, 'id' | 'criadoEm'> & { id?: string; criadoEm?: string }): Promise<Frasco> {
      const fr: Frasco = { ...f, id: f.id ?? novoId(), criadoEm: f.criadoEm ?? new Date().toISOString() }
      await gravando(() => db.frascos.put(fr))
      return fr
    },
    async statusFrasco(id: string, status: Frasco['status']): Promise<void> {
      await gravando(() => db.frascos.update(id, { status }))
    },
    /**
     * Apaga o frasco. Os registros de dose continuam no histórico, só deixam de apontar para ele;
     * as linhas de protocolo ligadas a ele também ficam sem frasco. Tudo ou nada (uma transação).
     * Devolve o que mudou (para desfazer) ou `undefined` se o frasco já não existia.
     */
    async apagarFrasco(id: string): Promise<FrascoApagado | undefined> {
      return gravando(() =>
        db.transaction('rw', db.frascos, db.aplicacoes, db.itens, async () => {
          const frasco = await db.frascos.get(id)
          if (!frasco) return undefined
          const aps = await db.aplicacoes.where('frascoId').equals(id).toArray()
          const its = (await db.itens.toArray()).filter((i) => i.frascoId === id)
          await db.aplicacoes.bulkPut(aps.map(({ frascoId: _, ...a }) => a))
          await db.itens.bulkPut(its.map(({ frascoId: _, ...i }) => i))
          await db.frascos.delete(id)
          return { frasco, aplicacoes: aps.map((a) => a.id), itens: its.map((i) => i.id) }
        }),
      )
    },
    /** Desfaz `apagarFrasco`: volta o frasco e religa os registros e linhas que ainda existirem. */
    async restaurarFrasco(r: FrascoApagado): Promise<void> {
      await gravando(() =>
        db.transaction('rw', db.frascos, db.aplicacoes, db.itens, async () => {
          await db.frascos.put(r.frasco)
          const aps = (await db.aplicacoes.bulkGet(r.aplicacoes)).filter((a): a is Aplicacao => !!a && !a.frascoId)
          await db.aplicacoes.bulkPut(aps.map((a) => ({ ...a, frascoId: r.frasco.id })))
          const its = (await db.itens.bulkGet(r.itens)).filter((i): i is ItemProtocolo => !!i && !i.frascoId)
          await db.itens.bulkPut(its.map((i) => ({ ...i, frascoId: r.frasco.id })))
        }),
      )
    },

    // ---------- geral ----------
    async contagens(): Promise<Contagens> {
      return {
        protocolos: await db.protocolos.count(),
        aplicacoes: await db.aplicacoes.count(),
        medicoes: await db.medicoes.count(),
        fotos: await db.fotos.count(),
        frascos: await db.frascos.count(),
        substancias: await db.substancias.count(),
      }
    },
    /** Apaga tudo deste aparelho, inclusive o aceite do aviso. */
    async apagarTudo(): Promise<void> {
      await gravando(() =>
        db.transaction('rw', TABELAS.map((t) => db.table(t)), async () => {
          for (const t of TABELAS) await db.table(t).clear()
        }),
      60_000,
      )
    },
  }
  return repo
}

export type Repo = ReturnType<typeof criarRepo>
