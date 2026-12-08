// "O que você quer acompanhar?" de um protocolo: liga/desliga peso e medidas e fotos, e as escalas
// pessoais de 0 a 10 (nome livre, a pessoa escolhe se 10 é melhor ou pior). O app não sugere nenhuma escala.
import { useState } from 'react'
import { useParams } from 'react-router'
import { repo, useBase } from '../dados/index.ts'
import { mensagemDeErro, novoId } from '../dados/repo.ts'
import { acompanharDe } from '../dominio/acompanhar.ts'
import { CORES_PROTOCOLO } from '../dominio/cores.ts'
import { hojeStr } from '../dominio/datas.ts'
import { nomeProtocolo } from '../dominio/nomes.ts'
import type { Acompanhar as TipoAcompanhar, Escala } from '../dominio/tipos.ts'
import { Cabecalho, Carregando, Chips, Dialogo, NaoAchou, Tela } from '../ui/base.tsx'
import { useToast } from '../ui/toast.tsx'
import { t } from '../i18n.ts'

/** Cor da escala (marcador e linha do gráfico): a paleta dos protocolos, pela ordem. */
export const corEscala = (k: number) => CORES_PROTOCOLO[k % CORES_PROTOCOLO.length].css

export function Acompanhar() {
  const { id } = useParams()
  const base = useBase()
  const toast = useToast()
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [dezMelhor, setDezMelhor] = useState<boolean | undefined>(undefined)
  const [erro, setErro] = useState('')
  if (!base) return <Tela><Carregando /></Tela>
  const p = base.protocolos.find((x) => x.id === id)
  if (!p) return <NaoAchou titulo={t('Protocolo não encontrado')} para="/protocolos" rotulo={t('Ver protocolos')} />
  const a = acompanharDe(p)
  const escalas = p.escalas ?? []
  const hoje = hojeStr()
  const falhou = (e: unknown) => toast({ tipo: 'info', titulo: t('Não deu para salvar'), texto: mensagemDeErro(e) })
  const mudar = (x: Partial<TipoAcompanhar>) => repo.atualizarProtocolo(p.id, { acompanhar: { ...a, ...x }, escalas: p.escalas }).catch(falhou)
  const criar = async () => {
    const n = nome.trim()
    if (!n) return setErro(t('Dê um nome para a escala.'))
    if (dezMelhor === undefined) return setErro(t('Escolha se 10 é o lado melhor ou o pior.'))
    if (escalas.some((e) => e.nome.toLowerCase() === n.toLowerCase())) return setErro(t('Já existe uma escala com esse nome.'))
    const nova: Escala = { id: novoId(), nome: n.slice(0, 60), dezMelhor }
    try {
      await repo.atualizarProtocolo(p.id, { acompanhar: p.acompanhar, escalas: [...escalas, nova] })
    } catch (e) {
      return setErro(mensagemDeErro(e))
    }
    setCriando(false)
    toast({ titulo: t('Escala criada'), texto: nova.nome })
  }
  const notaHoje = (e: Escala) => base.notas.find((x) => x.escalaId === e.id && x.data === hoje)?.valor

  return (
    <Tela className="min-h-dvh">
      <Cabecalho titulo={t('Acompanhar')} sub={nomeProtocolo(p, base.itens, base.subs)} voltar={`/protocolos/${p.id}`} />
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('O que você quer acompanhar?')}</h2>
        <div className="card flex flex-col px-4">
          <label className="flex min-h-[56px] items-center justify-between gap-3 border-b border-sup2 py-2">
            <span className="flex flex-col gap-0.5">
              <b className="text-base font-medium">{t('Peso e medidas')}</b>
              <span className="text-sm text-fraco">{t('No relatório, quando há peso registrado no período')}</span>
            </span>
            <input type="checkbox" role="switch" className="h-6 w-6 shrink-0" checked={a.peso} onChange={(e) => mudar({ peso: e.target.checked })} />
          </label>
          <label className="flex min-h-[56px] items-center justify-between gap-3 py-2">
            <span className="flex flex-col gap-0.5">
              <b className="text-base font-medium">{t('Fotos')}</b>
              <span className="text-sm text-fraco">{t('Permite gerar o antes e depois ao exportar')}</span>
            </span>
            <input type="checkbox" role="switch" className="h-6 w-6 shrink-0" checked={a.fotos} onChange={(e) => mudar({ fotos: e.target.checked })} />
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('Minhas escalas')}</h2>
        {escalas.length === 0 && <p className="m-0 text-sm text-fraco">{t('Nenhuma escala ainda. Crie as suas, de 0 a 10, com o nome que quiser.')}</p>}
        {escalas.length > 0 && (
          <ul className="card m-0 flex list-none flex-col p-0 px-4">
            {escalas.map((e, k) => (
              <li key={e.id} className="flex min-h-[52px] items-center gap-3 border-b border-sup2 py-2 last:border-b-0">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: corEscala(k) }} />
                <span className="flex flex-col">
                  <span className="text-base font-medium break-words">{e.nome}</span>
                  <span className="text-sm text-fraco">0 a 10 · 10 = {e.dezMelhor ? 'melhor' : 'pior'}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn-secundario" onClick={() => { setNome(''); setDezMelhor(undefined); setErro(''); setCriando(true) }}>{t('+ Criar escala')}</button>
      </section>

      {escalas.map((e) => {
        const v = notaHoje(e)
        return (
          <section key={e.id} className="card flex flex-col gap-3 p-4" aria-label={`${t('Como está hoje?')} · ${e.nome}`}>
            <h2 className="text-base font-semibold break-words">{t('Como está hoje?')} · {e.nome}</h2>
            <div role="group" aria-label={t('Nota de hoje para {nome}', { nome: e.nome })} className="grid grid-cols-6 gap-1.5">
              {Array.from({ length: 11 }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={v === n}
                  className={`h-11 rounded-lg text-base font-medium ${v === n ? 'bg-acento text-sobre-acento' : 'bg-sup2 text-texto'}`}
                  onClick={() => repo.salvarNota({ protocoloId: p.id, escalaId: e.id, data: hoje, valor: n }).catch(falhou)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-sm text-fraco">
              <span>0 = {e.dezMelhor ? t('pior') : t('melhor')}</span>
              <span>10 = {e.dezMelhor ? t('melhor') : t('pior')}</span>
            </div>
          </section>
        )
      })}

      <p className="m-0 text-sm text-fraco">{t('Você escolhe o que acompanhar e o nome de cada escala. O app não sugere.')}</p>

      {criando && (
        <Dialogo titulo={t('Criar escala')} aoFechar={() => setCriando(false)}>
          <label className="rotulo">{t('Nome da escala')}<input className="campo" autoFocus maxLength={60} value={nome} onChange={(e) => { setNome(e.target.value); setErro('') }} /></label>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-fraco">{t('De 0 a 10, o 10 é')}</span>
            <Chips rotulo={t('O 10 é')} opcoes={[{ v: 'melhor', t: t('O lado melhor') }, { v: 'pior', t: t('O lado pior') }]} valor={dezMelhor === undefined ? undefined : dezMelhor ? 'melhor' : 'pior'} aoMudar={(x) => { setDezMelhor(x === 'melhor'); setErro('') }} />
          </div>
          {erro && <p role="alert" className="m-0 text-sm font-medium text-erro">{erro}</p>}
          <button type="button" className="btn-primario" onClick={criar}>{t('Criar escala')}</button>
        </Dialogo>
      )}
    </Tela>
  )
}
