// Casca do app: guarda do aviso 18+, abas, faixas globais (offline, nova versão, espaço cheio).
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useRouteError } from 'react-router'
import { useConfig, useBase, repo } from './dados/index.ts'
import { EVENTO_ARMAZENAMENTO_CHEIO, ehCotaCheia, mensagemDeErro } from './dados/repo.ts'
import { Carregando, Dialogo } from './ui/base.tsx'
import { IcoAlerta, IcoEstoque, IcoHoje, IcoNuvemOff, IcoPeso, IcoProtocolos } from './ui/icones.tsx'
import { Lockup } from './ui/lockup.tsx'
import { ToastProvider, useToast } from './ui/toast.tsx'
import { DoseUIProvider } from './telas/dose.tsx'
import { PedidoAvisos, aceiteValido } from './telas/inicio.tsx'
import { EVENTO_HORA_DOSE, iniciarAgendador } from './sistema/avisos.ts'
import { iniciarLoja } from './sistema/loja.ts'
import type { Slot } from './dominio/agenda.ts'
import { nomeSubstancia } from './dominio/nomes.ts'
import { IDIOMA_DO_APARELHO, definirIdioma, idioma, t } from './i18n.ts'

/** Rotas que funcionam sem aceite do aviso. */
// /restaurar fica de fora: restaurar só depois do aceite (o backup nunca traz o aceite).
const PUBLICAS = ['/boas-vindas', '/aviso', '/saida', '/privacidade', '/termos']
const ABAS = ['/hoje', '/protocolos', '/peso', '/estoque']

export interface AtualizacaoSW {
  disponivel: boolean
  atualizar: () => void
}
let atualizacao: AtualizacaoSW = { disponivel: false, atualizar: () => {} }
const ouvintesSW = new Set<() => void>()
export function avisarNovaVersao(atualizar: () => void) {
  atualizacao = { disponivel: true, atualizar }
  ouvintesSW.forEach((f) => f())
}

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const a = () => setOn(true)
    const b = () => setOn(false)
    window.addEventListener('online', a)
    window.addEventListener('offline', b)
    return () => {
      window.removeEventListener('online', a)
      window.removeEventListener('offline', b)
    }
  }, [])
  return on
}

function Faixas() {
  const online = useOnline()
  const [sw, setSw] = useState(atualizacao)
  const [depois, setDepois] = useState(false)
  useEffect(() => {
    const f = () => setSw({ ...atualizacao })
    ouvintesSW.add(f)
    return () => void ouvintesSW.delete(f)
  }, [])
  return (
    <>
      {!online && (
        <div role="status" className="sticky top-0 z-30 flex items-center gap-2 bg-sup2 px-4 py-3 pt-[max(12px,env(safe-area-inset-top))] text-sm">
          <IcoNuvemOff tam={20} className="shrink-0 text-fraco" />
          <span><b>{t('Sem internet')}</b> {t('· tudo continua funcionando e salvo no aparelho')}</span>
        </div>
      )}
      {sw.disponivel && !depois && (
        <div role="status" className="fixed inset-x-0 bottom-[96px] z-40 flex justify-center px-4">
          <div className="flex w-full max-w-[448px] items-center gap-2 rounded-xl border border-linha bg-sup p-2 pl-4">
            <span className="flex flex-1 flex-col"><b className="text-sm">{t('Nova versão disponível')}</b><span className="text-sm text-fraco">{t('Seus dados não mudam.')}</span></span>
            <button type="button" className="btn-texto text-suave" onClick={() => setDepois(true)}>{t('Depois|adiar')}</button>
            <button type="button" className="btn-primario-curto" onClick={sw.atualizar}>{t('Atualizar')}</button>
          </div>
        </div>
      )}
    </>
  )
}

function EspacoCheio() {
  const [aberto, setAberto] = useState(false)
  const nav = useNavigate()
  useEffect(() => {
    const f = () => setAberto(true)
    window.addEventListener(EVENTO_ARMAZENAMENTO_CHEIO, f)
    return () => window.removeEventListener(EVENTO_ARMAZENAMENTO_CHEIO, f)
  }, [])
  if (!aberto) return null
  return (
    <Dialogo titulo={t('Não deu para salvar')} aoFechar={() => setAberto(false)} icone={<IcoAlerta className="text-aviso" tam={28} />}>
      <p className="m-0 text-sm text-suave">{t('O espaço do app neste aparelho acabou. Nada do que já estava salvo foi perdido.')}</p>
      <p className="m-0 text-sm text-suave">{t('As fotos são o que mais ocupa. Faça um backup e depois apague fotos antigas, ou libere espaço no aparelho.')}</p>
      <button type="button" className="btn-primario" onClick={() => { setAberto(false); nav('/ajustes/backup') }}>{t('Fazer backup')}</button>
      <button type="button" className="btn-secundario" onClick={() => { setAberto(false); nav('/peso/fotos') }}>{t('Ver fotos')}</button>
    </Dialogo>
  )
}

/** Aviso dentro do app quando chega a hora de uma dose (canal "dentro do app"). */
function AvisoNoApp() {
  const toast = useToast()
  const base = useBase()
  useEffect(() => {
    const f = (e: Event) => {
      const s = (e as CustomEvent<Slot>).detail
      if (document.visibilityState === 'visible' && base) toast({ tipo: 'info', titulo: t('Hora do seu registro'), texto: `${nomeSubstancia(s.substanciaId, base.subs)} · ${s.horario}` })
    }
    window.addEventListener(EVENTO_HORA_DOSE, f)
    return () => window.removeEventListener(EVENTO_HORA_DOSE, f)
  }, [toast, base])
  return null
}

function Abas() {
  const itens = [
    { to: '/hoje', nome: t('Hoje'), I: IcoHoje },
    { to: '/protocolos', nome: t('Protocolos'), I: IcoProtocolos },
    { to: '/peso', nome: t('Peso'), I: IcoPeso },
    { to: '/estoque', nome: t('Estoque'), I: IcoEstoque },
  ]
  const { pathname } = useLocation()
  const ativa = Math.max(0, itens.findIndex((x) => x.to === pathname))
  return (
    <nav aria-label={t('Navegação principal')} className="vt-abas fixed inset-x-0 bottom-0 z-20 border-t border-linha bg-sup">
      <div className="relative mx-auto grid max-w-[480px] grid-cols-4 gap-1 px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
        {/* fundo da aba escolhida: um só, desliza de uma aba para a outra (só transform) */}
        <span
          aria-hidden="true"
          className="aba-indicador absolute top-2 left-3 h-[56px] rounded-xl bg-selecionado"
          style={{ width: 'calc((100% - 1.5rem - 0.75rem) / 4)', transform: `translateX(calc(${ativa} * (100% + 0.25rem)))` }}
        />
        {itens.map(({ to, nome, I }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl ${isActive ? 'text-acento' : 'text-fraco'}`}>
            {({ isActive }) => (
              <>
                <I tam={20} />
                <span className={`text-mini ${isActive ? 'font-medium' : 'font-medium'}`}>{nome}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Marca fixa no topo das telas com abas: frasco do logo (escuro, não no acento) + nome. Decorativa; ganha uma linha fina ao rolar. */
function Marca() {
  const [rolou, setRolou] = useState(false)
  useEffect(() => {
    const f = () => setRolou(window.scrollY > 0)
    f()
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return (
    <header data-marca className={`sticky top-0 z-10 border-b bg-fundo pt-[env(safe-area-inset-top)] ${rolou ? 'border-linha' : 'border-transparent'}`}>
      <div className="mx-auto flex h-[52px] w-full max-w-[480px] items-center px-5">
        <Lockup />
      </div>
    </header>
  )
}

export function Raiz() {
  const aceite = useConfig('aceite')
  const escolhido = useConfig('idioma')
  const ok = aceiteValido(aceite.valor)
  const loc = useLocation()
  useEffect(() => {
    if (ok) {
      void repo.normalizarPausas()
      iniciarAgendador()
      void iniciarLoja()
    }
  }, [ok])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])
  if (!aceite.carregado || !escolhido.carregado) return <Carregando />
  // antes de desenhar: as telas leem o idioma na hora de montar o texto
  definirIdioma(escolhido.valor ?? IDIOMA_DO_APARELHO)
  const publica = PUBLICAS.some((p) => loc.pathname.startsWith(p))
  if (!ok && !publica) return <Navigate to="/boas-vindas" replace />
  const comAbas = ABAS.includes(loc.pathname)
  return (
    // key: trocar o idioma remonta as telas (os elementos das rotas não mudam e não redesenhariam sozinhos)
    <ToastProvider key={idioma()} alto={comAbas}>
      <DoseUIProvider>
        <Faixas />
        {comAbas && <Marca />}
        <main className={comAbas ? 'pb-[96px]' : ''}>
          <Outlet />
        </main>
        {comAbas && <Abas />}
        <EspacoCheio />
        <AvisoNoApp />
        {ok && <PedidoAvisos />}
        <FalhaSilenciosa />
      </DoseUIProvider>
    </ToastProvider>
  )
}

/** '/' decide para onde ir: sem o aceite da versão atual dos termos, boas-vindas; com ele, Hoje. */
export function Inicio() {
  const aceite = useConfig('aceite')
  if (!aceite.carregado) return <Carregando />
  return <Navigate to={aceiteValido(aceite.valor) ? '/hoje' : '/boas-vindas'} replace />
}

/** Tela de erro (no lugar de uma tela branca) quando algo quebra, ex.: armazenamento do navegador bloqueado. */
export function ErroGeral(): ReactNode {
  const erro = useRouteError()
  const banco = erro instanceof Error && /IndexedDB|Database|Dexie|MissingAPI|InvalidState|Open/i.test(`${erro.name} ${erro.message}`)
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-4 px-5 text-center">
      <h1 className="text-2xl font-semibold">{t('Algo deu errado')}</h1>
      <p className="m-0 text-sm leading-relaxed text-suave">
        {banco
          ? t('O navegador não deixou o app abrir o armazenamento deste aparelho. Isso acontece em janela anônima ou com dados do site bloqueados. Abra numa janela normal.')
          : t('Seus dados continuam salvos neste aparelho. Recarregue o app para continuar.')}
      </p>
      <button type="button" className="btn-primario" onClick={() => window.location.reload()}>{t('Recarregar')}</button>
      <a href="#/hoje" className="btn-texto" onClick={() => setTimeout(() => window.location.reload(), 0)}>{t('Ir para Hoje')}</a>
    </div>
  )
}

/** Falha inesperada fora da tela (ex.: ao salvar): avisa em vez de falhar calado. */
function FalhaSilenciosa() {
  const toast = useToast()
  useEffect(() => {
    const f = (e: PromiseRejectionEvent) => {
      if (ehCotaCheia(e.reason)) return // já tratado por EspacoCheio
      toast({ tipo: 'info', titulo: t('Algo não deu certo'), texto: mensagemDeErro(e.reason) })
    }
    window.addEventListener('unhandledrejection', f)
    return () => window.removeEventListener('unhandledrejection', f)
  }, [toast])
  return null
}

export function NaoEncontrada(): ReactNode {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-2xl font-semibold">{t('Página não encontrada')}</h1>
      <Link to="/hoje" className="btn-primario">{t('Ir para Hoje')}</Link>
    </div>
  )
}
