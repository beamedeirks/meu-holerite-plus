import {
  INSS_2026,
  IR_PLR_2026,
  IRRF_2026,
  IRRF_DEDUCAO_DEPENDENTE,
  IRRF_DESCONTO_SIMPLIFICADO,
  REDUCAO_IR_2026,
} from './tabelas.js'

export const arredondar = (v: number) => Math.round(v * 100) / 100

/** INSS progressivo: cada faixa incide só sobre a parcela dentro dela. Respeita o teto. */
export function calcularINSS(base: number): number {
  let restante = Math.max(0, base)
  let anterior = 0
  let total = 0
  for (const faixa of INSS_2026) {
    const parcela = Math.min(restante, faixa.ate - anterior)
    if (parcela <= 0) break
    total += parcela * faixa.aliquota
    restante -= parcela
    anterior = faixa.ate
  }
  return arredondar(total)
}

function impostoTabela(baseCalculo: number): number {
  if (baseCalculo <= 0) return 0
  const faixa = IRRF_2026.find((f) => baseCalculo <= f.ate)!
  return Math.max(0, baseCalculo * faixa.aliquota - faixa.deducao)
}

/**
 * Redução da Lei 15.270/2025, já em centavos. Até o limite de isenção, zera o imposto
 * ("de modo que o imposto devido seja zero"), com qualquer dedução usada.
 */
function reducaoLei15270(rendimentosTributaveis: number, imposto: number): number {
  const r = REDUCAO_IR_2026
  if (rendimentosTributaveis <= r.limiteIsencao) return imposto
  if (rendimentosTributaveis <= r.limiteReducaoParcial) {
    return Math.min(imposto, arredondar(Math.max(0, r.constante - r.fator * rendimentosTributaveis)))
  }
  return 0
}

export interface OpcoesIRRF {
  inss: number
  dependentes: number
  /** Permite optar pelo desconto simplificado quando for mais vantajoso (folha mensal e férias). */
  permitirSimplificado: boolean
}

export interface ResultadoIRRF {
  baseCalculo: number
  impostoTabela: number
  reducao: number
  imposto: number
  usouSimplificado: boolean
}

/**
 * IRRF mensal. `rendimentosTributaveis` é o bruto tributável do pagamento.
 * Usa a dedução mais vantajosa entre a legal (INSS + dependentes) e a simplificada.
 * Arredonda como o holerite: imposto da tabela e redução em centavos, e só então a diferença
 * (ex.: R$ 6.200 → 612,15 − 153,12 = 459,03).
 */
export function calcularIRRF(rendimentosTributaveis: number, opcoes: OpcoesIRRF): ResultadoIRRF {
  const deducaoLegal = opcoes.inss + opcoes.dependentes * IRRF_DEDUCAO_DEPENDENTE
  const usouSimplificado = opcoes.permitirSimplificado && IRRF_DESCONTO_SIMPLIFICADO > deducaoLegal
  const deducao = usouSimplificado ? IRRF_DESCONTO_SIMPLIFICADO : deducaoLegal
  const baseCalculo = Math.max(0, rendimentosTributaveis - deducao)
  const bruto = arredondar(impostoTabela(baseCalculo))
  const reducao = reducaoLei15270(rendimentosTributaveis, bruto)
  return {
    baseCalculo: arredondar(baseCalculo),
    impostoTabela: bruto,
    reducao,
    imposto: arredondar(bruto - reducao),
    usouSimplificado,
  }
}

/** IR da tabela exclusiva de PLR sobre o total de PLR recebido no ano. */
export function irTabelaPLR(totalNoAno: number): number {
  const f = IR_PLR_2026.find((x) => totalNoAno <= x.ate)!
  return arredondar(Math.max(0, totalNoAno * f.aliquota - f.deducao))
}

/**
 * IR retido num pagamento de PLR/PPR: IR do acumulado do ano (com este pagamento) menos o
 * IR do que já tinha sido pago antes no ano.
 */
export function calcularIRPLR(valor: number, pagoAntesNoAno: number): number {
  return arredondar(irTabelaPLR(pagoAntesNoAno + valor) - irTabelaPLR(pagoAntesNoAno))
}
