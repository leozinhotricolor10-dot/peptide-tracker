// Registro de dose: M31/M35 registrar (simples/blend), M32 atrasada, M33 pular, M34 apagar,
// E51 frasco sem saldo, M51 frasco vencido (ao escolher frasco). Abertos por useDoseUI().
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { repo, useBase, type Base } from '../dados/index.ts'
import type { Slot } from '../dominio/agenda.ts'
import { diaDe, horaDe, instante, dataBr, dataCurta, diaRelativo, hojeStr } from '../dominio/datas.ts'
import { UNIDADES_POR_ML, dataLimite, erroNumero, fmtDose, fmtNum, lerNumero, saldoFrasco } from '../dominio/calculos.ts'
import { doseDoRegistro, equivale, fmtUnidadesExtenso, mudancaDeUnidades, unidadesDaDose, type DoseUn, type MudancaUnidades } from '../dominio/unidades.ts'
import { textoDoItem, textoDoRegistro } from './dose-texto.ts'
import type { Aplicacao, Frasco, UnidadeDose } from '../dominio/tipos.ts'
import { escolherFrasco } from '../dominio/estoque.ts'
import { nomeComMg, nomeSubstancia } from '../dominio/nomes.ts'
import { Chips, Dialogo, Nota, Sheet } from '../ui/base.tsx'
import { IcoAlerta } from '../ui/icones.tsx'
import { SeringaDesenho } from '../ui/desenhos.tsx'
import { useToast } from '../ui/toast.tsx'
import { BotaoAcao } from '../ui/acao.tsx'
import { mensagemDeErro, novoId } from '../dados/repo.ts'
import { comOtimismo, marcarRecente, vibrar } from '../ui/movimento.ts'
import { t, tSe } from '../i18n.ts'

type Pedido =
  | { tipo: 'registrar'; itemId: string; slot?: Slot; outroHorario?: boolean }
  | { tipo: 'editar'; aplicacaoId: string }
  | { tipo: 'atrasada'; slot: Slot }
  | { tipo: 'pular'; slot: Slot }
  | { tipo: 'opcoes'; aplicacaoId: string }
  | { tipo: 'apagar'; aplicacaoId: string }

const Ctx = createContext<(p: Pedido) => void>(() => {})
export const useDoseUI = () => useContext(Ctx)

// esq./dir. = lado da pessoa (o mapa do relatório segue isso)
export const LOCAIS = ['Abdômen esq.', 'Abdômen dir.', 'Coxa esq.', 'Coxa dir.', 'Braço esq.', 'Braço dir.', 'Outro']
export const UNIDADES: UnidadeDose[] = ['mg', 'mcg', 'UI', 'mL', 'unidades']
export const MOTIVOS = ['Esqueci', 'Sem produto', 'Viagem', 'Decidi não fazer', 'Outro']

function paraInputLocal(d: Date): string {
  return `${diaDe(d)}T${horaDe(d)}`
}

export function descreverFrasco(f: Frasco, base: Base): string {
  const nome = nomeSubstancia(f.substanciaId, base.subs)
  const quando = f.status === 'reconstituido' && f.reconstituidoEm ? t('aberto em {data}', { data: dataCurta(f.reconstituidoEm) }) : f.status === 'fechado' ? t('fechado') : tSe(f.status)
  return `${nomeComMg(nome, f.mgTotal)} · ${quando}`
}

export function frascoComSaldo(f: Frasco, base: Base): boolean {
  if (f.status !== 'fechado' && f.status !== 'reconstituido') return false
  return saldoFrasco(f, base.aplicacoes).mgRestante > 0
}

export function DoseUIProvider({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const base = useBase()
  const fechar = () => setPedido(null)
  // Mudou de tela (ex.: botão voltar do celular): a folha aberta fecha junto, não fica por cima da outra tela.
  const { pathname } = useLocation()
  useEffect(() => setPedido(null), [pathname])
  return (
    <Ctx.Provider value={setPedido}>
      {children}
      {pedido && base && <Conteudo pedido={pedido} base={base} fechar={fechar} trocar={setPedido} />}
    </Ctx.Provider>
  )
}

function Conteudo({ pedido, base, fechar, trocar }: { pedido: Pedido; base: Base; fechar: () => void; trocar: (p: Pedido) => void }) {
  switch (pedido.tipo) {
    case 'registrar':
      return <Registrar base={base} itemId={pedido.itemId} slot={pedido.slot} outroHorario={pedido.outroHorario} fechar={fechar} trocar={trocar} />
    case 'editar': {
      const ap = base.aplicacoes.find((a) => a.id === pedido.aplicacaoId)
      return ap ? <Registrar base={base} itemId={ap.itemId} edicao={ap} fechar={fechar} trocar={trocar} /> : null
    }
    case 'atrasada':
      return <Atrasada base={base} slot={pedido.slot} fechar={fechar} trocar={trocar} />
    case 'pular':
      return <Pular base={base} slot={pedido.slot} fechar={fechar} trocar={trocar} />
    case 'opcoes':
      return <Opcoes base={base} id={pedido.aplicacaoId} fechar={fechar} trocar={trocar} />
    case 'apagar':
      return <Apagar base={base} id={pedido.aplicacaoId} fechar={fechar} trocar={trocar} />
  }
}

function Registrar({
  base,
  itemId,
  slot,
  edicao,
  outroHorario,
  fechar,
  trocar,
}: {
  base: Base
  itemId: string
  slot?: Slot
  edicao?: Aplicacao
  outroHorario?: boolean
  fechar: () => void
  trocar: (p: Pedido) => void
}) {
  const toast = useToast()
  const nav = useNavigate()
  const item = base.itens.find((i) => i.id === itemId)
  const subId = edicao?.substanciaId ?? item?.substanciaId
  const sub = subId ? base.subs.get(subId) : undefined
  const blend = sub?.tipo === 'blend'
  const nome = sub?.nome ?? t('Dose')
  const frascos = base.frascos.filter((f) => f.substanciaId === subId && (f.status === 'fechado' || f.status === 'reconstituido' || f.id === edicao?.frascoId))

  const ultimo = useMemo(
    () =>
      base.aplicacoes
        .filter((a) => a.substanciaId === subId && a.status === 'feita' && a.id !== edicao?.id)
        .sort((a, b) => b.dataHora.localeCompare(a.dataHora))[0],
    [base.aplicacoes, subId, edicao?.id],
  )
  const frascoPadrao = (() => {
    if (edicao) return edicao.frascoId ?? ''
    // o ligado à linha (ou o último usado) se tem saldo e não venceu; senão o mais antigo não vencido
    if (!subId) return ''
    return escolherFrasco({ substanciaId: subId, preferidos: [item?.frascoId, ultimo?.frascoId], frascos: base.frascos, aplicacoes: base.aplicacoes, hoje: hojeStr() })?.id ?? ''
  })()

  const inicioHora = edicao ? new Date(edicao.dataHora) : outroHorario && slot ? instante(slot.dia, slot.horario) : new Date()
  const [quando, setQuando] = useState(paraInputLocal(inicioHora))
  const [doseTxt, setDoseTxt] = useState(fmtNum(edicao?.doseValor ?? item?.doseValor ?? 0).replace(/\./g, ''))
  const [unidade, setUnidade] = useState<UnidadeDose>(edicao?.doseUnidade ?? item?.doseUnidade ?? 'mg')
  const [local, setLocal] = useState<string | undefined>(edicao?.local)
  const [frascoId, setFrascoId] = useState(frascoPadrao)
  const [obs, setObs] = useState(edicao?.observacao ?? '')
  const [erro, setErro] = useState('')
  const [dialogo, setDialogo] = useState<'sem-saldo' | 'vencido' | null>(null)
  const [vencidoOk, setVencidoOk] = useState(false)
  const [salvando, setSalvando] = useState(false)

  if (!item && !edicao) return null
  const frascoSel = base.frascos.find((f) => f.id === frascoId)
  const limite = frascoSel ? dataLimite(frascoSel) : undefined
  const vencido = !!limite && limite < hojeStr()

  // Unidades na seringa com o frasco escolhido. Editando sem mudar dose nem frasco: as do registro
  // (gravadas na hora; não mudam se o frasco foi diluído de outro jeito depois).
  const doseN = lerNumero(doseTxt)
  const inalterado = !!edicao && (edicao.frascoId ?? '') === frascoId && doseN === edicao.doseValor && unidade === edicao.doseUnidade
  const du: DoseUn | null =
    doseN === null || !(doseN > 0) ? null : inalterado ? doseDoRegistro(edicao!, base.frascos, blend) : unidadesDaDose(doseN, unidade, frascoSel, blend)
  const troca = du && item && !edicao ? mudancaDeUnidades(item.id, base.aplicacoes, du, frascoId || undefined) : null
  const atalhoDiluicao =
    du?.falta === 'lacrado' && frascoSel
      ? `/estoque/frasco/${frascoSel.id}/reconstituir`
      : du?.falta === 'sem-frasco' && subId
        ? `/estoque/frasco/novo?sub=${subId}${item ? `&item=${item.id}` : ''}`
        : undefined

  const salvar = async (ignorarVencido = vencidoOk) => {
    const dose = lerNumero(doseTxt)
    if (dose === null || dose <= 0) return setErro(erroNumero(doseTxt, t('Informe a dose aplicada (número maior que zero).')))
    const d = new Date(quando)
    if (!quando || Number.isNaN(d.getTime())) return setErro(t('Informe a data e a hora.'))
    if (d.getTime() > Date.now() + 5 * 60000) return setErro(t('O horário não pode ser no futuro. Confira a data e a hora.'))
    if (vencido && !ignorarVencido) return setDialogo('vencido')
    if (salvando) return
    setSalvando(true)
    // Otimista: a celebração (vibração, aviso com check, destaque na lista) começa no toque, junto
    // com a gravação. Se a gravação falhar, o aviso vira erro e a folha continua aberta com o motivo.
    const id = edicao?.id ?? novoId()
    let gravacao: Promise<Aplicacao> | undefined
    await comOtimismo(
      () =>
        (gravacao = repo.registrarAplicacao({
          id,
          protocoloId: edicao?.protocoloId ?? item!.protocoloId,
          itemId: edicao?.itemId ?? item!.id,
          substanciaId: subId!,
          previsto: edicao ? edicao.previsto : slot?.chave,
          dataHora: d.toISOString(),
          doseValor: dose,
          doseUnidade: unidade,
          local,
          frascoId: frascoId || undefined,
          // congela as unidades desta dose com a diluição de agora (histórico não muda depois)
          unidadesSeringa: inalterado ? edicao!.unidadesSeringa : (unidadesDaDose(dose, unidade, frascoSel, blend).unidades ?? undefined),
          status: 'feita',
          observacao: obs.trim() || undefined,
        })),
      {
        antes: () => {
          vibrar(edicao ? 10 : 18)
          if (!edicao) marcarRecente(id)
          toast({
            festa: !edicao,
            titulo: edicao ? t('Registro atualizado') : t('Dose registrada'),
            texto: `${nome} · ${horaDe(d)}`,
            desfazer: edicao
              ? async () => {
                  await gravacao
                  await repo.restaurarAplicacao(edicao)
                }
              : async () => {
                  await gravacao
                  await repo.apagarAplicacao(id)
                },
          })
        },
        depois: () => fechar(),
        falhou: (e) => {
          setSalvando(false)
          setErro(mensagemDeErro(e))
          toast({ tipo: 'erro', titulo: edicao ? t('Não deu para atualizar') : t('Não deu para registrar a dose'), texto: t('Nada foi salvo. O motivo está na folha.') })
        },
      },
    )
  }

  const frascoAcabou = async () => {
    if (frascoSel) {
      try {
        await repo.statusFrasco(frascoSel.id, 'acabou')
      } catch (e) {
        return setErro(mensagemDeErro(e))
      }
    }
    const outro = frascos.find((f) => f.id !== frascoSel?.id && frascoComSaldo(f, base))
    if (outro) {
      setFrascoId(outro.id)
      toast({ tipo: 'info', titulo: t('Frasco marcado como acabado'), texto: t('Selecionamos outro frasco com saldo') })
    } else {
      setFrascoId('')
      setDialogo('sem-saldo')
    }
  }

  const titulo = edicao ? t('Editar registro') : t('Registrar dose')
  const sub2 = `${nome}${slot ? ' · ' + t('dose das {hora}', { hora: slot.horario }) : edicao?.previsto ? ' · ' + t('dose das {hora}', { hora: edicao.previsto.slice(11) }) : ''}`

  return (
    <>
      <Sheet titulo={titulo} sub={sub2} aoFechar={fechar}>
        {blend && <Nota>{t('Blend cadastrado por você. Os componentes ficam no cadastro do blend.')}</Nota>}
        {/* Um embaixo do outro: lado a lado, o campo de data e hora espremia a dose (o número sumia em 390 px). */}
        <div className="grid grid-cols-1 gap-3">
          <label className="rotulo">
            {t('Horário')}
            <input type="datetime-local" className="campo" value={quando} onChange={(e) => setQuando(e.target.value)} />
          </label>
          <div className="rotulo">
            <label htmlFor="dose-valor">{blend ? t('Dose do blend') : t('Dose aplicada')}</label>
            <div className="flex gap-2">
              <input id="dose-valor" inputMode="decimal" className="campo min-w-0" value={doseTxt} onChange={(e) => { setDoseTxt(e.target.value); setErro('') }} />
              <select aria-label={t('Unidade')} className="campo w-auto shrink-0 px-2 text-sm" value={unidade} onChange={(e) => setUnidade(e.target.value as UnidadeDose)}>
                {UNIDADES.map((u) => <option key={u} value={u}>{tSe(u)}</option>)}
              </select>
            </div>
          </div>
        </div>
        {erro && <p role="alert" className="m-0 text-sm font-medium text-erro">{erro}</p>}
        {du && <Seringa d={du} troca={troca} atalho={atalhoDiluicao} />}
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-sm font-medium text-fraco">{t('Local da aplicação')} <span className="font-medium">{t('(opcional)')}</span></legend>
          <Chips rotulo={t('Local da aplicação')} opcoes={LOCAIS.map((l) => ({ v: l, t: tSe(l) }))} valor={local} aoMudar={(v) => setLocal(local === v ? undefined : v)} />
          {ultimo?.local && (
            <span className="text-sm text-fraco">
              {t('Último registrado:')} {tSe(ultimo.local).toLowerCase()}, {diaRelativo(diaDe(new Date(ultimo.dataHora)), hojeStr()).toLowerCase()} {horaDe(new Date(ultimo.dataHora))}.
            </span>
          )}
        </fieldset>
        <label className="rotulo">
          {t('Frasco usado')}
          <select className="campo text-sm font-medium" value={frascoId} onChange={(e) => { setFrascoId(e.target.value); setVencidoOk(false) }}>
            <option value="">{t('Sem frasco ligado')}</option>
            {frascos.map((f) => <option key={f.id} value={f.id}>{descreverFrasco(f, base)}</option>)}
          </select>
        </label>
        {vencido && <p className="m-0 flex items-center gap-2 text-sm font-medium text-aviso"><IcoAlerta tam={16} /> {t('Este frasco passou da data informada ({data}).', { data: dataBr(limite!) })}</p>}
        {!edicao && <button type="button" className="link -mt-2 self-start" onClick={frascoAcabou}>{frascoSel ? t('Frasco acabou?') : frascos.length ? t('Nenhum frasco com saldo?') : t('Cadastrar frasco')}</button>}
        <label className="rotulo">
          <span>{t('Observação')} <span className="font-medium">{t('(opcional)')}</span></span>
          <textarea rows={2} className="campo h-auto py-3 text-sm font-medium" placeholder={t('Como foi, algo a lembrar')} value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
        {blend && <p className="m-0 text-sm text-fraco">{t('Fica registrada a dose do blend como você informou. O app não divide por componente.')}</p>}
        <button type="button" className="btn-primario" onClick={() => salvar()}>{t('Salvar registro')}</button>
        {slot && !edicao && <button type="button" className="btn-texto -mt-2" onClick={() => trocar({ tipo: 'pular', slot })}>{t('Não fiz esta dose')}</button>}
      </Sheet>
      {dialogo === 'sem-saldo' && (
        <Dialogo titulo={base.frascos.some((f) => f.substanciaId === subId) ? t('Nenhum frasco de {nome} com saldo', { nome }) : t('Nenhum frasco de {nome} cadastrado', { nome })} aoFechar={() => setDialogo(null)}>
          <p className="m-0 text-base leading-relaxed text-suave">
            {base.frascos.some((f) => f.substanciaId === subId) ? t('Pelos seus registros, o último frasco acabou.') + ' ' : ''}{t('Você pode cadastrar um frasco ou registrar a dose sem ligar a um frasco.')}
          </p>
          <button type="button" className="btn-primario" onClick={() => { fechar(); nav(`/estoque/frasco/novo?sub=${subId}`) }}>{t('Cadastrar frasco')}</button>
          <button type="button" className="btn-secundario" onClick={() => { setDialogo(null); void salvar() }}>{t('Registrar sem frasco')}</button>
          <button type="button" className="btn-texto" onClick={() => setDialogo(null)}>{t('Voltar')}</button>
        </Dialogo>
      )}
      {dialogo === 'vencido' && frascoSel && (
        <FrascoVencido
          frasco={frascoSel}
          base={base}
          aoFechar={() => setDialogo(null)}
          manter={() => { setVencidoOk(true); setDialogo(null); void salvar(true) }}
          descartado={() => { setFrascoId(''); setDialogo(null) }}
          rotuloManter={t('Usar mesmo assim e salvar')}
        />
      )}
    </>
  )
}

/**
 * A quantas unidades da seringa a dose digitada equivale, com o frasco escolhido (mesma conta da calculadora).
 * Avisa sem bloquear: fração (exato + marca mais próxima), menos de meia unidade, mais de 100
 * unidades e a troca de frasco/diluição desde a última dose. Sem diluição: só um atalho discreto.
 */
function Seringa({ d, troca, atalho }: { d: DoseUn; troca: MudancaUnidades | null; atalho?: string }) {
  if (d.unidades === null || d.ml === null) {
    return atalho ? <Link to={atalho} className="link -mt-1 self-start">{t('Informe a diluição para ver as unidades')}</Link> : null
  }
  const doseTxt = fmtDose(d.valor, d.unidade)
  return (
    <div aria-live="polite" data-seringa="" className="flex flex-col gap-2 rounded-xl border border-borda bg-sup2 px-4 py-3">
      <span className="text-sm font-medium text-fraco">{doseTxt} {equivale(d.valor)}</span>
      <b className="text-figura leading-tight font-medium">{fmtUnidadesExtenso(d.unidades)}</b>
      <span className="text-sm leading-snug text-suave">{t('na seringa ({ml} mL) · seringa de insulina de {n} unidades por mL', { ml: fmtNum(d.ml), n: UNIDADES_POR_ML })}</span>
      <SeringaDesenho unidades={d.unidades} />
      {troca && (
        <p className="caixa-aviso m-0 px-3 py-2 text-sm font-medium">
          {troca.frascoNovo ? t('Frasco novo') : t('A diluição do frasco mudou')}{t(': agora a mesma dose equivale a {agora} (antes {antes}).', { agora: fmtUnidadesExtenso(troca.agora), antes: fmtNum(troca.antes) })}
        </p>
      )}
      {d.marca !== null && (
        <p className="m-0 text-base leading-relaxed text-suave">
          {t('O número exato fica entre duas marcas. Na marca mais próxima, de')} <b className="text-texto">{t('{n} unidades', { n: d.marca })}</b>
          {d.doseDaMarca !== null ? <>{t(', ficam')} <b className="text-texto">{fmtDose(d.doseDaMarca, d.unidade)}</b> {t('(e não {dose})', { dose: doseTxt })}</> : ''}.
        </p>
      )}
      {d.abaixoDaMenorMarca && (
        <p className="caixa-aviso m-0 px-3 py-2 text-sm font-medium">{t('Menos de meia unidade: a seringa de insulina não tem marca para isso. Confira os números.')}</p>
      )}
      {d.acimaDaSeringa && (
        <p className="caixa-aviso m-0 px-3 py-2 text-sm font-medium">{t('Passa de {n} unidades: não cabe de uma vez numa seringa de 1 mL. Confira os números.', { n: UNIDADES_POR_ML })}</p>
      )}
    </div>
  )
}

/** M51: frasco passou da data. Não bloqueia: a pessoa decide. */
export function FrascoVencido({
  frasco,
  base,
  aoFechar,
  manter,
  descartado,
  rotuloManter = t('Manter na lista'),
}: {
  frasco: Frasco
  base: Base
  aoFechar: () => void
  manter: () => void
  descartado?: () => void
  rotuloManter?: string
}) {
  const nav = useNavigate()
  const limite = dataLimite(frasco)
  const passou = !!limite && limite < hojeStr()
  const s = saldoFrasco(frasco, base.aplicacoes)
  const nome = nomeSubstancia(frasco.substanciaId, base.subs)
  return (
    <Dialogo titulo={passou ? t('Frasco de {nome} passou da data', { nome }) : t('Frasco de {nome} vence em breve', { nome })} aoFechar={aoFechar} icone={<IcoAlerta className="text-aviso" tam={28} />}>
      <p className="m-0 text-base leading-relaxed text-suave">
        {t('Você informou usar até')} <b className="text-texto">{limite ? dataBr(limite) : '—'}</b>.
        {' '}{s.mlRestante !== null ? t('Restam cerca de {n} mL pelos registros.', { n: fmtNum(s.mlRestante, 2) }) : t('Restam cerca de {n} mg pelos registros.', { n: fmtNum(s.mgRestante, 3) })}
      </p>
      <p className="m-0 text-base leading-relaxed text-suave">{t('O que fazer com ele é decisão sua. Marcar como descartado tira o frasco da lista de uso.')}</p>
      <BotaoAcao
        className="btn-primario"
        ocupadoTexto={t('Gravando…')}
        acao={async () => {
          await repo.statusFrasco(frasco.id, 'descartado')
          descartado?.()
          aoFechar()
        }}
      >
        {t('Marcar como descartado')}
      </BotaoAcao>
      <button type="button" className="btn-secundario" onClick={manter}>{rotuloManter}</button>
      <button type="button" className="btn-texto" onClick={() => { aoFechar(); nav(`/estoque/frasco/${frasco.id}`) }}>{t('Corrigir a data')}</button>
    </Dialogo>
  )
}

function Atrasada({ base, slot, fechar, trocar }: { base: Base; slot: Slot; fechar: () => void; trocar: (p: Pedido) => void }) {
  const nome = nomeSubstancia(slot.substanciaId, base.subs)
  return (
    <Sheet titulo={t('Ainda não registrada')} sub={`${nome} · ${slot.dia === hojeStr() ? t('prevista às {hora}', { hora: slot.horario }) : t('prevista {dia} às {hora}', { dia: diaRelativo(slot.dia, hojeStr()).toLowerCase(), hora: slot.horario })}`} aoFechar={fechar}>
      <span className="text-sm text-suave">{t('Dose cadastrada:')} <b className="text-texto">{textoDoItem(base, slot.itemId)}</b></span>
      <span className="text-sm font-medium">{t('O que aconteceu com esta dose?')}</span>
      <button type="button" className="btn-primario" onClick={() => trocar({ tipo: 'registrar', itemId: slot.itemId, slot })}>{t('Fiz agora')}</button>
      <button type="button" className="btn-secundario" onClick={() => trocar({ tipo: 'registrar', itemId: slot.itemId, slot, outroHorario: true })}>{t('Fiz, mas em outro horário')}</button>
      <button type="button" className="btn-neutro" onClick={() => trocar({ tipo: 'pular', slot })}>{t('Não fiz')}</button>
      <p className="m-0 text-sm text-fraco">{t('O app não decide nada por você. Ele só guarda o que você informar.')}</p>
    </Sheet>
  )
}

function Pular({ base, slot, fechar, trocar }: { base: Base; slot: Slot; fechar: () => void; trocar: (p: Pedido) => void }) {
  const toast = useToast()
  const [motivo, setMotivo] = useState<string | undefined>()
  const item = base.itens.find((i) => i.id === slot.itemId)
  const nome = nomeSubstancia(slot.substanciaId, base.subs)
  return (
    <Sheet titulo={t('Marcar como não feita')} aoFechar={fechar}>
      <p className="m-0 text-base leading-relaxed text-suave">
        {nome} · {slot.horario}. {t('Fica no histórico como “não feita” e o lembrete desta dose para.')}
      </p>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-medium text-fraco">{t('Motivo (opcional)')}</legend>
        <Chips rotulo={t('Motivo')} opcoes={MOTIVOS.map((m) => ({ v: m, t: tSe(m) }))} valor={motivo} aoMudar={(v) => setMotivo(motivo === v ? undefined : v)} />
      </fieldset>
      <BotaoAcao
        className="btn-primario"
        ocupadoTexto={t('Gravando…')}
        acao={async () => {
          const ap = await repo.registrarAplicacao({
            protocoloId: slot.protocoloId,
            itemId: slot.itemId,
            substanciaId: slot.substanciaId,
            previsto: slot.chave,
            dataHora: instante(slot.dia, slot.horario).toISOString(),
            doseValor: item?.doseValor ?? 0,
            doseUnidade: item?.doseUnidade ?? 'mg',
            status: 'pulada',
            motivo,
          })
          fechar()
          toast({ tipo: 'info', titulo: t('Marcada como não feita'), texto: `${nome} · ${slot.horario}`, desfazer: async () => { await repo.apagarAplicacao(ap.id) } })
        }}
      >
        {t('Salvar como não feita')}
      </BotaoAcao>
      <button type="button" className="btn-texto" onClick={() => trocar({ tipo: 'atrasada', slot })}>{t('Voltar')}</button>
    </Sheet>
  )
}

function Opcoes({ base, id, fechar, trocar }: { base: Base; id: string; fechar: () => void; trocar: (p: Pedido) => void }) {
  const ap = base.aplicacoes.find((a) => a.id === id)
  if (!ap) return null
  const d = new Date(ap.dataHora)
  return (
    <Sheet titulo={t('Registro')} sub={`${nomeSubstancia(ap.substanciaId, base.subs)} · ${t('{data} às {hora}', { data: dataCurta(diaDe(d)), hora: horaDe(d) })}`} aoFechar={fechar}>
      {ap.status === 'feita' && <button type="button" className="btn-secundario" onClick={() => trocar({ tipo: 'editar', aplicacaoId: id })}>{t('Editar')}</button>}
      <button type="button" className="btn-neutro text-erro" onClick={() => trocar({ tipo: 'apagar', aplicacaoId: id })}>{t('Apagar registro')}</button>
      <button type="button" className="btn-texto" onClick={fechar}>{t('Cancelar')}</button>
    </Sheet>
  )
}

function Apagar({ base, id, fechar, trocar }: { base: Base; id: string; fechar: () => void; trocar: (p: Pedido) => void }) {
  const toast = useToast()
  const ap = base.aplicacoes.find((a) => a.id === id)
  if (!ap) return null
  const d = new Date(ap.dataHora)
  const nome = nomeSubstancia(ap.substanciaId, base.subs)
  return (
    <Dialogo titulo={t('Apagar este registro?')} aoFechar={fechar}>
      <p className="m-0 text-base leading-relaxed text-suave">
        <b className="text-texto">{nome} · {t('{data} às {hora}', { data: dataCurta(diaDe(d)), hora: horaDe(d) })} · {ap.status === 'feita' ? textoDoRegistro(base, ap) : t('não feita')}</b>
        {ap.frascoId && ap.status === 'feita' && <><br />{t('O saldo do frasco volta a contar esta dose.')}</>}
      </p>
      <BotaoAcao
        className="btn-perigo"
        ocupadoTexto={t('Apagando…')}
        acao={async () => {
          const apagada = await repo.apagarAplicacao(id)
          fechar()
          toast({ tipo: 'info', titulo: t('Registro apagado'), texto: `${nome} · ${horaDe(d)}`, desfazer: apagada ? () => repo.restaurarAplicacao(apagada) : undefined })
        }}
      >
        {t('Apagar')}
      </BotaoAcao>
      {ap.status === 'feita' && <button type="button" className="btn-secundario" onClick={() => trocar({ tipo: 'editar', aplicacaoId: id })}>{t('Editar em vez de apagar')}</button>}
      <button type="button" className="btn-texto" onClick={fechar}>{t('Cancelar')}</button>
    </Dialogo>
  )
}
