import type { SimulacaoCLT } from '../api'
import { ddmm, moeda } from '../formato'

type Mensal = SimulacaoCLT['mensal']

/** Explica por que o salário de um mês com férias vem menor e onde está o resto do dinheiro. */
export function AvisoFerias({ m, mes }: { m: Mensal; mes: string }) {
  const f = m.ferias!
  const diferenca = f.liquidoSemFerias - m.liquido
  const saldo = m.pagamentos[m.pagamentos.length - 1]
  const recibos = [...new Map(f.periodos.map((p) => [p.dataPagamento, p])).values()]
  return (
    <div className="aviso-ferias" role="note">
      <div className="aviso-ferias-dias" aria-label={`${f.diasTrabalhados} dias trabalhados e ${f.diasNoMes} de férias`}>
        <span className="dias-trabalhados" style={{ flexGrow: f.diasTrabalhados }}>
          {f.diasTrabalhados > 0 && `${f.diasTrabalhados} trabalhados`}
        </span>
        <span className="dias-ferias" style={{ flexGrow: f.diasNoMes }}>{f.diasNoMes} de férias</span>
      </div>
      <p>
        <strong>Mês com férias.</strong> O salário de {mes}
        {saldo && <> (cai em {ddmm(saldo.data)})</>} paga só os {f.diasTrabalhados} dias trabalhados
        {diferenca > 0 && (
          <>
            : <strong>{moeda(diferenca)} a menos</strong> que num mês sem férias ({moeda(f.liquidoSemFerias)})
          </>
        )}
        . Os dias de descanso já foram pagos no recibo de férias, em{' '}
        {recibos.map((p, i) => (
          <span key={p.dataPagamento}>
            {i > 0 && ' e '}
            <strong>{ddmm(p.dataPagamento)}</strong>
          </span>
        ))}
        .
      </p>
    </div>
  )
}
