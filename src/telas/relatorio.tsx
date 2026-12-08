// Relatório do protocolo (Exportar): folha organizada com o que a pessoa registrou, para ler na tela
// ou salvar em PDF pelo diálogo de impressão do aparelho. Tudo local: nada é enviado. Só descreve; nunca avalia dose.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { useBase } from '../dados/index.ts'
import { fmtNum } from '../dominio/calculos.ts'
import { dataBr, difDias, diaDe, horaDe } from '../dominio/datas.ts'
import { montarRelatorio, type Contagem } from '../dominio/relatorio.ts'
import { fmtUnidades } from '../dominio/unidades.ts'
import type { StatusFrasco } from '../dominio/tipos.ts'
import { Carregando, NaoAchou, Tela } from '../ui/base.tsx'
import { IcoVoltar } from '../ui/icones.tsx'
import { Lockup } from '../ui/lockup.tsx'
import { useVoltar } from '../ui/navegar.ts'
import { ROTULO_ESTADO } from './protocolos.tsx'

export const AVISO_RELATORIO = 'Registro pessoal informado pelo usuário. Não é recomendação médica.'

const ROTULO_FRASCO: Record<StatusFrasco, string> = {
  fechado: 'Lacrado',
  reconstituido: 'Reconstituído',
  acabou: 'Acabou',
  descartado: 'Descartado',
}
const CAMPOS_MEDIDA = [
  { c: 'cintura', t: 'Cintura (cm)' },
  { c: 'quadril', t: 'Quadril (cm)' },
  { c: 'braco', t: 'Braço (cm)' },
  { c: 'coxa', t: 'Coxa (cm)' },
] as const

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-linha pt-4">
      <h2 className="text-xl font-semibold break-after-avoid">{titulo}</h2>
      {children}
    </section>
  )
}

function Dado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-fraco">{nome}</dt>
      <dd className="m-0 text-base">{children}</dd>
    </div>
  )
}

const CELULA = 'border-b border-linha px-1 py-2 align-top'
const CABECA = 'px-1 pb-1 text-left text-sm font-medium text-fraco'

function Resumo({ c }: { c: Contagem }) {
  return (
    <dl className="m-0 grid grid-cols-4 gap-2">
      {(
        [
          ['Previstas', c.previstas],
          ['Feitas', c.feitas],
          ['Puladas', c.puladas],
          ['Sem registro', c.perdidas],
        ] as const
      ).map(([t, n]) => (
        <div key={t} className="flex flex-col">
          <dt className="text-sm text-fraco">{t}</dt>
          <dd className="m-0 text-xl font-semibold">{n}</dd>
        </div>
      ))}
    </dl>
  )
}

export function RelatorioProtocolo() {
  const { id } = useParams()
  const base = useBase()
  const voltarOu = useVoltar()
  const [agora] = useState(() => new Date())
  const r = useMemo(() => (base && id ? montarRelatorio(base, id, agora) : null), [base, id, agora])

  // O nome do arquivo ao salvar em PDF vem do título da página.
  useEffect(() => {
    if (!r) return
    const antes = document.title
    document.title = `${r.nome} - Peptide Tracker`
    return () => void (document.title = antes)
  }, [r])

  if (!base)
    return (
      <Tela>
        <Carregando />
      </Tela>
    )
  if (!r) return <NaoAchou titulo="Protocolo não encontrado" para="/protocolos" rotulo="Ver protocolos" />

  const dias = Math.max(0, difDias(r.inicio, r.ate) + 1)
  const colunasMedida = CAMPOS_MEDIDA.filter((k) => r.medicoes.some((m) => m.medidas[k.c] !== undefined))
  const temPeso = r.medicoes.some((m) => m.pesoKg !== undefined)
  const a = r.aderencia

  return (
    <div className="relatorio mx-auto flex w-full max-w-[480px] flex-col gap-4 px-5 pt-[max(12px,env(safe-area-inset-top))] pb-8 print:max-w-none print:gap-0 print:p-0">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <button type="button" onClick={() => voltarOu('/protocolos')} aria-label="Voltar" className="icone-btn -ml-2.5">
          <IcoVoltar />
        </button>
        <button type="button" className="btn-secundario-curto" onClick={() => window.print()}>
          Salvar em PDF / Imprimir
        </button>
      </div>

      <article className="card p-4 print:rounded-none print:border-0 print:p-0">
        {/* Tabela só de layout: na impressão o <tfoot> se repete no pé de toda página (e reserva o espaço dele). */}
        <table role="presentation" className="w-full border-collapse">
          <tbody>
            <tr>
              <td className="p-0 align-top">
                <div className="conteudo flex flex-col gap-5">
                  <header className="flex flex-col gap-3">
                    <Lockup />
                    <div className="flex flex-col gap-1 border-l-4 pl-3" style={{ borderLeftColor: r.cor.css }}>
                      <span className="text-sm font-medium text-fraco">Relatório do protocolo · cor {r.cor.nome.toLowerCase()}</span>
                      <h1 className="text-titulo leading-tight font-semibold break-words">{r.nome}</h1>
                    </div>
                    <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
                      <Dado nome="Situação">{ROTULO_ESTADO[r.estado]}</Dado>
                      <Dado nome="Período">
                        {dias} dia{dias === 1 ? '' : 's'}
                      </Dado>
                      <Dado nome="Início">{dataBr(r.inicio)}</Dado>
                      <Dado nome={r.emAndamento ? 'Até hoje' : 'Fim'}>{dataBr(r.ate)}</Dado>
                      {r.emAndamento && <Dado nome="Fim previsto">{r.fim ? dataBr(r.fim) : 'sem data de fim'}</Dado>}
                      <Dado nome="Ciclo">{r.ciclo ? `${r.ciclo.diasOn} dias sim / ${r.ciclo.diasOff} não` : 'sem ciclo'}</Dado>
                    </dl>
                  </header>

                  <Secao titulo="Substâncias">
                    <ul className="m-0 flex list-none flex-col gap-3 p-0">
                      {r.linhas.map((l, k) => (
                        <li key={k} className="flex flex-col gap-0.5 break-inside-avoid">
                          <b className="text-base">
                            {l.substancia}
                            {l.blend && <span className="selo ml-2 border border-borda font-normal text-suave">Blend</span>}
                          </b>
                          <span className="text-sm text-suave">Dose informada: {l.dose}</span>
                          <span className="text-sm text-suave">Frequência: {l.frequencia}</span>
                          <span className="text-sm text-suave">{l.estoque}</span>
                        </li>
                      ))}
                    </ul>
                  </Secao>

                  <Secao titulo="Aderência">
                    <p className="m-0 text-base">
                      {a.previstas === 0 ? (
                        'Ainda não havia doses previstas no período.'
                      ) : (
                        <>
                          <b>
                            {a.feitas} de {a.previstas}
                          </b>{' '}
                          doses previstas foram registradas como feitas ({a.percentual}%).
                        </>
                      )}
                    </p>
                    <Resumo c={a} />
                    {r.linhas.length > 1 && (
                      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-suave">
                        {r.linhas.map((l, k) => (
                          <li key={k}>
                            {l.substancia}: {l.aderencia.feitas} de {l.aderencia.previstas} feitas · {l.aderencia.puladas} puladas · {l.aderencia.perdidas} sem registro
                          </li>
                        ))}
                      </ul>
                    )}
                    {a.foraDaAgenda > 0 && <p className="m-0 text-sm text-suave">Fora da agenda (registro avulso): {a.foraDaAgenda}</p>}
                    <p className="m-0 text-sm text-fraco">Previstas: doses cujo horário já tinha passado, pela agenda que a pessoa cadastrou.</p>
                  </Secao>

                  <Secao titulo="Doses registradas">
                    {r.doses.length === 0 ? (
                      <p className="m-0 text-sm text-fraco">Nenhum registro de dose.</p>
                    ) : (
                      <table className="dados w-full border-collapse text-sm">
                        <thead className="print:table-header-group">
                          <tr>
                            <th className={CABECA}>Data e hora</th>
                            <th className={CABECA}>Substância</th>
                            <th className={CABECA}>Dose</th>
                            <th className={CABECA}>Seringa</th>
                          </tr>
                        </thead>
                        <tbody>
                          {r.doses.map((d, k) => (
                            <tr key={k} className="break-inside-avoid">
                              <td className={CELULA}>
                                {dataBr(d.dia)}
                                <br />
                                <span className="font-mono">{d.hora}</span>
                              </td>
                              <td className={`${CELULA} break-words`}>
                                {d.substancia}
                                {(d.local || d.nota) && <span className="block text-fraco">{[d.local, d.nota].filter(Boolean).join(' · ')}</span>}
                              </td>
                              <td className={CELULA}>{d.status === 'pulada' ? 'Pulada' : d.dose}</td>
                              <td className={CELULA}>{d.unidades !== null ? fmtUnidades(d.unidades) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </Secao>

                  <Secao titulo="Frascos e estoque">
                    {r.frascos.length === 0 ? (
                      <p className="m-0 text-sm text-fraco">Nenhum frasco ligado a este protocolo.</p>
                    ) : (
                      <ul className="m-0 flex list-none flex-col gap-3 p-0">
                        {r.frascos.map((f, k) => (
                          <li key={k} className="flex flex-col gap-0.5 break-inside-avoid">
                            <b className="text-base">
                              {f.nome} · {ROTULO_FRASCO[f.status]}
                            </b>
                            <span className="text-sm text-suave">
                              {f.diluenteMl
                                ? `Reconstituição${f.reconstituidoEm ? ` em ${dataBr(f.reconstituidoEm)}` : ''}: ${fmtNum(f.diluenteMl)} mL de diluente${f.concentracao !== null ? ` · ${fmtNum(f.concentracao)} mg/mL` : ''}`
                                : 'Sem reconstituição informada'}
                            </span>
                            <span className="text-sm text-suave">
                              Saldo atual: {fmtNum(f.mgRestante, 2)} mg · {f.dosesNoProtocolo} dose
                              {f.dosesNoProtocolo === 1 ? '' : 's'} feita
                              {f.dosesNoProtocolo === 1 ? '' : 's'} neste protocolo
                            </span>
                            {(f.lote || f.validade) && (
                              <span className="text-sm text-suave">{[f.lote && `Lote ${f.lote}`, f.validade && `Validade ${dataBr(f.validade)}`].filter(Boolean).join(' · ')}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Secao>

                  {r.medicoes.length > 0 && (
                    <Secao titulo="Peso e medidas no período">
                      <table className="dados w-full border-collapse text-sm">
                        <thead className="print:table-header-group">
                          <tr>
                            <th className={CABECA}>Data</th>
                            {temPeso && <th className={CABECA}>Peso (kg)</th>}
                            {colunasMedida.map((k) => (
                              <th key={k.c} className={CABECA}>
                                {k.t}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {r.medicoes.map((m) => (
                            <tr key={m.id} className="break-inside-avoid">
                              <td className={CELULA}>{dataBr(m.data)}</td>
                              {temPeso && <td className={CELULA}>{m.pesoKg !== undefined ? fmtNum(m.pesoKg, 1) : '—'}</td>}
                              {colunasMedida.map((k) => (
                                <td key={k.c} className={CELULA}>
                                  {m.medidas[k.c] !== undefined ? fmtNum(m.medidas[k.c]!, 1) : '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Secao>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td className="p-0">
                <footer className="mt-5 flex flex-col gap-0.5 border-t border-linha pt-3 text-sm text-fraco print:mt-4">
                  <span>{AVISO_RELATORIO}</span>
                  <span>
                    Gerado em {dataBr(diaDe(agora))} às {horaDe(agora)}
                  </span>
                </footer>
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  )
}
