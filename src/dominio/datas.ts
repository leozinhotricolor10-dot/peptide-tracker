// Utilitários de data no horário local do aparelho (sem bibliotecas).
// Em português os textos são montados aqui; em inglês vêm do Intl (en-US: 12/07/2026, Oct 5).
import { idioma, t } from '../i18n.ts'

const emIngles = () => idioma() === 'en'
const intl = (dia: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', o).format(parseDia(dia))

export function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Date -> 'AAAA-MM-DD' (local) */
export function diaDe(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Date -> 'HH:MM' (local) */
export function horaDe(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 'AAAA-MM-DD' -> Date à meia-noite local */
export function parseDia(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** 'AAAA-MM-DD' + 'HH:MM' -> Date local */
export function instante(dia: string, hora: string): Date {
  const [h, mi] = hora.split(':').map(Number)
  const d = parseDia(dia)
  d.setHours(h, mi, 0, 0)
  return d
}

export function somaDias(dia: string, n: number): string {
  const d = parseDia(dia)
  d.setDate(d.getDate() + n)
  return diaDe(d)
}

/** Diferença em dias de calendário (b - a), robusta a horário de verão. */
export function difDias(a: string, b: string): number {
  const da = parseDia(a)
  const db = parseDia(b)
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate())
  return Math.round((ub - ua) / 86400000)
}

export function diaSemana(dia: string): number {
  return parseDia(dia).getDay()
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export function nomeMes(m: number): string {
  return emIngles() ? intl(`2000-${pad(m + 1)}-01`, { month: 'long' }) : MESES[m]
}

/** 'dom' / 'Sun' (0 = domingo) */
export function diaCurto(d: number): string {
  return emIngles() ? intl(`2000-01-${pad(2 + d)}`, { weekday: 'short' }) : SEMANA_CURTA[d]
}

/** 'Quarta, 4 de novembro' / 'Wednesday, November 4' */
export function dataLonga(dia: string): string {
  if (emIngles()) return intl(dia, { weekday: 'long', month: 'long', day: 'numeric' })
  const d = parseDia(dia)
  return `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`
}

/** '4 de novembro' / 'November 4' */
export function dataMedia(dia: string): string {
  if (emIngles()) return intl(dia, { month: 'long', day: 'numeric' })
  const d = parseDia(dia)
  return `${d.getDate()} de ${MESES[d.getMonth()]}`
}

/** '04/11' / '11/04' */
export function dataCurta(dia: string): string {
  if (emIngles()) return intl(dia, { month: '2-digit', day: '2-digit' })
  const d = parseDia(dia)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}

/** '04/11/2026' / '11/04/2026' */
export function dataBr(dia: string): string {
  if (emIngles()) return intl(dia, { month: '2-digit', day: '2-digit', year: 'numeric' })
  const d = parseDia(dia)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** '5 out' / 'Oct 5' */
export function dataEixo(dia: string): string {
  if (emIngles()) return intl(dia, { month: 'short', day: 'numeric' })
  const d = parseDia(dia)
  return `${d.getDate()} ${MESES_CURTOS[d.getMonth()]}`
}

/** '14/out' / 'Oct 14' (formato dos cartões de protocolo e frasco) */
export function dataDiaMes(dia: string): string {
  if (emIngles()) return intl(dia, { month: 'short', day: 'numeric' })
  const d = parseDia(dia)
  return `${d.getDate()}/${MESES_CURTOS[d.getMonth()]}`
}

/** '9 a 15 de nov' / 'Nov 9 – 15' */
export function intervaloDias(a: string, b: string): string {
  if (emIngles()) return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).formatRange(parseDia(a), parseDia(b))
  const [da, db] = [dataDiaMes(a).split('/'), dataDiaMes(b).split('/')]
  return da[1] === db[1] ? `${da[0]} a ${db[0]} de ${db[1]}` : `${da[0]} de ${da[1]} a ${db[0]} de ${db[1]}`
}

/** 'Hoje', 'Amanhã', 'Ontem' ou 'Sábado' / '12/11' */
export function diaRelativo(dia: string, hoje: string): string {
  const dif = difDias(hoje, dia)
  if (dif === 0) return t('Hoje')
  if (dif === 1) return t('Amanhã')
  if (dif === -1) return t('Ontem')
  if (dif > 1 && dif < 7) return emIngles() ? intl(dia, { weekday: 'long' }) : SEMANA[diaSemana(dia)]
  return dataCurta(dia)
}

export function hojeStr(): string {
  return diaDe(new Date())
}
