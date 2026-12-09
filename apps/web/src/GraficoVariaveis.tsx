import { useState } from 'react'
import type { SimulacaoCLT } from './api'
import { hhmm, MESES, moeda } from './formato'

type Variaveis = SimulacaoCLT['variaveisPorMes']
type Filtro = 'ambos' | 'sobreaviso' | 'extras'

interface Props {
  dados: Variaveis
  /** Mês selecionado no "Salário do mês" (1..12). */
  mesSelecionado: number
  aoSelecionarMes: (mes: number) => void
}

const ALTURA = 220
const MARGEM = { topo: 16, base: 26, esq: 40, dir: 8 }
const LARGURA = 720

/** Escala "redonda" para o eixo: 0, 50, 100... conforme o maior valor. */
function passoEixo(max: number) {
  if (max <= 20) return 5
  if (max <= 60) return 10
  if (max <= 120) return 20
  if (max <= 250) return 50
  return 100
}

/**
 * Sobreaviso e horas extras pagas em cada mês: barras agrupadas por mês, com filtro,
 * dica ao passar o mouse (ou focar) e visão em tabela. Clicar num mês seleciona esse mês
 * no "Salário do mês".
 */
export function GraficoVariaveis({ dados, mesSelecionado, aoSelecionarMes }: Props) {
  const [filtro, setFiltro] = useState<Filtro>('ambos')
  const [foco, setFoco] = useState<number | null>(null)
  const [tabela, setTabela] = useState(false)

  const series = [
    { chave: 'sobreaviso' as const, nome: 'Sobreaviso', classe: 'serie-sobreaviso', valor: (d: Variaveis[number]) => d.horasSobreaviso },
    { chave: 'extras' as const, nome: 'Horas extras pagas', classe: 'serie-extras', valor: (d: Variaveis[number]) => d.horasExtras + d.horasExtras100 },
  ].filter((s) => filtro === 'ambos' || filtro === s.chave)

  const maxDado = Math.max(0, ...dados.flatMap((d) => series.map((s) => s.valor(d))))
  const passo = passoEixo(maxDado)
  const max = Math.max(passo, Math.ceil((maxDado * 1.08) / passo) * passo)
  const areaH = ALTURA - MARGEM.topo - MARGEM.base
  const areaW = LARGURA - MARGEM.esq - MARGEM.dir
  const banda = areaW / 12
  const barraW = Math.min(series.length === 1 ? 24 : 20, (banda - 12) / series.length - 2)
  const y = (v: number) => MARGEM.topo + areaH - (v / max) * areaH
  const ticks = Array.from({ length: Math.floor(max / passo) + 1 }, (_, i) => i * passo)
  const vazio = maxDado === 0

  /** Barra com topo arredondado (4px) e base reta. */
  const barra = (x: number, v: number) => {
    const topo = y(v)
    const h = Math.max(0, y(0) - topo)
    const r = Math.min(4, h, barraW / 2)
    return `M${x},${y(0)} V${topo + r} q0,-${r} ${r},-${r} H${x + barraW - r} q${r},0 ${r},${r} V${y(0)} Z`
  }

  const dica = foco !== null ? dados[foco] : null

  return (
    <div className="grafico grafico-variaveis">
      <div className="grafico-topo">
        <div className="filtros" role="radiogroup" aria-label="Mostrar no gráfico">
          {([['ambos', 'Sobreaviso e extras'], ['sobreaviso', 'Só sobreaviso'], ['extras', 'Só horas extras']] as [Filtro, string][]).map(([f, rotulo]) => (
            <button key={f} type="button" role="radio" aria-checked={filtro === f} className={filtro === f ? 'filtro ativo' : 'filtro'} onClick={() => setFiltro(f)}>
              {rotulo}
            </button>
          ))}
        </div>
        <div className="legenda" aria-hidden={tabela}>
          {series.map((s) => (
            <span key={s.chave}><i className={`marca ${s.classe}`} />{s.nome}</span>
          ))}
          <button type="button" className="link" onClick={() => setTabela((t) => !t)}>
            {tabela ? 'Ver gráfico' : 'Ver como tabela'}
          </button>
        </div>
      </div>

      {tabela ? (
        <div className="tabela-rolagem">
          <table className="comparacao tabela-variaveis">
            <thead>
              <tr>
                <th scope="col">Mês</th>
                <th scope="col">Sobreaviso</th>
                <th scope="col">Valor</th>
                <th scope="col">HE pagas</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              {dados.map((d) => (
                <tr key={d.mes} className={d.mes === mesSelecionado ? 'total' : undefined}>
                  <th scope="row">{MESES[d.mes - 1]}</th>
                  <td>{d.horasSobreaviso ? hhmm(d.horasSobreaviso) : '—'}</td>
                  <td>{d.valorSobreaviso ? moeda(d.valorSobreaviso) : '—'}</td>
                  <td>
                    {d.horasExtras + d.horasExtras100
                      ? `${hhmm(d.horasExtras)}${d.horasExtras100 ? ` + ${hhmm(d.horasExtras100)} a 100%` : ''}`
                      : '—'}
                  </td>
                  <td>{d.valorExtras ? moeda(d.valorExtras) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grafico-area">
          <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Horas de sobreaviso e horas extras pagas em cada mês do ano">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={MARGEM.esq} x2={LARGURA - MARGEM.dir} y1={y(t)} y2={y(t)} className="grade" />
                <text x={MARGEM.esq - 6} y={y(t) + 4} className="eixo" textAnchor="end">{t} h</text>
              </g>
            ))}
            {dados.map((d, i) => {
              const x0 = MARGEM.esq + banda * i
              const larguraGrupo = series.length * barraW + (series.length - 1) * 2
              const inicio = x0 + (banda - larguraGrupo) / 2
              const selecionado = d.mes === mesSelecionado
              return (
                <g
                  key={d.mes}
                  role="button"
                  tabIndex={0}
                  aria-label={`${MESES[i]}: sobreaviso ${hhmm(d.horasSobreaviso)}, horas extras ${hhmm(d.horasExtras + d.horasExtras100)}. Ver o salário deste mês`}
                  className={`grupo-mes${selecionado ? ' selecionado' : ''}${foco === i ? ' foco' : ''}`}
                  onMouseEnter={() => setFoco(i)}
                  onMouseLeave={() => setFoco(null)}
                  onFocus={() => setFoco(i)}
                  onBlur={() => setFoco(null)}
                  onClick={() => aoSelecionarMes(d.mes)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      aoSelecionarMes(d.mes)
                    }
                  }}
                >
                  {/* alvo de hover/clique: a faixa inteira do mês */}
                  <rect x={x0} y={MARGEM.topo} width={banda} height={areaH + MARGEM.base} className="alvo" />
                  {series.map((s, k) => {
                    const v = s.valor(d)
                    return v > 0 ? <path key={s.chave} className={`barra ${s.classe}`} d={barra(inicio + k * (barraW + 2), v)} /> : null
                  })}
                  <text x={x0 + banda / 2} y={ALTURA - 8} className={`eixo${selecionado ? ' eixo-selecionado' : ''}`} textAnchor="middle">
                    {MESES[i]}
                  </text>
                </g>
              )
            })}
          </svg>
          {vazio && <p className="grafico-vazio">Nenhum sobreaviso ou hora extra paga no ano. Lance em Mês a mês.</p>}
          {dica && (
            <div
              className="dica-html"
              // ao lado do mês (direita na 1ª metade do ano, esquerda na 2ª), sem cobrir as barras dele
              style={
                foco! < 6
                  ? { left: `${((MARGEM.esq + banda * (foco! + 1)) / LARGURA) * 100}%` }
                  : { right: `${(1 - (MARGEM.esq + banda * foco!) / LARGURA) * 100}%` }
              }
              role="status"
            >
              <strong>{MESES[dica.mes - 1]}</strong>
              {filtro !== 'extras' && (
                <span>
                  <i className="marca serie-sobreaviso" />Sobreaviso {hhmm(dica.horasSobreaviso)} · {moeda(dica.valorSobreaviso)}
                  <small>{dica.sobreavisoDoHolerite ? 'holerite' : 'estimado'}</small>
                </span>
              )}
              {filtro !== 'sobreaviso' && (
                <span>
                  <i className="marca serie-extras" />
                  HE {hhmm(dica.horasExtras)}{dica.horasExtras100 ? ` + ${hhmm(dica.horasExtras100)} a 100%` : ''} · {moeda(dica.valorExtras)}
                  {dica.horasExtras + dica.horasExtras100 > 0 && <small>{dica.extrasDoHolerite ? 'holerite' : 'estimado'}</small>}
                </span>
              )}
              <em>clique para ver o salário do mês</em>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
