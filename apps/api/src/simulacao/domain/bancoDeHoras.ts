import { quintoDiaUtilAposCompetencia } from './calendario.js'
import { arredondar as r } from './impostos.js'

/**
 * Banco de horas por ciclos de fechamento (acordo de compensação, CLT art. 59 §§2º e 5º:
 * até 6 meses por acordo individual).
 *
 * - O banco fecha no `dia` dos meses de fechamento: o mês de referência e os que distam
 *   múltiplos de `periodoMeses` dele (ex.: período 3, dia 20, referência dez → 20/mar,
 *   20/jun, 20/set e 20/dez).
 * - O ciclo vai do dia seguinte ao fechamento anterior até o dia do fechamento.
 * - As horas são médias semanais por mês: um mês cortado pelo ciclo entra proporcional
 *   aos dias que caem dentro dele.
 * - Saldo positivo no fechamento é pago como hora extra na folha do mês do fechamento
 *   (5º dia útil do mês seguinte), com o valor-hora desse mês (vale o salário da época).
 *   Saldo negativo não gera pagamento nem desconto aqui (depende da política da empresa).
 * - Se o holerite do mês do fechamento foi lançado (horas a 50% e a 100%), o valor pago
 *   passa a ser o lançado; o saldo estimado continua visível para comparação.
 */

export interface ConfigFechamento {
  periodoMeses: 3 | 6
  dia: number // 1..31 (limitado ao último dia do mês)
  mesReferencia: number // 1..12: um dos meses em que o banco fecha
}

export interface CicloBanco {
  /** Mês do fechamento (1..12) no ano simulado: é a competência em que o saldo é pago. */
  mesFechamento: number
  inicio: string // ISO, inclusive
  fim: string // ISO, inclusive (dia do fechamento)
  saldoHoras: number // horas acumuladas no ciclo (pode ser negativo)
  horasCompensadas: number
  saldoFinal: number
  valor: number // pago se saldoFinal > 0 (ou o lançado do holerite)
  dataPagamento: string
  /** Horas que vieram no holerite do fechamento (substituem a estimativa). */
  lancado: BancoLancado | null
  /** Parte do ciclo cai no ano anterior e não havia horas registradas: considerada a jornada. */
  semDadosAnoAnterior: boolean
}

export interface ResumoBanco {
  fechamentos: string[] // ISO dos fechamentos do ano
  ciclos: CicloBanco[]
  horasPagasNoAno: number
  totalPagoNoAno: number
  /** Horas depois do último fechamento do ano: vão para o próximo fechamento. */
  emAberto: { inicio: string; fim: string; horas: number; proximoFechamento: string }
}

export interface BancoLancado {
  horasNormal: number
  horas100: number
  valorNormal: number
  valor100: number
}

/** Valor das horas de banco lançadas do holerite: adicional do contrato e 100%. */
export function valorBancoLancado(
  horasNormal: number | null,
  horas100: number | null,
  valorHora: number,
  adicional: number,
): BancoLancado | null {
  if (horasNormal === null && horas100 === null) return null
  const hn = horasNormal ?? 0
  const h100 = horas100 ?? 0
  return {
    horasNormal: hn,
    horas100: h100,
    valorNormal: r(hn * valorHora * (1 + adicional)),
    valor100: r(h100 * valorHora * 2),
  }
}

const DIA_MS = 86_400_000
const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
/** Índice do dia (dias desde a época, em UTC: sem horário de verão). */
const idx = (ano: number, mes: number, dia: number) => Date.UTC(ano, mes - 1, dia) / DIA_MS
const iso = (i: number) => new Date(i * DIA_MS).toISOString().slice(0, 10)
const dataFechamento = (ano: number, mes: number, dia: number) => idx(ano, mes, Math.min(dia, ultimoDia(ano, mes)))

/** Meses (1..12) em que o banco fecha. */
export function mesesDeFechamento(cfg: ConfigFechamento): number[] {
  return Array.from({ length: 12 }, (_, i) => i + 1).filter(
    (m) => (((m - cfg.mesReferencia) % cfg.periodoMeses) + cfg.periodoMeses) % cfg.periodoMeses === 0,
  )
}

/** Mês anterior/posterior com virada de ano. */
function somarMeses(ano: number, mes: number, n: number): [number, number] {
  const t = ano * 12 + (mes - 1) + n
  return [Math.floor(t / 12), (t % 12) + 1]
}

interface Fonte {
  ano: number
  saldoPorMes: number[] // horas a mais/menos em cada mês do ano simulado
  saldoPorMesAnoAnterior?: number[]
}

/** Horas acumuladas no intervalo de dias [inicio, fim], proporcional aos dias de cada mês. */
function horasNoIntervalo(f: Fonte, inicio: number, fim: number): { horas: number; semDadosAnoAnterior: boolean } {
  let horas = 0
  let semDadosAnoAnterior = false
  const d0 = new Date(inicio * DIA_MS)
  let [ano, mes] = [d0.getUTCFullYear(), d0.getUTCMonth() + 1]
  for (;;) {
    const ini = idx(ano, mes, 1)
    if (ini > fim) break
    const ult = idx(ano, mes, ultimoDia(ano, mes))
    const dias = Math.min(fim, ult) - Math.max(inicio, ini) + 1
    if (dias > 0) {
      let saldo = 0
      if (ano === f.ano) saldo = f.saldoPorMes[mes - 1] ?? 0
      else if (ano === f.ano - 1) {
        if (f.saldoPorMesAnoAnterior) saldo = f.saldoPorMesAnoAnterior[mes - 1] ?? 0
        else semDadosAnoAnterior = true
      }
      horas += (saldo * dias) / ultimoDia(ano, mes)
    }
    ;[ano, mes] = somarMeses(ano, mes, 1)
  }
  return { horas, semDadosAnoAnterior }
}

export function calcularBancoDeHoras(
  f: Fonte,
  cfg: ConfigFechamento,
  opcoes: {
    /** Valor-hora normal de cada mês (jan..dez): muda com reajustes. */
    valorHoraPorMes: number[]
    adicional: number // 0.5 = 50%
    horasCompensadas: number
    mesCompensacao: number
    /** Horas de banco lançadas do holerite de cada mês (jan..dez). */
    lancamentos?: ({ horasNormal: number | null; horas100: number | null } | undefined)[]
  },
): ResumoBanco {
  const meses = mesesDeFechamento(cfg)
  // Compensações (folgas) entram no ciclo "atual": o primeiro que fecha a partir do mês informado.
  const mesDoCicloAtual = meses.find((m) => m >= opcoes.mesCompensacao)

  const ciclos: CicloBanco[] = meses.map((m) => {
    const [aa, ma] = somarMeses(f.ano, m, -cfg.periodoMeses)
    const inicio = dataFechamento(aa, ma, cfg.dia) + 1
    const fim = dataFechamento(f.ano, m, cfg.dia)
    const { horas, semDadosAnoAnterior } = horasNoIntervalo(f, inicio, fim)
    const horasCompensadas = m === mesDoCicloAtual ? opcoes.horasCompensadas : 0
    const saldoFinal = r(horas - horasCompensadas)
    const valorHora = opcoes.valorHoraPorMes[m - 1]
    const l = opcoes.lancamentos?.[m - 1]
    const lancado = l ? valorBancoLancado(l.horasNormal, l.horas100, valorHora, opcoes.adicional) : null
    return {
      mesFechamento: m,
      inicio: iso(inicio),
      fim: iso(fim),
      saldoHoras: r(horas),
      horasCompensadas,
      saldoFinal,
      valor: lancado
        ? r(lancado.valorNormal + lancado.valor100)
        : r(Math.max(0, saldoFinal) * valorHora * (1 + opcoes.adicional)),
      dataPagamento: quintoDiaUtilAposCompetencia(f.ano, m),
      semDadosAnoAnterior,
      lancado,
    }
  })

  const ultimo = meses[meses.length - 1]
  const inicioAberto = dataFechamento(f.ano, ultimo, cfg.dia) + 1
  const fimAno = idx(f.ano, 12, 31)
  const [ap, mp] = somarMeses(f.ano, ultimo, cfg.periodoMeses)
  const aberto = horasNoIntervalo(f, inicioAberto, fimAno)
  const compensadoNoAberto = mesDoCicloAtual === undefined ? opcoes.horasCompensadas : 0

  return {
    fechamentos: ciclos.map((c) => c.fim),
    ciclos,
    horasPagasNoAno: r(
      ciclos.reduce((s, c) => s + (c.lancado ? c.lancado.horasNormal + c.lancado.horas100 : Math.max(0, c.saldoFinal)), 0),
    ),
    totalPagoNoAno: r(ciclos.reduce((s, c) => s + c.valor, 0)),
    emAberto: {
      inicio: iso(inicioAberto),
      fim: iso(fimAno),
      horas: r(aberto.horas - compensadoNoAberto),
      proximoFechamento: iso(dataFechamento(ap, mp, cfg.dia)),
    },
  }
}
