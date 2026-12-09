/**
 * Tabelas legais usadas nos cálculos.
 *
 * ATENÇÃO: valores de referência para 2026. Valide com o RH/contabilidade antes
 * de usar em produção e atualize a cada ano (portaria do INSS / tabela da Receita).
 */

export interface FaixaINSS {
  ate: number // limite superior da faixa (R$)
  aliquota: number
}

/** INSS 2026 — progressivo por faixa (salário mínimo R$ 1.621,00). */
export const INSS_2026: FaixaINSS[] = [
  { ate: 1621.0, aliquota: 0.075 },
  { ate: 2902.84, aliquota: 0.09 },
  { ate: 4354.27, aliquota: 0.12 },
  { ate: 8475.55, aliquota: 0.14 },
]

export interface FaixaIRRF {
  ate: number // Infinity na última faixa
  aliquota: number
  deducao: number
}

/** Tabela progressiva mensal do IRRF (vigente desde maio/2025). */
export const IRRF_2026: FaixaIRRF[] = [
  { ate: 2428.8, aliquota: 0, deducao: 0 },
  { ate: 2826.65, aliquota: 0.075, deducao: 182.16 },
  { ate: 3751.05, aliquota: 0.15, deducao: 394.16 },
  { ate: 4664.68, aliquota: 0.225, deducao: 675.49 },
  { ate: Infinity, aliquota: 0.275, deducao: 908.73 },
]

/**
 * Tabela exclusiva do IR sobre PLR/PPR (Lei 10.101/2000, art. 3º §5º), vigente desde
 * maio/2025 e mantida em 2026. Incide sobre o total de PLR pago no ano: cada pagamento
 * retém a diferença entre o IR do acumulado e o já retido. Sem INSS e sem FGTS.
 */
export const IR_PLR_2026: FaixaIRRF[] = [
  { ate: 8214.4, aliquota: 0, deducao: 0 },
  { ate: 9922.28, aliquota: 0.075, deducao: 616.08 },
  { ate: 13167.0, aliquota: 0.15, deducao: 1360.25 },
  { ate: 16380.38, aliquota: 0.225, deducao: 2347.78 },
  { ate: Infinity, aliquota: 0.275, deducao: 3166.8 },
]

export const IRRF_DEDUCAO_DEPENDENTE = 189.59
export const IRRF_DESCONTO_SIMPLIFICADO = 607.2

/**
 * Redução do IR mensal (Lei 15.270/2025), a partir de jan/2026:
 * - rendimentos tributáveis até R$ 5.000: imposto zerado (redução de até R$ 312,89 com o desconto simplificado);
 * - de R$ 5.000,01 a R$ 7.350: redução = 978,62 − 0,133145 × rendimentos;
 * - acima de R$ 7.350: sem redução.
 */
export const REDUCAO_IR_2026 = {
  limiteIsencao: 5000,
  reducaoMaxima: 312.89,
  limiteReducaoParcial: 7350,
  constante: 978.62,
  fator: 0.133145,
}

/** Semanas por mês (52 semanas / 12 meses). */
export const SEMANAS_POR_MES = 52 / 12

/** FGTS: depósito mensal da empresa sobre a remuneração (Lei 8.036/90, art. 15). Não sai do líquido. */
export const ALIQUOTA_FGTS = 0.08
