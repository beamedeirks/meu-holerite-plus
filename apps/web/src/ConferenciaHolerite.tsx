import type { LancamentoHolerite, SimulacaoCLT, ValoresPagosHolerite } from './api'
import { CampoMoeda } from './CampoMoeda'
import { hhmm, MESES, moeda } from './formato'

type Conferencia = SimulacaoCLT['conferenciaHolerite']
type Campo = keyof ValoresPagosHolerite

interface Props {
  lancamentos: LancamentoHolerite[]
  pagos: ValoresPagosHolerite[]
  aoMudar: (mes: number, campo: Campo, valor: number | null) => void
  /** Resultado da API para o que já está salvo. */
  conferencia: Conferencia | null
  banco: boolean
  adicional: number
}

const sinal = (v: number) => (v > 0 ? 'falta' : v < 0 ? 'a-mais' : 'ok')

/**
 * Quanto o holerite pagou × quanto a lei manda pagar, linha a linha, nos meses com horas
 * lançadas. O devido usa as horas reais (hh:mm → minutos ÷ 60) e o valor-hora do mês.
 */
export function ConferenciaHolerite({ lancamentos, pagos, aoMudar, conferencia, banco, adicional }: Props) {
  const meses = MESES.map((nome, i) => ({ nome, i })).filter(({ i }) => {
    const l = lancamentos[i]
    const p = pagos[i]
    return l.horasSobreaviso !== null || l.horasBancoNormal !== null || l.horasBanco100 !== null ||
      Object.values(p).some((v) => v !== null)
  })
  const doMes = (mes: number) => conferencia?.meses.find((m) => m.mes === mes)
  const colunas: { campo: Campo; titulo: string; horas: (l: LancamentoHolerite) => number | null }[] = [
    { campo: 'sobreaviso', titulo: 'Sobreaviso', horas: (l) => l.horasSobreaviso },
    ...(banco
      ? [
          { campo: 'bancoNormal' as const, titulo: `Banco ${adicional}%`, horas: (l: LancamentoHolerite) => l.horasBancoNormal },
          { campo: 'banco100' as const, titulo: 'Banco 100%', horas: (l: LancamentoHolerite) => l.horasBanco100 },
        ]
      : []),
    { campo: 'dsr', titulo: 'DSR', horas: () => null },
  ]
  const total = conferencia?.total ?? 0

  return (
    <section className="cartao largo conferencia-holerite">
      <div className="cartao-titulo">
        <h2>Conferência do holerite</h2>
        <p className="secundario">
          Copie quanto o holerite pagou em cada linha. O app recalcula o que a lei manda pagar pelas horas reais e mostra a
          diferença.
        </p>
      </div>

      {conferencia && conferencia.meses.length > 0 && (
        <div className={`conferencia-resumo ${sinal(total)}`} role="status">
          <span className="conferencia-rotulo">
            {total > 0 ? 'Deixaram de pagar no ano' : total < 0 ? 'Pagaram a mais no ano' : 'Holerite confere'}
          </span>
          <strong>{moeda(Math.abs(total))}</strong>
          <span className="secundario">
            em {conferencia.meses.length} {conferencia.meses.length === 1 ? 'mês conferido' : 'meses conferidos'}
            {total > 0 && ` · mais ${moeda(conferencia.fgts)} de FGTS não depositado`}
          </span>
        </div>
      )}

      {meses.length === 0 ? (
        <p className="nota">Lance as horas de um mês na tabela acima (colunas "Lançado do holerite") para conferi-lo aqui.</p>
      ) : (
        <div className="tabela-rolagem">
          <table className="tabela-conferencia">
            <thead>
              <tr>
                <th scope="col">Referência</th>
                {colunas.map((c) => <th key={c.campo} scope="col">{c.titulo} pago</th>)}
                <th scope="col">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {meses.map(({ nome, i }) => {
                const r = doMes(i + 1)
                return (
                  <tr key={nome}>
                    <th scope="row">{nome}</th>
                    {colunas.map((c) => {
                      const h = c.horas(lancamentos[i])
                      const linha = r?.linhas.find((l) => l.linha === c.campo)
                      return (
                        <td key={c.campo}>
                          <CampoMoeda
                            aria-label={`${c.titulo} pago no holerite de ${nome}`}
                            min={0}
                            value={pagos[i][c.campo] ?? 0}
                            onChange={(v) => aoMudar(i, c.campo, v > 0 ? v : null)}
                          />
                          <span className="conf-detalhe">
                            {linha ? (
                              <>
                                devido {moeda(linha.devido)}
                                {linha.diferenca !== 0 && (
                                  <b className={sinal(linha.diferenca)}>
                                    {' '}{linha.diferenca > 0 ? '−' : '+'}{moeda(Math.abs(linha.diferenca))}
                                  </b>
                                )}
                              </>
                            ) : h !== null ? (
                              `${hhmm(h)} lançadas`
                            ) : null}
                          </span>
                        </td>
                      )
                    })}
                    <td className={`conf-diferenca ${r ? sinal(r.diferenca) : ''}`}>
                      {r ? (r.diferenca === 0 ? 'confere' : `${r.diferenca > 0 ? 'faltou' : 'a mais'} ${moeda(Math.abs(r.diferenca))}`) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="nota">
        Pela lei, os minutos contam inteiros: 08:39 são 8,65 h (39 ÷ 60), não 8,39 h (Súmula 366 do TST). O devido usa as
        horas lançadas acima e o valor-hora do mês; o DSR devido é sobre as horas devidas, então também mostra o reflexo do
        que faltou. Salve para atualizar a diferença. Diferenças em centavos podem ser arredondamento.
      </p>
    </section>
  )
}
