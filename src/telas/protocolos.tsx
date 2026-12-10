// T20 Protocolos (+E20), T25/T27 detalhe, M21 ações, M22 pausar, M23 encerrar, T31 histórico.
import { useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { repo, useBase, type Base } from '../dados/index.ts'
import { estadoEfetivo, frequenciaCurta, descreverFrequencia, progresso, proximosSlots, resumoDoDia, slotsDoDia, statusSlot, terminouEm } from '../dominio/agenda.ts'
import { dataBr, dataCurta, dataDiaMes, diaDe, difDias, diaRelativo, hojeStr, horaDe, nomeMes, somaDias, dataMedia } from '../dominio/datas.ts'
import { doseDoItem, textoDoItem, textoDoRegistro } from './dose-texto.ts'
import { nomeProtocolo, nomeSubstancia } from '../dominio/nomes.ts'
import type { Aplicacao, EstadoProtocolo, Protocolo } from '../dominio/tipos.ts'
import { Carregando, Dialogo, NaoAchou, Nota, Sheet, StatusTomada, Tela, Vazio } from '../ui/base.tsx'
import { useVoltar } from '../ui/navegar.ts'
import { IcoAlerta, IcoEstoque, IcoCopiar, IcoEditar, IcoMais, IcoPausa, IcoPlay, IcoParar, IcoPontos, IcoVoltar, IcoSeta, IcoBaixo, IcoLixo } from '../ui/icones.tsx'
import { DesenhoBancada } from '../ui/desenhos.tsx'
import { useToast } from '../ui/toast.tsx'
import { BotaoAcao } from '../ui/acao.tsx'
import { useDoseUI } from './dose.tsx'
import { estoqueDoItem, resumoEstoque, type EstoqueDoItem } from '../dominio/estoque.ts'
import { bordaCor, PontoCor } from '../ui/cor.tsx'
import { useListaComSaida } from '../ui/base.tsx'
import { useNumeroAnimado, useRecente } from '../ui/movimento.ts'
import { idioma, t, tSe } from '../i18n.ts'
import { BotaoPago, usePodeCriar } from './pago.tsx'

const ABAS = ['ativo', 'pausado', 'encerrado'] as const

export const ROTULO_ESTADO: Record<EstadoProtocolo, string> = {
  get ativo() { return t('Ativo') },
  get pausado() { return t('Pausado') },
  get encerrado() { return t('Concluído') },
}

function SeloEstado({ estado }: { estado: EstadoProtocolo }) {
  const cls = estado === 'ativo' ? 'bg-sup2 text-suave' : estado === 'pausado' ? 'bg-aviso-fundo text-aviso' : 'bg-sup2 text-fraco'
  const Ico = estado === 'ativo' ? IcoPlay : estado === 'pausado' ? IcoPausa : IcoParar
  return <span className={`selo shrink-0 ${cls}`}><Ico tam={16} /> {ROTULO_ESTADO[estado]}</span>
}

function linhasDe(base: Base, p: Protocolo) {
  return base.itens.filter((i) => i.protocoloId === p.id)
}

export function Protocolos() {
  const base = useBase()
  const [aba, setAba] = useState<EstadoProtocolo>('ativo')
  const podeCriar = usePodeCriar()
  const hoje = hojeStr()
  const cabecalho = (
    <div className="flex items-center justify-between">
      <h1 className="text-titulo leading-tight font-semibold">{t('Protocolos')}</h1>
      {podeCriar === false ? <BotaoPago motivo="protocolo" className="btn-secundario-curto">{t('Novo')}</BotaoPago> : <Link to="/novo" className="btn-primario-curto"><IcoMais tam={20} /> {t('Novo')}</Link>}
    </div>
  )
  if (!base) return <Tela>{cabecalho}<Carregando /></Tela>
  if (!base.protocolos.length) {
    return (
      <Tela>
        <h1 className="text-titulo font-semibold">{t('Protocolos')}</h1>
        <Vazio desenho={<DesenhoBancada />} titulo={t('Nenhum protocolo ainda')} texto={t('Um protocolo aqui é o registro do que você já decidiu usar: substância, dose, horários e por quanto tempo.')}>
          <Link to="/novo" className="btn-primario">{t('Criar protocolo')}</Link>
        </Vazio>
      </Tela>
    )
  }
  const porEstado = (e: EstadoProtocolo) =>
    base.protocolos.filter((p) => estadoEfetivo(p, hoje) === e).sort((a, b) => b.inicio.localeCompare(a.inicio))
  const lista = porEstado(aba)
  return (
    <Tela>
      {cabecalho}
      <div role="tablist" aria-label={t('Estado')} className="relative grid grid-cols-3 gap-1 rounded-xl bg-sup p-1">
        {/* fundo da aba escolhida desliza entre as abas (só transform) */}
        <span aria-hidden="true" className="indicador-aba absolute top-1 bottom-1 left-1 rounded-lg bg-selecionado" style={{ width: 'calc((100% - 1rem) / 3)', transform: `translateX(calc(${ABAS.indexOf(aba)} * (100% + 0.25rem)))` }} />
        {ABAS.map((e) => (
          <button key={e} type="button" role="tab" aria-selected={aba === e} onClick={() => setAba(e)} className={`relative h-11 rounded-lg text-sm font-medium ${aba === e ? 'text-acento' : 'text-fraco'}`}>
            {e === 'ativo' ? t('Ativos') : e === 'pausado' ? t('Pausados') : t('Concluídos')}
            {porEstado(e).length > 0 && ` (${porEstado(e).length})`}
          </button>
        ))}
      </div>
      <div key={aba} className="flex flex-col gap-5">
      {lista.length === 0 && <p className="anima-entrada m-0 card p-4 text-sm text-suave">{aba === 'ativo' ? t('Nenhum protocolo ativo.') : aba === 'pausado' ? t('Nenhum protocolo pausado.') : t('Nenhum protocolo concluído.')}</p>}
      {lista.map((p, k) => {
        const itens = linhasDe(base, p)
        const pr = progresso(p, hoje)
        const total = p.fim ? difDias(p.inicio, p.fim) + 1 : 0
        const feito = total ? Math.min(1, Math.max(0, (difDias(p.inicio, hoje) + 1) / total)) : 0
        const est = estadoEfetivo(p, hoje)
        const estoques = est !== 'encerrado' ? itens.map((i) => estoqueDoItem(i, base.frascos, base.aplicacoes, hoje)) : []
        return (
          <Link key={p.id} to={`/protocolos/${p.id}`} style={{ '--i': k, ...bordaCor(p) } as CSSProperties} className="card tocavel anima-entrada flex flex-col gap-3 border-l-4 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 text-lg font-semibold break-words">{nomeProtocolo(p, base.itens, base.subs)}</span>
                <span className="text-sm text-fraco">{pr.texto} · {t('iniciado em {data}', { data: dataDiaMes(p.inicio) })}</span>
              </div>
              {est !== 'ativo' && <SeloEstado estado={est} />}
            </div>
            {total > 0 && (
              <div className="h-2 overflow-hidden rounded-full bg-sup2" role="progressbar" aria-label={t('Andamento do protocolo')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(feito * 100)}>
                <div className="barra-anima h-full w-full rounded-full bg-acento" style={{ transform: `translateX(${(feito - 1) * 100}%)` }} />
              </div>
            )}
            <div className="flex flex-col gap-2 border-t border-sup2 pt-3">
              {itens.map((i) => (
                <span key={i.id} className="flex flex-wrap justify-between gap-x-3 text-sm">
                  {(itens.length > 1 || nomeSubstancia(i.substanciaId, base.subs) !== nomeProtocolo(p, base.itens, base.subs)) && <b className="break-words">{nomeSubstancia(i.substanciaId, base.subs)}</b>}
                  <span className="text-suave">{textoDoItem(base, i.id)} · {frequenciaCurta(i.frequencia, i.horarios)}</span>
                </span>
              ))}
            </div>
            {estoques.length > 0 && (
              <div className="flex flex-col gap-1">
                {estoques.map((e, j) => (
                  <SeloEstoque key={itens[j].id} e={e} nome={itens.length > 1 ? nomeSubstancia(itens[j].substanciaId, base.subs) : undefined} />
                ))}
              </div>
            )}
            {estadoEfetivo(p, hoje) === 'pausado' && <span className="text-sm font-medium text-aviso">{p.pausadoAte ? t('Pausado até {data}', { data: dataCurta(p.pausadoAte) }) : t('Pausado sem data de volta')}</span>}
            {pr.pausaDeCiclo && estadoEfetivo(p, hoje) === 'ativo' && (
              <span className="rounded-lg bg-sup2 px-3 py-2 text-sm font-medium text-suave">{pr.diasAteVoltar === 1 ? t('Pausa de ciclo · próximo ciclo começa em 1 dia') : t('Pausa de ciclo · próximo ciclo começa em {n} dias', { n: pr.diasAteVoltar ?? 0 })}</span>
            )}
          </Link>
        )
      })}
      </div>
    </Tela>
  )
}

/** Resumo curto do estoque de uma linha: "Frasco: 12 doses restantes" ou o selo "Sem frasco no estoque". */
export function SeloEstoque({ e, nome }: { e: EstoqueDoItem; nome?: string }) {
  // "Frasco: N doses restantes" rola do valor antigo ao novo ao registrar/desfazer
  const doses = Math.round(useNumeroAnimado(e.doses ?? 0))
  if (!e.frasco) {
    return (
      <span className="flex items-center gap-2 self-start text-sm font-medium text-aviso-texto">
        <IcoAlerta tam={16} className="shrink-0 text-aviso" /> {t('Sem frasco no estoque')}{nome ? ` · ${nome}` : ''}
      </span>
    )
  }
  const pouco = e.vencido || (e.doses !== null && e.doses <= 2)
  return (
    <span className={`flex items-center gap-2 text-sm font-medium ${pouco ? 'text-aviso-texto' : 'text-suave'}`}>
      {pouco ? <IcoAlerta tam={16} className="shrink-0 text-aviso" /> : <IcoEstoque tam={16} className="shrink-0 text-fraco" />}
      {nome ? `${nome} · ` : ''}{resumoEstoque(e, e.doses === null ? null : doses)}
    </span>
  )
}

export function DetalheProtocolo() {
  const { id } = useParams()
  const base = useBase()
  const nav = useNavigate()
  const voltarOu = useVoltar()
  const abrir = useDoseUI()
  const toast = useToast()
  const [acao, setAcao] = useState<null | 'menu' | 'pausar' | 'encerrar' | 'apagar'>(null)
  if (!base) return <Tela><Carregando /></Tela>
  const p = base.protocolos.find((x) => x.id === id)
  if (!p) return <NaoAchou titulo={t('Protocolo não encontrado')} para="/protocolos" rotulo={t('Ver protocolos')} />
  const hoje = hojeStr()
  const agora = new Date()
  const itens = linhasDe(base, p)
  const nome = nomeProtocolo(p, base.itens, base.subs)
  const estado = estadoEfetivo(p, hoje)
  const pr = progresso(p, hoje)
  const proximas = proximosSlots([p], itens, agora, 4)
  const registros = base.aplicacoes.filter((a) => a.protocoloId === p.id).sort((a, b) => b.dataHora.localeCompare(a.dataHora))
  const blends = itens.filter((i) => base.subs.get(i.substanciaId)?.tipo === 'blend')

  const registrarAgora = () => {
    const doDia = slotsDoDia([p], itens, hoje).map((s) => ({ s, st: statusSlot(s, base.aplicacoes, agora) }))
    const alvo = doDia.find((x) => x.st === 'atrasada') ?? doDia.find((x) => x.st === 'pendente')
    if (alvo) abrir({ tipo: 'registrar', itemId: alvo.s.itemId, slot: alvo.s })
    else if (itens[0]) abrir({ tipo: 'registrar', itemId: itens[0].id })
  }

  return (
    <Tela className="min-h-dvh">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => voltarOu('/protocolos')} aria-label={t('Voltar')} className="icone-btn -ml-2.5"><IcoVoltar /></button>
        <button type="button" onClick={() => setAcao('menu')} aria-label={t('Mais ações')} className="icone-btn -mr-2.5"><IcoPontos tam={20} /></button>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <h1 className="flex items-center gap-2 text-2xl leading-tight font-semibold break-words"><PontoCor protocolo={p} tam={14} />{nome}</h1>
          <SeloEstado estado={estado} />
        </div>
        <span className="text-sm text-fraco">{t('Iniciado em {data}', { data: dataBr(p.inicio) })} · {p.fim ? t('até {data}', { data: dataBr(p.fim) }) : t('sem data de fim')}</span>
      </div>

      {estado === 'pausado' && (
        <Nota tipo="aviso">{p.pausadoAte ? t('Pausado até {data}', { data: dataBr(p.pausadoAte) }) : t('Pausado sem data de volta')}. {t('Os lembretes param durante a pausa; o histórico fica como está.')}</Nota>
      )}
      {estado === 'encerrado' && (
        <Nota>
          {t(p.estado === 'encerrado' ? 'Encerrado em {data}.' : 'Terminou em {data}.', { data: terminouEm(p, hoje) ? dataBr(terminouEm(p, hoje)!) : '—' })} {p.estado !== 'encerrado' ? t('O histórico continua salvo. Dá para duplicar para um novo ciclo ou editar a duração para continuar.') : t('O histórico continua salvo. Dá para duplicar para um novo ciclo.')}
        </Nota>
      )}

      <div className="card anima-entrada flex flex-col border-l-4" style={bordaCor(p)}>
        {itens.map((i) => {
          const s = base.subs.get(i.substanciaId)
          const e = estado !== 'encerrado' ? estoqueDoItem(i, base.frascos, base.aplicacoes, hoje) : undefined
          const du = doseDoItem(base, i.id, hoje)
          return (
            <div key={i.id} className="flex flex-col gap-1 border-t border-sup2 px-4 py-3 first:border-t-0">
              <span className="flex flex-wrap items-center gap-2 text-base font-medium">
                {s?.nome ?? t('Substância')}
                {s?.tipo === 'blend' && <span className="selo border border-borda text-suave">Blend</span>}
              </span>
              <span className="text-sm text-suave">{textoDoItem(base, i.id)} · {descreverFrequencia(i.frequencia, i.horarios)}</span>
              {estado !== 'encerrado' && du?.falta === 'lacrado' && du.frasco && (
                <Link to={`/estoque/frasco/${du.frasco.id}/reconstituir`} className="link self-start">{t('Informe a diluição para ver as unidades')}</Link>
              )}
              {e && (
                <div className="flex flex-wrap items-center gap-x-4 pt-1">
                  {e.frasco ? (
                    <Link to={`/estoque/frasco/${e.frasco.id}`} className="flex min-h-11 items-center"><SeloEstoque e={e} /></Link>
                  ) : (
                    <SeloEstoque e={e} />
                  )}
                  {(!e.frasco || (e.doses !== null && e.doses <= 2)) && (
                    <Link to={`/estoque/frasco/novo?sub=${i.substanciaId}&item=${i.id}`} className="link">
                      <IcoMais tam={20} /> {e.frasco ? t('Adicionar o próximo frasco') : t('Adicione o frasco para acompanhar o estoque')}
                    </Link>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {blends.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm leading-relaxed text-fraco">{t('A dose é registrada para o blend inteiro, pelo nome que você deu. O app não divide por componente.')}</p>
          {blends.map((b) => {
            const frasco = base.frascos.find((f) => f.substanciaId === b.substanciaId && f.status !== 'descartado' && f.status !== 'acabou')
            return (
              <div key={b.id} className="flex flex-wrap gap-x-4">
                <Link className="link" to={`/novo/blend?id=${b.substanciaId}`}>{t('Ver ou editar o cadastro do blend')}</Link>
                {frasco && <Link className="link" to={`/estoque/frasco/${frasco.id}/reconstituir`}>{t('Ver frasco e reconstituição')}</Link>}
              </div>
            )
          })}
        </div>
      )}

      <div className="card flex items-center justify-between px-4 py-3">
        <span className="text-sm font-medium">{pr.texto}</span>
        <span className="text-sm text-fraco">{p.ciclo ? `${t('Ciclo {on} sim / {off} não', { on: p.ciclo.diasOn, off: p.ciclo.diasOff })}${pr.pausaDeCiclo ? ' · ' + t('em pausa') : ''}` : t('Sem ciclo')}</span>
      </div>

      {estado !== 'encerrado' && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('Próximas doses')}</h2>
          {proximas.length === 0 && <p className="m-0 text-sm text-fraco">{estado === 'pausado' ? t('Nenhuma enquanto estiver pausado.') : t('Nenhuma dose prevista.')}</p>}
          {proximas.map((s) => (
            <div key={s.chave + s.itemId} className="flex min-h-11 items-center justify-between gap-3 border-b border-sup2 py-2 text-sm">
              <span className="flex min-w-0 flex-col">
                <span>{diaRelativo(s.dia, hoje)} · <b>{nomeSubstancia(s.substanciaId, base.subs)}</b></span>
                <span className="text-sm text-suave">{textoDoItem(base, s.itemId)}</span>
              </span>
              <span className="shrink-0 font-mono font-medium">{s.horario}</span>
            </div>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t('Últimos registros')}</h2>
          <Link className="link" to={`/historico?p=${p.id}`}>{t('Ver histórico')}</Link>
        </div>
        {registros.length === 0 && <p className="m-0 text-sm text-fraco">{t('Nenhum registro ainda.')}</p>}
        <UltimosRegistros registros={registros.slice(0, 3)} base={base} hoje={hoje} abrir={(id) => abrir({ tipo: 'opcoes', aplicacaoId: id })} />
      </section>

      <Link to={`/protocolos/${p.id}/acompanhar`} className="card flex min-h-[60px] items-center justify-between px-4">
        <span className="flex flex-col">
          <span className="text-base font-medium">{t('Acompanhar')}</span>
          <span className="text-sm text-fraco">{t('Peso, fotos e minhas escalas')}{p.escalas?.length ? ` · ${p.escalas.length}` : ''}</span>
        </span>
        <IcoSeta tam={20} className="text-fraco" />
      </Link>
      <Link to={`/protocolos/${p.id}/relatorio`} className="btn-secundario mt-auto">{t('Exportar')}</Link>
      {estado !== 'encerrado' && <button type="button" className="btn-primario" onClick={registrarAgora}>{t('Registrar dose agora')}</button>}

      {acao === 'menu' && (
        <Sheet titulo={nome} aoFechar={() => setAcao(null)}>
          <div className="flex flex-col">
            {p.estado !== 'encerrado' && (
              <button type="button" className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium" onClick={() => nav(`/protocolos/${p.id}/editar`)}>
                <IcoEditar /> {t('Editar')}
              </button>
            )}
            {estado === 'ativo' && (
              <button type="button" className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium" onClick={() => setAcao('pausar')}>
                <IcoPausa /> {t('Pausar')}
              </button>
            )}
            {estado === 'pausado' && (
              <BotaoAcao
                className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium disabled:opacity-60"
                acao={async () => {
                  await repo.retomarProtocolo(p.id)
                  setAcao(null)
                  toast({ titulo: t('Protocolo retomado'), texto: nome })
                }}
              >
                <IcoPlay /> {t('Retomar')}
              </BotaoAcao>
            )}
            <button type="button" className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium" onClick={() => nav(`/protocolos/${p.id}/duplicar`)}>
              <IcoCopiar /> {t('Duplicar para novo ciclo')}
            </button>
            {estado !== 'encerrado' && (
              <button type="button" className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium text-erro" onClick={() => setAcao('encerrar')}>
                <IcoParar /> {t('Encerrar protocolo')}
              </button>
            )}
            <button type="button" className="flex min-h-14 items-center gap-3 rounded-xl px-3 text-base font-medium text-erro" onClick={() => setAcao('apagar')}>
              <IcoLixo /> {t('Apagar protocolo')}
            </button>
          </div>
          <button type="button" className="btn-neutro" onClick={() => setAcao(null)}>{t('Cancelar')}</button>
        </Sheet>
      )}
      {acao === 'pausar' && <Pausar protocolo={p} nome={nome} fechar={() => setAcao(null)} />}
      {acao === 'encerrar' && (
        <Dialogo titulo={`Encerrar ${nome}?`} aoFechar={() => setAcao(null)}>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm leading-relaxed text-suave">
            <li>{t('Os lembretes deste protocolo param.')}</li>
            <li>{t('O histórico continua salvo em Concluídos.')}</li>
            <li>{t('Dá para duplicar depois para um novo ciclo.')}</li>
          </ul>
          <BotaoAcao
            className="btn-perigo"
            ocupadoTexto={t('Encerrando…')}
            acao={async () => {
              await repo.encerrarProtocolo(p.id)
              setAcao(null)
              toast({ tipo: 'info', titulo: t('Protocolo encerrado'), texto: nome })
              nav('/protocolos')
            }}
          >
            {t('Encerrar')}
          </BotaoAcao>
          <button type="button" className="btn-neutro" onClick={() => setAcao(null)}>{t('Manter ativo')}</button>
        </Dialogo>
      )}
      {acao === 'apagar' && (
        <Dialogo titulo={t('Apagar {nome}?', { nome })} aoFechar={() => setAcao(null)}>
          <p className="m-0 text-base leading-relaxed text-suave">
            {registros.length === 1 ? t('Apaga o protocolo e 1 registro de dose dele, sem volta.') : t('Apaga o protocolo e {n} registros de dose dele, sem volta.', { n: registros.length })} {t('Frascos e substâncias continuam no app.')}
          </p>
          {registros.length > 0 && <p className="m-0 text-sm text-fraco">{t('Para guardar o histórico, prefira “Encerrar protocolo”.')}</p>}
          <BotaoAcao
            className="btn-perigo"
            ocupadoTexto={t('Apagando…')}
            acao={async () => {
              await repo.apagarProtocolo(p.id)
              setAcao(null)
              toast({ tipo: 'info', titulo: t('Protocolo apagado'), texto: nome })
              nav('/protocolos', { replace: true })
            }}
          >
            {t('Apagar')}
          </BotaoAcao>
          <button type="button" className="btn-neutro" onClick={() => setAcao(null)}>{t('Cancelar')}</button>
        </Dialogo>
      )}
    </Tela>
  )
}

function Pausar({ protocolo, nome, fechar }: { protocolo: Protocolo; nome: string; fechar: () => void }) {
  const toast = useToast()
  const [comData, setComData] = useState(true)
  const [ate, setAte] = useState(somaDias(hojeStr(), 14))
  const [erro, setErro] = useState('')
  return (
    <Dialogo titulo={`Pausar ${nome}?`} aoFechar={fechar}>
      <p className="m-0 text-sm text-suave">{t('Os lembretes param durante a pausa. O histórico fica como está.')}</p>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-medium text-fraco">{t('Voltar quando?')}</legend>
        <label className="card flex min-h-[52px] items-center gap-3 px-4 text-sm font-medium">
          <input type="radio" name="pausa" className="h-5 w-5" checked={comData} onChange={() => setComData(true)} />
          Em uma data
          {comData && <input type="date" aria-label={t('Data de volta')} className="campo ml-auto h-11 w-auto px-2 text-sm" value={ate} min={somaDias(hojeStr(), 1)} onChange={(e) => { setAte(e.target.value); setErro('') }} />}
        </label>
        <label className="card flex min-h-[52px] items-center gap-3 px-4 text-sm font-medium">
          <input type="radio" name="pausa" className="h-5 w-5" checked={!comData} onChange={() => setComData(false)} />
          {t('Sem data, eu retomo')}
        </label>
      </fieldset>
      {erro && <p role="alert" className="m-0 text-sm font-medium text-erro">{erro}</p>}
      <BotaoAcao
        className="btn-primario"
        ocupadoTexto={t('Pausando…')}
        acao={async () => {
          if (comData && (!ate || ate <= hojeStr())) return setErro(t('Escolha uma data a partir de amanhã.'))
          await repo.pausarProtocolo(protocolo.id, comData ? ate : undefined)
          fechar()
          toast({ tipo: 'info', titulo: t('Protocolo pausado'), texto: comData ? t('Volta em {data}', { data: dataBr(ate) }) : t('Sem data de volta') })
        }}
      >
        {t('Pausar')}
      </BotaoAcao>
      <button type="button" className="btn-texto" onClick={fechar}>{t('Cancelar')}</button>
    </Dialogo>
  )
}

export function Historico() {
  const base = useBase()
  const voltarOu = useVoltar()
  const abrir = useDoseUI()
  const [params, setParams] = useSearchParams()
  const filtro = params.get('p') ?? ''
  const hoje = hojeStr()
  const [mes, setMes] = useState(() => hoje.slice(0, 7))
  if (!base) return <Tela><Carregando /></Tela>

  const protocolos = filtro ? base.protocolos.filter((p) => p.id === filtro) : base.protocolos
  const regs = base.aplicacoes.filter((a) => !filtro || a.protocoloId === filtro).sort((a, b) => b.dataHora.localeCompare(a.dataHora))
  const [ano, m] = mes.split('-').map(Number)
  const primeiro = new Date(ano, m - 1, 1)
  const diasNoMes = new Date(ano, m, 0).getDate()
  let previstas = 0
  let feitas = 0
  const dias = Array.from({ length: diasNoMes }, (_, k) => {
    const dia = diaDe(new Date(ano, m - 1, k + 1))
    if (dia > hoje) return { dia, n: k + 1, st: 'futuro' as const }
    const r = resumoDoDia(protocolos, base.itens, regs, dia)
    previstas += r.previstas
    feitas += r.feitas
    const st = r.previstas === 0 ? ('nada' as const) : r.feitas === r.previstas ? ('todas' as const) : r.feitas > 0 ? ('parte' as const) : ('nenhuma' as const)
    return { dia, n: k + 1, st }
  })
  const doMes = regs.filter((a) => diaDe(new Date(a.dataHora)).startsWith(mes))
  const grupos = new Map<string, typeof doMes>()
  for (const a of doMes) {
    const d = diaDe(new Date(a.dataHora))
    grupos.set(d, [...(grupos.get(d) ?? []), a])
  }
  const mudarMes = (delta: number) => {
    const d = new Date(ano, m - 1 + delta, 1)
    setMes(diaDe(d).slice(0, 7))
  }
  const rotuloSt = { todas: t('todas feitas'), parte: t('parte feita'), nenhuma: t('nenhuma feita'), nada: t('sem dose prevista'), futuro: '' }

  return (
    <Tela>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => voltarOu('/hoje')} aria-label={t('Voltar')} className="icone-btn -ml-2.5"><IcoVoltar /></button>
        <h1 className="text-2xl font-semibold">{t('Histórico')}</h1>
        <label className="relative ml-auto">
          <span className="sr-only">{t('Filtrar por protocolo')}</span>
          <select
            className="h-11 max-w-[170px] appearance-none rounded-xl border border-borda bg-sup pr-8 pl-3 text-sm font-medium"
            value={filtro}
            onChange={(e) => setParams(e.target.value ? { p: e.target.value } : {}, { replace: true })}
          >
            <option value="">{t('Todos')}</option>
            {base.protocolos.map((p) => <option key={p.id} value={p.id}>{nomeProtocolo(p, base.itens, base.subs)}</option>)}
          </select>
          <IcoBaixo tam={16} className="pointer-events-none absolute top-4 right-3" />
        </label>
      </div>

      <section aria-label={t('Calendário de {mes}', { mes: nomeMes(m - 1) })} className="card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <button type="button" className="icone-btn" aria-label={t('Mês anterior')} onClick={() => mudarMes(-1)}><IcoVoltar tam={20} /></button>
          <div className="flex flex-col items-center">
            <b className="text-base capitalize">{nomeMes(m - 1)} {ano}</b>
            <span className="text-sm text-fraco">{t('{feitas} de {previstas} doses até agora', { feitas, previstas })}</span>
          </div>
          <button type="button" className="icone-btn" aria-label={t('Próximo mês')} disabled={mes >= hoje.slice(0, 7)} onClick={() => mudarMes(1)}><IcoSeta tam={20} /></button>
        </div>
        <div aria-hidden="true" className="grid grid-cols-7 text-center text-mini font-medium text-fraco">
          {(idioma() === 'en' ? 'SMTWTFS' : 'DSTQQSS').split('').map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: primeiro.getDay() }, (_, i) => <span key={'v' + i} />)}
          {dias.map((d) => (
            <span
              key={d.dia}
              aria-label={`${dataMedia(d.dia)}${rotuloSt[d.st] ? ': ' + rotuloSt[d.st] : ''}`}
              className={`flex h-10 items-center justify-center rounded-full text-sm font-medium ${
                d.st === 'todas' ? 'bg-ok text-sobre-acento' : d.st === 'parte' ? 'border-2 border-ok text-ok' : d.st === 'nenhuma' ? 'border border-dashed border-borda text-suave' : 'text-fraco'
              } ${d.dia === hoje ? 'underline underline-offset-4' : ''}`}
            >
              {d.n}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-mini font-medium text-suave">
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-ok" />{t('Todas tomadas')}</span>
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border-2 border-ok" />{t('Parte')}</span>
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-dashed border-borda" />{t('Nenhuma')}</span>
        </div>
      </section>

      {doMes.length === 0 && <p className="m-0 card p-4 text-sm text-suave">{t('Nenhum registro em {mes}.', { mes: nomeMes(m - 1) })}</p>}
      {[...grupos.entries()].map(([dia, lista], gi) => (
        <div key={dia} className="anima-entrada flex flex-col gap-2 [contain-intrinsic-size:auto_160px] [content-visibility:auto]" style={{ '--i': gi } as CSSProperties}>
          <span className="text-sm font-medium text-fraco">{dataMedia(dia)}{dia === hoje ? ' · ' + t('hoje') : ''}</span>
          <GrupoDia lista={lista} base={base} filtro={filtro} abrir={(id) => abrir({ tipo: 'opcoes', aplicacaoId: id })} />
        </div>
      ))}
    </Tela>
  )
}

/** Últimos 3 registros: o novo entra deslizando com brilho; o desfeito/apagado desliza e some. */
function UltimosRegistros({ registros, base, hoje, abrir }: { registros: Aplicacao[]; base: Base; hoje: string; abrir: (id: string) => void }) {
  const lista = useListaComSaida(registros, (a) => a.id)
  return (
    <>
      {lista.map(({ item: a, saindo }) => (
        <LinhaRegistro key={a.id} a={a} saindo={saindo} texto={`${diaRelativo(diaDe(new Date(a.dataHora)), hoje)} ${horaDe(new Date(a.dataHora))} · ${nomeSubstancia(a.substanciaId, base.subs)}${a.status === 'feita' ? ` · ${textoDoRegistro(base, a)}` : ''}`} abrir={() => abrir(a.id)} />
      ))}
    </>
  )
}

function LinhaRegistro({ a, saindo, texto, abrir }: { a: Aplicacao; saindo: boolean; texto: string; abrir: () => void }) {
  const recente = useRecente(a.id)
  return (
    <button type="button" onClick={abrir} disabled={saindo} className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border-b border-sup2 text-left text-sm ${saindo ? 'anima-sai' : recente ? 'anima-nova anima-brilho' : ''}`}>
      <span>{texto}</span>
      <span className="text-sm"><StatusTomada status={a.status} /></span>
    </button>
  )
}

/** Registros de um dia no Histórico: o apagado desliza e some; o novo entra com brilho. */
function GrupoDia({ lista, base, filtro, abrir }: { lista: Aplicacao[]; base: Base; filtro: string; abrir: (id: string) => void }) {
  const itens = useListaComSaida(lista, (a) => a.id)
  return (
    <div className="card flex flex-col overflow-hidden">
      {itens.map(({ item: a, saindo }) => (
        <LinhaHistorico key={a.id} a={a} saindo={saindo} base={base} filtro={filtro} abrir={() => abrir(a.id)} />
      ))}
    </div>
  )
}

function LinhaHistorico({ a, saindo, base, filtro, abrir }: { a: Aplicacao; saindo: boolean; base: Base; filtro: string; abrir: () => void }) {
  const recente = useRecente(a.id)
  const d = new Date(a.dataHora)
  const fr = a.frascoId ? base.frascos.find((f) => f.id === a.frascoId) : undefined
  const extra = [a.local && tSe(a.local), fr ? `${t('frasco')} ${fr.reconstituidoEm ? t('aberto em {data}', { data: dataCurta(fr.reconstituidoEm) }) : `${fr.mgTotal} mg`}` : '', a.motivo ? t('Motivo: {m}', { m: tSe(a.motivo).toLowerCase() }) : '', a.observacao].filter(Boolean).join(' · ')
  const pr = base.protocolos.find((x) => x.id === a.protocoloId)
  return (
    <div className={`flex items-center gap-3 border-t border-l-4 border-t-sup2 py-3 pr-2 pl-3 first:border-t-0 ${saindo ? 'anima-sai' : recente ? 'anima-nova anima-brilho' : ''}`} style={bordaCor(pr)}>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-sm">
          <StatusTomada status={a.status} /> <span className="font-medium">· {horaDe(d)}{a.status === 'feita' ? ` · ${textoDoRegistro(base, a)}` : ''}</span>
        </span>
        <span className="text-sm text-fraco">{pr && !filtro ? `${nomeProtocolo(pr, base.itens, base.subs)} · ` : ''}{nomeSubstancia(a.substanciaId, base.subs)}{extra ? ` · ${extra}` : ''}</span>
      </span>
      <button type="button" disabled={saindo} aria-label={t('Opções do registro das {hora}', { hora: horaDe(d) })} className="icone-btn text-fraco" onClick={abrir}><IcoPontos /></button>
    </div>
  )
}
