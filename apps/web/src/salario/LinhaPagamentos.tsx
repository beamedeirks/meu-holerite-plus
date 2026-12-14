import type { SimulacaoCLT } from '../api'
import { ddmm, moeda } from '../formato'

type Mensal = SimulacaoCLT['mensal']

/** Pagamento à parte da folha (ex.: recibo de férias), na mesma linha do tempo. */
export interface PagamentoExtra {
  data: string
  descricao: string
  valor: number
  classe: string
}

/** Linha do tempo do mês: quando cada parte cai na conta, em ordem de data (e o vale no cartão). */
export function LinhaPagamentos({ m, extras = [] }: { m: Mensal; extras?: PagamentoExtra[] }) {
  const itens = [
    ...m.pagamentos.map((pg) => ({ ...pg, classe: '' })),
    ...extras,
  ].sort((a, b) => a.data.localeCompare(b.data))
  return (
    <ol className="linha-pagamentos">
      {itens.map((pg) => (
        <li key={pg.descricao + pg.data} className={pg.classe || undefined}>
          <span className="lp-data">{ddmm(pg.data)}</span>
          <span className="lp-ponto" aria-hidden="true" />
          <span className="lp-texto">{pg.descricao}</span>
          <strong>{moeda(pg.valor)}</strong>
        </li>
      ))}
      {m.valeAlimentacao > 0 && (
        <li className="lp-cartao">
          <span className="lp-data">cartão</span>
          <span className="lp-ponto" aria-hidden="true" />
          <span className="lp-texto">Vale-alimentação</span>
          <strong>{moeda(m.valeAlimentacao)}</strong>
        </li>
      )}
    </ol>
  )
}
