import { useState } from 'react'
import { horas, MESES } from './formato'
import { CampoNumero } from './CampoNumero'

interface Props {
  valores: number[] // média de horas semanais por mês
  contrato: number
  aoMudar: (mes: number, valor: number) => void
}

const ALTURA = 230
const MARGEM = { topo: 36, base: 28, esq: 36, dir: 10 }

/** Barras de horas semanais médias por mês, com a jornada contratada como linha de referência. */
export function GraficoHoras({ valores, contrato, aoMudar }: Props) {
  const [foco, setFoco] = useState<number | null>(null)
  const largura = 760
  const max = Math.max(contrato + 10, ...valores) * 1.05
  const areaH = ALTURA - MARGEM.topo - MARGEM.base
  const areaW = largura - MARGEM.esq - MARGEM.dir
  const passo = areaW / valores.length
  const barraW = Math.min(32, passo * 0.52)
  const y = (v: number) => MARGEM.topo + areaH - (v / max) * areaH
  const ticks = [0, 20, 40, 60].filter((t) => t <= max)

  return (
    <div className="grafico">
      <div className="grafico-area">
        <svg viewBox={`0 0 ${largura} ${ALTURA}`} role="img" aria-label="Horas semanais médias por mês comparadas à jornada contratada">
          <defs>
            <linearGradient id="grad-horas" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b8eed" />
              <stop offset="100%" stopColor="#1d68c7" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={MARGEM.esq} x2={largura - MARGEM.dir} y1={y(t)} y2={y(t)} className={t === 0 ? 'linha-base' : 'grade'} />
              <text x={MARGEM.esq - 8} y={y(t) + 4} className="eixo" textAnchor="end">{t}</text>
            </g>
          ))}
          {valores.map((v, i) => {
            const cx = MARGEM.esq + passo * i + passo / 2
            const topo = y(v)
            const h = Math.max(0, y(0) - topo)
            const r = Math.min(6, h, barraW / 2)
            return (
              <g key={i} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
                {/* alvo de hover maior que a barra */}
                <rect x={cx - passo / 2} y={MARGEM.topo} width={passo} height={areaH} fill="transparent" />
                <path
                  className={`barra ${foco === i ? 'barra-foco' : ''}`}
                  d={`M${cx - barraW / 2},${y(0)} V${topo + r} q0,-${r} ${r},-${r} H${cx + barraW / 2 - r} q${r},0 ${r},${r} V${y(0)} Z`}
                />
                <text x={cx} y={ALTURA - 8} className="eixo" textAnchor="middle">{MESES[i]}</text>
              </g>
            )
          })}
          <line x1={MARGEM.esq} x2={largura - MARGEM.dir} y1={y(contrato)} y2={y(contrato)} className="referencia" />
          <g aria-hidden="true">
            <rect x={largura - MARGEM.dir - 210} y={2} width={210} height={22} rx={11} className="legenda-ref-pill" />
            <line x1={largura - MARGEM.dir - 198} x2={largura - MARGEM.dir - 178} y1={13} y2={13} className="referencia" />
            <text x={largura - MARGEM.dir - 10} y={17} className="legenda-ref-texto" textAnchor="end">jornada contratada: {contrato} h/sem</text>
          </g>
          {foco !== null && (
            <g className="dica" transform={`translate(${Math.min(Math.max(MARGEM.esq + passo * foco + passo / 2, 80), largura - 85)}, ${Math.max(y(valores[foco]) - 44, 4)})`}>
              <rect x={-76} width={152} height={36} rx={8} />
              <text y={15} textAnchor="middle">{MESES[foco]}: {horas(valores[foco])}/sem</text>
              <text y={29} textAnchor="middle" className="dica-sec">
                {valores[foco] - contrato >= 0 ? '+' : ''}{horas(valores[foco] - contrato)} vs contrato
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Também serve como visão em tabela dos dados do gráfico */}
      <div className="meses" role="group" aria-label="Editar horas semanais médias por mês">
        {valores.map((v, i) => (
          <label key={i} aria-label={`Horas semanais em ${MESES[i]}`}>
            <CampoNumero min={0}
              max={100}
              step={0.5}
              value={v}
              onFocus={() => setFoco(i)}
              onBlur={() => setFoco(null)}
              onChange={(v) => aoMudar(i, v)}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
