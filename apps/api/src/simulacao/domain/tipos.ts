export type Regime = 'CLT' | 'PJ'

/** Como as horas além da jornada são tratadas no contrato CLT. */
export type TratamentoHorasExtras = 'banco' | 'pago'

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
  /** O que veio no holerite de cada mês (jan..dez): substitui a estimativa daquele mês. */
  lancamentosPorMes?: LancamentoHolerite[]
  clt?: {
    tratamentoHorasExtras: TratamentoHorasExtras
    adicionalHoraExtra: number // 0.5 = 50%
    horasCompensadas: number // folgas já tiradas do banco no ciclo atual
    periodoFechamentoBanco: 3 | 6 // meses entre fechamentos do banco
    diaFechamentoBanco: number // dia do mês em que o banco fecha (ex.: 20)
    mesReferenciaFechamentoBanco: number // 1..12: um dos meses em que o banco fecha
    formaPagamento: FormaPagamento
    percentualAdiantamento: number // ex.: 0.4 = 40% do salário no dia 20
    horasPorDiaSobreaviso: number // horas de sobreaviso em cada dia de escala (ex.: 24)
    valeAlimentacao: number // crédito mensal no cartão (R$)
    descontoValeAlimentacao: number // desconto mensal em folha (R$)
    descontoConvenioMedico: number // coparticipação/mensalidade descontada em folha (R$)
    descontoConvenioOdontologico: number // (R$)
    contribuicaoSindical: number // valor mensal descontado em folha (R$)
  }
  pj?: {
    aliquotaImpostos: number // ex.: 0.06 (Simples Nacional, anexo III)
    diasRecessoRemunerado: number
    pagaHoraExcedente: boolean
  }
}

/**
 * Valores lançados do holerite de um mês (em horas decimais: 95:38 = 95,633...).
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
  // Salário mensal (CLT)
  mesReferencia: number // 1..12: mês de competência simulado
  formaPagamento: FormaPagamento
  percentualAdiantamento: number
  diasSobreavisoPorMes: number[]
  horasPorDiaSobreaviso: number
  horasAcionamentoMes: number // horas efetivamente trabalhadas durante o sobreaviso
  valeAlimentacao: number
  descontoValeAlimentacao: number
  descontoConvenioMedico: number
  descontoConvenioOdontologico: number
  contribuicaoSindical: number
  /** Projeção de aumento salarial (como a planilha "Resultado projetado"). Valor 0 = sem projeção. */
  aumentoSalarial: { tipo: 'valor' | 'percentual'; valor: number }
  // PJ
  aliquotaImpostos: number
  diasRecessoRemunerado: number
  pagaHoraExcedente: boolean
}
