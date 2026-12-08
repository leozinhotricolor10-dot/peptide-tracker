// Banco local (IndexedDB via Dexie). Só o repositório (repo.ts) e o backup importam este arquivo:
// a UI fala com o repositório, para dar para trocar por sincronização no futuro.
import { Dexie, type EntityTable } from 'dexie'
import { atribuirCores } from '../dominio/cores.ts'
import type { Aplicacao, ConfigItem, Foto, Frasco, ItemProtocolo, Medicao, NotaEscala, Protocolo, Substancia } from '../dominio/tipos.ts'

export class BancoLocal extends Dexie {
  substancias!: EntityTable<Substancia, 'id'>
  protocolos!: EntityTable<Protocolo, 'id'>
  itens!: EntityTable<ItemProtocolo, 'id'>
  aplicacoes!: EntityTable<Aplicacao, 'id'>
  medicoes!: EntityTable<Medicao, 'id'>
  fotos!: EntityTable<Foto, 'id'>
  frascos!: EntityTable<Frasco, 'id'>
  config!: EntityTable<ConfigItem, 'chave'>
  notas!: EntityTable<NotaEscala, 'id'>

  constructor(nome = 'peptide-tracker') {
    super(nome)
    this.version(1).stores({
      substancias: 'id, nome, listaId',
      protocolos: 'id, estado, inicio',
      itens: 'id, protocoloId, substanciaId',
      aplicacoes: 'id, protocoloId, itemId, substanciaId, frascoId, dataHora, previsto',
      medicoes: 'id, data',
      fotos: 'id, data, angulo',
      frascos: 'id, substanciaId, status',
      config: 'chave',
    })
    // v2: cada protocolo ganha uma cor própria (os que já existem recebem cores diferentes entre si).
    this.version(2)
      .stores({})
      .upgrade(async (tx) => {
        const tabela = tx.table<Protocolo, string>('protocolos')
        const todos = await tabela.toArray()
        const comCor = atribuirCores(todos)
        await tabela.bulkPut(comCor)
      })
    // v3: o app passou a ter um tema só (claro); a escolha antiga de tema (Preto, Índigo, Claro,
    // Automático) não serve mais e sai do banco (assim também não vai para backups novos).
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        await tx.table<ConfigItem, string>('config').delete('tema')
      })
    // v4: notas das escalas pessoais (0 a 10) ganham tabela própria. Nada a converter: as tabelas
    // antigas ficam como estão (escalas, "acompanhar", meta de peso e dados da pessoa são campos opcionais).
    this.version(4).stores({ notas: 'id, protocoloId, escalaId, data' })
  }
}

export const TABELAS = ['substancias', 'protocolos', 'itens', 'aplicacoes', 'medicoes', 'fotos', 'frascos', 'config', 'notas'] as const
export type NomeTabela = (typeof TABELAS)[number]

export const db = new BancoLocal()
