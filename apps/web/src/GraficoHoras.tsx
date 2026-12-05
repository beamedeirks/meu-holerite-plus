import { useState } from 'react'
import { horas, MESES } from './formato'

interface Props {
  valores: number[] // média de horas semanais por mês
  contrato: number
  aoMudar: (mes: number, valor: number) => void
}

const ALTURA = 200
const MARGEM = { topo: 30, base: 24, esq: 32, dir: 8 }

/** Barras de horas semanais médias por mês, com a jornada contratada como linha de referência. */
export function GraficoHoras({ valores, contrato, aoMudar }: Props) {
  const [foco, setFoco] = useState<number | null>(null)
  const largura = 720
  const max = Math.max(contrato + 10, ...valores) * 1.05
  const areaH = ALTURA - MARGEM.topo - MARGEM.base
  const areaW = largura - MARGEM.esq - MARGEM.dir
  const passo = areaW / valores.length
  const barraW = Math.min(28, passo * 0.5)
  const y = (v: number) => MARGEM.topo + areaH - (v / max) * areaH
  const ticks = [0, 20, 40, 60].filter((t) => t <= max)

  return (
    <div className="grafico">
      <svg viewBox={`0 0 ${largura} ${ALTURA}`} role="img" aria-label="Horas semanais médias por mês comparadas à jornada contratada">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={MARGEM.esq} x2={largura - MARGEM.dir} y1={y(t)} y2={y(t)} className="grade" />
            <text x={MARGEM.esq - 6} y={y(t) + 4} className="eixo" textAnchor="end">{t}</text>
          </g>
        ))}
        {valores.map((v, i) => {
          const cx = MARGEM.esq + passo * i + passo / 2
          const topo = y(v)
          const h = Math.max(0, y(0) - topo)
          const r = Math.min(4, h)
          return (
            <g key={i} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
              {/* alvo de hover maior que a barra */}
              <rect x={cx - passo / 2} y={MARGEM.topo} width={passo} height={areaH} fill="transparent" />
              <path
                className={`barra ${foco === i ? 'barra-foco' : ''}`}
                d={`M${cx - barraW / 2},${y(0)} V${topo + r} q0,-${r} ${r},-${r} H${cx + barraW / 2 - r} q${r},0 ${r},${r} V${y(0)} Z`}
              />
              <text x={cx} y={ALTURA - 6} className="eixo" textAnchor="middle">{MESES[i]}</text>
            </g>
          )
        })}
        <line x1={MARGEM.esq} x2={largura - MARGEM.dir} y1={y(contrato)} y2={y(contrato)} className="referencia" />
        <g aria-hidden="true">
          <line x1={largura - MARGEM.dir - 190} x2={largura - MARGEM.dir - 166} y1={10} y2={10} className="referencia" />
          <text x={largura - MARGEM.dir} y={14} className="eixo" textAnchor="end">jornada contratada: {contrato} h/sem</text>
        </g>
        {foco !== null && (
          <g className="dica" transform={`translate(${Math.min(MARGEM.esq + passo * foco + passo / 2, largura - 90)}, ${Math.max(y(valores[foco]) - 40, 4)})`}>
            <rect x={-70} width={140} height={32} rx={6} />
            <text y={14} textAnchor="middle">{MESES[foco]}: {horas(valores[foco])}/sem</text>
            <text y={27} textAnchor="middle" className="dica-sec">
              {valores[foco] - contrato >= 0 ? '+' : ''}{horas(valores[foco] - contrato)} vs contrato
            </text>
          </g>
        )}
      </svg>

      {/* Também serve como visão em tabela dos dados do gráfico */}
      <div className="meses" role="group" aria-label="Editar horas semanais médias por mês">
        {valores.map((v, i) => (
          <label key={i} aria-label={`Horas semanais em ${MESES[i]}`}>
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={v}
              onFocus={() => setFoco(i)}
              onBlur={() => setFoco(null)}
              onChange={(e) => aoMudar(i, Number(e.target.value))}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
