export type Regime = 'CLT' | 'PJ'

/** Como as horas além da jornada são tratadas no contrato CLT. */
export type TratamentoHorasExtras = 'banco' | 'pago'

/**
 * Reflexo do DSR nas médias de variáveis do 13º e das férias:
 * nenhum; só nas horas extras/banco pago (Súmula 172 do TST); ou também no sobreaviso.
 */
export type DsrSobreVariaveis = 'nenhum' | 'horas_extras' | 'todas'

/** integral: tudo no 5º dia útil. adiantamento: parte no dia 20 + saldo no 5º dia útil. */
export type FormaPagamento = 'integral' | 'adiantamento'

export interface Colaborador {
  id: string
  nome: string
  email: string
  cargo: string
  regime: Regime
  /** CLT: salário bruto mensal. PJ: valor mensal da nota. */
  salario: number
  horasSemanaisContrato: number
  dependentes: number
  dataAdmissao: string // ISO yyyy-mm-dd
  /** Média de horas semanais realmente trabalhadas em cada mês do ano (jan..dez). */
  horasMediasSemanaisPorMes: number[]
  /** Mesmo dado do ano anterior, quando registrado: alimenta ciclos do banco que começam no ano anterior. */
  horasMediasSemanaisAnoAnterior?: number[]
  /** Dias de sobreaviso (escala) em cada mês do ano (jan..dez). */
  diasSobreavisoPorMes: number[]
  /**
   * Salário de cada mês do ano (jan..dez), para reajustes no meio do ano.
   * null (ou ausente) = salário atual (`salario`).
   */
  salarioPorMes?: (number | null)[]
  /**
   * Abono indenizatório (ex.: diferenças da convenção coletiva pagas depois) em cada mês de
   * referência (jan..dez), em R$. Sem INSS e sem FGTS; entra na base do IR do mês.
   */
  abonoPorMes?: number[]
  /** PLR/PPR pago em cada mês de referência (jan..dez), em R$ brutos. 0 = sem PPR no mês. */
  pprPorMes?: number[]
  /** O que veio no holerite de cada mês (jan..dez): substitui a estimativa daquele mês. */
  lancamentosPorMes?: LancamentoHolerite[]
  /** Quanto o holerite pagou em cada linha (R$), por mês: base da conferência do holerite. */
  valoresPagosPorMes?: ValoresPagosHolerite[]
  /**
   * Férias programadas no ano (até 3 períodos, CLT art. 134 §1º). Cada período: data de início,
   * dias de descanso e dias vendidos (abono pecuniário, art. 143).
   */
  feriasProgramadas?: PeriodoFerias[]
  clt?: {
    tratamentoHorasExtras: TratamentoHorasExtras
    adicionalHoraExtra: number // 0.5 = 50%
    horasCompensadas: number // folgas já tiradas do banco no ciclo atual
    periodoFechamentoBanco: 3 | 6 // meses entre fechamentos do banco
    diaFechamentoBanco: number // dia do mês em que o banco fecha (ex.: 20)
    mesReferenciaFechamentoBanco: number // 1..12: um dos meses em que o banco fecha
    formaPagamento: FormaPagamento
    horasPorDiaSobreaviso: number // horas de sobreaviso em cada dia de escala (ex.: 24)
    valeAlimentacao: number // crédito mensal no cartão (R$)
    descontoValeAlimentacao: number // desconto mensal em folha (R$)
    descontoConvenioMedico: number // coparticipação/mensalidade descontada em folha (R$)
    descontoConvenioOdontologico: number // (R$)
    contribuicaoSindical: number // valor mensal descontado em folha (R$)
    /** Ausente = 'horas_extras' (o devido por lei para HE habituais). */
    dsrSobreVariaveis?: DsrSobreVariaveis
  }
  pj?: {
    aliquotaImpostos: number // ex.: 0.06 (Simples Nacional, anexo III)
    diasRecessoRemunerado: number
    pagaHoraExcedente: boolean
  }
}

/** Um período de férias: início (ISO yyyy-mm-dd), dias de descanso e dias vendidos. */
export interface PeriodoFerias {
  inicio: string
  dias: number
  diasVendidos: number
}

/**
 * Valores lançados do holerite de um mês (em horas decimais: 90:20 = 90,333...).
 * null = não lançado: vale a estimativa.
 */
export interface LancamentoHolerite {
  /** Substitui dias de sobreaviso × horas por dia. */
  horasSobreaviso: number | null
  /** Banco de horas pago com o adicional do contrato (ex.: "BANCO DE HORAS 50%"). */
  horasBancoNormal: number | null
  /** Banco de horas pago a 100% (domingos e feriados). */
  horasBanco100: number | null
}

/** Valor (R$) que o holerite pagou em cada linha de variável. null = não informado. */
export interface ValoresPagosHolerite {
  sobreaviso: number | null
  bancoNormal: number | null
  banco100: number | null
  dsr: number | null
}

export const PAGO_VAZIO: ValoresPagosHolerite = { sobreaviso: null, bancoNormal: null, banco100: null, dsr: null }

export const LANCAMENTO_VAZIO: LancamentoHolerite = { horasSobreaviso: null, horasBancoNormal: null, horasBanco100: null }

/** Parâmetros que o colaborador ajusta na tela de simulação. */
export interface ParametrosSimulacao {
  ano: number
  horasMediasSemanaisPorMes: number[]
  // CLT
  tratamentoHorasExtras: TratamentoHorasExtras
  adicionalHoraExtra: number
  horasCompensadas: number
  periodoFechamentoBanco: 3 | 6
  diaFechamentoBanco: number
  mesReferenciaFechamentoBanco: number
  diasFeriasDireito: number
  diasVendidos: number
  /** Reflexo do DSR nas médias de variáveis do 13º e das férias. */
  dsrSobreVariaveis: DsrSobreVariaveis
  // Salário mensal (CLT)
  mesReferencia: number // 1..12: mês de competência simulado
  formaPagamento: FormaPagamento
  diasSobreavisoPorMes: number[]
  horasPorDiaSobreaviso: number
  horasAcionamentoMes: number // horas efetivamente trabalhadas durante o sobreaviso
  valeAlimentacao: number
  descontoValeAlimentacao: number
  descontoConvenioMedico: number
  descontoConvenioOdontologico: number
  contribuicaoSindical: number
  /** Projeção de aumento salarial (atual × projetado). Valor 0 = sem projeção. */
  aumentoSalarial: { tipo: 'valor' | 'percentual'; valor: number }
  // PJ
  aliquotaImpostos: number
  diasRecessoRemunerado: number
  pagaHoraExcedente: boolean
}
