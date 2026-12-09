import type { SimulacaoCLT } from '../api'
import { moeda } from '../formato'
import './salario.css'

type Decimo = SimulacaoCLT['decimoTerceiro']

interface Linha {
  descricao: string
  detalhe?: string
  valor: number
  desconto?: boolean
}

/** As duas parcelas do 13º em destaque, com as linhas como saem no holerite. */
export function Parcelas13({ d }: { d: Decimo }) {
  const c1 = d.composicaoPrimeiraParcela
  const c = d.composicao
  const dsr = d.media.dsr !== 'nenhum'
  const primeira: Linha[] = [
    { descricao: '13º salário', detalhe: 'metade do salário de outubro', valor: c1.salario },
    { descricao: 'Média de horas', detalhe: 'jan–out × valor-hora de out', valor: c1.mediaHoras },
    ...(dsr ? [{ descricao: 'Média de valor', detalhe: 'DSR das horas, em reais', valor: c1.mediaValor }] : []),
  ]
  const segunda: Linha[] = [
    { descricao: '13º salário', detalhe: d.avos < 12 ? `salário de dezembro × ${d.avos}/12` : 'salário de dezembro', valor: c.salario },
    { descricao: 'Média de horas', detalhe: `jan–nov × valor-hora de dez`, valor: c.mediaHoras },
    ...(dsr ? [{ descricao: 'Média de valor', detalhe: 'DSR das horas, em reais', valor: c.mediaValor }] : []),
    { descricao: 'Adiantamento (1ª parcela)', valor: d.primeiraParcela, desconto: true },
    { descricao: 'INSS', detalhe: `sobre ${moeda(d.bruto)}`, valor: d.inss, desconto: true },
    { descricao: 'IRRF', detalhe: 'tributação exclusiva', valor: d.irrf.imposto, desconto: true },
  ]
  return (
    <div className="parcelas13">
      <Parcela titulo="1ª parcela" prazo="até 30/nov · sem descontos" valor={d.primeiraParcela} linhas={primeira} />
      <Parcela titulo="2ª parcela" prazo="até 20/dez · com INSS e IR do 13º inteiro" valor={d.segundaParcela} linhas={segunda} />
    </div>
  )
}

function Parcela({ titulo, prazo, valor, linhas }: { titulo: string; prazo: string; valor: number; linhas: Linha[] }) {
  return (
    <section className="parcela13" aria-label={`${titulo}: ${moeda(valor)}`}>
      <header>
        <div>
          <h3>{titulo}</h3>
          <span className="secundario">{prazo}</span>
        </div>
        <strong className="parcela13-valor">{moeda(valor)}</strong>
      </header>
      <table>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.descricao} className={l.desconto ? 'desconto' : undefined}>
              <th scope="row">
                {l.descricao}
                {l.detalhe && <small>{l.detalhe}</small>}
              </th>
              <td>{l.desconto ? `− ${moeda(l.valor)}` : moeda(l.valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
