// Freemium (só dentro do app Android): paywall, folhas de bloqueio, plano em Ajustes e telas de volta
// da compra. No site nada disso aparece (temAcesso devolve sempre true). Sem anúncio. Os textos vendem
// o que o app faz (organizar, lembrar, relatório); nunca prometem resultado nem falam de dose.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useBase, useConfig, useFotos } from '../dados/index.ts'
import { dataBr, hojeStr } from '../dominio/datas.ts'
import { podeCriarProtocolo, temAcesso, type Recurso, type TipoPlano } from '../plano.ts'
import { GERENCIAR_ASSINATURA, atualizarPlano, comprar, estadoPlano, fmtPreco, lerPrecos, type Precos } from '../sistema/loja.ts'
import { Carregando, Sheet, Tela } from '../ui/base.tsx'
import { IcoAlerta, IcoCadeado, IcoCheck, IcoExterno, IcoFechar, IcoNuvemOff } from '../ui/icones.tsx'
import { Lockup } from '../ui/lockup.tsx'
import { useVoltar } from '../ui/navegar.ts'
import { useToast } from '../ui/toast.tsx'
import { useUrlObjeto } from './corpo.tsx'
import { t } from '../i18n.ts'

type Motivo = 'protocolo' | 'relatorio' | 'antes-depois'
const RECURSO: Record<Motivo, Recurso> = { protocolo: 'protocolos-ilimitados', relatorio: 'relatorio-completo', 'antes-depois': 'antes-depois' }

/** Tem acesso ao recurso pago? undefined enquanto lê o plano. */
export function useAcesso(motivo: Exclude<Motivo, 'protocolo'>): boolean | undefined {
  const plano = useConfig('plano')
  return plano.carregado ? temAcesso(RECURSO[motivo], estadoPlano(plano.valor)) : undefined
}

/** Pode criar mais um protocolo (novo ou duplicar)? undefined enquanto carrega. */
export function usePodeCriar(): boolean | undefined {
  const plano = useConfig('plano')
  const base = useBase()
  return plano.carregado && base ? podeCriarProtocolo(estadoPlano(plano.valor), base.protocolos, hojeStr()) : undefined
}

export function SeloPago() {
  return <span className="rounded-full bg-selecionado px-2 py-0.5 text-mini font-semibold text-acento">{t('Pago')}</span>
}

const NOME_PLANO: Record<TipoPlano, () => string> = { mensal: () => t('Mensal'), anual: () => t('Anual'), vitalicio: () => t('Vitalício') }

function FotoPrevia({ blob, data }: { blob: Blob; data: string }) {
  const url = useUrlObjeto(blob)
  return (
    <figure className="m-0 flex flex-col gap-1">
      <div className="aspect-[3/4] overflow-hidden rounded-xl border border-linha bg-sup2">{url && <img src={url} alt="" className="h-full w-full object-cover" />}</div>
      <figcaption className="text-center text-sm text-suave">{dataBr(data)}</figcaption>
    </figure>
  )
}

const PAGINAS = [
  { nome: () => t('Capa'), desenho: <><rect x="0" y="0" width="60" height="6" rx="2" className="fill-linha" /><rect x="0" y="12" width="40" height="4" rx="2" className="fill-linha" /><rect x="0" y="20" width="50" height="4" rx="2" className="fill-linha" /></> },
  { nome: () => t('Gráficos'), desenho: <polyline points="2,34 14,26 26,28 38,16 50,18 58,8" fill="none" className="stroke-acento" strokeWidth="3" /> },
  { nome: () => t('Mapa'), desenho: <><circle cx="30" cy="7" r="6" className="fill-linha" /><rect x="21" y="14" width="18" height="24" rx="6" className="fill-linha" /><circle cx="26" cy="26" r="3" className="fill-acento" /><circle cx="35" cy="22" r="3" className="fill-acento" /></> },
  { nome: () => t('Antes e depois'), desenho: <><rect x="0" y="2" width="28" height="36" rx="3" className="fill-linha" /><rect x="32" y="2" width="28" height="36" rx="3" className="fill-linha" /></> },
]

/** Folha que explica o recurso pago e leva ao paywall. */
export function FolhaPago({ motivo, aoFechar, secundario }: { motivo: Motivo; aoFechar: () => void; secundario?: string }) {
  const nav = useNavigate()
  const fotos = useFotos()
  const ordenadas = [...(fotos ?? [])].sort((a, b) => a.data.localeCompare(b.data))
  const par = ordenadas.length >= 2 ? [ordenadas[0], ordenadas[ordenadas.length - 1]] : null
  const titulo = { protocolo: t('Mais de um protocolo ativo é do Pago'), relatorio: t('O relatório completo é do Pago'), 'antes-depois': t('Antes e depois é do Pago') }[motivo]
  return (
    <Sheet titulo={titulo} aoFechar={aoFechar}>
      {motivo === 'protocolo' && (
        <>
          <p className="m-0 text-base leading-relaxed text-suave">{t('No grátis, 1 protocolo fica ativo por vez. Você pode encerrar o atual e criar outro: o encerrado continua no histórico.')}</p>
          <ul className="m-0 list-disc pl-5 text-sm leading-relaxed text-suave">
            <li>{t('Nada do que você já registrou é apagado.')}</li>
            <li>{t('Com o Pago, crie quantos protocolos quiser.')}</li>
          </ul>
        </>
      )}
      {motivo === 'relatorio' && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {PAGINAS.map((p) => (
              <div key={p.nome()} className="flex aspect-[3/4] flex-col justify-between rounded-lg border border-linha bg-fundo p-1.5 text-mini text-suave">
                <svg viewBox="0 0 60 40" aria-hidden="true" className="mt-1.5 w-full">{p.desenho}</svg>
                {p.nome()}
              </div>
            ))}
          </div>
          <p className="m-0 text-base leading-relaxed text-suave">{t('Todas as páginas, de todo o período do protocolo, para guardar ou levar ao seu médico.')}</p>
        </>
      )}
      {motivo === 'antes-depois' && (
        <>
          {par && <div className="grid grid-cols-2 gap-2">{par.map((f) => <FotoPrevia key={f.id} blob={f.blob} data={f.data} />)}</div>}
          <p className="m-0 text-base leading-relaxed text-suave">{t('Duas fotos suas, lado a lado, com as datas. Entra também no relatório completo. Suas fotos continuam salvas e visíveis no grátis.')}</p>
        </>
      )}
      <button type="button" className="btn-primario" onClick={() => { aoFechar(); nav('/planos') }}>{t('Ver planos')}</button>
      <button type="button" className="btn-texto" onClick={aoFechar}>{secundario ?? t('Agora não')}</button>
    </Sheet>
  )
}

/** Botão com cadeado + selo "Pago" que abre a folha do recurso. */
export function BotaoPago({ motivo, children, className = 'btn-secundario', secundario }: { motivo: Motivo; children: ReactNode; className?: string; secundario?: string }) {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setAberta(true)}>
        <IcoCadeado tam={20} /> {children} <SeloPago />
      </button>
      {aberta && <FolhaPago motivo={motivo} aoFechar={() => setAberta(false)} secundario={secundario} />}
    </>
  )
}

/** Rota de um recurso pago (/novo, duplicar, comparar fotos): sem acesso, mostra a folha em vez da tela. */
export function GuardaPago({ motivo, children }: { motivo: Motivo; children: ReactNode }) {
  const criar = usePodeCriar()
  const acesso = useAcesso(motivo === 'protocolo' ? 'relatorio' : motivo)
  const pode = motivo === 'protocolo' ? criar : acesso
  const voltarOu = useVoltar()
  if (pode === undefined) return <Tela><Carregando /></Tela>
  if (pode) return children
  const sair = () => voltarOu(motivo === 'protocolo' ? '/protocolos' : '/peso/fotos')
  return <Tela><FolhaPago motivo={motivo} aoFechar={sair} /></Tela>
}

type EstadoCompra = 'escolher' | 'ok' | 'falha' | 'sem-loja'

function TelaResultado({ icone, cor, titulo, children }: { icone: ReactNode; cor: string; titulo: string; children: ReactNode }) {
  return (
    <Tela className="min-h-dvh justify-center">
      <span aria-hidden="true" className={`flex h-18 w-18 items-center justify-center rounded-full ${cor}`}>{icone}</span>
      <h1 className="text-titulo leading-tight font-semibold">{titulo}</h1>
      {children}
    </Tela>
  )
}

/** /planos: paywall com os preços da loja e as telas de volta da compra. */
export function Planos() {
  const voltarOu = useVoltar()
  const toast = useToast()
  const plano = useConfig('plano')
  const [precos, setPrecos] = useState<Precos | null | undefined>(undefined)
  const [escolha, setEscolha] = useState<TipoPlano>('anual')
  const [estado, setEstado] = useState<EstadoCompra>('escolher')
  const [ocupado, setOcupado] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let vivo = true
    setPrecos(undefined)
    void lerPrecos().then((p) => vivo && setPrecos(p))
    return () => void (vivo = false)
  }, [tentativa])

  const sair = () => voltarOu('/ajustes')
  const assinar = async () => {
    setOcupado(true)
    const r = await comprar(escolha)
    setOcupado(false)
    // cancelar na janela da loja volta ao paywall sem mensagem de erro
    if (r !== 'cancelado') setEstado(r === 'ok' ? 'ok' : r)
  }
  const restaurar = async () => {
    setOcupado(true)
    const r = await atualizarPlano()
    setOcupado(false)
    if (r === undefined) setEstado('sem-loja')
    else if (r) setEstado('ok')
    else toast({ tipo: 'info', titulo: t('Nenhuma compra encontrada'), texto: t('Esta conta do Google Play não tem o Pago.') })
  }
  const botaoRestaurar = <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => void restaurar()}>{t('Restaurar compra')}</button>

  if (estado === 'ok') {
    const tipo = plano.valor?.tipo ?? escolha
    return (
      <TelaResultado icone={<IcoCheck tam={36} />} cor="bg-ok-fundo text-ok" titulo={t('Pronto, o Pago está ativo')}>
        <p className="m-0 text-base leading-relaxed text-suave">{t('Plano {plano}. Agora você tem:', { plano: NOME_PLANO[tipo]().toLowerCase() })}</p>
        <ul className="m-0 list-disc pl-5 text-base leading-relaxed text-suave">
          <li>{t('Protocolos ilimitados')}</li>
          <li>{t('Relatório PDF completo')}</li>
          <li>{t('Antes e depois')}</li>
        </ul>
        <button type="button" className="btn-primario mt-4" onClick={sair}>{t('Continuar')}</button>
      </TelaResultado>
    )
  }
  if (estado === 'falha') {
    return (
      <TelaResultado icone={<IcoAlerta tam={36} />} cor="bg-sup2 text-erro" titulo={t('A compra não foi concluída')}>
        <p className="m-0 text-base leading-relaxed text-suave">{t('A loja não confirmou o pagamento. Nada mudou no app e seus registros estão salvos.')}</p>
        <p className="m-0 text-sm text-fraco">{t('Se a cobrança aparecer na sua conta da loja, toque em “Restaurar compra”.')}</p>
        <button type="button" className="btn-primario mt-4" disabled={ocupado} onClick={() => setEstado('escolher')}>{t('Tentar de novo')}</button>
        {botaoRestaurar}
        <button type="button" className="btn-texto" onClick={sair}>{t('Voltar')}</button>
      </TelaResultado>
    )
  }
  if (estado === 'sem-loja' || precos === null) {
    return (
      <TelaResultado icone={<IcoNuvemOff tam={36} />} cor="bg-sup2 text-suave" titulo={t('Sem conexão com a loja')}>
        <p className="m-0 text-base leading-relaxed text-suave">{t('Para assinar ou restaurar a compra, conecte o aparelho à internet.')}</p>
        <p className="m-0 text-sm text-fraco">{t('O resto do app funciona sem internet: registrar dose, ver o Hoje e fazer backup.')}</p>
        <button type="button" className="btn-primario mt-4" onClick={() => { setEstado('escolher'); setTentativa((n) => n + 1) }}>{t('Tentar de novo')}</button>
        <button type="button" className="btn-texto" onClick={sair}>{t('Voltar')}</button>
      </TelaResultado>
    )
  }

  const preco = (tipo: TipoPlano) => (precos ? fmtPreco(precos[tipo].valor, precos[tipo].moeda) : '')
  const opcoes: { tipo: TipoPlano; sub: string }[] = [
    { tipo: 'anual', sub: precos ? t('{preco} por mês, cobrado por ano', { preco: fmtPreco(precos.anual.valor / 12, precos.anual.moeda) }) : '' },
    { tipo: 'mensal', sub: t('Cancele quando quiser') },
    { tipo: 'vitalicio', sub: t('Pagamento único, sem renovação') },
  ]
  const rotuloAssinar = { anual: t('Assinar anual por {preco}', { preco: preco('anual') }), mensal: t('Assinar mensal por {preco}', { preco: preco('mensal') }), vitalicio: t('Comprar vitalício por {preco}', { preco: preco('vitalicio') }) }[escolha]
  return (
    <Tela>
      <div className="flex items-center justify-between">
        <Lockup />
        <button type="button" className="icone-btn -mr-2.5" aria-label={t('Fechar')} onClick={sair}><IcoFechar /></button>
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-titulo leading-tight font-semibold">{t('Libere o Pep Tracker completo')}</h1>
        <p className="m-0 text-base leading-relaxed text-suave">{t('Mais protocolos, o relatório inteiro e o antes e depois. Seus registros continuam só no aparelho.')}</p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3.5 p-0 text-base">
        {[
          [t('Protocolos ilimitados'), t('Acompanhe quantos você quiser ao mesmo tempo.')],
          [t('Relatório PDF completo'), t('Gráficos, mapa de aplicação e todo o período do protocolo.')],
          [t('Antes e depois'), t('Duas fotos suas lado a lado, também no relatório.')],
        ].map(([nome, sub]) => (
          <li key={nome} className="flex items-start gap-3">
            <IcoCheck tam={22} className="mt-0.5 shrink-0 text-ok" />
            <span className="flex flex-col"><b className="font-semibold">{nome}</b><span className="text-sm text-fraco">{sub}</span></span>
          </li>
        ))}
      </ul>
      {precos === undefined ? (
        <>
          <p role="status" className="m-0 text-sm text-fraco">{t('Buscando os preços na loja…')}</p>
          <Carregando linhas={3} />
        </>
      ) : (
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2.5 p-0 text-sm text-fraco">{t('Escolha o plano')}</legend>
          {opcoes.map(({ tipo, sub }) => (
            <label key={tipo} className={`relative flex min-h-11 items-center gap-3 rounded-2xl p-4 ${escolha === tipo ? 'border-2 border-acento bg-selecionado' : 'border border-linha bg-sup'}`}>
              {tipo === 'anual' && <span className="absolute -top-3 right-3.5 rounded-full bg-acento px-2.5 py-0.5 text-mini font-semibold text-sobre-acento">{t('Cerca de metade do mensal')}</span>}
              <input type="radio" name="plano" className="h-5.5 w-5.5 shrink-0" checked={escolha === tipo} onChange={() => setEscolha(tipo)} />
              <span className="flex flex-1 flex-col"><b className="font-semibold">{NOME_PLANO[tipo]()}</b><span className="text-sm text-suave">{sub}</span></span>
              <b className="font-semibold">{preco(tipo)}</b>
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className="btn-primario" disabled={!precos || ocupado} onClick={() => void assinar()}>{precos ? rotuloAssinar : t('Ver planos')}</button>
        <p className="m-0 text-center text-sm text-fraco">{t('Pago pela sua conta do Google Play.')}</p>
      </div>
      {botaoRestaurar}
      {precos && (
        <p className="m-0 text-mini leading-relaxed text-fraco">
          {t('A assinatura anual custa {anual} por ano e a mensal {mensal} por mês. A cobrança é feita na sua conta do Google Play quando você confirma a compra. A assinatura renova automaticamente pelo mesmo valor e período, a menos que seja cancelada pelo menos 24 horas antes do fim do período atual. Gerencie ou cancele na sua conta do Google Play. O vitalício é cobrado uma vez e não renova.', { anual: preco('anual'), mensal: preco('mensal') })}
        </p>
      )}
      <p className="m-0 flex justify-center gap-4 text-sm">
        <Link to="/termos" className="link">{t('Termos de uso')}</Link>
        <Link to="/privacidade" className="link">{t('Política de privacidade')}</Link>
      </p>
    </Tela>
  )
}

/** Seção "Plano" no topo dos Ajustes (só no app Android). */
export function SecaoPlano() {
  const plano = useConfig('plano')
  const toast = useToast()
  const [ocupado, setOcupado] = useState(false)
  if (!plano.carregado || !estadoPlano(plano.valor).app) return null
  const p = plano.valor
  const restaurar = async () => {
    setOcupado(true)
    const r = await atualizarPlano()
    setOcupado(false)
    toast({ tipo: 'info', titulo: r === undefined ? t('Sem conexão com a loja') : r ? t('Pronto, o Pago está ativo') : t('Nenhuma compra encontrada'), texto: r === undefined ? t('Para assinar ou restaurar a compra, conecte o aparelho à internet.') : r ? NOME_PLANO[r]() : t('Esta conta do Google Play não tem o Pago.') })
  }
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-medium text-fraco">{t('Plano')}</h2>
      <div className="card flex flex-col gap-1.5 p-4">
        <span className="text-sm text-fraco">{t('Plano atual')}</span>
        {p ? (
          <>
            <b className="flex items-center gap-2 text-xl font-semibold">{t('Pago')} · {NOME_PLANO[p.tipo]()}<span className="rounded-full bg-ok-fundo px-2.5 py-0.5 text-mini font-semibold text-ok">{t('Ativo')}</span></b>
            <span className="text-sm text-suave">{p.tipo === 'vitalicio' ? t('Pagamento único, sem renovação') : t('Renova automaticamente pela sua conta do Google Play.')}</span>
            {p.tipo !== 'vitalicio' && (
              <>
                <a href={GERENCIAR_ASSINATURA} target="_blank" rel="noopener" className="btn-secundario mt-2">{t('Gerenciar assinatura')} <IcoExterno tam={20} /></a>
                <span className="text-center text-mini text-fraco">{t('Abre o Google Play')}</span>
              </>
            )}
            <button type="button" className="btn-texto text-acento" disabled={ocupado} onClick={() => void restaurar()}>{t('Restaurar compra')}</button>
          </>
        ) : (
          <>
            <b className="text-xl font-semibold">{t('Grátis')}</b>
            <span className="text-sm text-suave">{t('1 protocolo ativo e resumo em PDF.')}</span>
            <Link to="/planos" className="btn-primario mt-2">{t('Ver planos')}</Link>
            <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => void restaurar()}>{t('Restaurar compra')}</button>
          </>
        )}
      </div>
      <p className="m-0 text-sm text-fraco">{t('Backup, exportar e apagar tudo são sempre liberados, em qualquer plano.')}</p>
    </section>
  )
}
