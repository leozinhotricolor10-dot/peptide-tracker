// Exportar protocolo: tela de exportar (relatório e/ou antes e depois) + o documento, para ler na tela ou
// salvar em PDF pelo diálogo de impressão do aparelho (window.print). Tudo local: nada é enviado.
// Um relatório só, montado pelo que a pessoa registrou no período (dominio/relatorio.ts): sem peso
// registrado não há seção de peso; sem escalas, sem seção de escalas. Só descreve; nunca avalia nem sugere dose.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { useBase, useConfig, useFotos } from '../dados/index.ts'
import { acompanharDe } from '../dominio/acompanhar.ts'
import { fmtNum } from '../dominio/calculos.ts'
import { dataBr, dataEixo, difDias, diaDe, horaDe } from '../dominio/datas.ts'
import { antesDepois, contarPaginas, montarRelatorio, ultimos30, type Relatorio } from '../dominio/relatorio.ts'
import type { Foto, Medicao, Pessoa } from '../dominio/tipos.ts'
import { Carregando, Chips, NaoAchou, Tela } from '../ui/base.tsx'
import { Grafico } from '../ui/Grafico.tsx'
import { Casas, EscalasDose, MapaLocais, SemanasDose, Tendencia } from '../ui/graficos-relatorio.tsx'
import { IcoDownload, IcoVoltar } from '../ui/icones.tsx'
import { Lockup } from '../ui/lockup.tsx'
import { useVoltar } from '../ui/navegar.ts'
import { corEscala } from './acompanhar.tsx'
import { useUrlObjeto } from './corpo.tsx'
import { ROTULO_ESTADO } from './protocolos.tsx'
import { t, tSe } from '../i18n.ts'
import { BotaoPago, useAcesso } from './pago.tsx'


/**
 * Papel: A4 com margens de 12/14/16 mm (as mesmas do @page em src/index.css) e o documento impresso em
 * 80% (zoom). Medidas em px CSS sem o zoom, para medir a cópia escondida e estimar as páginas.
 */
const MM = 96 / 25.4
const ZOOM = 0.8
const PAPEL_LARGURA = Math.round(((210 - 28) * MM) / ZOOM)
const PAPEL_ALTURA = ((297 - 28) * MM) / ZOOM

const SEXO = { get feminino() { return t('Feminino') }, get masculino() { return t('Masculino') }, get outro() { return t('Outro') } } satisfies Record<NonNullable<Pessoa['sexo']>, string>

function Dado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-sm text-fraco">{nome}</dt>
      <dd className="m-0 text-base font-medium break-words">{children}</dd>
    </div>
  )
}

function Titulo({ children }: { children: ReactNode }) {
  return <h2 className="m-0 mb-2 text-sm font-semibold text-acento">{children}</h2>
}

/** Diferença com seta: verde ↓ caiu, vermelha ↑ subiu (só o sentido do número, sem julgamento). */
function Dif({ v, unidade = '', casas = 1 }: { v: number; unidade?: string; casas?: number }) {
  const n = +v.toFixed(casas)
  if (n === 0) return <span className="font-semibold text-suave">= 0{unidade && ` ${unidade}`}</span>
  return (
    <span className={`font-semibold ${n < 0 ? 'text-ok' : 'text-erro'}`}>
      {n < 0 ? '↓' : '↑'} {fmtNum(Math.abs(n), casas)}
      {unidade && ` ${unidade}`}
    </span>
  )
}

function Cartao({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="flex min-w-[150px] flex-1 flex-col gap-0.5 rounded-xl border border-linha px-3 py-2.5">
      <span className="text-sm text-fraco">{nome}</span>
      {children}
    </div>
  )
}

function Barra({ fracao, rotulo }: { fracao: number; rotulo: string }) {
  return (
    <div role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fracao * 100)} className="mt-1 h-1.5 overflow-hidden rounded-full bg-sup2">
      <div className="h-full rounded-full bg-ok" style={{ width: `${fracao * 100}%` }} />
    </div>
  )
}

const CELULA = 'border-b border-sup2 py-1.5 pr-2 align-middle'
const CABECA = 'border-b border-linha pb-1 pr-2 text-left text-sm font-medium text-fraco'

/** Rodapé de cada página impressa (o <tfoot> se repete no pé de toda página; o número da página vem do @page). */
function Folha({ children, classe = '' }: { children: ReactNode; classe?: string }) {
  return (
    <table role="presentation" className={`folha w-full border-collapse ${classe}`}>
      <tbody>
        <tr>
          <td className="p-0 align-top">
            <div className="doc">{children}</div>
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td className="p-0">
            <footer className="mt-5 border-t border-linha pt-2 text-sm text-fraco">{t('Registro pessoal informado pelo usuário. Não é recomendação médica.')}</footer>
          </td>
        </tr>
      </tfoot>
    </table>
  )
}

function Cabeca({ titulo, sub }: { titulo: string; sub: string }) {
  return (
    <header data-bloco className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-acento pb-3">
      <Lockup />
      <div className="text-right">
        <div className="text-lg font-semibold">{titulo}</div>
        <div className="text-sm text-fraco">{sub}</div>
      </div>
    </header>
  )
}

const GRADE = 'm-0 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3'

/** Capa: cabeçalho, dados da pessoa e do protocolo (igual no relatório completo e no resumo grátis). */
function Capa({ r, pessoa, agora, titulo }: { r: Relatorio; pessoa?: Pessoa; agora: Date; titulo: string }) {
  const l0 = r.linhas[0]
  const fa = r.frascoAtual
  const temPessoa = !!(pessoa?.nome || r.idade !== null || pessoa?.alturaCm || pessoa?.sexo)
  return (
    <>
      <Cabeca titulo={titulo} sub={t('Gerado em {data} às {hora}', { data: dataBr(diaDe(agora)), hora: horaDe(agora) })} />

      {temPessoa && (
        <dl data-bloco className={`${GRADE} rounded-xl border border-linha px-4 py-3`}>
          {pessoa?.nome && <Dado nome={t('Nome')}>{pessoa.nome}</Dado>}
          {r.idade !== null && <Dado nome={t('Idade')}>{t('{n} anos', { n: r.idade })}</Dado>}
          {pessoa?.alturaCm && <Dado nome={t('Altura')}>{fmtNum(pessoa.alturaCm / 100, 2)} m</Dado>}
          {pessoa?.sexo && <Dado nome={t('Sexo')}>{SEXO[pessoa.sexo]}</Dado>}
        </dl>
      )}

      <section data-bloco>
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.cor.css }} />
          <h1 className="m-0 text-titulo leading-tight font-semibold break-words">{r.nome}</h1>
        </div>
        <dl className={`${GRADE} mt-2 rounded-xl bg-fundo px-4 py-3`}>
          <Dado nome={t('Período')}>
            {r.inicio.slice(0, 4) === r.ate.slice(0, 4) ? dataBr(r.inicio).slice(0, 5) : dataBr(r.inicio)} – {dataBr(r.ate)}
          </Dado>
          {l0 && <Dado nome={t('Frequência')}>{l0.frequencia}</Dado>}
          {fa && <Dado nome={t('Frasco')}>{r.linhas.length > 1 ? fa.nome : fa.nome.replace(`${l0?.substancia} · `, '')}{fa.diluenteMl ? ` + ${fmtNum(fa.diluenteMl)} mL` : ''}</Dado>}
          {fa?.concentracao != null && <Dado nome={t('Concentração')}>{fmtNum(fa.concentracao)} mg/mL</Dado>}
          <Dado nome={t('Situação')}>{ROTULO_ESTADO[r.estado]}</Dado>
          {r.ciclo && <Dado nome={t('Ciclo')}>{t('{on} dias sim / {off} não', { on: r.ciclo.diasOn, off: r.ciclo.diasOff })}</Dado>}
          {r.fases.length > 0 && <Dado nome={t('Dose registrada')}>{r.fases.map((f) => f.dose).join(' → ')}</Dado>}
        </dl>
        {r.linhas.length > 1 && (
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-sm text-suave">
            {r.linhas.map((l, k) => (
              <li key={k}>
                <b className="text-texto">{l.substancia}</b>
                {l.blend && ' (blend)'} · {t('dose informada {dose}', { dose: l.dose })} · {l.frequencia} · {t('{feitas} de {previstas} feitas', { feitas: l.aderencia.feitas, previstas: l.aderencia.previstas })}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** Resumo grátis (no app Android sem o Pago): capa e aderência dos últimos 30 dias. */
function Resumo({ r, pessoa, agora }: { r: Relatorio; pessoa?: Pessoa; agora: Date }) {
  const a = ultimos30(r)
  return (
    <Folha>
      <Capa r={r} pessoa={pessoa} agora={agora} titulo={t('Resumo do protocolo')} />
      <section data-bloco>
        <Titulo>{t('Aderência')} · {t('últimos 30 dias')}</Titulo>
        <p className="m-0 mb-2 text-sm">{t('{feitas} de {previstas} feitas', { feitas: a.feitas, previstas: a.previstas })}{a.percentual !== null ? ` · ${a.percentual}%` : ''}</p>
        <Casas casas={a.casas} diaria={r.diaria} />
      </section>
    </Folha>
  )
}

function Documento({ r, pessoa, agora }: { r: Relatorio; pessoa?: Pessoa; agora: Date }) {
  const a = r.aderencia
  const peso = r.peso
  const difPeso = peso ? peso.evolucao[0].dif : 0
  return (
    <Folha>
      <Capa r={r} pessoa={pessoa} agora={agora} titulo={t('Relatório do protocolo')} />

      <div data-bloco className="flex flex-wrap gap-3">
        <Cartao nome={t('Doses feitas')}>
          <span className="text-xl font-semibold">
            {a.feitas} <span className="text-sm font-normal text-fraco">{t('de {n}', { n: a.previstas })}{a.percentual !== null ? ` · ${a.percentual}%` : ''}</span>
          </span>
        </Cartao>
        <Cartao nome={t('Frascos usados')}>
          <span className="text-xl font-semibold">
            {r.frascos.length} {r.frascoAtualPct !== null && <span className="text-sm font-normal text-fraco">· {t('atual {n}%', { n: r.frascoAtualPct })}</span>}
          </span>
        </Cartao>
        {peso && (
          <Cartao nome={t('Peso')}>
            <span className="text-xl">
              <Dif v={difPeso} unidade="kg" />
            </span>
            {peso.meta && (
              <>
                <span className="text-sm text-fraco">
                  {t('Meta')} {fmtNum(peso.meta.meta, 1)} kg · {t('faltam {n} kg', { n: fmtNum(peso.meta.faltam, 1) })}
                </span>
                <Barra fracao={peso.meta.fracao} rotulo={t('Caminho até a meta')} />
              </>
            )}
          </Cartao>
        )}
        {r.escalas.map((e) => (
          <Cartao key={e.id} nome={e.nome}>
            <span className={`text-xl font-semibold ${e.melhorou ? 'text-ok' : 'text-texto'}`}>
              {e.dif > 0 ? '↑ ' : e.dif < 0 ? '↓ ' : ''}
              {e.inicio} → {e.fim}
            </span>
          </Cartao>
        ))}
      </div>

      {peso && (
        <section data-bloco>
          <Titulo>{t('Evolução das medidas')}</Titulo>
          <table className="dados w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={CABECA}>{t('Medida')}</th>
                <th className={`${CABECA} text-right`}>{t('Início')}</th>
                <th className={`${CABECA} text-right`}>{t('Fim')}</th>
                <th className={`${CABECA} text-right`}>{t('Diferença')}</th>
                <th className={`${CABECA} text-right`}>{t('Tendência')}</th>
              </tr>
            </thead>
            <tbody>
              {peso.evolucao.map((l) => (
                <tr key={l.medida}>
                  <td className={CELULA}>{tSe(l.medida)}</td>
                  <td className={`${CELULA} text-right`}>{fmtNum(l.inicio, 1)}{l.unidade && ` ${l.unidade}`}</td>
                  <td className={`${CELULA} text-right`}>{fmtNum(l.fim, 1)}{l.unidade && ` ${l.unidade}`}</td>
                  <td className={`${CELULA} text-right`}><Dif v={l.dif} unidade={l.unidade} /></td>
                  <td className={CELULA}><Tendencia valores={l.valores} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {peso && (
        <section data-bloco className="max-w-[640px]">
          <Titulo>{t('Histórico de peso')}{peso.meta ? ` · ${t('meta definida pela pessoa')}` : ''}</Titulo>
          <Grafico pontos={peso.serie} meta={peso.meta?.meta} unidade="kg" largura={560} altura={200} descricao={t('Peso no período do protocolo')} />
        </section>
      )}

      <section data-bloco>
        <Titulo>{t('Aderência')} · {r.diaria ? t('um quadrado por dose prevista') : t('uma casa por dose prevista')}</Titulo>
        <Casas casas={r.casas} diaria={r.diaria} />
        {a.foraDaAgenda > 0 && <p className="m-0 mt-1 text-sm text-fraco">{t('Fora da agenda (registro avulso): {n}', { n: a.foraDaAgenda })}</p>}
      </section>

      {peso && peso.semanas.length > 0 && r.fases.length > 0 && (
        <section data-bloco className="max-w-[640px]">
          <Titulo>{t('Peso por semana × dose registrada')}</Titulo>
          <div className="mb-2 flex flex-wrap gap-3">
            {r.fases.map((f, k) => peso.mediasFase[k].media !== null && (
              <div key={k} className={`min-w-[150px] flex-1 rounded-xl border px-3 py-2 ${k % 2 ? 'border-acento' : 'border-linha'}`}>
                <div className="text-sm text-fraco">{f.dose} · {peso.mediasFase[k].semanas === 1 ? t('1 semana') : t('{n} semanas', { n: peso.mediasFase[k].semanas })}</div>
                <div className="text-lg font-semibold">
                  {peso.mediasFase[k].media! > 0 ? '+' : peso.mediasFase[k].media! < 0 ? '−' : ''}{fmtNum(Math.abs(peso.mediasFase[k].media!), 2)} kg<span className="text-sm font-normal text-fraco"> {t('/semana em média')}</span>
                </div>
              </div>
            ))}
          </div>
          <SemanasDose semanas={peso.semanas} fases={r.fases} medias={peso.mediasFase} />
          <p className="m-0 mt-1 text-sm text-fraco">{t('Linha tracejada = média de cada fase.')} {t('Compara só os seus registros; não mostra causa.')}</p>
        </section>
      )}

      {r.escalas.length > 0 && (
        <section data-bloco className="max-w-[640px]">
          <Titulo>{t('Minhas escalas × dose registrada')}</Titulo>
          <EscalasDose escalas={r.escalas} fases={r.fases} inicio={r.inicio} ate={r.ate} cor={corEscala} />
          <p className="m-0 mt-1 flex flex-wrap gap-x-3 text-sm text-fraco">
            {r.escalas.map((e, k) => (
              <span key={e.id}><span aria-hidden="true" className="inline-block h-[3px] w-3.5 rounded-full align-middle" style={{ background: corEscala(k) }} /> {e.nome} (10 = {e.dezMelhor ? t('melhor') : t('pior')})</span>
            ))}
            <span>{t('Compara só os seus registros; não mostra causa.')}</span>
          </p>
          <table className="dados mt-2 w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={CABECA}>{t('Escala')}</th>
                <th className={`${CABECA} text-right`}>{t('Início')}</th>
                <th className={`${CABECA} text-right`}>{t('Fim')}</th>
                <th className={`${CABECA} text-right`}>{t('Diferença')}</th>
                {r.fases.map((f, k) => <th key={k} className={`${CABECA} text-right`}>{t('Média {dose}', { dose: f.dose })}</th>)}
              </tr>
            </thead>
            <tbody>
              {r.escalas.map((e) => (
                <tr key={e.id}>
                  <td className={CELULA}>{e.nome}</td>
                  <td className={`${CELULA} text-right`}>{e.inicio}</td>
                  <td className={`${CELULA} text-right`}>{e.fim}</td>
                  <td className={`${CELULA} text-right font-semibold ${e.melhorou ? 'text-ok' : ''}`}>{e.dif > 0 ? `↑ ${e.dif}` : e.dif < 0 ? `↓ ${-e.dif}` : '= 0'}</td>
                  {e.mediasFase.map((m, k) => <td key={k} className={`${CELULA} text-right`}>{m === null ? '—' : fmtNum(m, 1)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {r.locais.length > 0 && (
        <section data-bloco>
          <Titulo>{t('Locais de aplicação')}</Titulo>
          <MapaLocais locais={r.locais} />
          <p className="m-0 mt-1 text-sm text-fraco">{t('Figura: react-body-highlighter (MIT)')}</p>
        </section>
      )}

      {r.anotacoes.length > 0 && (
        <section data-bloco>
          <Titulo>{t('Anotações das doses')}</Titulo>
          <ul className="m-0 flex list-none flex-col p-0 text-sm">
            {r.anotacoes.map((n, k) => (
              <li key={k} className="border-b border-sup2 py-1.5 break-words">
                <span className="text-fraco">{dataEixo(n.dia)} ·</span> {n.texto}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Folha>
  )
}

function FotoGrande({ foto, rotulo, peso, depois }: { foto: Foto; rotulo: string; peso?: number; depois?: boolean }) {
  const url = useUrlObjeto(foto.blob)
  return (
    <figure className="m-0 flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="foto-ad relative h-72 overflow-hidden rounded-xl bg-sup2">
        {url && <img src={url} alt={t('{rotulo}: foto de {data}', { rotulo, data: dataBr(foto.data) })} className="h-full w-full object-cover" />}
        <span className={`absolute top-2 left-2 rounded-full px-3 py-1 text-sm font-semibold ${depois ? 'bg-texto text-sup' : 'bg-sup text-texto'}`}>{rotulo}</span>
      </div>
      <figcaption className="flex justify-between gap-2 text-sm">
        <b>{dataBr(foto.data)}</b>
        {peso !== undefined && <span>{fmtNum(peso, 1)} kg</span>}
      </figcaption>
    </figure>
  )
}

function FolhaAntesDepois({ r, antes, depois, medicoes, meta, pessoa, quebra }: { r: Relatorio; antes: Foto; depois: Foto; medicoes: Medicao[]; meta?: number; pessoa?: Pessoa; quebra: boolean }) {
  const n = antesDepois(medicoes, antes.data, depois.data, meta)
  const dias = difDias(antes.data, depois.data)
  const doses = r.doses.filter((d) => d.status === 'feita' && d.dia >= antes.data && d.dia <= depois.data).length
  return (
    <Folha classe={quebra ? 'quebra' : ''}>
      <div data-bloco data-quebra={quebra || undefined}>
        <Cabeca titulo={t('Antes e depois')} sub={[r.nome, pessoa?.nome].filter(Boolean).join(' · ')} />
        <div className="mt-4 text-center">
          <div className="text-2xl font-semibold">{dias === 1 ? t('1 dia') : t('{n} dias', { n: dias })}</div>
          <div className="text-sm text-fraco">
            {dataBr(antes.data)} → {dataBr(depois.data)} · {doses === 1 ? t('1 dose registrada') : t('{n} doses registradas', { n: doses })}
          </div>
        </div>
        <div className="mt-4 flex gap-3">
          <FotoGrande foto={antes} rotulo={t('Antes')} peso={n.pesoAntes} />
          <FotoGrande foto={depois} rotulo={t('Depois')} peso={n.pesoDepois} depois />
        </div>
        {(n.difs.length > 0 || n.meta) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {n.difs.map((d) => (
              <Cartao key={d.medida} nome={tSe(d.medida)}>
                <span className="text-lg"><Dif v={d.dif} unidade={d.unidade} /></span>
              </Cartao>
            ))}
            {n.meta && (
              <Cartao nome={`${t('Meta')} ${fmtNum(n.meta.meta, 1)} kg`}>
                <span className="text-lg font-semibold">{t('faltam {n} kg', { n: fmtNum(n.meta.faltam, 1) })}</span>
              </Cartao>
            )}
          </div>
        )}
      </div>
    </Folha>
  )
}

function Miniatura({ foto, marca, aoTocar }: { foto: Foto; marca?: 'Antes' | 'Depois'; aoTocar: () => void }) {
  const url = useUrlObjeto(foto.blob)
  return (
    <button type="button" onClick={aoTocar} aria-pressed={!!marca} aria-label={`${t('Foto de {data}', { data: dataBr(foto.data) })}${marca ? ` (${t(marca).toLowerCase()})` : ''}`} className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-sup2 ${marca ? 'outline-2 outline-offset-1 outline-acento' : ''}`}>
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      {marca && <span className="absolute top-1 left-1 rounded bg-sup px-1 text-sm font-semibold text-texto">{t(marca)}</span>}
    </button>
  )
}

export function RelatorioProtocolo() {
  const { id } = useParams()
  // outro protocolo = escolhas do zero (relatório marcado, antes e depois desligado)
  return <Exportar key={id} id={id} />
}

function Exportar({ id }: { id?: string }) {
  const base = useBase()
  const todasFotos = useFotos()
  const pessoa = useConfig('pessoa').valor
  const meta = useConfig('metaPesoKg').valor
  const voltarOu = useVoltar()
  const [agora] = useState(() => new Date())
  const [comRelatorio, setComRelatorio] = useState(true)
  const [comAD, setComAD] = useState(false)
  const [escolha, setEscolha] = useState<{ antes?: string; depois?: string }>({})
  const [trocando, setTrocando] = useState<'antes' | 'depois'>('antes')
  const [paginas, setPaginas] = useState<number | null>(null)
  // no app Android sem o Pago: resumo grátis no lugar do completo, antes e depois com cadeado
  const completo = useAcesso('relatorio') !== false
  const comparar = useAcesso('antes-depois') !== false
  const medidor = useRef<HTMLDivElement>(null)
  const r = useMemo(() => (base && id ? montarRelatorio(base, id, agora, { metaPesoKg: meta, pessoa }) : null), [base, id, agora, meta, pessoa])
  const p = base?.protocolos.find((x) => x.id === id)

  // fotos: as do período do protocolo (se houver 2+), senão todas; sugere a primeira e a última
  const fotos = useMemo(() => {
    const todas = [...(todasFotos ?? [])].sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id))
    const doPeriodo = r ? todas.filter((f) => f.data >= r.inicio && f.data <= r.ate) : []
    return doPeriodo.length >= 2 ? doPeriodo : todas
  }, [todasFotos, r])
  const podeAD = !!p && acompanharDe(p).fotos && fotos.length >= 2
  const antes = fotos.find((f) => f.id === escolha.antes) ?? fotos[0]
  const depois = fotos.find((f) => f.id === escolha.depois) ?? fotos[fotos.length - 1]
  const ad = comAD && podeAD && comparar && antes && depois ? { antes: antes.data <= depois.data ? antes : depois, depois: antes.data <= depois.data ? depois : antes } : null

  // O nome do arquivo ao salvar em PDF vem do título da página.
  useEffect(() => {
    if (!r) return
    const titulo = document.title
    document.title = `${r.nome} - Pep Tracker`
    return () => void (document.title = titulo)
  }, [r])

  // Páginas: mede a cópia escondida na largura do papel e simula as quebras (contarPaginas).
  useLayoutEffect(() => {
    const medir = () => {
      const el = medidor.current
      if (!el) return
      const rodape = el.querySelector('tfoot')?.getBoundingClientRect().height ?? 0
      const blocos = [...el.querySelectorAll<HTMLElement>('.doc')].flatMap((doc) => {
        const bs = [...doc.querySelectorAll<HTMLElement>(':scope > [data-bloco]')]
        const fim = doc.getBoundingClientRect().bottom
        return bs.map((b, k) => ({ altura: (bs[k + 1]?.getBoundingClientRect().top ?? fim) - b.getBoundingClientRect().top, quebra: b.hasAttribute('data-quebra') }))
      })
      setPaginas(contarPaginas(blocos, PAPEL_ALTURA - rodape))
    }
    medir()
    // a fonte pode chegar depois da 1ª medida e mudar as alturas
    void document.fonts?.ready.then(medir)
  }, [r, comRelatorio, completo, ad?.antes.id, ad?.depois.id, pessoa, todasFotos])

  if (!base || !todasFotos) return <Tela><Carregando /></Tela>
  if (!r || !p) return <NaoAchou titulo={t('Protocolo não encontrado')} para="/protocolos" rotulo={t('Ver protocolos')} />

  const nada = !comRelatorio && !ad
  const documento = (
    <>
      {comRelatorio && (completo ? <Documento r={r} pessoa={pessoa} agora={agora} /> : <Resumo r={r} pessoa={pessoa} agora={agora} />)}
      {ad && <FolhaAntesDepois r={r} antes={ad.antes} depois={ad.depois} medicoes={acompanharDe(p).peso ? base.medicoes : []} meta={meta} pessoa={pessoa} quebra={comRelatorio} />}
    </>
  )
  const tocar = (f: Foto) => {
    setEscolha({ ...escolha, [trocando]: f.id })
    setTrocando(trocando === 'antes' ? 'depois' : 'antes')
  }

  return (
    <div className="relatorio mx-auto flex w-full max-w-[480px] flex-col gap-4 px-5 pt-[max(12px,env(safe-area-inset-top))] pb-8 print:max-w-none print:gap-0 print:p-0">
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => voltarOu(`/protocolos/${p.id}`)} aria-label={t('Voltar')} className="icone-btn -ml-2.5"><IcoVoltar /></button>
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-medium text-fraco">{t('Exportar')}</span>
            <span className="text-2xl font-semibold break-words">{r.nome}</span>
          </div>
        </div>
        <label className="card flex min-h-[64px] items-center gap-3 p-4">
          <span className="flex flex-1 flex-col">
            <b className="text-base font-semibold">{completo ? t('Relatório do protocolo') : t('Resumo · grátis')}</b>
            <span className="text-sm text-fraco">{completo ? t('Doses, medidas, gráficos e anotações') : t('Capa e aderência dos últimos 30 dias.')}</span>
          </span>
          <input type="checkbox" className="h-6 w-6 shrink-0" checked={comRelatorio} onChange={(e) => setComRelatorio(e.target.checked)} />
        </label>
        {!completo && (
          <div className="card flex flex-col gap-1.5 p-4">
            <b className="text-base font-semibold">{t('Relatório completo')}</b>
            <span className="text-sm text-fraco">{t('Gráficos, mapa de aplicação, antes e depois e todo o período.')}</span>
            <BotaoPago motivo="relatorio" className="btn-secundario mt-2" secundario={t('Gerar o resumo grátis')}>{t('Exportar completo')}</BotaoPago>
          </div>
        )}
        <div className={`card flex flex-col gap-3 p-4 ${comAD && podeAD ? 'border-acento' : ''}`}>
          <label className="flex min-h-11 items-center gap-3">
            <span className="flex flex-1 flex-col">
              <b className="text-base font-semibold">{t('Gerar antes e depois')}</b>
              <span className="text-sm text-fraco">{podeAD ? t('Página só com duas fotos') : acompanharDe(p).fotos ? t('Precisa de pelo menos 2 fotos (aba Peso)') : t('Fotos desligadas em Acompanhar')}</span>
            </span>
            {comparar && <input type="checkbox" role="switch" className="h-6 w-6 shrink-0" disabled={!podeAD} checked={comAD && podeAD} onChange={(e) => setComAD(e.target.checked)} />}
          </label>
          {!comparar && podeAD && <BotaoPago motivo="antes-depois">{t('Gerar antes e depois')}</BotaoPago>}
          {ad && (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">{t('Escolha as fotos')}</span>
                <Chips rotulo={t('Tocar na foto troca')} opcoes={[{ v: 'antes', t: t('Trocar antes') }, { v: 'depois', t: t('Trocar depois') }]} valor={trocando} aoMudar={setTrocando} />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {fotos.map((f) => <Miniatura key={f.id} foto={f} marca={f.id === ad.antes.id ? 'Antes' : f.id === ad.depois.id ? 'Depois' : undefined} aoTocar={() => tocar(f)} />)}
              </div>
              <div className="flex flex-col text-sm">
                <span><b>{t('Antes')}</b> · {dataBr(ad.antes.data)}{ad.antes.id === fotos[0].id ? <span className="text-fraco"> {t('· sugerida: a primeira')}</span> : ''}</span>
                <span><b>{t('Depois')}</b> · {dataBr(ad.depois.data)}{ad.depois.id === fotos[fotos.length - 1].id ? <span className="text-fraco"> {t('· sugerida: a última')}</span> : ''}</span>
              </div>
              <p className="m-0 text-sm text-fraco">{t('Toque numa foto para trocar. As fotos não saem do aparelho até você compartilhar o PDF.')}</p>
            </>
          )}
        </div>
        <button type="button" className="btn-primario" disabled={nada} onClick={() => window.print()}>
          <IcoDownload tam={20} /> {t('Gerar PDF')}{paginas && !nada ? ` · ${paginas === 1 ? t('1 página') : t('{n} páginas', { n: paginas })}` : ''}
        </button>
        {!nada && <h2 className="mt-2 text-xl font-semibold">{t('Prévia')}</h2>}
      </div>

      {!nada && <article className="relatorio-doc card p-4 print:rounded-none print:border-0 print:p-0">{documento}</article>}

      {/* Cópia escondida na largura do papel, só para contar as páginas (fora da tela, da leitura e da impressão). */}
      <div aria-hidden="true" inert className="pointer-events-none invisible fixed top-0 left-[-20000px] print:hidden" style={{ width: PAPEL_LARGURA }}>
        <div ref={medidor} className="relatorio-medidor">{!nada && documento}</div>
      </div>
    </div>
  )
}
