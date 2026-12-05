import { arredondar, calcularINSS, calcularIRRF, type ResultadoIRRF } from './impostos.js'
import { dataAdiantamento, quintoDiaUtilAposCompetencia } from './calendario.js'
import { SEMANAS_POR_MES } from './tabelas.js'
import type { Colaborador, ParametrosSimulacao } from './tipos.js'

const r = arredondar

// ---------------------------------------------------------------------------
// Horas
// ---------------------------------------------------------------------------

export interface ResumoHoras {
  mediaSemanalAnual: number
  horasContratadasMes: number
  /** Diferença mensal (h trabalhadas − contratadas), pode ser negativa. */
  saldoPorMes: number[]
  horasExcedentesAno: number // soma só dos meses positivos
  saldoAno: number // soma com débitos
  mediaHorasExcedentesMes: number
}

export function resumirHoras(horasSemanaisPorMes: number[], contratoSemanal: number): ResumoHoras {
  const meses = horasSemanaisPorMes.length || 1
  const saldoPorMes = horasSemanaisPorMes.map((h) => r((h - contratoSemanal) * SEMANAS_POR_MES))
  const horasExcedentesAno = r(saldoPorMes.reduce((s, v) => s + Math.max(0, v), 0))
  return {
    mediaSemanalAnual: r(horasSemanaisPorMes.reduce((s, h) => s + h, 0) / meses),
    horasContratadasMes: r(contratoSemanal * SEMANAS_POR_MES),
    saldoPorMes,
    horasExcedentesAno,
    saldoAno: r(saldoPorMes.reduce((s, v) => s + v, 0)),
    mediaHorasExcedentesMes: r(horasExcedentesAno / meses),
  }
}

/** Avos do ano: meses com 15 dias ou mais trabalhados (regra do 13º). */
export function mesesTrabalhadosNoAno(dataAdmissao: string, ano: number): number {
  const [aa, mm, dd] = dataAdmissao.split('-').map(Number)
  if (aa < ano) return 12
  if (aa > ano) return 0
  const diasNoMes = new Date(aa, mm, 0).getDate()
  const contaMesAdmissao = diasNoMes - dd + 1 >= 15 ? 1 : 0
  return 12 - mm + contaMesAdmissao
}

// ---------------------------------------------------------------------------
// CLT
// ---------------------------------------------------------------------------

export interface SimulacaoCLT {
  regime: 'CLT'
  horas: ResumoHoras
  valorHora: number
  valorHoraExtra: number
  divisor: number
  /** Média mensal de horas extras pagas que integra 13º e férias (só quando pagas em folha). */
  mediaVariaveis: number
  remuneracaoBase: number
  mensal: SalarioMensal
  bancoDeHoras: {
    tratamento: 'banco' | 'pago'
    saldoHoras: number
    horasCompensadas: number
    /** Banco: valor caso o saldo seja pago (não compensado). Pago: total de HE pagas no ano. */
    valor: number
  }
  decimoTerceiro: {
    avos: number
    bruto: number
    primeiraParcela: number
    inss: number
    irrf: ResultadoIRRF
    segundaParcela: number
    liquido: number
  }
  ferias: CalculoFerias & { semVender: CalculoFerias; ganhoAoVender: number }
}

export interface Pagamento {
  descricao: string
  data: string // ISO
  valor: number
}

export interface SalarioMensal {
  mesReferencia: number
  proventos: {
    salario: number
    horasExtrasMedias: number // só quando HE são pagas em folha
    sobreaviso: number
    acionamentoSobreaviso: number
    bancoDeHoras: number
  }
  bruto: number
  inss: number
  irrf: ResultadoIRRF
  descontoValeAlimentacao: number
  liquido: number
  formaPagamento: 'integral' | 'adiantamento'
  pagamentos: Pagamento[]
  valeAlimentacao: number
  /** Líquido em conta + crédito do vale-alimentação. */
  totalComBeneficios: number
}

export interface CalculoFerias {
  diasGozados: number
  diasVendidos: number
  valorFerias: number
  tercoFerias: number
  abono: number
  tercoAbono: number
  inss: number
  irrf: ResultadoIRRF
  liquido: number
}

export function calcularFerias(
  remuneracaoBase: number,
  diasDireito: number,
  diasVendidos: number,
  dependentes: number,
): CalculoFerias {
  const vendidos = Math.max(0, Math.min(diasVendidos, Math.floor(diasDireito / 3)))
  const diasGozados = diasDireito - vendidos
  const valorDia = remuneracaoBase / 30
  const valorFerias = valorDia * diasGozados
  const tercoFerias = valorFerias / 3
  // Abono pecuniário (venda) + 1/3: verba indenizatória, sem INSS e sem IR.
  const abono = valorDia * vendidos
  const tercoAbono = abono / 3
  const tributavel = valorFerias + tercoFerias
  const inss = calcularINSS(tributavel)
  const irrf = calcularIRRF(tributavel, { inss, dependentes, permitirSimplificado: true })
  return {
    diasGozados,
    diasVendidos: vendidos,
    valorFerias: r(valorFerias),
    tercoFerias: r(tercoFerias),
    abono: r(abono),
    tercoAbono: r(tercoAbono),
    inss,
    irrf,
    liquido: r(tributavel - inss - irrf.imposto + abono + tercoAbono),
  }
}

export function simularCLT(c: Colaborador, p: ParametrosSimulacao): SimulacaoCLT {
  const horas = resumirHoras(p.horasMediasSemanaisPorMes, c.horasSemanaisContrato)
  const divisor = c.horasSemanaisContrato * 5 // 44h → 220, 40h → 200
  const valorHora = c.salario / divisor
  const valorHoraExtra = valorHora * (1 + p.adicionalHoraExtra)
  const pago = p.tratamentoHorasExtras === 'pago'

  const mediaVariaveis = pago ? horas.mediaHorasExcedentesMes * valorHoraExtra : 0
  const remuneracaoBase = c.salario + mediaVariaveis

  // Banco de horas (as horas pagas no mês saem do saldo)
  const horasBancoPagasMes = pago ? 0 : p.horasBancoReceberMes
  const saldoHoras = pago ? horas.horasExcedentesAno : r(horas.saldoAno - p.horasCompensadas - horasBancoPagasMes)
  const valorBanco = Math.max(0, saldoHoras) * valorHoraExtra

  // 13º — tributação exclusiva: deduções legais apenas (sem desconto simplificado)
  const avos = mesesTrabalhadosNoAno(c.dataAdmissao, p.ano)
  const bruto13 = (remuneracaoBase * avos) / 12
  const primeira = bruto13 / 2
  const inss13 = calcularINSS(bruto13)
  const irrf13 = calcularIRRF(bruto13, { inss: inss13, dependentes: c.dependentes, permitirSimplificado: false })
  const segunda = bruto13 - primeira - inss13 - irrf13.imposto

  const ferias = calcularFerias(remuneracaoBase, p.diasFeriasDireito, p.diasVendidos, c.dependentes)
  const semVender = calcularFerias(remuneracaoBase, p.diasFeriasDireito, 0, c.dependentes)

  return {
    regime: 'CLT',
    horas,
    valorHora: r(valorHora),
    valorHoraExtra: r(valorHoraExtra),
    divisor,
    mediaVariaveis: r(mediaVariaveis),
    remuneracaoBase: r(remuneracaoBase),
    mensal: calcularSalarioMensal(c, p, { valorHora, valorHoraExtra, mediaVariaveis, horasBancoPagasMes }),
    bancoDeHoras: {
      tratamento: p.tratamentoHorasExtras,
      saldoHoras,
      horasCompensadas: pago ? 0 : p.horasCompensadas,
      valor: r(valorBanco),
    },
    decimoTerceiro: {
      avos,
      bruto: r(bruto13),
      primeiraParcela: r(primeira),
      inss: inss13,
      irrf: irrf13,
      segundaParcela: r(segunda),
      liquido: r(primeira + segunda),
    },
    ferias: { ...ferias, semVender, ganhoAoVender: r(ferias.liquido - semVender.liquido) },
  }
}

/**
 * Salário de um mês de competência.
 * - Sobreaviso (CLT art. 244 §2º): cada hora vale 1/3 da hora normal.
 * - Horas acionadas durante o sobreaviso e horas do banco pagas no mês: valor de hora extra.
 * - Vale-alimentação: crédito à parte (não é salário); o desconto sai da folha.
 * - Adiantamento: percentual do salário-base no dia 20, sem descontos; o resto, com todos
 *   os descontos, no 5º dia útil do mês seguinte.
 */
export function calcularSalarioMensal(
  c: Colaborador,
  p: ParametrosSimulacao,
  v: { valorHora: number; valorHoraExtra: number; mediaVariaveis: number; horasBancoPagasMes: number },
): SalarioMensal {
  const proventos = {
    salario: c.salario,
    horasExtrasMedias: v.mediaVariaveis,
    sobreaviso: (p.horasSobreavisoMes * v.valorHora) / 3,
    acionamentoSobreaviso: p.horasAcionamentoMes * v.valorHoraExtra,
    bancoDeHoras: v.horasBancoPagasMes * v.valorHoraExtra,
  }
  const bruto = Object.values(proventos).reduce((s, x) => s + x, 0)
  const inss = calcularINSS(bruto)
  const irrf = calcularIRRF(bruto, { inss, dependentes: c.dependentes, permitirSimplificado: true })
  const descontoVA = Math.min(p.descontoValeAlimentacao, p.valeAlimentacao)
  const liquido = bruto - inss - irrf.imposto - descontoVA

  const quintoDiaUtil = quintoDiaUtilAposCompetencia(p.ano, p.mesReferencia)
  const pagamentos: Pagamento[] =
    p.formaPagamento === 'adiantamento'
      ? (() => {
          const adiantamento = c.salario * p.percentualAdiantamento
          return [
            { descricao: `Adiantamento (${Math.round(p.percentualAdiantamento * 100)}%)`, data: dataAdiantamento(p.ano, p.mesReferencia), valor: r(adiantamento) },
            { descricao: 'Saldo do salário', data: quintoDiaUtil, valor: r(liquido - adiantamento) },
          ]
        })()
      : [{ descricao: 'Salário integral', data: quintoDiaUtil, valor: r(liquido) }]

  return {
    mesReferencia: p.mesReferencia,
    proventos: {
      salario: r(proventos.salario),
      horasExtrasMedias: r(proventos.horasExtrasMedias),
      sobreaviso: r(proventos.sobreaviso),
      acionamentoSobreaviso: r(proventos.acionamentoSobreaviso),
      bancoDeHoras: r(proventos.bancoDeHoras),
    },
    bruto: r(bruto),
    inss,
    irrf,
    descontoValeAlimentacao: r(descontoVA),
    liquido: r(liquido),
    formaPagamento: p.formaPagamento,
    pagamentos,
    valeAlimentacao: r(p.valeAlimentacao),
    totalComBeneficios: r(liquido + p.valeAlimentacao),
  }
}

// ---------------------------------------------------------------------------
// PJ
// ---------------------------------------------------------------------------

export interface SimulacaoPJ {
  regime: 'PJ'
  horas: ResumoHoras
  valorHora: number
  horasExcedentes: { horas: number; valor: number; pagas: boolean }
  recessoRemunerado: { dias: number; valor: number }
  faturamentoAnual: number
  impostosAnuais: number
  liquidoAnual: number
  /** Quanto guardar por mês para ter o equivalente a 13º e férias + 1/3. */
  provisaoMensal: { decimoTerceiro: number; ferias: number; total: number }
}

export function simularPJ(c: Colaborador, p: ParametrosSimulacao): SimulacaoPJ {
  const horas = resumirHoras(p.horasMediasSemanaisPorMes, c.horasSemanaisContrato)
  const valorHora = c.salario / horas.horasContratadasMes
  const valorExcedentes = p.pagaHoraExcedente ? horas.horasExcedentesAno * valorHora : 0
  const faturamentoAnual = c.salario * 12 + valorExcedentes
  const impostosAnuais = faturamentoAnual * p.aliquotaImpostos
  const prov13 = c.salario / 12
  const provFerias = (c.salario * 4) / 3 / 12
  return {
    regime: 'PJ',
    horas,
    valorHora: r(valorHora),
    horasExcedentes: { horas: horas.horasExcedentesAno, valor: r(valorExcedentes), pagas: p.pagaHoraExcedente },
    recessoRemunerado: { dias: p.diasRecessoRemunerado, valor: r((c.salario / 30) * p.diasRecessoRemunerado) },
    faturamentoAnual: r(faturamentoAnual),
    impostosAnuais: r(impostosAnuais),
    liquidoAnual: r(faturamentoAnual - impostosAnuais),
    provisaoMensal: { decimoTerceiro: r(prov13), ferias: r(provFerias), total: r(prov13 + provFerias) },
  }
}

export function parametrosIniciais(c: Colaborador, ano: number): ParametrosSimulacao {
  return {
    ano,
    horasMediasSemanaisPorMes: [...c.horasMediasSemanaisPorMes],
    tratamentoHorasExtras: c.clt?.tratamentoHorasExtras ?? 'banco',
    adicionalHoraExtra: c.clt?.adicionalHoraExtra ?? 0.5,
    horasCompensadas: c.clt?.horasCompensadas ?? 0,
    diasFeriasDireito: 30,
    diasVendidos: 0,
    mesReferencia: new Date().getMonth() + 1,
    formaPagamento: c.clt?.formaPagamento ?? 'integral',
    percentualAdiantamento: c.clt?.percentualAdiantamento ?? 0.4,
    horasSobreavisoMes: c.clt?.horasSobreavisoMes ?? 0,
    horasAcionamentoMes: 0,
    horasBancoReceberMes: 0,
    valeAlimentacao: c.clt?.valeAlimentacao ?? 0,
    descontoValeAlimentacao: c.clt?.descontoValeAlimentacao ?? 0,
    aliquotaImpostos: c.pj?.aliquotaImpostos ?? 0.06,
    diasRecessoRemunerado: c.pj?.diasRecessoRemunerado ?? 0,
    pagaHoraExcedente: c.pj?.pagaHoraExcedente ?? false,
  }
}
