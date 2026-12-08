// Gráficos do relatório do protocolo, em SVG próprio (sem biblioteca): mini tendência, casas de aderência,
// peso por semana × dose, escalas × dose e o mapa dos locais de aplicação. Só desenham o que a pessoa
// registrou; nenhum traz faixa "ideal" nem classificação. Azul do acento = feito/registrado.
import { useId } from 'react'
import { fmtNum } from '../dominio/calculos.ts'
import { dataEixo, difDias, nomeMes } from '../dominio/datas.ts'
import { pintarVista, type ContagemLocal } from '../dominio/locais.ts'
import type { Casa, Fase, SecaoEscala, Semana } from '../dominio/relatorio.ts'
import { t, tSe } from '../i18n.ts'

/** Mini linha de tendência (valores na ordem do tempo). */
export function Tendencia({ valores }: { valores: number[] }) {
  if (valores.length < 2) return <span className="text-sm text-fraco">—</span>
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  const pts = valores.map((v, k) => `${(2 + (k / (valores.length - 1)) * 76).toFixed(1)},${(max === min ? 10 : 3 + (1 - (v - min) / (max - min)) * 14).toFixed(1)}`).join(' ')
  return (
    <svg width="80" height="20" viewBox="0 0 80 20" aria-hidden="true" className="ml-auto block text-acento">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}


function Quadrado({ x, y, tam, status, rotulo }: { x: number; y: number; tam: number; status: Casa['status']; rotulo?: string }) {
  return (
    <g>
      <rect
        x={x + 0.75}
        y={y + 0.75}
        width={tam - 1.5}
        height={tam - 1.5}
        rx={tam / 5}
        className={status === 'feita' ? 'fill-acento' : status === 'pulada' ? 'fill-sup2 stroke-borda' : 'fill-sup stroke-erro'}
        strokeWidth={status === 'feita' ? 0 : 1.5}
        strokeDasharray={status === 'perdida' ? '3 2' : undefined}
      />
      {rotulo && (
        <text x={x + tam / 2} y={y + tam / 2 + 4} textAnchor="middle" fontSize="11" className={status === 'feita' ? 'fill-sobre-acento' : status === 'perdida' ? 'fill-erro' : 'fill-fraco'}>
          {rotulo}
        </text>
      )}
    </g>
  )
}

/** Aderência: uma casa por dose prevista (com o dia, agrupadas por mês); dose diária vira grade de quadrados (coluna = semana). */
export function Casas({ casas, diaria }: { casas: Casa[]; diaria: boolean }) {
  const perdidas = casas.filter((c) => c.status === 'perdida').length
  const puladas = casas.filter((c) => c.status === 'pulada').length
  const legenda = (
    <p className="m-0 mt-2 flex flex-wrap gap-x-3 text-sm text-fraco">
      <span><span className="text-acento">■</span> {t('feita')}</span>
      {puladas > 0 && <span><span className="text-borda">□</span> {t('pulada')} ({puladas})</span>}
      <span><span className="text-erro">▢</span> {t('não registrada')} ({perdidas})</span>
    </p>
  )
  if (!casas.length) return <p className="m-0 text-sm text-fraco">{t('Ainda não havia doses previstas no período.')}</p>
  if (diaria) {
    const T = 16
    const cols = Math.ceil(casas.length / 7)
    return (
      <div>
        <svg viewBox={`0 0 ${cols * T} ${7 * T}`} width={cols * T} className="block h-auto max-w-full" role="img" aria-label={t('{n} doses previstas, {p} sem registro', { n: casas.length, p: perdidas })}>
          {casas.map((c, k) => <Quadrado key={k} x={Math.floor(k / 7) * T} y={(k % 7) * T} tam={T} status={c.status} />)}
        </svg>
        {legenda}
      </div>
    )
  }
  const meses: { mes: string; casas: Casa[] }[] = []
  for (const c of casas) {
    const nm = nomeMes(Number(c.dia.slice(5, 7)) - 1)
    const mes = `${nm[0].toUpperCase()}${nm.slice(1)}${c.dia.slice(0, 4) !== casas[0].dia.slice(0, 4) ? ` ${c.dia.slice(0, 4)}` : ''}`
    if (meses[meses.length - 1]?.mes !== mes) meses.push({ mes, casas: [] })
    meses[meses.length - 1].casas.push(c)
  }
  return (
    <div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {meses.map((m) => (
          <div key={m.mes}>
            <div className="mb-1 text-sm text-fraco">{m.mes}</div>
            <svg viewBox={`0 0 ${m.casas.length * 34} 30`} width={m.casas.length * 34} height="30" className="block max-w-full" role="img" aria-label={`${m.mes}: ${t('{feitas} de {previstas} feitas', { feitas: m.casas.filter((c) => c.status === 'feita').length, previstas: m.casas.length })}`}>
              {m.casas.map((c, k) => <Quadrado key={k} x={k * 34} y={0} tam={30} status={c.status} rotulo={c.dia.slice(8, 10)} />)}
            </svg>
          </div>
        ))}
      </div>
      {legenda}
    </div>
  )
}

/** Faixa da dose no topo do gráfico, com a seta da troca (↑ subiu, ↓ desceu) e a linha vertical em cada troca. */
function FaixaDose({ fases, x0, x1, y, alto }: { fases: Fase[]; x0: (k: number) => number; x1: (k: number) => number; y: number; alto: number }) {
  return (
    <g>
      {fases.map((f, k) => {
        const a = x0(k)
        const b = x1(k)
        if (b - a < 1) return null
        const antes = fases[k - 1]
        const seta = antes && antes.unidade === f.unidade ? (f.valor > antes.valor ? ' ↑' : ' ↓') : ''
        const escura = k % 2 === 1
        return (
          <g key={k}>
            <rect x={a + 2} y={y} width={b - a - 4} height="20" rx="4" className={escura ? 'fill-acento' : 'fill-selecionado'} />
            <text x={(a + b) / 2} y={y + 14} textAnchor="middle" fontSize="12" fontWeight="600" className={escura ? 'fill-sobre-acento' : 'fill-acento'}>
              {b - a > 60 ? `${f.dose}${seta}` : ''}
            </text>
            {k > 0 && <line x1={a} x2={a} y1={y} y2={alto} className="stroke-texto" strokeWidth="1" strokeDasharray="3 3" />}
          </g>
        )
      })}
    </g>
  )
}

/** Peso por semana × dose: barras da variação semanal, faixa da dose no topo e a média de cada fase tracejada. */
export function SemanasDose({ semanas, fases, medias }: { semanas: Semana[]; fases: Fase[]; medias: { media: number | null }[] }) {
  const W = 540
  const H = 190
  const e = 52
  const topo = 34
  const base = H - 22
  const passo = (W - e) / semanas.length
  const maxAbs = Math.max(0.1, ...semanas.map((s) => Math.abs(s.variacao)), ...medias.map((m) => Math.abs(m.media ?? 0)))
  const temPos = semanas.some((s) => s.variacao > 0)
  const temNeg = semanas.some((s) => s.variacao < 0)
  const zero = temPos && temNeg ? (topo + base) / 2 : temPos ? base - 14 : topo + 14
  const escala = (temPos && temNeg ? (base - topo) / 2 - 14 : base - topo - 28) / maxAbs
  const y = (v: number) => zero - v * escala
  const xFase0 = (k: number) => { const i = semanas.findIndex((s) => s.fase === k); return i < 0 ? 0 : e + i * passo }
  const xFase1 = (k: number) => { const i = semanas.map((s) => s.fase).lastIndexOf(k); return i < 0 ? 0 : e + (i + 1) * passo }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={t('Variação do peso por semana, com a dose registrada em cada fase')}>
      <line x1={e} x2={W} y1={zero} y2={zero} className="stroke-borda" />
      <text x={e - 6} y={zero + 4} textAnchor="end" fontSize="12" className="fill-fraco">0 kg</text>
      <FaixaDose fases={fases} x0={xFase0} x1={xFase1} y={4} alto={base} />
      {semanas.map((s, k) => {
        const x = e + k * passo
        const yv = y(s.variacao)
        return (
          <g key={s.fim}>
            <rect x={x + passo * 0.2} y={Math.min(yv, zero)} width={passo * 0.6} height={Math.max(1, Math.abs(yv - zero))} rx="3" className="fill-acento" fillOpacity={s.fase % 2 === 1 ? 1 : 0.4} />
            {passo > 26 && <text x={x + passo / 2} y={s.variacao < 0 ? yv + 13 : yv - 4} textAnchor="middle" fontSize="11" className="fill-texto">{s.variacao > 0 ? '+' : s.variacao < 0 ? '−' : ''}{fmtNum(Math.abs(s.variacao), 1)}</text>}
            {(passo > 34 || k === 0 || k === semanas.length - 1) && <text x={x + passo / 2} y={H - 6} textAnchor="middle" fontSize="11" className="fill-fraco">{dataEixo(s.fim)}</text>}
          </g>
        )
      })}
      {medias.map((m, k) => m.media !== null && <line key={k} x1={xFase0(k) + 2} x2={xFase1(k) - 2} y1={y(m.media)} y2={y(m.media)} className={k % 2 ? 'stroke-texto' : 'stroke-fraco'} strokeWidth="1.4" strokeDasharray="4 3" />)}
    </svg>
  )
}

/** Escalas pessoais × dose: uma linha por escala (0 a 10) no tempo, com a faixa da dose no topo. */
export function EscalasDose({ escalas, fases, inicio, ate, cor }: { escalas: SecaoEscala[]; fases: Fase[]; inicio: string; ate: string; cor: (k: number) => string }) {
  const W = 540
  const H = 210
  const e = 28
  const d = 10
  const topo = 34
  const base = H - 24
  const span = Math.max(1, difDias(inicio, ate))
  const x = (dia: string) => e + (Math.max(0, difDias(inicio, dia)) / span) * (W - e - d)
  const y = (v: number) => base - (v / 10) * (base - topo - 6)
  const fimFase = (k: number) => (fases[k + 1] ? x(fases[k + 1].de) : W - d)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={t('Notas das escalas ao longo do tempo, com a dose registrada em cada fase')}>
      {[0, 5, 10].map((v) => (
        <g key={v}>
          <line x1={e} x2={W - d} y1={y(v)} y2={y(v)} className="stroke-linha" />
          <text x={e - 6} y={y(v) + 4} textAnchor="end" fontSize="12" className="fill-fraco">{v}</text>
        </g>
      ))}
      <FaixaDose fases={fases} x0={(k) => (k === 0 ? e : x(fases[k].de))} x1={fimFase} y={4} alto={base} />
      {escalas.map((s, k) => (
        <g key={s.id} style={{ color: cor(k) }}>
          {s.pontos.length > 1 && <polyline points={s.pontos.map((p) => `${x(p.dia).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />}
          {s.pontos.map((p) => <circle key={p.dia} cx={x(p.dia)} cy={y(p.valor)} r="3.2" className="fill-sup" stroke="currentColor" strokeWidth="2" />)}
        </g>
      ))}
      <text x={e} y={H - 6} fontSize="11" className="fill-fraco">{dataEixo(inicio)}</text>
      <text x={W - d} y={H - 6} textAnchor="end" fontSize="11" className="fill-fraco">{dataEixo(ate)}</text>
    </svg>
  )
}

/** Mapa dos locais de aplicação (frente e costas) com intensidade do azul pela contagem, e as barras por local. */
export function MapaLocais({ locais }: { locais: ContagemLocal[] }) {
  const max = Math.max(1, ...locais.map((l) => l.n))
  const gradiente = useId()
  const vista = (v: 'frente' | 'costas', dx: number) => (
    <g transform={`translate(${dx} 0)`}>
      {pintarVista(locais, v).map((p, k) => (
        <polygon key={k} points={p.pontos} className={`stroke-sup ${p.n ? 'fill-acento' : 'fill-linha'}`} fillOpacity={p.n ? 0.2 + 0.8 * (p.n / max) : 1} strokeWidth="0.5" strokeLinejoin="round" />
      ))}
    </g>
  )
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl bg-fundo p-3">
      <svg viewBox="0 0 214 216" width="200" className="block h-auto shrink-0" role="img" aria-label={t('Mapa dos locais de aplicação, de frente e de costas')}>
        {vista('frente', 2)}
        {vista('costas', 112)}
        <text x="52" y="214" textAnchor="middle" fontSize="10" className="fill-fraco">{t('Frente')}</text>
        <text x="162" y="214" textAnchor="middle" fontSize="10" className="fill-fraco">{t('Costas')}</text>
      </svg>
      <div className="flex min-w-[180px] flex-1 flex-col gap-1.5 text-sm">
        {locais.map((l) => (
          <div key={l.local} className="grid grid-cols-[104px_1fr_24px] items-center gap-2">
            <span className="break-words">{tSe(l.local)}</span>
            <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="block h-2 w-full" aria-hidden="true">
              <rect width="100" height="8" rx="4" className="fill-sup2" />
              <rect width={(l.n / max) * 100} height="8" rx="4" className="fill-acento" />
            </svg>
            <b className="text-right">{l.n}</b>
          </div>
        ))}
        <span className="mt-1 flex items-center gap-1.5 text-fraco">
          {t('menos')}
          <svg viewBox="0 0 80 8" width="80" height="8" aria-hidden="true" className="text-acento">
            <defs><linearGradient id={gradiente}><stop offset="0" stopColor="currentColor" stopOpacity="0.2" /><stop offset="1" stopColor="currentColor" /></linearGradient></defs>
            <rect width="80" height="8" rx="4" fill={`url(#${gradiente})`} />
          </svg>
          {t('mais')}
        </span>
        <span className="text-fraco">{t('esq./dir. = lado da pessoa')}</span>
      </div>
    </div>
  )
}
