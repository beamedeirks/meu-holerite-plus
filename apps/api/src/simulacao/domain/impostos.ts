import {
  INSS_2026,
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

function reducaoLei15270(rendimentosTributaveis: number, imposto: number): number {
  const r = REDUCAO_IR_2026
  if (rendimentosTributaveis <= r.limiteIsencao) return Math.min(imposto, r.reducaoMaxima)
  if (rendimentosTributaveis <= r.limiteReducaoParcial) {
    return Math.min(imposto, Math.max(0, r.constante - r.fator * rendimentosTributaveis))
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
 */
export function calcularIRRF(rendimentosTributaveis: number, opcoes: OpcoesIRRF): ResultadoIRRF {
  const deducaoLegal = opcoes.inss + opcoes.dependentes * IRRF_DEDUCAO_DEPENDENTE
  const usouSimplificado = opcoes.permitirSimplificado && IRRF_DESCONTO_SIMPLIFICADO > deducaoLegal
  const deducao = usouSimplificado ? IRRF_DESCONTO_SIMPLIFICADO : deducaoLegal
  const baseCalculo = Math.max(0, rendimentosTributaveis - deducao)
  const bruto = impostoTabela(baseCalculo)
  const reducao = reducaoLei15270(rendimentosTributaveis, bruto)
  return {
    baseCalculo: arredondar(baseCalculo),
    impostoTabela: arredondar(bruto),
    reducao: arredondar(reducao),
    imposto: arredondar(bruto - reducao),
    usouSimplificado,
  }
}
