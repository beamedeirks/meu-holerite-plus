import type { PeriodoFerias, SimulacaoCLT } from './api'
import { CampoNumero } from './CampoNumero'
import { ddmm, MESES, moeda } from './formato'

type Recibo = SimulacaoCLT['feriasProgramadas'][number]

const deIso = (s: string) => {
  const [a, m, d] = s.split('-').map(Number)
  return new Date(a, m - 1, d)
}
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Último dia de descanso (dias corridos). */
export const fimDasFerias = (inicio: string, dias: number) => {
  const d = deIso(inicio)
  d.setDate(d.getDate() + dias - 1)
  return iso(d)
}

/** Dias de férias em cada mês do ano (jan..dez), só para sinalizar na tela (quem calcula é a API). */
export function diasDeFeriasPorMes(periodos: PeriodoFerias[], ano: number): number[] {
  const porMes = Array<number>(12).fill(0)
  for (const p of periodos) {
    if (!p.inicio) continue
    const d = deIso(p.inicio)
    for (let i = 0; i < p.dias; i++) {
      if (d.getFullYear() === ano) porMes[d.getMonth()]++
      d.setDate(d.getDate() + 1)
    }
  }
  return porMes
}

/** As mesmas regras da API (CLT arts. 134 e 143), para avisar antes de salvar. */
export function errosFerias(periodos: PeriodoFerias[], ano: number): string[] {
  const erros: string[] = []
  if (periodos.some((p) => !p.inicio)) erros.push('Informe a data de início de todos os períodos.')
  if (periodos.some((p) => p.inicio && !p.inicio.startsWith(`${ano}-`))) erros.push(`As férias precisam começar em ${ano}.`)
  if (periodos.some((p) => p.dias < 5 || p.dias > 30)) erros.push('Cada período tem de 5 a 30 dias de descanso.')
  if (periodos.some((p) => p.diasVendidos > 10)) erros.push('Dá para vender no máximo 10 dias.')
  if (periodos.some((p) => p.dias + p.diasVendidos > 30)) erros.push('Descanso + dias vendidos passam de 30 num período.')
  if (periodos.length > 1 && !periodos.some((p) => p.dias >= 14))
    erros.push('Ao dividir as férias, um dos períodos precisa ter pelo menos 14 dias.')
  const ordenados = periodos.filter((p) => p.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio))
  for (let i = 1; i < ordenados.length; i++)
    if (ordenados[i].inicio <= fimDasFerias(ordenados[i - 1].inicio, ordenados[i - 1].dias))
      erros.push('Os períodos de férias não podem se sobrepor.')
  return erros
}

interface Props {
  ano: number
  periodos: PeriodoFerias[]
  aoMudar: (periodos: PeriodoFerias[]) => void
  /** Recibos calculados pela API para o que já está salvo (por data de início). */
  recibos: Map<string, Recibo>
  aoVerSalario: (mes: number) => void
}

/** Cadastro dos períodos de férias do ano: até 3, com dias vendidos. */
export function FeriasDoAno({ ano, periodos, aoMudar, recibos, aoVerSalario }: Props) {
  const mudar = (i: number, campo: keyof PeriodoFerias, valor: string | number) =>
    aoMudar(periodos.map((p, k) => (k === i ? { ...p, [campo]: valor } : p)))
  const erros = errosFerias(periodos, ano)

  return (
    <section className="cartao largo ferias-do-ano">
      <div className="cartao-titulo">
        <h2>Férias do ano</h2>
        <p className="secundario">
          Cadastre quando vai tirar férias. O recibo cai até 2 dias antes do início e o salário do mês passa a pagar só os
          dias trabalhados.
        </p>
      </div>

      {periodos.length === 0 && <p className="nota">Nenhum período cadastrado em {ano}.</p>}

      <ul className="periodos-ferias">
        {periodos.map((p, i) => {
          const fim = p.inicio && p.dias > 0 ? fimDasFerias(p.inicio, p.dias) : null
          const rec = recibos.get(p.inicio)
          const salvo = rec && rec.diasGozados === p.dias && rec.diasVendidos === p.diasVendidos
          return (
            <li key={i} className="periodo-ferias">
              <label>
                Início
                <input type="date" value={p.inicio} min={`${ano}-01-01`} max={`${ano}-12-31`}
                  onChange={(e) => mudar(i, 'inicio', e.target.value)} />
              </label>
              <label>
                Dias de descanso
                <CampoNumero min={5} max={30} step={1} value={p.dias} onChange={(v) => mudar(i, 'dias', Math.round(v))} />
              </label>
              <label>
                Dias vendidos
                <CampoNumero min={0} max={10} step={1} value={p.diasVendidos} onChange={(v) => mudar(i, 'diasVendidos', Math.round(v))} />
              </label>
              <div className="periodo-resumo">
                {fim ? (
                  <>
                    <strong>{ddmm(p.inicio)} a {ddmm(fim)}</strong>
                    {salvo ? (
                      <span className="secundario">
                        recibo de {moeda(rec.liquido)} em {ddmm(rec.dataPagamento)} ·{' '}
                        <button type="button" className="link" onClick={() => aoVerSalario(rec.mes)}>
                          ver salário de {MESES[rec.mes - 1]}
                        </button>
                      </span>
                    ) : (
                      <span className="secundario">salve para ver o recibo e o salário do mês</span>
                    )}
                  </>
                ) : (
                  <span className="secundario">escolha a data de início</span>
                )}
              </div>
              <button type="button" className="remover" aria-label={`Remover o período ${i + 1}`}
                onClick={() => aoMudar(periodos.filter((_, k) => k !== i))}>×</button>
            </li>
          )
        })}
      </ul>

      {periodos.length < 3 && (
        <button type="button" className="secundario-btn adicionar-periodo"
          onClick={() => aoMudar([...periodos, { inicio: '', dias: periodos.length === 0 ? 30 : 10, diasVendidos: 0 }])}>
          + Adicionar período de férias
        </button>
      )}

      {erros.length > 0 && (
        <ul className="erros-ferias" role="alert">
          {erros.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <p className="nota">
        Regras da CLT: até 3 períodos, um deles com pelo menos 14 dias e os outros com pelo menos 5; até 10 dias vendidos
        (abono pecuniário, sem INSS e sem IR). O recibo usa o salário do mês de início + a média das variáveis dos meses
        anteriores.
      </p>
    </section>
  )
}
