// T10 Hoje (painel), E10 Hoje vazio, M10 doses de um dia, N73 lembrete de backup (primeiro e a cada 7 dias), N06 reativar avisos,
// N04 convite para instalar (depois do primeiro registro de dose).
// De cima para baixo: doses de hoje (ação principal), a semana, avisos, próximas doses e atalhos de peso e estoque.
// As contas ficam em dominio/painel.ts (puras e testadas); aqui só se mostra.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { repo, useBase, useConfig, type Base } from '../dados/index.ts'
import { impressaoDados, tamanhoEstimado } from '../dados/backup.ts'
import { adiarLembrete, LIMITE_COMPARTILHAR_BYTES, lembreteBackup, type LembreteBackup } from '../dominio/backup-lembrete.ts'
import { AvisoRisco, useEnviarBackup } from './backup-envio.tsx'
import { type Slot, type StatusSlot } from '../dominio/agenda.ts'
import { dataCurta, dataDiaMes, dataLonga, diaCurto, diaDe, diaRelativo, difDias, horaDe, intervaloDias, parseDia, somaDias } from '../dominio/datas.ts'
import { fmtNum } from '../dominio/calculos.ts'
import { textoDoItem, textoDoRegistro } from './dose-texto.ts'
import { nomeProtocolo, nomeSubstancia } from '../dominio/nomes.ts'
import {
  alertasPainel,
  dosesDoDia,
  indexarPorDia,
  proximasDoses,
  resumirDia,
  resumoEstoquePainel,
  resumoPeso,
  resumoSemana,
  type Alerta,
  type DoseDoDia,
  type ResumoDia,
  type ResumoSemana,
} from '../dominio/painel.ts'
import { bordaCor, PontoCor } from '../ui/cor.tsx'
import type { Aplicacao, Frasco, Protocolo } from '../dominio/tipos.ts'
import { Carregando, Sheet, Tela, Vazio } from '../ui/base.tsx'
import { IcoAlerta, IcoCalendario, IcoCheck, IcoEngrenagem, IcoEstoque, IcoMais, IcoPeso, IcoProtocolos, IcoSeta, IcoSino, IcoX } from '../ui/icones.tsx'
import { DesenhoBancada } from '../ui/desenhos.tsx'
import { FrascoVencido, useDoseUI } from './dose.tsx'
import { PrePermissao, AvisosBloqueados, ConviteInstalar } from './inicio.tsx'
import { mostrarConviteInstalar } from '../dominio/primeiro-acesso.ts'
import { useInstalacao } from '../sistema/instalar.ts'
import { useToast } from '../ui/toast.tsx'
import { CheckAnimado, NumeroAnimado, TudoFeito } from '../ui/celebracao.tsx'
import { useListaComSaida } from '../ui/base.tsx'
import { useMudou, useRecente } from '../ui/movimento.ts'
import { t } from '../i18n.ts'

function useAgora(intervalo = 30000) {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setAgora(new Date()), intervalo)
    return () => window.clearInterval(t)
  }, [intervalo])
  return agora
}

function CabecalhoHoje({ hoje }: { hoje: string }) {
  return (
    <div className="flex items-end justify-between">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-fraco">{dataLonga(hoje)}</span>
        <h1 className="text-titulo leading-tight font-semibold">{t('Hoje')}</h1>
      </div>
      <Link to="/ajustes" aria-label={t('Configurações')} className="icone-btn border border-linha bg-sup"><IcoEngrenagem tam={20} /></Link>
    </div>
  )
}

function doseTexto(base: Base, s: Slot): string {
  return textoDoItem(base, s.itemId)
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function Hoje() {
  const base = useBase()
  const agora = useAgora()
  const hoje = diaDe(agora)
  const abrir = useDoseUI()
  const toast = useToast()
  const ultimoBackup = useConfig('ultimoBackup')
  const adiado = useConfig('backupAdiadoAte')
  const primeiroUso = useConfig('primeiroUso')
  const impressao = useConfig('backupImpressao')
  // resumo dos dados agora: o lembrete só volta quando algo mudou desde o último backup
  const impressaoAtual = useLiveQuery(() => impressaoDados(repo))
  // fica no Hoje (não no cartão): o cartão some quando o backup dá certo, as mensagens não
  const envio = useEnviarBackup()
  const reativar = useConfig('reativarAvisos')
  const convite = useConfig('conviteInstalar')
  const fluxoAntigo = useConfig('onboarding')
  const inst = useInstalacao()
  const [dialogo, setDialogo] = useState<null | 'pre' | 'bloq' | { frasco: Frasco }>(null)
  const [diaAberto, setDiaAberto] = useState<string | null>(null)

  // Todas as contas do painel de uma vez: só refazem quando os dados mudam ou o relógio anda (30 s),
  // não a cada toque/diálogo. Calculado antes dos retornos abaixo (hooks precisam rodar sempre).
  const painel = useMemo(() => {
    if (!base) return undefined
    const porDia = indexarPorDia(base.aplicacoes)
    return {
      porDia,
      hojeDoses: dosesDoDia(base.protocolos, base.itens, porDia, hoje, agora),
      semana: resumoSemana(base.protocolos, base.itens, base.aplicacoes, agora, porDia),
      proximas: proximasDoses(base.protocolos, base.itens, agora),
      alertas: alertasPainel(base, agora, porDia),
      peso: resumoPeso(base.medicoes),
      estoque: resumoEstoquePainel(base, hoje),
    }
  }, [base, agora, hoje])

  const slots = (painel?.hojeDoses ?? []).map((d) => ({ s: d.slot, st: d.status as StatusSlot }))
  const feitas = slots.filter((x) => x.st === 'feita').length
  const tudoFeito = slots.length > 0 && feitas === slots.length
  const proxHoje = slots.find((x) => x.st === 'pendente') ?? slots.find((x) => x.st === 'atrasada')
  const pronto = !!base && ultimoBackup.carregado
  const acabouAgora = useMudou(tudoFeito, pronto) && tudoFeito
  const trocouProxima = useMudou(proxHoje ? proxHoje.s.chave + proxHoje.s.itemId : '', pronto)
  const avulsas = useListaComSaida(
    base
      ? base.aplicacoes
          .filter((a) => diaDe(new Date(a.dataHora)) === hoje && !slots.some((x) => x.s.itemId === a.itemId && x.s.chave === a.previsto))
          .sort((a, b) => a.dataHora.localeCompare(b.dataHora))
      : [],
    (a) => a.id,
  )

  if (!base || !painel || !ultimoBackup.carregado) return <Tela><CabecalhoHoje hoje={hoje} /><Carregando /></Tela>

  if (base.protocolos.length === 0) {
    return (
      <Tela>
        <CabecalhoHoje hoje={hoje} />
        <Vazio desenho={<DesenhoBancada />} titulo={t('Nada para hoje ainda')} texto={t('Cadastre o protocolo que você já segue. As doses do dia aparecem aqui, com um botão para registrar.')}>
          <Link to="/novo" className="btn-primario">{t('Criar protocolo')}</Link>
          <Link to="/restaurar" className="btn-texto">{t('Tenho um backup')}</Link>
        </Vazio>
      </Tela>
    )
  }

  const futura = proxHoje ? undefined : painel.proximas[0]?.doses[0]

  const clicarDose = (s: Slot, st: StatusSlot | 'futura', aplicacaoId?: string) => {
    if (st === 'atrasada') abrir({ tipo: 'atrasada', slot: s })
    else if (st === 'pendente') abrir({ tipo: 'registrar', itemId: s.itemId, slot: s })
    else if (st === 'feita' || st === 'pulada') {
      const id = aplicacaoId ?? base.aplicacoes.find((a) => a.itemId === s.itemId && a.previsto === s.chave)?.id
      if (id) abrir({ tipo: 'opcoes', aplicacaoId: id })
    }
  }

  const semFrascoIds = new Set(painel.alertas.flatMap((a) => (a.tipo === 'sem-frasco' ? [a.itemId] : [])))

  const lembrete = lembreteBackup({
    hoje,
    ultimoBackup: ultimoBackup.valor,
    adiadoAte: adiado.valor,
    primeiroUso: primeiroUso.valor,
    registros: base.aplicacoes.filter((a) => a.status === 'feita').length,
    temDados: base.protocolos.length > 0 || base.aplicacoes.length > 0 || base.medicoes.length > 0 || base.frascos.length > 0,
    dadosNovos: impressao.valor ? impressaoAtual !== undefined && impressao.valor !== impressaoAtual : true,
  })

  // dia aberto na folha: recalculado a cada render para refletir um registro feito com a folha aberta
  const resumoAberto = diaAberto ? (painel.semana.dias.find((d) => d.dia === diaAberto) ?? resumirDia(diaAberto, dosesDoDia(base.protocolos, base.itens, painel.porDia, diaAberto, agora))) : null

  return (
    <Tela>
      <CabecalhoHoje hoje={hoje} />

      {reativar.valor && (
        <div role="status" className="card flex flex-col gap-2 p-4">
          <span className="flex items-start gap-2 text-sm font-medium"><IcoSino tam={20} className="mt-0.5 shrink-0 text-fraco" /> {t('Seus dados voltaram, mas os avisos ficam ligados a cada aparelho. Ative de novo neste.')}</span>
          <div className="flex gap-2">
            <button type="button" className="btn-texto flex-1" onClick={() => repo.delConfig('reativarAvisos')}>{t('Agora não')}</button>
            <button type="button" className="btn-primario h-11 flex-1" onClick={() => setDialogo('pre')}>{t('Ativar avisos')}</button>
          </div>
        </div>
      )}

      {proxHoje ? (
        <ProximaDose key={proxHoje.s.chave + proxHoje.s.itemId} trocou={trocouProxima} atrasada={proxHoje.st === 'atrasada'} horario={proxHoje.s.horario} nome={nomeSubstancia(proxHoje.s.substanciaId, base.subs)} dose={doseTexto(base, proxHoje.s)} prot={base.protocolos.find((p) => p.id === proxHoje.s.protocoloId)} registrar={() => clicarDose(proxHoje.s, proxHoje.st)} />
      ) : tudoFeito ? (
        <TudoFeito total={slots.length} animar={acabouAgora}>
          {futura && <span className="mt-1 text-sm font-medium text-suave">Próxima: {diaRelativo(futura.dia, hoje).toLowerCase()} às {futura.horario} · {nomeSubstancia(futura.substanciaId, base.subs)}</span>}
        </TudoFeito>
      ) : futura ? (
        <div className="card anima-entrada flex flex-col gap-1 p-5">
          <span className="text-xs font-medium text-fraco">{t('Próxima dose')}</span>
          <span className="text-xl font-semibold">{nomeSubstancia(futura.substanciaId, base.subs)}</span>
          <span className="text-sm text-suave">{diaRelativo(futura.dia, hoje)} às {futura.horario} · {doseTexto(base, futura)}</span>
        </div>
      ) : null}

      <section aria-labelledby="t-doses-hoje" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="t-doses-hoje" className="text-xl font-semibold">{t('Doses de hoje')}</h2>
          {slots.length > 0 && <span className="text-sm font-medium text-fraco"><NumeroAnimado valor={feitas} /> de {slots.length}</span>}
        </div>
        {slots.length === 0 && <p className="m-0 card p-4 text-sm text-suave">{t('Nenhuma dose prevista para hoje.')}</p>}
        {slots.map(({ s, st }, k) => {
          const ap = base.aplicacoes.find((a) => a.itemId === s.itemId && a.previsto === s.chave)
          return (
            <LinhaDose
              key={s.chave + s.itemId}
              k={k}
              s={s}
              st={st}
              ap={ap}
              prot={base.protocolos.find((p) => p.id === s.protocoloId)}
              nome={nomeSubstancia(s.substanciaId, base.subs)}
              dose={st === 'feita' && ap ? textoDoRegistro(base, ap) : doseTexto(base, s)}
              semFrasco={(st === 'pendente' || st === 'atrasada') && semFrascoIds.has(s.itemId)}
              clicar={() => clicarDose(s, st)}
            />
          )
        })}
        {avulsas.map(({ item: a, saindo }) => (
          <LinhaAvulsa key={a.id} a={a} saindo={saindo} dose={textoDoRegistro(base, a)} nome={nomeSubstancia(a.substanciaId, base.subs)} prot={base.protocolos.find((p) => p.id === a.protocoloId)} abrir={() => abrir({ tipo: 'opcoes', aplicacaoId: a.id })} />
        ))}
      </section>

      {convite.carregado && fluxoAntigo.carregado && mostrarConviteInstalar({ registros: base.aplicacoes.filter((a) => a.status === 'feita').length, instalado: inst.instalado, convite: convite.valor, fluxoAntigo: !!fluxoAntigo.valor }) && <ConviteInstalar />}

      <SuaSemana semana={painel.semana} hoje={hoje} base={base} abrirDia={setDiaAberto} />

      <Atencao
        alertas={painel.alertas}
        base={base}
        hoje={hoje}
        abrirFrasco={(f) => setDialogo({ frasco: f })}
        abrirOntem={(doses) => (doses.length === 1 ? abrir({ tipo: 'atrasada', slot: doses[0] }) : setDiaAberto(somaDias(hoje, -1)))}
      >
        {lembrete && <LembreteDoBackup lembrete={lembrete} hoje={hoje} envio={envio} />}
      </Atencao>

      <ProximasDoses grupos={painel.proximas} base={base} hoje={hoje} />

      <Atalhos peso={painel.peso} estoque={painel.estoque} base={base} />

      {resumoAberto && (
        <FolhaDia
          r={resumoAberto}
          hoje={hoje}
          base={base}
          fechar={() => setDiaAberto(null)}
          clicar={(d) => {
            setDiaAberto(null)
            clicarDose(d.slot, d.status, d.aplicacaoId)
          }}
        />
      )}
      {envio.dialogos}
      {typeof dialogo === 'object' && dialogo !== null && (
        <FrascoVencido frasco={dialogo.frasco} base={base} aoFechar={() => setDialogo(null)} manter={() => setDialogo(null)} />
      )}
      {dialogo === 'pre' && (
        <PrePermissao
          aoFechar={() => setDialogo(null)}
          aoTerminar={(r) => {
            if (r === 'ativado') {
              setDialogo(null)
              toast({ titulo: t('Avisos ativados'), texto: t('Neste aparelho') })
            } else setDialogo('bloq')
          }}
        />
      )}
      {dialogo === 'bloq' && <AvisosBloqueados aoFechar={() => { setDialogo(null); void repo.delConfig('reativarAvisos') }} />}
    </Tela>
  )
}

/**
 * Cartão de destaque da Hoje (o item mais importante): cartão branco com a faixa do protocolo,
 * título grande e horário em destaque; o azul fica só no botão (regra 60-30-10).
 */
function ProximaDose({ trocou, atrasada, horario, nome, dose, prot, registrar }: { trocou: boolean; atrasada: boolean; horario: string; nome: string; dose: string; prot?: Protocolo; registrar: () => void }) {
  return (
    <div data-proxima-dose="" style={bordaCor(prot)} className={`card flex flex-col gap-4 border-l-4 p-5 ${trocou ? 'anima-troca' : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <span className={`flex items-center gap-2 text-xs font-medium ${atrasada ? 'text-aviso' : 'text-fraco'}`}>
          {atrasada && <IcoAlerta tam={16} />}
          {atrasada ? t('Dose atrasada') : t('Próxima dose')}
        </span>
        <span className="text-figura leading-none font-mono font-medium">{horario}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-2xl leading-tight font-semibold break-words">{nome}</span>
        <span className="text-lg font-medium text-suave">{dose}</span>
      </div>
      <button type="button" className="btn-primario" onClick={registrar}>{t('Registrar dose')}</button>
    </div>
  )
}

/** Ícone do estado de uma dose (sempre junto de um texto). */
function IconeStatus({ st, mudou = false }: { st: StatusSlot | 'futura'; mudou?: boolean }) {
  if (st === 'feita') return <CheckAnimado tam={32} festa={mudou} animar={mudou} />
  if (st === 'pulada') return <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sup2 text-erro"><IcoX tam={16} /></span>
  return <span className={`h-8 w-8 rounded-full border-2 ${st === 'atrasada' ? 'border-aviso' : 'border-borda'} ${st === 'futura' ? 'border-dashed' : ''}`} aria-hidden="true" />
}

/** Cartão de uma dose do dia. Quando o estado muda (registrar, desfazer), o ícone e o texto trocam com animação. */
function LinhaDose({ k, s, st, ap, prot, nome, dose, semFrasco, clicar }: { k: number; s: Slot; st: StatusSlot; ap?: Aplicacao; prot?: Protocolo; nome: string; dose: string; semFrasco: boolean; clicar: () => void }) {
  const mudou = useMudou(st)
  const recente = useRecente(ap?.id)
  return (
    <button type="button" onClick={clicar} data-estado={st} style={{ '--i': k, ...bordaCor(prot) } as CSSProperties} className={`card tocavel anima-entrada flex min-h-[76px] items-center gap-3 border-l-4 px-4 py-3 text-left ${recente && st === 'feita' ? 'anima-brilho' : ''}`}>
      <span key={st} className={`flex h-8 w-8 shrink-0 items-center justify-center ${mudou && st !== 'feita' ? 'anima-troca' : ''}`}>
        <IconeStatus st={st} mudou={mudou} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-lg leading-snug font-medium break-words">{nome}</span>
        <span key={st} className={`text-sm font-medium ${mudou ? 'anima-texto' : ''} ${st === 'atrasada' ? 'text-aviso' : st === 'pulada' ? 'text-erro' : st === 'feita' ? 'text-ok' : 'text-fraco'}`}>
          {st === 'feita' && ap ? `${t('Tomada às {hora}', { hora: horaDe(new Date(ap.dataHora)) })} · ${dose}` : st === 'pulada' ? t('Não feita') : st === 'atrasada' ? `${dose} · ${t('atrasada')}` : `${dose} · ${t('pendente')}`}
        </span>
        {semFrasco && (
          <span className="mt-0.5 flex items-center gap-1 self-start text-sm font-medium text-aviso-texto"><IcoAlerta tam={16} className="shrink-0 text-aviso" /> {t('Sem frasco no estoque')}</span>
        )}
      </span>
      <span className="font-mono text-sm font-medium">{s.horario}</span>
    </button>
  )
}

/** Registro de hoje fora dos horários previstos (avulso ou de um horário antigo). */
function LinhaAvulsa({ a, saindo, dose, nome, prot, abrir }: { a: Aplicacao; saindo: boolean; dose: string; nome: string; prot?: Protocolo; abrir: () => void }) {
  const recente = useRecente(a.id)
  return (
    <button type="button" onClick={abrir} disabled={saindo} style={bordaCor(prot)} className={`card tocavel flex min-h-[76px] items-center gap-3 border-l-4 px-4 py-3 text-left ${saindo ? 'anima-sai' : recente ? 'anima-nova anima-brilho' : 'anima-entrada'}`}>
      {a.status === 'feita' ? (
        <CheckAnimado tam={32} festa={recente} animar={recente} />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sup2 text-erro"><IcoX tam={16} /></span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-lg leading-snug font-medium break-words">{nome}</span>
        <span className={`text-sm font-medium ${a.status === 'feita' ? 'text-ok' : 'text-erro'}`}>
          {a.status === 'feita' ? `${t('Tomada')} · ${dose}` : t('Não feita')} · {a.previsto ? t('horário antigo') : t('registro avulso')}
        </span>
      </span>
      <span className="font-mono text-sm font-medium">{horaDe(new Date(a.dataHora))}</span>
    </button>
  )
}

// ---------- Sua semana ----------



/** Texto completo do dia para leitor de tela e para a folha: "2 previstas · 1 tomada · 1 sem registro". */
function contagemDia(r: ResumoDia, hoje: string): string {
  if (r.previstas === 0) return t('Nenhuma dose prevista')
  const partes = [plural(r.previstas, t('prevista'), t('previstas'))]
  if (r.dia <= hoje) partes.push(plural(r.feitas, t('tomada'), t('tomadas')))
  if (r.puladas) partes.push(plural(r.puladas, t('não feita'), t('não feitas')))
  if (r.semRegistro) partes.push(`${r.semRegistro} ${t('sem registro')}`)
  if (r.aFazer && r.dia <= hoje) partes.push(plural(r.aFazer, t('a fazer'), t('a fazer')))
  return partes.join(' · ')
}

function SuaSemana({ semana, hoje, base, abrirDia }: { semana: ResumoSemana; hoje: string; base: Base; abrirDia: (dia: string) => void }) {
  const dias = semana.dias
  return (
    <section aria-labelledby="t-semana" className="anima-entrada flex flex-col gap-3" style={{ '--i': 2 } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="t-semana" className="text-xl font-semibold">{t('Sua semana')}</h2>
        <span className="text-sm font-medium text-fraco">{intervaloDias(dias[0].dia, dias[6].dia)}</span>
      </div>
      <div className="-mx-2 grid grid-cols-7 gap-0.5">
        {dias.map((r) => (
          <CelulaDia key={r.dia} r={r} hoje={hoje} base={base} abrir={() => abrirDia(r.dia)} />
        ))}
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-suave">
        {semana.previstas === 0 ? (
          <span>{t('Nenhuma dose prevista nesta semana.')}</span>
        ) : (
          <span>
            <b className="text-texto"><NumeroAnimado valor={semana.feitas} /> {t('de')} {semana.previstas}</b> {semana.previstas === 1 ? t('dose tomada nesta semana') : t('doses tomadas nesta semana')}
          </span>
        )}
        {semana.sequencia > 1 && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-ok">
            <IcoCheck tam={16} /> {t('Tudo feito nos últimos {n} dias de dose', { n: semana.sequencia })}
          </span>
        )}
      </p>
    </section>
  )
}

function CelulaDia({ r, hoje, base, abrir }: { r: ResumoDia; hoje: string; base: Base; abrir: () => void }) {
  const ehHoje = r.dia === hoje
  const futuro = r.dia > hoje
  const completo = r.previstas > 0 && r.feitas === r.previstas
  const mudou = useMudou(`${r.feitas}/${r.previstas}`)
  const cores = r.protocolos.slice(0, 3).map((id) => base.protocolos.find((p) => p.id === id))
  const status =
    r.previstas === 0 ? (
      <span className="text-sm font-medium text-fraco">–</span>
    ) : futuro ? (
      <span className="flex items-center gap-0.5 text-mini font-medium text-fraco"><span aria-hidden="true" className="h-3 w-3 rounded-full border-[1.5px] border-dashed border-current" />{r.previstas}</span>
    ) : completo ? (
      <span className="flex items-center gap-0.5 text-mini font-medium text-ok"><IcoCheck tam={16} />{r.feitas}/{r.previstas}</span>
    ) : (
      <span className={`flex items-center gap-0.5 text-mini font-medium ${r.semRegistro ? 'text-aviso' : 'text-suave'}`}><span aria-hidden="true" className="h-3 w-3 rounded-full border-[1.5px] border-current" />{r.feitas}/{r.previstas}</span>
    )
  return (
    <button
      type="button"
      onClick={abrir}
      aria-current={ehHoje ? 'date' : undefined}
      aria-label={`${ehHoje ? t('Hoje') + ', ' : ''}${dataLonga(r.dia)}: ${contagemDia(r, hoje).toLowerCase()}`}
      className={`tocavel flex min-h-[96px] min-w-0 flex-col items-center justify-between gap-1 rounded-xl border px-0.5 py-2 ${ehHoje ? 'border-acento bg-sup shadow-[inset_0_0_0_1px_var(--color-acento)]' : 'border-linha bg-sup'}`}
    >
      <span className={`text-xs font-medium ${ehHoje ? 'text-texto' : 'text-fraco'}`}>{ehHoje ? t('hoje') : diaCurto(parseDia(r.dia).getDay())}</span>
      <span className={`text-xl leading-none font-semibold ${futuro || ehHoje ? 'text-texto' : 'text-suave'}`}>{parseDia(r.dia).getDate()}</span>
      <span aria-hidden="true" className="flex h-1.5 items-center gap-0.5">
        {cores.map((p, k) => <PontoCor key={k} protocolo={p} tam={6} />)}
      </span>
      <span key={mudou ? `${r.feitas}/${r.previstas}` : 'x'} className={mudou ? 'anima-troca' : ''}>{status}</span>
    </button>
  )
}

/** M10 Doses de um dia (tocar num dia da semana ou no aviso de ontem). Dias passados registram pelo fluxo de dose atrasada. */
function FolhaDia({ r, hoje, base, fechar, clicar }: { r: ResumoDia; hoje: string; base: Base; fechar: () => void; clicar: (d: DoseDoDia) => void }) {
  const rel = difDias(hoje, r.dia)
  const titulo = rel === 0 ? t('Hoje') : rel === 1 ? t('Amanhã') : rel === -1 ? t('Ontem') : dataLonga(r.dia).split(',')[0]
  return (
    <Sheet titulo={`${titulo}, ${dataCurta(r.dia)}`} sub={contagemDia(r, hoje)} aoFechar={fechar}>
      {r.previstas === 0 && <p className="m-0 card p-4 text-sm text-suave">{t('Nenhuma dose prevista neste dia.')}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {r.doses.map((d) => (
          <li key={d.slot.chave + d.slot.itemId}>
            <LinhaDoDia d={d} hoje={hoje} base={base} clicar={() => clicar(d)} />
          </li>
        ))}
      </ul>
      {r.dia < hoje && r.semRegistro > 0 && <p className="m-0 text-sm text-fraco">{t('Toque numa dose sem registro para dizer o que aconteceu. O app só guarda o que você informar.')}</p>}
      {r.dia <= hoje && r.previstas > 0 && <Link to="/historico" onClick={fechar} className="link self-start">{t('Ver histórico do mês')}</Link>}
    </Sheet>
  )
}

function LinhaDoDia({ d, hoje, base, clicar }: { d: DoseDoDia; hoje: string; base: Base; clicar: () => void }) {
  const ap = d.aplicacaoId ? base.aplicacoes.find((a) => a.id === d.aplicacaoId) : undefined
  const prot = base.protocolos.find((p) => p.id === d.slot.protocoloId)
  const dose = doseTexto(base, d.slot)
  const texto =
    d.status === 'feita' && ap
      ? `${t('Tomada às {hora}', { hora: horaDe(new Date(ap.dataHora)) })} · ${textoDoRegistro(base, ap)}`
      : d.status === 'pulada'
        ? t('Não feita')
        : d.status === 'atrasada'
          ? d.slot.dia < hoje
            ? `${dose} · ${t('sem registro')}`
            : `${dose} · ${t('atrasada')}`
          : d.status === 'futura'
            ? `${dose} · ${t('prevista')}`
            : `${dose} · ${t('pendente')}`
  const cor = d.status === 'feita' ? 'text-ok' : d.status === 'pulada' ? 'text-erro' : d.status === 'atrasada' ? 'text-aviso' : 'text-fraco'
  const conteudo = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center"><IconeStatus st={d.status} /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-medium break-words">{nomeSubstancia(d.slot.substanciaId, base.subs)}</span>
        <span className={`text-sm font-medium ${cor}`}>{texto}</span>
      </span>
      <span className="font-mono text-sm font-medium">{d.slot.horario}</span>
    </>
  )
  const cls = 'card flex min-h-[60px] w-full items-center gap-3 border-l-4 px-4 py-3 text-left'
  if (d.status === 'futura') return <div style={bordaCor(prot)} className={cls}>{conteudo}</div>
  return <button type="button" onClick={clicar} style={bordaCor(prot)} className={`${cls} tocavel`}>{conteudo}</button>
}

// ---------- Atenção ----------

function CartaoAviso({ tom, icone, titulo, texto, acao, para, onClick, prot }: { tom: 'aviso' | 'neutro'; icone: ReactNode; titulo: string; texto: string; acao: string; para?: string; onClick?: () => void; prot?: Protocolo }) {
  const aviso = tom === 'aviso'
  // Um formato só para todo cartão da Atenção: cartão branco com linha fina, ícone de 20 à esquerda,
  // título + texto, ação em azul à direita. Ligado a um protocolo: faixa na cor dele. Aviso (frasco
  // vencendo/acabando): ícone e título em âmbar escuro; o resto igual.
  const cls = `card tocavel flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left ${prot ? 'border-l-4' : ''}`
  const corpo = (
    <>
      <span className={`shrink-0 ${aviso ? 'text-aviso' : 'text-fraco'}`}>{icone}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-sm font-semibold ${aviso ? 'text-aviso-texto' : 'text-texto'}`}>{titulo}</span>
        <span className="text-sm text-fraco">{texto}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-texto">{acao}<IcoSeta tam={16} className="text-fraco" /></span>
    </>
  )
  const estilo = prot ? bordaCor(prot) : undefined
  if (para) return <Link to={para} style={estilo} className={cls}>{corpo}</Link>
  return <button type="button" onClick={onClick} style={estilo} className={cls}>{corpo}</button>
}

function Atencao({ alertas, base, hoje, abrirFrasco, abrirOntem, children }: { alertas: Alerta[]; base: Base; hoje: string; abrirFrasco: (f: Frasco) => void; abrirOntem: (doses: Slot[]) => void; children?: ReactNode }) {
  const temFilhos = Array.isArray(children) ? children.some(Boolean) : !!children
  if (!alertas.length && !temFilhos) return null
  const prot = (id: string) => base.protocolos.find((p) => p.id === id)
  const sub = (id: string) => nomeSubstancia(id, base.subs)
  return (
    <section aria-labelledby="t-atencao" className="anima-entrada flex flex-col gap-3" style={{ '--i': 3 } as CSSProperties}>
      <h2 id="t-atencao" className="text-xl font-semibold">{t('Atenção')}</h2>
      {alertas.map((a) => {
        switch (a.tipo) {
          case 'ontem': {
            const um = a.doses.length === 1
            const s = a.doses[0]
            return (
              <CartaoAviso
                key="ontem"
                tom="neutro"
                prot={um ? prot(s.protocoloId) : undefined}
                icone={<IcoCalendario tam={20} />}
                titulo={um ? `${t('Ontem às {hora}', { hora: s.horario })} · ${sub(s.substanciaId)}` : t('Ontem: {n} doses sem registro', { n: a.doses.length })}
                texto={um ? t('Sem registro. Diga o que aconteceu.') : t('Veja o dia e diga o que aconteceu.')}
                acao={um ? t('Registrar') : t('Ver')}
                onClick={() => abrirOntem(a.doses)}
              />
            )
          }
          case 'vencimento': {
            const f = base.frascos.find((x) => x.id === a.frascoId)
            if (!f) return null
            const nome = sub(a.substanciaId)
            const titulo = a.dias < 0 ? t('Frasco de {nome} passou da data', { nome }) : a.dias === 0 ? t('Frasco de {nome} vence hoje', { nome }) : t('Frasco de {nome} vence em {dias}', { nome, dias: plural(a.dias, t('dia'), t('dias')) })
            return <CartaoAviso key={'v' + a.frascoId} tom="aviso" icone={<IcoAlerta tam={20} />} titulo={titulo} texto={t('Você decide: descartar, manter ou corrigir a data.')} acao={t('Decidir')} onClick={() => abrirFrasco(f)} />
          }
          case 'acabando':
            return (
              <CartaoAviso
                key={'a' + a.frascoId}
                tom="aviso"
                icone={<IcoEstoque tam={20} />}
                titulo={a.doses === null ? t('Frasco de {nome} está acabando', { nome: sub(a.substanciaId) }) : a.doses === 0 ? t('Frasco de {nome}: menos de 1 dose', { nome: sub(a.substanciaId) }) : t('Frasco de {nome}: {doses}', { nome: sub(a.substanciaId), doses: plural(a.doses, t('dose restante'), t('doses restantes')) })}
                texto={t('Nenhum outro frasco desta substância no Estoque.')}
                acao={t('Adicionar')}
                para={`/estoque/frasco/novo?sub=${a.substanciaId}&item=${a.itemId}`}
              />
            )
          case 'sem-frasco': {
            const p = prot(a.protocoloId)
            const varias = base.itens.filter((x) => x.protocoloId === a.protocoloId).length > 1
            return (
              <CartaoAviso
                key={'s' + a.itemId}
                tom="neutro"
                prot={p}
                icone={<IcoEstoque tam={20} />}
                titulo={t('Adicione o frasco para acompanhar o estoque')}
                texto={`${p ? nomeProtocolo(p, base.itens, base.subs) : ''}${varias ? ` · ${sub(a.substanciaId)}` : ''} · ${t('sem frasco no estoque')}`}
                acao={t('Adicionar')}
                para={`/estoque/frasco/novo?sub=${a.substanciaId}&item=${a.itemId}`}
              />
            )
          }
          case 'termina': {
            const p = prot(a.protocoloId)
            if (!p) return null
            const quando = a.dias === 0 ? t('hoje') : a.dias === 1 ? t('amanhã') : diaRelativo(a.fim, hoje).toLowerCase()
            return (
              <CartaoAviso key={'t' + a.protocoloId} tom="neutro" prot={p} icone={<IcoProtocolos tam={20} />} titulo={t('{nome} termina {quando}', { nome: nomeProtocolo(p, base.itens, base.subs), quando })} texto={t('Último dia: {data}', { data: dataCurta(a.fim) })} acao={t('Ver')} para={`/protocolos/${p.id}`} />
            )
          }
        }
      })}
      {children}
    </section>
  )
}

// ---------- Próximas doses ----------

function ProximasDoses({ grupos, base, hoje }: { grupos: { dia: string; doses: Slot[] }[]; base: Base; hoje: string }) {
  if (!grupos.length) return null
  return (
    <section aria-labelledby="t-proximas" className="anima-entrada flex flex-col gap-2" style={{ '--i': 4 } as CSSProperties}>
      <div className="flex items-center justify-between">
        <h2 id="t-proximas" className="text-xl font-semibold">{t('Próximas doses')}</h2>
        <Link to="/protocolos" className="link px-1">{t('Ver tudo')}</Link>
      </div>
      <div className="card flex flex-col overflow-hidden">
        {grupos.map((g) => (
          <div key={g.dia} className="flex flex-col border-t border-sup2 first:border-t-0">
            <span className="px-4 pt-3 text-sm font-medium text-fraco">{difDias(hoje, g.dia) === 1 ? t('Amanhã') : dataLonga(g.dia).split(',')[0]} · {dataCurta(g.dia)}</span>
            {g.doses.map((s) => {
              const p = base.protocolos.find((x) => x.id === s.protocoloId)
              return (
                <Link key={s.chave + s.itemId} to={`/protocolos/${s.protocoloId}`} className="tocavel flex min-h-[48px] items-center gap-3 px-4">
                  <span className="w-12 shrink-0 font-mono text-sm font-medium">{s.horario}</span>
                  <PontoCor protocolo={p} tam={10} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{nomeSubstancia(s.substanciaId, base.subs)}</span>
                  <span className="max-w-[48%] text-right text-sm text-fraco">{doseTexto(base, s)}</span>
                </Link>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

// ---------- Atalhos: peso e estoque ----------

function Atalhos({ peso, estoque, base }: { peso: ReturnType<typeof resumoPeso>; estoque: ReturnType<typeof resumoEstoquePainel>; base: Base }) {
  const kg = (v: number) => `${fmtNum(v, 1)} kg`
  const variacao = !peso ? '' : peso.registros < 2 ? t('registrado em {data}', { data: dataDiaMes(peso.ultimo.data) }) : peso.variacao === 0 ? t('igual a {data}', { data: dataDiaMes(peso.primeiro.data) }) : `${peso.variacao > 0 ? '+' : '−'}${kg(Math.abs(peso.variacao))} ${t('desde {data}', { data: dataDiaMes(peso.primeiro.data) })}`
  const perto = estoque.maisPerto
  return (
    <section aria-labelledby="t-atalhos" className="anima-entrada flex flex-col gap-3" style={{ '--i': 5 } as CSSProperties}>
      <h2 id="t-atalhos" className="text-xl font-semibold">{t('Peso e estoque')}</h2>
      <div className="card flex flex-col">
        <div className="flex items-center gap-1 border-b border-sup2 pr-2">
          <Link to="/peso" className="tocavel flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-3">
            <IcoPeso tam={20} className="shrink-0 text-fraco" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium">{peso ? kg(peso.ultimo.kg) : t('Peso')}</span>
              <span className="text-sm text-fraco">{peso ? variacao : t('Nenhum peso registrado')}</span>
            </span>
          </Link>
          <Link to="/peso/medicao/nova" className="btn-secundario-curto shrink-0">
            <IcoMais tam={16} /> {t('Registrar')}
          </Link>
        </div>
        <Link to="/estoque" className="tocavel flex min-h-[60px] items-center gap-3 px-4 py-3">
          <IcoEstoque tam={20} className="shrink-0 text-fraco" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-medium">{estoque.emUso === 0 ? t('Nenhum frasco em uso') : plural(estoque.emUso, t('frasco em uso'), t('frascos em uso'))}</span>
            {perto && <span className="text-sm text-fraco">{nomeSubstancia(perto.substanciaId, base.subs)}: {perto.doses === 0 ? t('menos de 1 dose') : plural(perto.doses, t('dose restante'), t('doses restantes'))}</span>}
          </span>
          <IcoSeta tam={20} className="text-fraco" />
        </Link>
      </div>
    </section>
  )
}

/** N73: lembrete de backup em Atenção. Ação direta (enviar agora) e "Lembrar depois" (3 dias). */
function LembreteDoBackup({ lembrete, hoje, envio }: { lembrete: LembreteBackup; hoje: string; envio: ReturnType<typeof useEnviarBackup> }) {
  const nav = useNavigate()
  const enviarAgora = async () => {
    // arquivo grande demais para mandar com fotos: a tela Backup oferece "sem fotos"
    const est = await tamanhoEstimado(repo, true)
    if (est.bytes > LIMITE_COMPARTILHAR_BYTES) return nav('/ajustes/backup')
    await envio.enviar(true)
  }
  return (
    <section aria-labelledby="t-lembrete-backup" data-lembrete-backup="" className="card flex flex-col gap-3 px-4 py-4">
      <span className="flex items-start gap-3">
        <IcoAlerta tam={20} className="shrink-0 text-aviso" />
        <b id="t-lembrete-backup" className="text-sm font-semibold text-aviso-texto">
          {lembrete.tipo === 'primeiro' ? t('Você ainda não tem backup') : t('Último backup há {n} dias', { n: lembrete.dias })}
        </b>
      </span>
      {lembrete.tipo === 'primeiro' ? (
        <AvisoRisco compacto />
      ) : (
        <p className="m-0 text-sm leading-relaxed text-suave">{t('Você registrou coisas novas desde então. Uma cópia atualizada protege esses registros.')}</p>
      )}
      <div className="flex flex-col gap-1">
        <button type="button" className="btn-secundario" disabled={envio.ocupado} aria-busy={envio.ocupado} onClick={() => void enviarAgora()}>
          {envio.ocupado ? t('Preparando…') : t('Enviar backup agora')}
        </button>
        <button type="button" className="btn-texto" onClick={() => void repo.setConfig('backupAdiadoAte', adiarLembrete(hoje))}>{t('Lembrar depois')}</button>
      </div>
    </section>
  )
}
