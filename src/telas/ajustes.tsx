// T61 Configurações, T62 Lembretes, M61 agenda (.ics), T63 Backup, M62 restaurar, E72 erro,
// M63/M64 apagar tudo, T64 Sobre, Privacidade, Termos, T65 Minhas substâncias, M65.
import { useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { repo, useBase, useConfig, type Base } from '../dados/index.ts'
import { aplicarBackup, fmtBytes, lerBackup, tamanhoEstimado, TAMANHO_MAX_BACKUP, type PreviaBackup } from '../dados/backup.ts'
import { LIMITE_COMPARTILHAR_BYTES, textoUltimoBackup } from '../dominio/backup-lembrete.ts'
import { AvisoRisco, EstadoDoArmazenamento, useEnviarBackup } from './backup-envio.tsx'
import { comTeto, ehCotaCheia, mensagemDeErro } from '../dados/repo.ts'
import { estadoEfetivo, descreverFrequencia, proximosSlots } from '../dominio/agenda.ts'
import { dataBr, diaDe, diaRelativo, difDias, hojeStr, instante } from '../dominio/datas.ts'
import { gerarIcs, TITULO_AGENDA } from '../dominio/ics.ts'
import { nomeProtocolo, nomeSubstancia } from '../dominio/nomes.ts'
import { Cabecalho, Carregando, Chips, Dialogo, Nota, Tela } from '../ui/base.tsx'
import { erroNumero, fmtNum, lerNumero } from '../dominio/calculos.ts'
import { useVoltar } from '../ui/navegar.ts'
import { IcoAlerta, IcoArquivo, IcoCheck, IcoCompartilhar, IcoDownload, IcoMais, IcoSeta, IcoUpload } from '../ui/icones.tsx'
import { useToast } from '../ui/toast.tsx'
import { BotaoAcao } from '../ui/acao.tsx'
import { baixarArquivo } from '../sistema/imagem.ts'
import { avisoDeTeste, permissaoAtual, suporteAviso, temGatilhos, TEXTO_AVISO } from '../sistema/avisos.ts'
import { useInstalacao } from '../sistema/instalar.ts'
import { AvisosBloqueados, PrePermissao, VERSAO_AVISO, VIGENCIA_TERMOS } from './inicio.tsx'
import { rascunho } from './rascunho.ts'
import type { Pessoa, Substancia } from '../dominio/tipos.ts'

export const VERSAO_APP = '0.1.0'

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-medium text-fraco">{titulo}</h2>
      <div className="card flex flex-col overflow-hidden">{children}</div>
    </section>
  )
}

function LinhaLink({ to, rotulo, valor, perigo }: { to: string; rotulo: string; valor?: string; perigo?: boolean }) {
  return (
    <Link to={to} className={`flex min-h-[52px] items-center gap-2 border-t border-sup2 pr-3 pl-4 text-sm font-medium first:border-t-0 ${perigo ? 'text-erro' : ''}`}>
      <span className="flex-1">{rotulo}</span>
      {valor && <span className="text-sm font-medium text-fraco">{valor}</span>}
      <IcoSeta tam={20} className="text-fraco" />
    </Link>
  )
}

export function Ajustes() {
  const base = useBase()
  const ultimo = useConfig('ultimoBackup')
  const aceite = useConfig('aceite')
  const canais = useConfig('canais')
  const inst = useInstalacao()
  const pessoa = useConfig('pessoa')
  const hoje = hojeStr()
  const dias = ultimo.valor ? difDias(diaDe(new Date(ultimo.valor)), hoje) : null
  const minhas = base?.substancias.filter((s) => !s.arquivada).length ?? 0
  const lembrete = [canais.valor?.notificacao && permissaoAtual() === 'granted' ? 'Notificação' : '', canais.valor?.agenda ? 'Agenda' : '', 'App'].filter(Boolean).join(' · ')
  return (
    <Tela>
      <Cabecalho titulo="Configurações" voltar="/hoje" />
      <Grupo titulo="Lembretes"><LinhaLink to="/ajustes/lembretes" rotulo="Lembretes e agenda" valor={lembrete} /></Grupo>
      <Grupo titulo="Preferências">
        <LinhaLink to="/ajustes/pessoa" rotulo="Seus dados (relatório)" valor={pessoa.valor?.nome ?? ''} />
        <LinhaLink to="/ajustes/substancias" rotulo="Minhas substâncias" valor={String(minhas)} />
        <div className="flex min-h-[52px] items-center justify-between border-t border-sup2 px-4 text-sm font-medium"><span>Unidades</span><span className="text-sm text-fraco">kg · cm</span></div>
      </Grupo>
      <Grupo titulo="Seus dados">
        <LinhaLink to="/ajustes/backup" rotulo="Backup" valor={dias === null ? 'nunca feito' : dias === 0 ? 'hoje' : `há ${dias} dia${dias > 1 ? 's' : ''}`} />
        <LinhaLink to="/instalar" rotulo="Instalar na tela inicial" valor={inst.instalado ? 'instalado' : ''} />
      </Grupo>
      <Grupo titulo="Sobre">
        <LinhaLink to="/sobre" rotulo="Aviso de uso e privacidade" />
        <LinhaLink to="/termos" rotulo="Termos de uso" />
      </Grupo>
      <Grupo titulo="Zona de perigo"><LinhaLink to="/ajustes/apagar" rotulo="Apagar todos os dados" perigo /></Grupo>
      <p className="m-0 text-center text-sm text-fraco">Versão {VERSAO_APP}{aceite.valor ? ` · aviso aceito em ${dataBr(diaDe(new Date(aceite.valor.em)))}` : ''}</p>
    </Tela>
  )
}

const SEXOS: { v: NonNullable<Pessoa['sexo']>; t: string }[] = [
  { v: 'feminino', t: 'Feminino' },
  { v: 'masculino', t: 'Masculino' },
  { v: 'outro', t: 'Outro' },
]

/** Dados da pessoa para o cabeçalho do relatório. Tudo opcional; só aparece no relatório o que foi preenchido. */
export function DadosPessoa() {
  const atual = useConfig('pessoa')
  const voltarOu = useVoltar()
  const toast = useToast()
  const [f, setF] = useState<{ nome: string; nascimento: string; altura: string; sexo?: Pessoa['sexo'] } | null>(null)
  const [erro, setErro] = useState('')
  if (!atual.carregado) return <Tela><Carregando /></Tela>
  const v = f ?? { nome: atual.valor?.nome ?? '', nascimento: atual.valor?.nascimento ?? '', altura: atual.valor?.alturaCm ? fmtNum(atual.valor.alturaCm) : '', sexo: atual.valor?.sexo }
  const mudar = (x: Partial<typeof v>) => { setF({ ...v, ...x }); setErro('') }
  const salvar = async () => {
    const altura = v.altura.trim() ? lerNumero(v.altura) : undefined
    if (altura === null || (altura !== undefined && (altura < 50 || altura > 250))) return setErro(erroNumero(v.altura, 'Altura em centímetros, entre 50 e 250. Ex.: 178'))
    if (v.nascimento && v.nascimento > hojeStr()) return setErro('A data de nascimento não pode ser no futuro.')
    const p: Pessoa = {}
    if (v.nome.trim()) p.nome = v.nome.trim().slice(0, 100)
    if (v.nascimento) p.nascimento = v.nascimento
    if (altura) p.alturaCm = altura
    if (v.sexo) p.sexo = v.sexo
    try {
      await repo.setConfig('pessoa', p)
    } catch (e) {
      return setErro(mensagemDeErro(e))
    }
    toast({ titulo: 'Dados salvos' })
    voltarOu('/ajustes')
  }
  return (
    <Tela className="min-h-dvh">
      <Cabecalho titulo="Seus dados" voltar="/ajustes" />
      <p className="m-0 text-sm text-suave">Opcionais. Aparecem só no cabeçalho do relatório que você exporta e ficam só neste aparelho.</p>
      <label className="rotulo">Nome<input className="campo" autoComplete="off" maxLength={100} value={v.nome} onChange={(e) => mudar({ nome: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="rotulo">Nascimento<input type="date" className="campo px-2" max={hojeStr()} value={v.nascimento} onChange={(e) => mudar({ nascimento: e.target.value })} /></label>
        <label className="rotulo">Altura (cm)<input className="campo" inputMode="decimal" placeholder="Ex.: 178" value={v.altura} onChange={(e) => mudar({ altura: e.target.value })} /></label>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-fraco">Sexo</span>
        <Chips rotulo="Sexo" opcoes={SEXOS} valor={v.sexo} aoMudar={(x) => mudar({ sexo: v.sexo === x ? undefined : x })} />
      </div>
      <p className="m-0 text-sm text-fraco">A altura serve só para o relatório mostrar o IMC calculado (o número, sem classificação).</p>
      {erro && <p role="alert" className="m-0 text-sm font-medium text-erro">{erro}</p>}
      <button type="button" className="btn-primario mt-auto" onClick={salvar}>Salvar</button>
    </Tela>
  )
}

export function Lembretes() {
  const base = useBase()
  const canais = useConfig('canais')
  const agendaEm = useConfig('agendaGeradaEm')
  const toast = useToast()
  const [dialogo, setDialogo] = useState<null | 'pre' | 'bloq'>(null)
  const [, forcar] = useState(0)
  if (!base || !canais.carregado) return <Tela><Carregando /></Tela>
  const sup = suporteAviso()
  const perm = permissaoAtual()
  const notifLigada = !!canais.valor?.notificacao && perm === 'granted'
  const hoje = hojeStr()
  const visiveis = base.protocolos.filter((p) => estadoEfetivo(p, hoje) !== 'encerrado')
  const proximos = proximosSlots(base.protocolos.filter((p) => p.lembretes), base.itens, new Date(), 6)
  const setCanal = async (c: Partial<{ agenda: boolean; notificacao: boolean }>) => {
    try {
      await repo.setConfig('canais', { agenda: false, notificacao: false, ...canais.valor, ...c })
    } catch (e) {
      toast({ tipo: 'info', titulo: 'Não deu para gravar a escolha', texto: mensagemDeErro(e) })
    }
  }
  return (
    <Tela>
      <Cabecalho titulo="Lembretes" voltar />
      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-medium text-fraco">Como você é avisado</h2>
        <div className="card flex flex-col">
          <div className="flex flex-col gap-0.5 px-4 py-3">
            <b className="text-sm">Dentro do app</b>
            <span className="text-sm text-fraco">Sempre ligado. A tela Hoje mostra o que falta e, com o app aberto, aparece um aviso na hora.</span>
          </div>
          <Link to="/ajustes/agenda" className="flex items-center gap-2 border-t border-sup2 px-4 py-3">
            <span className="flex flex-1 flex-col gap-0.5">
              <b className="text-sm">Agenda do celular</b>
              <span className="text-sm text-fraco">{agendaEm.valor ? `Arquivo gerado em ${dataBr(diaDe(new Date(agendaEm.valor)))} · refazer se mudar algo` : 'Avisa mesmo com o app fechado. Gere o arquivo.'}</span>
            </span>
            <IcoSeta tam={20} className="text-fraco" />
          </Link>
          <div className="flex flex-col gap-2 border-t border-sup2 px-4 py-3">
            <b className="text-sm">Notificação no aparelho</b>
            <span className="text-sm text-fraco">
              {notifLigada
                ? `Ligada neste aparelho · texto: “${TEXTO_AVISO}”`
                : sup === 'ios-sem-instalar'
                  ? 'No iPhone, só funciona com o app instalado na Tela de Início.'
                  : sup === 'sem-suporte'
                    ? 'Este navegador não mostra notificações de apps da web.'
                    : perm === 'denied'
                      ? 'Bloqueada nas configurações do aparelho.'
                      : 'Desligada.'}
            </span>
            {notifLigada ? (
              <div className="flex flex-wrap gap-x-4">
                <button type="button" className="link" onClick={async () => toast(await avisoDeTeste() ? { titulo: 'Aviso de teste enviado', texto: 'Confira a barra de notificações' } : { tipo: 'info', titulo: 'Não deu para mostrar o aviso' })}>Enviar um aviso de teste</button>
                <button type="button" className="link text-suave" onClick={() => setCanal({ notificacao: false })}>Desligar</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-x-4">
                {perm !== 'denied' && sup === 'ok' && <button type="button" className="link" onClick={() => setDialogo('pre')}>Ativar neste aparelho</button>}
                <button type="button" className="link" onClick={() => setDialogo('bloq')}>Os avisos não chegam?</button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="caixa-aviso flex flex-col gap-2 p-4 text-sm leading-relaxed">
        <b className="flex items-center gap-2"><IcoAlerta tam={20} /> Limite desta versão (sem servidor)</b>
        <span>A notificação é criada pelo próprio aparelho, sem servidor. Por isso ela só chega com o app aberto ou aberto há pouco tempo. <b>Com o app fechado, o aviso não é garantido</b> (isso exige um servidor de avisos, previsto para uma próxima versão).</span>
        <span>Com o app fechado, quem avisa é a <b>agenda do celular</b>: ela avisa sempre, mesmo sem internet.</span>
        {temGatilhos() && <span>Este navegador permite agendar avisos no aparelho: as doses das próximas 24 h ficam agendadas ao abrir o app.</span>}
      </div>

      {visiveis.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-medium text-fraco">Por protocolo</h2>
          <div className="card flex flex-col">
            {visiveis.map((p) => (
              <label key={p.id} className="flex min-h-[52px] items-center justify-between gap-3 border-t border-sup2 px-4 first:border-t-0">
                <span className="text-sm font-medium break-words">{nomeProtocolo(p, base.itens, base.subs)}{estadoEfetivo(p, hoje) === 'pausado' && <span className="font-medium text-fraco"> · em pausa</span>}</span>
                <input type="checkbox" role="switch" className="h-6 w-6 shrink-0" checked={p.lembretes} onChange={(e) => { const v = e.target.checked; repo.lembretesProtocolo(p.id, v).then(() => forcar((x) => x + 1), (err: unknown) => toast({ tipo: 'info', titulo: 'Não deu para mudar o lembrete', texto: mensagemDeErro(err) })) }} />
              </label>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-medium text-fraco">Próximos avisos</h2>
        <p className="m-0 text-sm text-fraco">No horário deste aparelho. Se você mudar de fuso, os avisos acompanham o relógio do aparelho.</p>
        {proximos.length === 0 && <p className="m-0 text-sm text-suave">Nenhum aviso previsto.</p>}
        {proximos.map((s) => (
          <div key={s.chave + s.itemId} className="flex min-h-11 items-center justify-between border-b border-sup2 text-sm">
            <span>{diaRelativo(s.dia, hoje)} · <b>{nomeSubstancia(s.substanciaId, base.subs)}</b></span>
            <b>{s.horario}</b>
          </div>
        ))}
      </section>

      {dialogo === 'pre' && (
        <PrePermissao
          aoFechar={() => setDialogo(null)}
          aoTerminar={(r) => {
            if (r === 'ativado') {
              setDialogo(null)
              toast({ titulo: 'Avisos ativados', texto: 'Neste aparelho' })
            } else setDialogo('bloq')
          }}
        />
      )}
      {dialogo === 'bloq' && <AvisosBloqueados aoFechar={() => setDialogo(null)} />}
    </Tela>
  )
}

export function Agenda() {
  const base = useBase()
  const toast = useToast()
  const voltarOu = useVoltar()
  const [fora, setFora] = useState<Set<string>>(new Set())
  const [dias, setDias] = useState(60)
  if (!base) return <Tela><Carregando /></Tela>
  const hoje = hojeStr()
  const lista = base.protocolos.filter((p) => estadoEfetivo(p, hoje) !== 'encerrado')
  const gerar = async () => {
    const incl = lista.filter((p) => !fora.has(p.id))
    const slots = proximosSlots(incl, base.itens, new Date(), 1500, dias).filter((s) => difDias(hoje, s.dia) < dias)
    const ics = gerarIcs(slots.map((s) => ({ inicio: instante(s.dia, s.horario), uid: `${s.itemId}-${s.chave.replace(/\D/g, '')}@peptide-tracker` })))
    baixarArquivo(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'lembretes.ics')
    await repo.setConfig('agendaGeradaEm', new Date().toISOString())
    const c = (await repo.getConfig('canais')) ?? { agenda: false, notificacao: false }
    await repo.setConfig('canais', { ...c, agenda: true })
    toast({ titulo: 'Arquivo da agenda gerado', texto: `${slots.length} lembretes · abra o arquivo baixado` })
    voltarOu('/ajustes')
  }
  return (
    <Tela className="min-h-dvh">
      <Cabecalho titulo="Lembrar pela agenda" voltar />
      <p className="m-0 text-base leading-relaxed text-suave">Vamos gerar um arquivo com os horários e um alarme. Abra o arquivo e confirme na agenda do celular. Funciona mesmo com o app fechado e sem internet.</p>
      {lista.length === 0 ? (
        <Nota>Você ainda não tem protocolo ativo. Crie um protocolo e volte aqui.</Nota>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-medium text-fraco">Incluir</h2>
          <div className="card flex flex-col">
            {lista.map((p) => (
              <label key={p.id} className="flex min-h-[56px] items-center gap-3 border-t border-sup2 px-4 py-2 first:border-t-0">
                <input type="checkbox" className="h-6 w-6 shrink-0" checked={!fora.has(p.id)} onChange={(e) => { const n = new Set(fora); if (e.target.checked) n.delete(p.id); else n.add(p.id); setFora(n) }} />
                <span className="flex flex-col">
                  <b className="text-sm">{nomeProtocolo(p, base.itens, base.subs)}</b>
                  <span className="text-sm text-fraco">{base.itens.filter((i) => i.protocoloId === p.id).map((i) => descreverFrequencia(i.frequencia, i.horarios)).join('; ')}</span>
                </span>
              </label>
            ))}
          </div>
        </section>
      )}
      <label className="rotulo">
        Período
        <select className="campo" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={30}>Próximos 30 dias</option>
          <option value={60}>Próximos 60 dias</option>
          <option value={90}>Próximos 90 dias</option>
        </select>
      </label>
      <div className="card flex flex-col gap-1 p-4">
        <span className="text-sm text-fraco">Título na agenda</span>
        <b className="text-lg">{TITULO_AGENDA}</b>
        <span className="text-sm text-fraco">O nome da substância não aparece na agenda.</span>
      </div>
      <Nota tipo="aviso">Se mudar horários ou pausar, gere o arquivo de novo e apague os eventos antigos na agenda.</Nota>
      <button type="button" className="btn-primario mt-auto" disabled={lista.length === fora.size} onClick={gerar}><IcoDownload tam={20} /> Gerar arquivo da agenda</button>
    </Tela>
  )
}

/** Escolher arquivo + M62 + E72. Usado no Backup (T63) e no primeiro acesso. */
function Restaurador({ aoRestaurar, children }: { aoRestaurar: (p: PreviaBackup) => void; children: (abrir: () => void) => ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const [previa, setPrevia] = useState<PreviaBackup | null>(null)
  const [erro, setErro] = useState<{ nome: string; msg: string } | null>(null)
  const [restaurando, setRestaurando] = useState(false)
  const nav = useNavigate()
  const ler = async (f: File | undefined) => {
    if (!f) return
    try {
      if (f.size > TAMANHO_MAX_BACKUP) throw new Error('O arquivo é grande demais para um backup deste app.')
      setPrevia(lerBackup(await f.text()))
    } catch (e) {
      setErro({ nome: f.name, msg: e instanceof Error && e.message ? e.message : 'O arquivo não é um backup deste app.' })
    } finally {
      if (input.current) input.current.value = ''
    }
  }
  return (
    <>
      <input ref={input} type="file" accept="application/json,.json,text/plain,.txt" hidden data-testid="arquivo-backup" onChange={(e) => ler(e.target.files?.[0])} />
      {children(() => input.current?.click())}
      {previa && (
        <Dialogo titulo="Restaurar este backup?" aoFechar={() => setPrevia(null)}>
          <div className="flex flex-col gap-1 rounded-xl bg-sup2 p-4">
            <b className="text-base">Backup de {previa.exportadoEm ? dataBr(diaDe(new Date(previa.exportadoEm))) : 'data desconhecida'}</b>
            <span className="text-sm text-suave">
              {previa.contagens.protocolos} protocolo(s) · {previa.contagens.aplicacoes} registro(s) de dose · {previa.contagens.medicoes} medição(ões) · {previa.contagens.frascos} frasco(s) · {previa.contagens.fotos} foto(s)
            </span>
          </div>
          <p className="m-0 text-sm text-suave">Os dados deste aparelho serão trocados pelos do arquivo.{previa.tinhaNotificacao ? ' Depois, ative os avisos de novo neste aparelho.' : ''}</p>
          <button
            type="button"
            className="btn-primario"
            disabled={restaurando}
            onClick={async () => {
              setRestaurando(true)
              try {
                await comTeto(aplicarBackup(repo, previa), 120_000)
                const p = previa
                setPrevia(null)
                aoRestaurar(p)
              } catch (e) {
                setPrevia(null)
                setErro({
                  nome: '',
                  msg: ehCotaCheia(e)
                    ? 'O espaço do app neste aparelho não é suficiente para este backup. Libere espaço ou use um backup sem fotos.'
                    : mensagemDeErro(e),
                })
              } finally {
                setRestaurando(false)
              }
            }}
          >
            {restaurando ? 'Restaurando…' : 'Restaurar'}
          </button>
          <button type="button" className="btn-secundario" onClick={() => { setPrevia(null); nav('/ajustes/backup') }}>Salvar os atuais antes</button>
          <button type="button" className="btn-texto" onClick={() => setPrevia(null)}>Cancelar</button>
        </Dialogo>
      )}
      {erro && (
        <Dialogo titulo="Não conseguimos ler este arquivo" aoFechar={() => setErro(null)} icone={<IcoAlerta className="text-aviso" tam={28} />}>
          <p className="m-0 text-sm text-suave">{erro.msg} Nenhum dado seu foi alterado.</p>
          {erro.nome && <p className="m-0 text-sm text-fraco">Arquivo: {erro.nome}</p>}
          <p className="m-0 text-sm text-fraco">Confira se escolheu o arquivo exportado pelo app, sem renomear nem abrir em outro programa.</p>
          <button type="button" className="btn-primario" onClick={() => { setErro(null); input.current?.click() }}>Escolher outro arquivo</button>
          <button type="button" className="btn-texto" onClick={() => setErro(null)}>Fechar</button>
        </Dialogo>
      )}
    </>
  )
}

export function Backup() {
  const ultimo = useConfig('ultimoBackup')
  const toast = useToast()
  const nav = useNavigate()
  const [fotos, setFotos] = useState(true)
  const [ajuda, setAjuda] = useState(false)
  const envio = useEnviarBackup()
  const est = useLiveQuery(() => tamanhoEstimado(repo, fotos), [fotos])
  const estSem = useLiveQuery(() => tamanhoEstimado(repo, false), [])
  const grande = fotos && !!est && est.bytes > LIMITE_COMPARTILHAR_BYTES
  return (
    <Tela>
      <Cabecalho titulo="Backup" voltar />
      <AvisoRisco />
      <section aria-label="Situação do backup" className="card flex flex-col gap-2 p-4">
        <span className={`flex items-start gap-2 text-sm font-medium ${ultimo.valor ? '' : 'text-aviso-texto'}`}>
          {ultimo.valor ? <IcoCheck tam={20} className="mt-0.5 shrink-0 text-ok" /> : <IcoAlerta tam={20} className="mt-0.5 shrink-0 text-aviso" />}
          <span data-ultimo-backup="">{ultimo.carregado ? textoUltimoBackup(ultimo.valor, hojeStr()) : '…'}</span>
        </span>
        <EstadoDoArmazenamento />
      </section>
      <section aria-labelledby="t-enviar-backup" className="card flex flex-col gap-3 p-4">
        <b id="t-enviar-backup" className="text-lg">Enviar uma cópia para você</b>
        <span className="text-sm leading-relaxed text-suave">Protocolos, doses, medições, frascos e fotos em um arquivo. Mande para o seu WhatsApp, e-mail ou Drive: se o celular sumir, o arquivo continua lá.</span>
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-fundo px-3 text-sm">
          <span className="text-suave">Tamanho aproximado</span>
          <b data-tamanho-backup="">{est ? fmtBytes(est.bytes) : '…'} · {est?.fotos ?? 0} foto{est?.fotos === 1 ? '' : 's'}{fotos ? '' : ' fora'}</b>
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 shrink-0" checked={fotos} onChange={(e) => setFotos(e.target.checked)} />
          <b className="text-sm">Incluir fotos</b>
          <span className="text-sm font-medium text-fraco">(o arquivo fica maior)</span>
        </label>
        {grande && (
          <div role="status" className="caixa-aviso flex flex-col gap-2 px-4 py-3 text-sm font-medium">
            <span className="flex items-start gap-2"><IcoAlerta tam={20} className="mt-0.5 shrink-0 text-aviso" /> Com fotos, o arquivo fica com cerca de {fmtBytes(est.bytes)}. Arquivos desse tamanho costumam não passar por WhatsApp e e-mail.</span>
            <button type="button" className="btn-secundario" disabled={envio.ocupado} onClick={() => void envio.enviar(false)}>
              <IcoCompartilhar tam={20} /> Enviar sem fotos{estSem ? ` (${fmtBytes(estSem.bytes)})` : ''}
            </button>
          </div>
        )}
        <button type="button" className="btn-primario" disabled={envio.ocupado} aria-busy={envio.ocupado} onClick={() => void envio.enviar(fotos)}>
          <IcoCompartilhar tam={20} /> {envio.ocupado ? 'Preparando…' : 'Enviar backup para mim'}
        </button>
        <button type="button" className="btn-texto" disabled={envio.ocupado} onClick={() => void envio.enviar(fotos, true)}><IcoDownload tam={20} /> Só baixar o arquivo</button>
      </section>
      <Nota tipo="aviso">O arquivo tem seus dados de saúde e fotos, sem senha. Mande só para você mesmo e guarde num lugar só seu.</Nota>
      <section className="card flex flex-col gap-3 p-4">
        <b className="text-lg">Restaurar de um arquivo</b>
        <span className="text-sm text-suave">Serve para trocar de celular. Você vê o conteúdo antes de confirmar.</span>
        <Restaurador aoRestaurar={() => { toast({ titulo: 'Backup restaurado' }); nav('/hoje', { replace: true }) }}>
          {(abrir) => <button type="button" className="btn-secundario" onClick={abrir}><IcoUpload tam={20} /> Escolher arquivo</button>}
        </Restaurador>
        <button type="button" className="link self-start" aria-expanded={ajuda} onClick={() => setAjuda(!ajuda)}>O arquivo não abre?</button>
        {ajuda && (
          <p className="m-0 text-base leading-relaxed text-suave">
            Escolha o arquivo de backup deste app (termina em .json, ou .txt quando foi enviado pelo celular), sem abrir nem salvar em outro programa. No celular, ele costuma estar em Downloads, no WhatsApp ou no e-mail para onde você mandou. Arquivos de uma versão mais nova do app pedem que você atualize primeiro.
          </p>
        )}
      </section>
      {envio.dialogos}
    </Tela>
  )
}

/** Restaurar a partir das boas-vindas (depois do aceite) ou do Hoje vazio. */
export function RestaurarInicio() {
  const nav = useNavigate()
  return (
    <Tela className="min-h-dvh">
      <Cabecalho titulo="Restaurar backup" voltar />
      <p className="m-0 text-base leading-relaxed text-suave">Escolha o arquivo de backup do app (termina em .json, ou .txt quando foi enviado pelo celular). Você vê o conteúdo antes de confirmar.</p>
      <Nota>Nada sai do aparelho: o arquivo é lido aqui mesmo.</Nota>
      <Restaurador aoRestaurar={() => nav('/hoje', { replace: true })}>
        {(abrir) => <button type="button" className="btn-primario mt-auto" onClick={abrir}><IcoUpload tam={20} /> Escolher arquivo</button>}
      </Restaurador>
    </Tela>
  )
}

export function ApagarTudo() {
  const nav = useNavigate()
  const voltarOu = useVoltar()
  const [passo, setPasso] = useState<1 | 2>(1)
  const [texto, setTexto] = useState('')
  const c = useLiveQuery(() => repo.contagens())
  if (!c) return <Tela><Carregando /></Tela>
  return (
    <Tela className="min-h-dvh">
      <Cabecalho titulo={passo === 1 ? 'Apagar todos os dados?' : 'Última confirmação'} voltar />
      {passo === 1 ? (
        <>
          <p className="m-0 text-sm text-suave">Isto apaga deste aparelho, sem volta:</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm leading-relaxed">
            <li>{c.protocolos} protocolo(s) e {c.aplicacoes} registro(s) de dose</li>
            <li>{c.medicoes} medição(ões) e {c.fotos} foto(s)</li>
            <li>{c.frascos} frasco(s), {c.substancias} substância(s) e o aceite do aviso</li>
          </ul>
          <div className="mt-auto flex flex-col gap-2">
            <Link to="/ajustes/backup" className="btn-primario">Salvar backup antes</Link>
            <button type="button" className="btn-neutro text-erro" onClick={() => setPasso(2)}>Continuar para apagar</button>
            <button type="button" className="btn-texto" onClick={() => voltarOu('/ajustes')}>Cancelar</button>
          </div>
        </>
      ) : (
        <>
          <p className="m-0 text-base leading-relaxed text-suave">Não dá para desfazer. Depois disso o app volta ao início, como se fosse o primeiro uso.</p>
          <label className="rotulo text-sm">
            Digite APAGAR para confirmar
            <input className="campo" autoCapitalize="characters" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <div className="mt-auto flex flex-col gap-2">
            <BotaoAcao
              className="btn-perigo"
              ocupadoTexto="Apagando…"
              disabled={texto.trim().toUpperCase() !== 'APAGAR'}
              acao={async () => {
                await repo.apagarTudo()
                rascunho.limpar()
                nav('/boas-vindas', { replace: true })
              }}
            >
              Apagar tudo
            </BotaoAcao>
            <button type="button" className="btn-texto" onClick={() => nav('/ajustes')}>Cancelar</button>
          </div>
        </>
      )}
    </Tela>
  )
}

export function Sobre() {
  const aceite = useConfig('aceite')
  return (
    <Tela>
      <Cabecalho titulo="Sobre e avisos" voltar />
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-xl font-semibold">Aviso de uso</h2>
        <p className="m-0 text-base leading-relaxed text-suave">Este app é só um registro pessoal. Não faz diagnóstico, não prescreve e não substitui a orientação de um profissional de saúde. As informações e decisões são suas.</p>
        <span className="text-sm text-fraco">{aceite.valor ? `Aceito em ${dataBr(diaDe(new Date(aceite.valor.em)))} · versão ${aceite.valor.versao} · uso por maiores de 18 anos` : `Versão do aviso ${VERSAO_AVISO}`}</span>
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-xl font-semibold">Privacidade</h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-suave">
          <li>Seus dados ficam só neste aparelho.</li>
          <li>Não há conta, servidor, anúncio nem rastreamento de uso.</li>
          <li>Você pode exportar ou apagar tudo quando quiser.</li>
        </ul>
        <Link to="/privacidade" className="link">Ler a política completa</Link>
        <Link to="/termos" className="link">Ler os termos de uso</Link>
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-xl font-semibold">O que o app não faz</h2>
        <p className="m-0 text-sm text-suave">Não sugere substâncias, doses ou protocolos, não vende produtos e não indica fornecedores.</p>
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-xl font-semibold">Créditos</h2>
        <p className="m-0 text-sm text-suave">Figura do corpo do mapa de locais de aplicação: react-body-highlighter, de GV79 (Copyright (c) 2020), licença MIT.</p>
      </section>
      <p className="m-0 text-center text-sm text-fraco">Peptide Tracker (nome provisório) · versão {VERSAO_APP} · [E-MAIL DE CONTATO]</p>
    </Tela>
  )
}

function TextoLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Tela>
      <Cabecalho titulo={titulo} voltar />
      <Nota tipo="aviso">Texto provisório, ainda sem revisão de advogado. Será trocado pelo texto revisado antes da divulgação do app.</Nota>
      <p className="m-0 text-sm text-fraco">Versão {VERSAO_AVISO} · em vigor desde {VIGENCIA_TERMOS}</p>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-suave [&_h2]:mt-2 [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-texto [&_ul]:m-0 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1 [&_ul]:pl-5">{children}</div>
    </Tela>
  )
}

export function Privacidade() {
  return (
    <TextoLegal titulo="Política de privacidade">
      <h2>1. Quem é o responsável</h2>
      <p className="m-0">O Peptide Tracker (nome provisório) é oferecido por [NOME DO RESPONSÁVEL]. Contato para qualquer assunto de privacidade: [E-MAIL DE CONTATO].</p>
      <h2>2. Resumo</h2>
      <p className="m-0">Nada do que você registra sai do seu aparelho. O app não tem conta, login nem servidor próprio, e não tem anúncios, ferramentas de análise de uso nem rastreamento.</p>
      <h2>3. Que dados o app guarda</h2>
      <p className="m-0">Só o que você mesmo digita ou adiciona:</p>
      <ul>
        <li>substâncias, doses, horários, protocolos e registros de dose;</li>
        <li>frascos, reconstituição, validade e custo;</li>
        <li>peso, medidas, observações e fotos;</li>
        <li>configurações do app e a data e a versão do seu aceite destes textos.</li>
      </ul>
      <p className="m-0">Dados sobre saúde são dados pessoais sensíveis pela Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018, art. 5º, II).</p>
      <h2>4. Onde ficam e quem tem acesso</h2>
      <p className="m-0">No armazenamento do navegador deste aparelho. O responsável pelo app não recebe, não guarda e não tem acesso a esses dados. Quem tiver acesso ao seu aparelho desbloqueado consegue vê-los: proteja o aparelho com senha ou biometria.</p>
      <h2>5. Hospedagem do site (GitHub Pages)</h2>
      <p className="m-0">Os arquivos do app (código, imagens e fontes) ficam no GitHub Pages, serviço do GitHub, Inc., com servidores nos Estados Unidos. Ao abrir ou atualizar o app, o navegador baixa esses arquivos de lá. Como acontece com qualquer site, o GitHub pode registrar dados técnicos dessa conexão, como endereço IP, tipo de navegador, data e hora, conforme a política de privacidade do próprio GitHub. Esses pedidos levam só o endereço do site, nunca o que você registra no app. Depois de aberto uma vez, o app funciona sem internet.</p>
      <h2>6. Serviços de terceiros</h2>
      <p className="m-0">O app não carrega fontes, scripts, anúncios ou ferramentas de análise de outras empresas. As fontes vêm junto com o próprio app.</p>
      <h2>7. Avisos e agenda</h2>
      <p className="m-0">As notificações são criadas pelo próprio aparelho, com texto genérico, sem nome de substância nem dose. Não há servidor de avisos. O arquivo de agenda (.ics) é gerado no aparelho, com o título genérico “Lembrete”. Se você importar esse arquivo numa agenda on-line, passam a valer as regras de privacidade dessa agenda.</p>
      <h2>8. Backup</h2>
      <p className="m-0">O backup é um arquivo gerado no aparelho com seus dados e, se você escolher, suas fotos. O arquivo não tem senha: quem tiver o arquivo consegue ver o conteúdo. Você decide onde guardar e com quem compartilhar. Ao enviar o arquivo por WhatsApp, e-mail ou serviço de nuvem, valem as regras de privacidade desses serviços. Ao restaurar, o arquivo é lido no próprio aparelho, sem envio para lugar nenhum.</p>
      <h2>9. Seus direitos (LGPD)</h2>
      <p className="m-0">Como os dados ficam só com você, você mesmo pode, a qualquer momento e direto no app, ver, corrigir, exportar (backup) e apagar tudo. Dúvidas ou pedidos: [E-MAIL DE CONTATO].</p>
      <h2>10. Como apagar tudo</h2>
      <p className="m-0">Em Configurações → Apagar todos os dados. Isso apaga deste aparelho, sem volta, todos os registros, fotos e o seu aceite. Limpar os dados do site no navegador ou remover o app da tela inicial também pode apagar tudo. Cópias de backup que você enviou para outros lugares precisam ser apagadas por você nesses lugares.</p>
      <h2>11. Menores de idade</h2>
      <p className="m-0">O app não é destinado a menores de 18 anos.</p>
      <h2>12. Mudanças nesta política</h2>
      <p className="m-0">Cada nova versão recebe um número e uma data. Quando esta política ou os Termos de uso mudarem, o app pede um novo aceite antes de continuar.</p>
    </TextoLegal>
  )
}

export function Termos() {
  return (
    <TextoLegal titulo="Termos de uso">
      <h2>1. Quem oferece e o aceite</h2>
      <p className="m-0">O Peptide Tracker (nome provisório) é oferecido por [NOME DO RESPONSÁVEL]. Contato: [E-MAIL DE CONTATO]. Ao marcar as caixas e tocar em Começar, você declara que leu e aceita estes Termos e a Política de Privacidade. Se não concordar, não utilize o app.</p>
      <h2>2. Só para maiores de 18 anos</h2>
      <p className="m-0">O app é só para maiores de 18 anos. O app não pede documento nem data de nascimento: a declaração de idade é sua e é de sua responsabilidade.</p>
      <h2>3. O que o app é e o que não é</h2>
      <p className="m-0">O app é apenas um registro pessoal (um diário) das informações que você mesmo digita. Ele não recomenda, não indica, não prescreve, não diagnostica e não trata nada, e não substitui médico, farmacêutico ou outro profissional de saúde. Não é um dispositivo médico. A lista de nomes de substâncias existe só para facilitar a digitação e não é indicação de nada. O app não vende produtos, não indica fornecedores e não tem anúncios.</p>
      <h2>4. Suas decisões são suas</h2>
      <p className="m-0">Todas as substâncias, doses, frequências, horários e demais decisões registradas são escolhidas por você, por sua conta e risco, e são de sua exclusiva responsabilidade. Antes de qualquer decisão sobre a sua saúde, procure um profissional de saúde habilitado.</p>
      <h2>5. Legalidade e procedência</h2>
      <p className="m-0">O app não verifica a legalidade, o registro sanitário, a procedência, a qualidade nem a segurança de nenhuma substância. Cabe a você cumprir a legislação brasileira e as normas da Anvisa, inclusive sobre compra, posse e utilização de qualquer produto.</p>
      <h2>6. Contas são para conferência</h2>
      <p className="m-0">As contas do app (concentração, reconstituição, unidades na seringa, volume, saldo e custo) só convertem os números que você digitou. Um número digitado errado gera um resultado errado. Os resultados são ferramentas de conferência: confira cada um por conta própria antes de agir com base nele.</p>
      <h2>7. Avisos e lembretes podem falhar</h2>
      <p className="m-0">Notificações, avisos dentro do app e eventos de agenda dependem do aparelho, do sistema, do navegador, das permissões e da economia de bateria. Eles podem atrasar, não aparecer ou falhar, principalmente com o app fechado. Não dependa só deles.</p>
      <h2>8. Seus dados e o backup</h2>
      <p className="m-0">Os dados ficam só no seu aparelho, e o responsável pelo app não tem cópia deles. Cuidar deles é sua responsabilidade: perda, roubo, troca ou defeito do aparelho, limpeza dos dados do navegador, remoção do app ou apagamento automático pelo sistema podem apagar tudo. Faça backups com frequência e guarde o arquivo em lugar seguro.</p>
      <h2>9. Sem garantia</h2>
      <p className="m-0">O app é gratuito e é fornecido “no estado em que se encontra” e “conforme disponível”, sem garantia de que funcione sem erros ou sem interrupções, ou de que sirva para uma finalidade específica. Ele pode ser alterado, suspenso ou encerrado a qualquer momento.</p>
      <h2>10. Limitação de responsabilidade</h2>
      <p className="m-0">Na máxima extensão permitida pela lei brasileira, incluindo o Código de Defesa do Consumidor e o Código Civil, o responsável pelo app não responde por danos decorrentes de:</p>
      <ul>
        <li>decisões sobre substâncias, doses, horários ou protocolos;</li>
        <li>a utilização de qualquer substância;</li>
        <li>informações digitadas erradas ou resultados de contas não conferidos;</li>
        <li>avisos ou lembretes que não aparecerem;</li>
        <li>perda de dados no aparelho;</li>
        <li>utilização por menores de 18 anos ou em desacordo com estes Termos.</li>
      </ul>
      <p className="m-0">Nada nestes Termos afasta direitos que a lei garante e que não podem ser excluídos por contrato.</p>
      <h2>11. Utilização correta</h2>
      <p className="m-0">Você se compromete a utilizar o app só para o seu registro pessoal e dentro da lei.</p>
      <h2>12. Mudanças nestes Termos</h2>
      <p className="m-0">Estes Termos podem mudar. Cada nova versão recebe um número e uma data, e o app pede um novo aceite antes de continuar. Sem o aceite da versão em vigor, o app não abre.</p>
      <h2>13. Lei e foro</h2>
      <p className="m-0">Estes Termos seguem a lei brasileira. Fica eleito o foro do domicílio do usuário, conforme o Código de Defesa do Consumidor.</p>
    </TextoLegal>
  )
}

function usoDe(base: Base, s: Substancia) {
  const itens = base.itens.filter((i) => i.substanciaId === s.id)
  const prots = base.protocolos.filter((p) => itens.some((i) => i.protocoloId === p.id))
  return {
    prots,
    ativos: prots.filter((p) => p.estado !== 'encerrado'),
    frascos: base.frascos.filter((f) => f.substanciaId === s.id).length,
    regs: base.aplicacoes.filter((a) => a.substanciaId === s.id).length,
  }
}

export function Substancias() {
  const base = useBase()
  const nav = useNavigate()
  const toast = useToast()
  const [verArq, setVerArq] = useState(false)
  const [alvo, setAlvo] = useState<Substancia | null>(null)
  if (!base) return <Tela><Carregando /></Tela>
  const ativas = base.substancias.filter((s) => !s.arquivada).sort((a, b) => a.nome.localeCompare(b.nome))
  const arquivadas = base.substancias.filter((s) => s.arquivada)
  const linha = (s: Substancia) => {
    const u = usoDe(base, s)
    const emUso = u.prots.length + u.frascos + u.regs > 0
    return (
      <div key={s.id} className="flex min-h-[60px] items-center gap-1 border-t border-sup2 py-2 pr-1 pl-4 first:border-t-0">
        <button type="button" className="flex flex-1 flex-col items-start gap-0.5 text-left" onClick={() => nav(s.tipo === 'blend' ? `/novo/blend?id=${s.id}` : `/novo/criar?editar=${s.id}&volta=1`)}>
          <b className="text-sm break-words">{s.nome}</b>
          <span className="text-sm text-fraco">{s.tipo === 'blend' ? (s.origem === 'lista' ? 'Blend da lista' : 'Blend') : 'Simples'} · {emUso ? 'em uso' : 'sem uso'}</span>
        </button>
        {s.arquivada ? (
          <BotaoAcao className="link px-3 disabled:opacity-60" acao={async () => { await repo.arquivarSubstancia(s.id, false); toast({ titulo: 'Substância reativada', texto: s.nome }) }}>Reativar</BotaoAcao>
        ) : (
          <button type="button" aria-label={`Arquivar ou apagar ${s.nome}`} className="icone-btn text-fraco" onClick={() => setAlvo(s)}><IcoArquivo tam={20} /></button>
        )}
      </div>
    )
  }
  const criadas = ativas.filter((s) => s.origem === 'usuario')
  const daLista = ativas.filter((s) => s.origem === 'lista')
  const u = alvo ? usoDe(base, alvo) : null
  const emUso = !!u && u.prots.length + u.frascos + u.regs > 0
  return (
    <Tela>
      <Cabecalho titulo="Minhas substâncias" voltar direita={<Link to="/novo/criar?volta=1" aria-label="Nova substância" className="icone-btn bg-acento text-sobre-acento"><IcoMais /></Link>} />
      <p className="m-0 text-sm text-fraco">O que você criou ou já usou. Aparece primeiro nas buscas. Só nomes: nenhuma dose vem pronta.</p>
      {ativas.length === 0 && <Nota>Nenhuma substância ainda. Elas aparecem aqui quando você cria um protocolo ou um frasco.</Nota>}
      {criadas.length > 0 && <section className="flex flex-col gap-2"><h2 className="text-xs font-medium text-fraco">Criadas por você</h2><div className="card flex flex-col">{criadas.map(linha)}</div></section>}
      {daLista.length > 0 && <section className="flex flex-col gap-2"><h2 className="text-xs font-medium text-fraco">Da lista, já usadas</h2><div className="card flex flex-col">{daLista.map(linha)}</div></section>}
      {arquivadas.length > 0 && (
        <>
          <button type="button" className="link" aria-expanded={verArq} onClick={() => setVerArq(!verArq)}>Arquivadas ({arquivadas.length})</button>
          {verArq && <div className="card flex flex-col">{arquivadas.map(linha)}</div>}
        </>
      )}
      {alvo && u && (
        <Dialogo titulo={emUso ? `“${alvo.nome}” está em uso` : `Arquivar ou apagar “${alvo.nome}”?`} aoFechar={() => setAlvo(null)}>
          {emUso ? (
            <>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-suave">
                {u.prots.length > 0 && <li>{u.prots.length} protocolo(s){u.ativos.length ? ` (${u.ativos.length} ativo/pausado)` : ''}</li>}
                {u.frascos > 0 && <li>{u.frascos} frasco(s) no estoque</li>}
                {u.regs > 0 && <li>{u.regs} registro(s) de dose</li>}
              </ul>
              <p className="m-0 text-sm text-fraco">Arquivar tira das buscas e mantém o histórico. Para apagar de vez, encerre o protocolo, remova o frasco e apague os registros antes.</p>
            </>
          ) : (
            <p className="m-0 text-sm text-suave">Ela não está em uso. Arquivar tira das buscas; apagar remove de vez.</p>
          )}
          <BotaoAcao className="btn-primario" ocupadoTexto="Arquivando…" acao={async () => { await repo.arquivarSubstancia(alvo.id); setAlvo(null); toast({ tipo: 'info', titulo: 'Substância arquivada', texto: alvo.nome, desfazer: () => repo.arquivarSubstancia(alvo.id, false) }) }}>Arquivar</BotaoAcao>
          <BotaoAcao className="btn-neutro text-erro" ocupadoTexto="Apagando…" disabled={emUso} acao={async () => { await repo.apagarSubstancia(alvo.id); setAlvo(null); toast({ tipo: 'info', titulo: 'Substância apagada', texto: alvo.nome }) }}>
            {emUso ? 'Apagar (indisponível em uso)' : 'Apagar'}
          </BotaoAcao>
          <button type="button" className="btn-texto" onClick={() => setAlvo(null)}>Cancelar</button>
        </Dialogo>
      )}
    </Tela>
  )
}

