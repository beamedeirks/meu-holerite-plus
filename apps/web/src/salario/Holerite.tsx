import { moeda } from '../formato'

export type Origem = 'holerite' | 'estimado' | 'reajuste' | 'mesames' | 'contrato'

export interface LinhaHolerite {
  descricao: string
  detalhe?: string // referência: horas, dias, base...
  valor: number
  origem?: Origem
  /** Texto quando o valor é zero (padrão nos descontos: "isento"). */
  seZero?: string
}

const ROTULO_ORIGEM: Record<Origem, string> = {
  holerite: 'holerite',
  estimado: 'estimado',
  reajuste: 'reajuste',
  mesames: 'mês a mês',
  contrato: 'Meus dados',
}

/** Proventos e descontos lado a lado, como num holerite, com a origem de cada linha. */
export function Holerite({ proventos, descontos, bruto, totalDescontos, liquido, rotuloLiquido = 'Líquido do mês' }: {
  proventos: LinhaHolerite[]
  descontos: LinhaHolerite[]
  bruto: number
  totalDescontos: number
  liquido: number
  rotuloLiquido?: string
}) {
  return (
    <div className="holerite">
      <Coluna titulo="Proventos" linhas={proventos} total={bruto} rotuloTotal="Total bruto" />
      <Coluna titulo="Descontos" linhas={descontos} total={totalDescontos} rotuloTotal="Total de descontos" negativo />
      <div className="holerite-liquido">
        <span>{rotuloLiquido}</span>
        <strong>{moeda(liquido)}</strong>
      </div>
    </div>
  )
}

function Coluna({ titulo, linhas, total, rotuloTotal, negativo }: {
  titulo: string; linhas: LinhaHolerite[]; total: number; rotuloTotal: string; negativo?: boolean
}) {
  return (
    <table className="holerite-coluna">
      <caption>{titulo}</caption>
      <thead className="sr-only">
        <tr><th scope="col">Descrição</th><th scope="col">Valor</th></tr>
      </thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.descricao}>
            <th scope="row">
              <span className="hl-desc">{l.descricao}</span>
              {(l.detalhe || l.origem) && (
                <span className="hl-sub">
                  {l.detalhe}
                  {l.origem && <span className={`etiqueta origem-${l.origem}`}>{ROTULO_ORIGEM[l.origem]}</span>}
                </span>
              )}
            </th>
            <td>{l.valor === 0 && negativo ? (l.seZero ?? 'isento') : `${negativo ? '− ' : ''}${moeda(l.valor)}`}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{rotuloTotal}</th>
          <td>{negativo ? '− ' : ''}{moeda(total)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
