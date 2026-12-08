/// <reference types="node" />
// Dicionário pt/en: toda frase usada nas telas tem tradução, com os mesmos {campos}, e o inglês
// segue a mesma regra do português (o app só registra; nada soa como instrução de dose).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { EN, definirIdioma, idioma, t, tSe } from './i18n.ts'
import { fmtNum } from './dominio/calculos.ts'
import { dataBr } from './dominio/datas.ts'

const RAIZ = join(import.meta.dirname, '.')

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return arquivos(p)
    return /\.tsx?$/.test(n) && !/\.test\.ts$/.test(n) && n !== 'i18n.ts' ? [p] : []
  })
}

const campos = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

/** Formas que soariam como instrução de dose em inglês (palavra inteira). */
const PROIBIDOS_EN = ['draw', 'pull', 'inject', 'administer', 'take', 'takes', 'recommended', 'we recommend', 'ideal', 'should', 'must']

afterEach(() => definirIdioma('pt'))

describe('dicionário pt/en', () => {
  it('toda chave usada em t() no código existe em pt (a própria chave) e em en', () => {
    const usadas = new Set<string>()
    for (const arq of arquivos(RAIZ)) {
      for (const m of readFileSync(arq, 'utf8').matchAll(/\b(?:t|tr)\('((?:[^'\\]|\\.)*)'/g)) usadas.add(m[1])
    }
    expect(usadas.size).toBeGreaterThan(1000)
    const faltam = [...usadas].filter((k) => !(k in EN))
    expect(faltam).toEqual([])
  })

  it('toda tradução tem texto e os mesmos {campos} da frase em pt', () => {
    for (const [pt, en] of Object.entries(EN)) {
      expect(en.trim(), pt).not.toBe('')
      expect(campos(en), pt).toEqual(campos(pt))
    }
  })

  it('o inglês não soa como instrução de dose', () => {
    const problemas = Object.values(EN).filter((en) => PROIBIDOS_EN.some((p) => new RegExp(`(^|[^\\p{L}])${p}($|[^\\p{L}])`, 'iu').test(en)))
    expect(problemas).toEqual([])
  })

  it('t() troca de idioma, preenche {campos} e esconde o |contexto em pt', () => {
    expect(idioma()).toBe('pt')
    expect(t('Passo {n} de {total}', { n: 1, total: 2 })).toBe('Passo 1 de 2')
    expect(t('Depois|adiar')).toBe('Depois')
    definirIdioma('en')
    expect(t('Passo {n} de {total}', { n: 1, total: 2 })).toBe('Step 1 of 2')
    expect(t('Depois|adiar')).toBe('Later')
    expect(t('Depois')).toBe('After')
  })

  it('tSe traduz só as opções fixas gravadas (local, motivo) e deixa o resto como está', () => {
    definirIdioma('en')
    expect(tSe('Abdômen esq.')).toBe('Abdomen L')
    expect(tSe('Atrás do joelho')).toBe('Atrás do joelho')
  })

  it('datas e números seguem o idioma', () => {
    expect(dataBr('2026-12-07')).toBe('07/12/2026')
    expect(fmtNum(87.8, 1)).toBe('87,8')
    definirIdioma('en')
    expect(dataBr('2026-12-07')).toBe('12/07/2026')
    expect(fmtNum(87.8, 1)).toBe('87.8')
  })
})
