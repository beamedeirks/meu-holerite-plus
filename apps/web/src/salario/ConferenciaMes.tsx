import type { SimulacaoCLT } from '../api'
import { hhmm, moeda } from '../formato'

type Mes = SimulacaoCLT['conferenciaHolerite']['meses'][number]

/** O que o holerite do mês pagou × o devido pela lei, linha a linha. */
export function ConferenciaMes({ c, nomeMes, aoAbrirMeses }: { c: Mes; nomeMes: string; aoAbrirMeses: () => void }) {
  const tom = c.diferenca > 0 ? 'falta' : c.diferenca < 0 ? 'a-mais' : 'ok'
  return (
    <section className={`conferencia-mes ${tom}`} aria-label={`Conferência do holerite de ${nomeMes}`}>
      <header>
        <h3>Conferência com o holerite</h3>
        <strong className={`conf-diferenca ${tom}`}>
          {c.diferenca === 0
            ? 'confere'
            : `${c.diferenca > 0 ? 'faltou' : 'pagaram a mais'} ${moeda(Math.abs(c.diferenca))}`}
        </strong>
      </header>
      <table>
        <thead>
          <tr><th scope="col">Linha</th><th scope="col">Devido</th><th scope="col">Pago</th><th scope="col">Diferença</th></tr>
        </thead>
        <tbody>
          {c.linhas.map((l) => (
            <tr key={l.linha}>
              <th scope="row">
                {l.descricao}
                {l.horas !== null && <span className="secundario"> · {hhmm(l.horas)} = {l.horas.toFixed(2).replace('.', ',')} h</span>}
              </th>
              <td>{moeda(l.devido)}</td>
              <td>{moeda(l.pago)}</td>
              <td className={l.diferenca > 0 ? 'falta' : l.diferenca < 0 ? 'a-mais' : undefined}>
                {l.diferenca === 0 ? '—' : `${l.diferenca > 0 ? '−' : '+'} ${moeda(Math.abs(l.diferenca))}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {c.diferenca > 0 && (
        <p className="nota">Mais {moeda(c.fgts)} de FGTS que não foi depositado sobre a diferença.</p>
      )}
      <button type="button" className="link" onClick={aoAbrirMeses}>Editar valores pagos no Mês a mês →</button>
    </section>
  )
}
