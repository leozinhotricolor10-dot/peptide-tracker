// Locais de aplicação: contagem por local (com o lado da pessoa) e os músculos do mapa de cada local.
// E/D é sempre o lado da PESSOA: na vista de frente, o lado esquerdo dela fica à direita de quem olha.
import { COSTAS, FRENTE, type Musculos } from './musculos.ts'
import type { Aplicacao } from './tipos.ts'

export type Regiao = 'abdomen' | 'coxa' | 'braco' | 'gluteo'
export type Lado = 'E' | 'D'

export interface ContagemLocal {
  /** texto gravado na dose, ex.: "Abdômen esq." */
  local: string
  regiao: Regiao | null
  lado: Lado | null
  n: number
}

const REGIOES: [RegExp, Regiao][] = [[/abd/i, 'abdomen'], [/coxa/i, 'coxa'], [/bra[cç]o/i, 'braco'], [/gl[uú]te/i, 'gluteo']]

/** Músculos (nomes da figura) pintados em cada região, por vista. */
const MUSCULOS: Record<Regiao, { frente: string[]; costas: string[] }> = {
  abdomen: { frente: ['abs', 'obliques'], costas: [] },
  coxa: { frente: ['quadriceps'], costas: [] },
  braco: { frente: ['front-deltoids'], costas: ['back-deltoids', 'triceps'] },
  gluteo: { frente: [], costas: ['gluteal'] },
}

export function lerLocal(local: string): { regiao: Regiao | null; lado: Lado | null } {
  return {
    regiao: REGIOES.find(([r]) => r.test(local))?.[1] ?? null,
    lado: /\besq/i.test(local) ? 'E' : /\bdir/i.test(local) ? 'D' : null,
  }
}

/** Doses feitas com local informado, contadas por local (mais usado primeiro). */
export function contarLocais(aplicacoes: Aplicacao[]): ContagemLocal[] {
  const n = new Map<string, number>()
  for (const a of aplicacoes) if (a.status === 'feita' && a.local) n.set(a.local, (n.get(a.local) ?? 0) + 1)
  return [...n.entries()].map(([local, c]) => ({ local, ...lerLocal(local), n: c })).sort((a, b) => b.n - a.n || a.local.localeCompare(b.local))
}

/** Lado da pessoa de um polígono da figura (viewBox 0 0 100 200), pelo centro dele. */
export function ladoDoPoligono(pontos: string, vista: 'frente' | 'costas'): Lado {
  const xs = pontos.split(' ').map((p) => Number(p.split(',')[0]))
  const direitaDeQuemOlha = xs.reduce((s, x) => s + x, 0) / xs.length > 50
  return (vista === 'frente') === direitaDeQuemOlha ? 'E' : 'D'
}

export interface Poligono {
  pontos: string
  /** doses no local deste polígono (0 = não pinta) */
  n: number
}

/** Polígonos de uma vista com a contagem de cada um (sem lado informado, conta nos dois lados). */
export function pintarVista(contagem: ContagemLocal[], vista: 'frente' | 'costas'): Poligono[] {
  const dados: Musculos = vista === 'frente' ? FRENTE : COSTAS
  return dados.flatMap(([musculo, pols]) =>
    pols.map((pontos) => {
      const lado = ladoDoPoligono(pontos, vista)
      const n = contagem.filter((c) => c.regiao && MUSCULOS[c.regiao][vista].includes(musculo) && (!c.lado || c.lado === lado)).reduce((s, c) => s + c.n, 0)
      return { pontos, n }
    }),
  )
}
