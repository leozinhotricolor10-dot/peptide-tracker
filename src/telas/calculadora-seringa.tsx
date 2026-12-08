// Calculadora da seringa no passo da dose: mg no frasco + mL de diluente + a dose digitada acima
// -> concentração, unidades na seringa e quantas doses o frasco rende. Mesmas contas da tela
// Reconstituição (dominio/calculos.ts). Não sugere dose: só converte o que a pessoa digitou.
import { useEffect } from 'react'
import { calcularSeringa, fmtDose, fmtNum, lerNumero, UNIDADES_POR_ML } from '../dominio/calculos.ts'
import type { Frasco } from '../dominio/tipos.ts'
import { hojeStr } from '../dominio/datas.ts'
import { IcoEstoque } from '../ui/icones.tsx'
import { SeringaDesenho } from '../ui/desenhos.tsx'
import { frascoDoCalculo, rascunho, type ItemRascunho } from './rascunho.ts'
import { equivale, SO_CONVERTE } from '../dominio/unidades.ts'
import { locale, t } from '../i18n.ts'

/** Número para um campo editável (sem separador de milhar, que o app recusa por ser ambíguo). */
const paraCampo = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 4, useGrouping: false })

function Linha({ titulo, valor, detalhe, destaque }: { titulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-medium text-fraco">{titulo}</span>
      <b className={destaque ? 'text-figura leading-tight font-medium' : 'text-lg'}>{valor}</b>
      {detalhe && <span className="text-sm leading-snug text-suave">{detalhe}</span>}
    </div>
  )
}

export function CalculadoraSeringa({ it, blend, frascoLigado, ligadoUsavel, somaBlendMg }: { it: ItemRascunho; blend: boolean; frascoLigado?: Frasco; ligadoUsavel: boolean; somaBlendMg: number | null }) {
  // Editando um protocolo com frasco reconstituído ligado: já vem preenchida com os números dele.
  const ligadoMg = frascoLigado?.status === 'reconstituido' && frascoLigado.diluenteMl ? frascoLigado.mgTotal : undefined
  const ligadoMl = ligadoMg !== undefined ? frascoLigado!.diluenteMl : undefined
  useEffect(() => {
    if (ligadoMg !== undefined && ligadoMl !== undefined && it.calcMgTxt === undefined && it.calcMlTxt === undefined) {
      rascunho.mudarItem(() => ({ calcMgTxt: paraCampo(ligadoMg), calcMlTxt: paraCampo(ligadoMl) }))
    }
  }, [ligadoMg, ligadoMl, it.calcMgTxt, it.calcMlTxt])

  const mgTxt = it.calcMgTxt ?? ''
  const mlTxt = it.calcMlTxt ?? ''
  const c = calcularSeringa({ mgFrasco: mgTxt, diluenteMl: mlTxt, dose: it.doseTxt, unidade: it.doseUnidade, blend })
  const dose = lerNumero(it.doseTxt)
  const doseTxt = dose !== null && it.doseUnidade ? fmtDose(dose, it.doseUnidade) : ''
  const frascoOk = c.mgFrasco !== null && c.diluenteMl !== null
  const mesmoDoLigado = frascoOk && c.mgFrasco === ligadoMg && c.diluenteMl === ligadoMl
  const algumCampo = !!(mgTxt.trim() || mlTxt.trim())
  const novo = frascoDoCalculo(it, hojeStr(), ligadoUsavel)

  let falta: string | null = null
  if (c.falta === 'ui') falta = t('Dose em UI não é convertida: o app não sabe quantas UI há em cada mg. A calculadora converte mg, mcg, mL ou unidades.')
  else if (c.falta === 'blend-mg') falta = t('Em blend, informe a dose em mL ou unidades para ver a conta. O app não converte mg de blend.')
  else if (c.falta === 'dose') falta = algumCampo ? t('Digite a dose e escolha a unidade acima para ver a conta.') : null
  else if (c.falta === 'frasco') falta = t('Preencha quanto tem no frasco (mg) e quanto de água você colocou (mL) para ver a conta.')

  const mudar = (campo: 'calcMgTxt' | 'calcMlTxt', v: string) => rascunho.mudarItem(() => ({ [campo]: v }))

  return (
    <section aria-labelledby="calc-titulo" className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <h2 id="calc-titulo" className="text-xl font-semibold">{t('Calculadora da seringa')}</h2>
        <span className="text-sm leading-snug text-fraco">{t('Opcional. Com os números do seu frasco, o app mostra a quantas unidades da seringa a dose digitada equivale e guarda o frasco no Estoque.')}</span>
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <label className="rotulo text-sm">
          {t('No frasco (mg)')}
          <input
            className="campo"
            inputMode="decimal"
            placeholder={somaBlendMg !== null ? fmtNum(somaBlendMg) : t('Ex.: 5')}
            value={mgTxt}
            aria-invalid={!!c.erros.mgFrasco}
            aria-describedby={c.erros.mgFrasco ? 'calc-erro-mg' : undefined}
            onChange={(e) => mudar('calcMgTxt', e.target.value)}
          />
        </label>
        <label className="rotulo text-sm">
          {t('Água que você pôs (mL)')}
          <input
            className="campo"
            inputMode="decimal"
            placeholder={t('Ex.: 2')}
            value={mlTxt}
            aria-invalid={!!c.erros.diluenteMl}
            aria-describedby={c.erros.diluenteMl ? 'calc-erro-ml' : undefined}
            onChange={(e) => mudar('calcMlTxt', e.target.value)}
          />
        </label>
      </div>
      {c.erros.mgFrasco && <p id="calc-erro-mg" role="alert" className="m-0 text-sm font-medium text-erro">{t('Frasco (mg):')} {c.erros.mgFrasco}</p>}
      {c.erros.diluenteMl && <p id="calc-erro-ml" role="alert" className="m-0 text-sm font-medium text-erro">{t('Água (mL):')} {c.erros.diluenteMl}</p>}
      {blend && <span className="text-sm leading-snug text-fraco">{t('Em blend, a conta é só de volume (mL e unidades). O app não calcula quanto de cada componente vai em cada dose.')}</span>}

      <div aria-live="polite" className="flex flex-col gap-3">
        {c.concMgMl !== null && c.mgFrasco !== null && c.diluenteMl !== null && (
          <Linha titulo={t('Concentração')} valor={`${fmtNum(c.concMgMl)} mg/mL`} detalhe={`${fmtNum(c.mgFrasco)} mg ÷ ${fmtNum(c.diluenteMl)} mL`} />
        )}
        {c.unidadesExatas !== null && c.volumeMl !== null && (
          <>
            <div className="h-px bg-sup2" />
            <Linha
              titulo={it.doseUnidade === 'unidades' ? t('Na seringa, essa dose ocupa') : `${doseTxt} ${equivale(dose ?? 0)}`}
              valor={c.unidadesExatas === 1 ? t('1 unidade') : t('{n} unidades', { n: fmtNum(c.unidadesExatas) })}
              detalhe={t('na seringa ({ml} mL) · seringa de insulina de {n} unidades por mL (as marcas que muita gente chama de “UI”)', { ml: fmtNum(c.volumeMl), n: UNIDADES_POR_ML })}
              destaque
            />
            <SeringaDesenho unidades={c.unidadesExatas} />
            {c.mgDaDoseEmVolume !== null && <span className="text-sm text-suave">{t('Essa dose tem {mg} mg ({mcg} mcg).', { mg: fmtNum(c.mgDaDoseEmVolume), mcg: fmtNum(c.mgDaDoseEmVolume * 1000) })}</span>}
            {c.marca !== null && (
              <p className="m-0 rounded-xl bg-sup2 px-3 py-3 text-sm leading-relaxed text-suave">
                {t('O número exato fica entre duas marcas. Na marca mais próxima, de')} <b className="text-texto">{t('{n} unidades', { n: c.marca })}</b>
                {c.doseDaMarca !== null && it.doseUnidade ? <>{t(', ficam')} <b className="text-texto">{fmtDose(c.doseDaMarca, it.doseUnidade)}</b> {t('(e não {dose})', { dose: doseTxt })}</> : ''}.
              </p>
            )}
            {c.abaixoDaMenorMarca && (
              <p className="caixa-aviso m-0 px-3 py-3 text-sm font-medium">{t('Menos de meia unidade: a seringa de insulina não tem marca para isso. Confira os números.')}</p>
            )}
          </>
        )}
        {c.rende !== null && (
          <>
            <div className="h-px bg-sup2" />
            {c.rende > 0 ? (
              <div className="flex items-baseline justify-between gap-2 text-sm"><span className="text-suave">{t('Rende, com essa dose')}</span><b>{c.rende === 1 ? t('1 dose') : t('{n} doses', { n: c.rende })}</b></div>
            ) : (
              <span className="text-sm font-medium text-aviso">{t('A dose é maior que o frasco todo. Confira os números.')}</span>
            )}
          </>
        )}
        {falta && <span className="text-sm leading-snug text-fraco">{falta}</span>}
      </div>
      <p data-so-converte="" className="m-0 text-sm leading-snug font-medium text-fraco">{SO_CONVERTE()}</p>

      {/* Regra do dono: todo frasco informado vai para o Estoque (sem interruptor). */}
      <div className="flex items-start gap-2 border-t border-sup2 pt-3">
        <IcoEstoque tam={20} className="mt-0.5 shrink-0 text-fraco" />
        <span className="flex flex-col gap-0.5">
          {ligadoUsavel ? (
            <>
              <b className="text-sm">{t('Frasco já no Estoque')}</b>
              <span className="text-sm text-fraco">{mesmoDoLigado ? t('São os números do frasco já ligado a este protocolo.') : t('Este protocolo já tem um frasco ligado. Um frasco novo entra por Estoque > Frasco.')}</span>
            </>
          ) : novo ? (
            <>
              <b className="text-sm">{t('O frasco entra no Estoque para você acompanhar o saldo')}</b>
              <span className="text-sm text-fraco">
                {novo.status === 'reconstituido' ? t('{mg} mg + {ml} mL, reconstituído hoje.', { mg: fmtNum(novo.mgTotal), ml: fmtNum(novo.diluenteMl!) }) : t('{mg} mg, lacrado (sem água ainda).', { mg: fmtNum(novo.mgTotal) })} {t('Salva junto com o protocolo.')}
              </span>
            </>
          ) : (
            <>
              <b className="text-sm">{t('Informe os mg do frasco')}</b>
              <span className="text-sm text-fraco">{t('Ele entra no Estoque para você acompanhar o saldo e as doses que restam. Sem isso, dá para adicionar o frasco depois.')}</span>
            </>
          )}
        </span>
      </div>
    </section>
  )
}
