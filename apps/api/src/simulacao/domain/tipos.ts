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
  clt?: {
    tratamentoHorasExtras: TratamentoHorasExtras
    adicionalHoraExtra: number // 0.5 = 50%
    horasCompensadas: number // folgas já tiradas do banco no ano
    formaPagamento: FormaPagamento
    percentualAdiantamento: number // ex.: 0.4 = 40% do salário no dia 20
    horasSobreavisoMes: number
    valeAlimentacao: number // crédito mensal no cartão (R$)
    descontoValeAlimentacao: number // desconto mensal em folha (R$)
  }
  pj?: {
    aliquotaImpostos: number // ex.: 0.06 (Simples Nacional, anexo III)
    diasRecessoRemunerado: number
    pagaHoraExcedente: boolean
  }
}

/** Parâmetros que o colaborador ajusta na tela de simulação. */
export interface ParametrosSimulacao {
  ano: number
  horasMediasSemanaisPorMes: number[]
  // CLT
  tratamentoHorasExtras: TratamentoHorasExtras
  adicionalHoraExtra: number
  horasCompensadas: number
  diasFeriasDireito: number
  diasVendidos: number
  // Salário mensal (CLT)
  mesReferencia: number // 1..12: mês de competência simulado
  formaPagamento: FormaPagamento
  percentualAdiantamento: number
  horasSobreavisoMes: number
  horasAcionamentoMes: number // horas efetivamente trabalhadas durante o sobreaviso
  horasBancoReceberMes: number // horas do banco pagas neste mês
  valeAlimentacao: number
  descontoValeAlimentacao: number
  // PJ
  aliquotaImpostos: number
  diasRecessoRemunerado: number
  pagaHoraExcedente: boolean
}
