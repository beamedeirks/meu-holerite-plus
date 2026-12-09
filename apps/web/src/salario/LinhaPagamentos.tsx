import type { SimulacaoCLT } from '../api'
import { moeda } from '../formato'

type Mensal = SimulacaoCLT['mensal']

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Linha do tempo do mês: quando cada parte cai na conta (e o vale no cartão). */
export function LinhaPagamentos({ m }: { m: Mensal }) {
  return (
    <ol className="linha-pagamentos">
      {m.pagamentos.map((pg) => (
        <li key={pg.descricao}>
          <span className="lp-data">{dataCurta(pg.data)}</span>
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
