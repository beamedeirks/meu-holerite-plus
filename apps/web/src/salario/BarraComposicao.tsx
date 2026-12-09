import { moeda, percentual } from '../formato'

const pctCurto = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
/** 75%, 24,8% ou 0,2%: uma casa decimal só abaixo de 10%. */
const rotulo = (fatia: number) => (fatia >= 0.1 ? `${Math.round(fatia * 100)}%` : pctCurto.format(fatia))

export interface Parte {
  nome: string
  valor: number
  classe: string // cor da série (CSS)
}

/**
 * Barra segmentada (um todo dividido em partes): para onde vai o bruto do mês.
 * Cada bloco mostra a própria fatia por dentro; um bloco pequeno ganha a largura mínima do
 * rótulo (o restante encolhe). A legenda traz nome e valor.
 */
export function BarraComposicao({ partes, total }: { partes: Parte[]; total: number }) {
  const visiveis = partes.filter((p) => p.valor > 0)
  const descricao = visiveis.map((p) => `${p.nome} ${moeda(p.valor)} (${percentual(p.valor / total)})`).join(', ')
  return (
    <div className="composicao">
      <div className="composicao-barra" role="img" aria-label={`Bruto de ${moeda(total)}: ${descricao}`}>
        {visiveis.map((p) => {
          const fatia = p.valor / total
          return (
            <div key={p.nome} className={`composicao-bloco ${p.classe}`} style={{ flexGrow: p.valor }} title={`${p.nome}: ${moeda(p.valor)} (${percentual(fatia)})`}>
              <span>{rotulo(fatia)}</span>
            </div>
          )
        })}
      </div>
      <ul className="composicao-legenda">
        {visiveis.map((p) => (
          <li key={p.nome}>
            <i className={`marca ${p.classe}`} />
            <span>{p.nome}</span>
            <strong>{moeda(p.valor)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}
