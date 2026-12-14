import type { SimulacaoCLT } from '../api'
import { ddmm, moeda } from '../formato'
import { Holerite, type LinhaHolerite } from './Holerite'

type Recibo = SimulacaoCLT['feriasProgramadas'][number]

/** Recibo de férias no mesmo formato do holerite: pago antes, separado da folha do mês. */
export function ReciboFerias({ r }: { r: Recibo }) {
  const proventos: LinhaHolerite[] = [
    { descricao: 'Férias', detalhe: `${r.diasGozados} dias × ${moeda(r.remuneracaoBase / 30)}`, valor: r.valorFerias },
    { descricao: '1/3 constitucional', valor: r.tercoFerias },
  ]
  if (r.diasVendidos > 0)
    proventos.push(
      { descricao: 'Abono pecuniário', detalhe: `${r.diasVendidos} dias vendidos · sem INSS e IR`, valor: r.abono },
      { descricao: '1/3 sobre o abono', valor: r.tercoAbono },
    )
  const descontos: LinhaHolerite[] = [
    { descricao: 'INSS', detalhe: `sobre ${moeda(r.valorFerias + r.tercoFerias)}`, valor: r.inss },
    { descricao: 'IRRF', detalhe: 'calculado à parte do salário', valor: r.irrf.imposto },
  ]
  const totalDescontos = r.inss + r.irrf.imposto
  return (
    <section className="recibo-ferias" aria-label={`Recibo de férias de ${ddmm(r.inicio)} a ${ddmm(r.fim)}`}>
      <header className="recibo-ferias-topo">
        <div>
          <h3>Recibo de férias</h3>
          <p className="secundario">
            {ddmm(r.inicio)} a {ddmm(r.fim)} · pago em <strong>{ddmm(r.dataPagamento)}</strong>, até 2 dias antes do início
          </p>
        </div>
        <span className="etiqueta origem-ferias">férias</span>
      </header>
      <p className="nota-base">
        Base: salário de {moeda(r.salario)}
        {r.media.valor > 0 ? ` + média de variáveis de ${moeda(r.media.valor)} (${r.media.meses} meses)` : ''} ={' '}
        <strong>{moeda(r.remuneracaoBase)}</strong>
      </p>
      <Holerite
        proventos={proventos}
        descontos={descontos}
        bruto={r.bruto}
        totalDescontos={totalDescontos}
        liquido={r.liquido}
        rotuloLiquido="Líquido das férias"
      />
    </section>
  )
}
