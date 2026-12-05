import { arredondar, calcularINSS, calcularIRRF, type ResultadoIRRF } from './impostos.js'
import { calcularBancoDeHoras, valorBancoLancado, type BancoLancado, type ResumoBanco } from './bancoDeHoras.js'
import { dataAdiantamento, quintoDiaUtilAposCompetencia } from './calendario.js'
import { ALIQUOTA_FGTS, SEMANAS_POR_MES } from './tabelas.js'
import type { Colaborador, LancamentoHolerite, ParametrosSimulacao } from './tipos.js'

const r = arredondar

/** Salário vigente no mês (1..12): o do histórico, se houver, senão o atual. */
export const salarioDoMes = (c: Colaborador, mes: number): number => c.salarioPorMes?.[mes - 1] ?? c.salario

const lancamentoDoMes = (c: Colaborador, mes: number): LancamentoHolerite | undefined => c.lancamentosPorMes?.[mes - 1]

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
  /** Valor-hora do mês simulado (muda com reajustes). */
  valorHora: number
  valorHoraExtra: number
  divisor: number
  /** Média mensal de horas extras pagas que integra 13º e férias (só quando pagas em folha). */
  mediaVariaveis: number
  remuneracaoBase: number
  mensal: SalarioMensal
  /** Quanto os extras do mês somam e quanto custam em impostos (null se o mês não tem extras). */
  impactoExtras: ImpactoExtras | null
  /** Comparação atual × com aumento (null quando não há aumento informado). */
  projecaoAumento: ProjecaoAumento | null
  /** Sobreaviso no ano todo (horas lançadas, ou dias × horas por dia; × 1/3 da hora normal do mês). */
  sobreavisoAno: { dias: number; horas: number; valor: number }
  bancoDeHoras: {
    tratamento: 'banco' | 'pago'
    /** Banco: horas pagas nos fechamentos do ano. Pago: horas extras pagas em folha no ano. */
    horasPagasNoAno: number
    /** Banco: total pago nos fechamentos do ano. Pago: total de HE pagas no ano. */
    valor: number
    /** Só no modo banco: ciclos de fechamento do ano. */
    fechamento: ResumoBanco | null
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
  /** Salário-base é de um reajuste/histórico diferente do salário atual. */
  salarioDoHistorico: boolean
  diasSobreaviso: number
  horasSobreaviso: number
  /** As horas de sobreaviso vieram do holerite (e não de dias × horas por dia). */
  sobreavisoLancado: boolean
  /** Banco lançado do holerite neste mês (horas e valores a 50% e 100%). */
  bancoLancado: BancoLancado | null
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
  descontoConvenioMedico: number
  descontoConvenioOdontologico: number
  contribuicaoSindical: number
  liquido: number
  formaPagamento: 'integral' | 'adiantamento'
  pagamentos: Pagamento[]
  valeAlimentacao: number
  /** Líquido em conta + crédito do vale-alimentação. */
  totalComBeneficios: number
  /** Depósito da empresa (8% do bruto): não sai do líquido. */
  fgts: number
  /** INSS + IRRF do mês. */
  cargaTributaria: number
}

/** Mês com extras × mês só com o salário-base (sem HE, banco, sobreaviso e acionamentos). */
export interface ImpactoExtras {
  semExtras: SalarioMensal
  comExtras: SalarioMensal
  brutoExtras: number
  liquidoExtras: number
  aumentoCargaTributaria: number
  aumentoFgts: number
  /** Quanto de cada R$ 1 de extra chega ao líquido. */
  aproveitamento: number
}

export interface ProjecaoAumento {
  aumentoBruto: number
  percentual: number // 0.1818 = 18,18%
  atual: SalarioMensal
  projetado: SalarioMensal
  crescimentoLiquido: number
  aumentoCargaTributaria: number
  /** Quanto de cada R$ 1 de aumento chega ao líquido (ex.: 0,49). */
  aproveitamento: number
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

/** Recalcula o mês zerando tudo o que é variável e compara com o mês completo. */
export function calcularImpactoExtras(
  c: Colaborador,
  p: ParametrosSimulacao,
  comExtras: SalarioMensal,
  v: VariaveisMes,
): ImpactoExtras | null {
  const semExtras = calcularSalarioMensal(c, { ...p, horasAcionamentoMes: 0 }, {
    ...v,
    mediaVariaveis: 0,
    horasSobreaviso: 0,
    sobreavisoLancado: false,
    banco: { valor: 0, lancado: null },
  })
  const brutoExtras = r(comExtras.bruto - semExtras.bruto)
  if (brutoExtras <= 0) return null
  const liquidoExtras = r(comExtras.liquido - semExtras.liquido)
  return {
    semExtras,
    comExtras,
    brutoExtras,
    liquidoExtras,
    aumentoCargaTributaria: r(comExtras.cargaTributaria - semExtras.cargaTributaria),
    aumentoFgts: r(comExtras.fgts - semExtras.fgts),
    aproveitamento: liquidoExtras / brutoExtras,
  }
}

/**
 * Aumento salarial: recalcula tudo com o novo salário-base (valor-hora, sobreaviso, HE,
 * impostos) e compara o mês simulado. Mesmos descontos fixos dos dois lados.
 */
export function projetarAumento(c: Colaborador, p: ParametrosSimulacao, atual: SalarioMensal): ProjecaoAumento | null {
  const { tipo, valor } = p.aumentoSalarial
  const base = salarioDoMes(c, p.mesReferencia)
  const aumentoBruto = tipo === 'percentual' ? base * (valor / 100) : valor
  if (aumentoBruto <= 0) return null
  const aplicar = (s: number) => (tipo === 'percentual' ? s * (1 + valor / 100) : s + valor)
  const semAumento = { ...p, aumentoSalarial: { tipo, valor: 0 } }
  const comAumento: Colaborador = {
    ...c,
    salario: aplicar(c.salario),
    salarioPorMes: c.salarioPorMes?.map((s) => (s === null ? null : aplicar(s))),
  }
  const projetado = simularCLT(comAumento, semAumento).mensal
  const crescimentoLiquido = r(projetado.liquido - atual.liquido)
  return {
    aumentoBruto: r(aumentoBruto),
    percentual: base > 0 ? aumentoBruto / base : 0,
    atual,
    projetado,
    crescimentoLiquido,
    aumentoCargaTributaria: r(projetado.cargaTributaria - atual.cargaTributaria),
    aproveitamento: crescimentoLiquido / (projetado.bruto - atual.bruto),
  }
}

export function simularCLT(c: Colaborador, p: ParametrosSimulacao): SimulacaoCLT {
  const horas = resumirHoras(p.horasMediasSemanaisPorMes, c.horasSemanaisContrato)
  const divisor = c.horasSemanaisContrato * 5 // 44h → 220, 40h → 200
  // Reajuste no meio do ano: cada mês usa o valor-hora do salário da época.
  const valorHoraPorMes = Array.from({ length: 12 }, (_, i) => salarioDoMes(c, i + 1) / divisor)
  const valorHora = valorHoraPorMes[p.mesReferencia - 1]
  const valorHoraExtra = valorHora * (1 + p.adicionalHoraExtra)
  const pago = p.tratamentoHorasExtras === 'pago'

  const mediaVariaveis = pago ? horas.mediaHorasExcedentesMes * valorHoraExtra : 0
  // Férias pelo salário atual; 13º pelo salário de dezembro.
  const remuneracaoBase = c.salario + mediaVariaveis

  // Banco de horas por ciclos de fechamento: o saldo positivo é pago na folha do mês do fechamento.
  const fechamento = pago
    ? null
    : calcularBancoDeHoras(
        {
          ano: p.ano,
          saldoPorMes: horas.saldoPorMes,
          saldoPorMesAnoAnterior: c.horasMediasSemanaisAnoAnterior
            ? resumirHoras(c.horasMediasSemanaisAnoAnterior, c.horasSemanaisContrato).saldoPorMes
            : undefined,
        },
        { periodoMeses: p.periodoFechamentoBanco, dia: p.diaFechamentoBanco, mesReferencia: p.mesReferenciaFechamentoBanco },
        {
          valorHoraPorMes,
          adicional: p.adicionalHoraExtra,
          horasCompensadas: p.horasCompensadas,
          mesCompensacao: p.mesReferencia,
          lancamentos: Array.from({ length: 12 }, (_, i) => {
            const l = lancamentoDoMes(c, i + 1)
            return l && { horasNormal: l.horasBancoNormal, horas100: l.horasBanco100 }
          }),
        },
      )
  // Banco no salário do mês: o do ciclo que fecha nele; fora de fechamento, só se o holerite tiver lançamento.
  const cicloDoMes = fechamento?.ciclos.find((ci) => ci.mesFechamento === p.mesReferencia)
  const lancMes = lancamentoDoMes(c, p.mesReferencia)
  const bancoForaDoFechamento =
    !pago && !cicloDoMes && lancMes
      ? valorBancoLancado(lancMes.horasBancoNormal, lancMes.horasBanco100, valorHora, p.adicionalHoraExtra)
      : null
  const banco = cicloDoMes
    ? { valor: cicloDoMes.valor, lancado: cicloDoMes.lancado }
    : bancoForaDoFechamento
      ? { valor: r(bancoForaDoFechamento.valorNormal + bancoForaDoFechamento.valor100), lancado: bancoForaDoFechamento }
      : { valor: 0, lancado: null }

  const horasSobreavisoDoMes = (mes: number) =>
    lancamentoDoMes(c, mes)?.horasSobreaviso ?? (p.diasSobreavisoPorMes[mes - 1] ?? 0) * p.horasPorDiaSobreaviso
  const variaveis: VariaveisMes = {
    salarioBase: salarioDoMes(c, p.mesReferencia),
    valorHora,
    valorHoraExtra,
    mediaVariaveis,
    horasSobreaviso: horasSobreavisoDoMes(p.mesReferencia),
    sobreavisoLancado: lancMes?.horasSobreaviso != null,
    banco,
  }

  // 13º — tributação exclusiva: deduções legais apenas (sem desconto simplificado)
  const avos = mesesTrabalhadosNoAno(c.dataAdmissao, p.ano)
  const bruto13 = ((salarioDoMes(c, 12) + mediaVariaveis) * avos) / 12
  const primeira = bruto13 / 2
  const inss13 = calcularINSS(bruto13)
  const irrf13 = calcularIRRF(bruto13, { inss: inss13, dependentes: c.dependentes, permitirSimplificado: false })
  const segunda = bruto13 - primeira - inss13 - irrf13.imposto

  const mensal = calcularSalarioMensal(c, p, variaveis)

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
    sobreavisoAno: (() => {
      const dias = p.diasSobreavisoPorMes.reduce((a, d) => a + d, 0)
      let horasAno = 0
      let valor = 0
      for (let m = 1; m <= 12; m++) {
        const h = horasSobreavisoDoMes(m)
        horasAno += h
        valor += (h * valorHoraPorMes[m - 1]) / 3
      }
      return { dias, horas: r(horasAno), valor: r(valor) }
    })(),
    mensal,
    impactoExtras: calcularImpactoExtras(c, p, mensal, variaveis),
    projecaoAumento: projetarAumento(c, p, mensal),
    bancoDeHoras: {
      tratamento: p.tratamentoHorasExtras,
      horasPagasNoAno: fechamento ? fechamento.horasPagasNoAno : horas.horasExcedentesAno,
      valor: fechamento ? fechamento.totalPagoNoAno : r(horas.horasExcedentesAno * valorHoraExtra),
      fechamento,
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
 * - Sobreaviso (CLT art. 244 §2º): cada hora vale 1/3 da hora normal. Horas do mês =
 *   dias de escala no mês × horas por dia (ex.: fim de semana/feriado de 24 h).
 * - Horas acionadas durante o sobreaviso: valor de hora extra.
 * - Banco de horas: se o mês é de fechamento, o saldo positivo do ciclo entra como hora extra.
 * - Vale-alimentação: crédito à parte (não é salário); o desconto sai da folha.
 * - Convênio médico, odontológico e contribuição sindical: descontos após os impostos
 *   (não reduzem a base do IRRF na fonte: a dedução de saúde só vale na declaração anual).
 * - Adiantamento: percentual do salário-base no dia 20, sem descontos; o resto, com todos
 *   os descontos, no 5º dia útil do mês seguinte.
 */
/** O que já foi resolvido para o mês: salário da época, sobreaviso e banco (estimados ou lançados). */
export interface VariaveisMes {
  salarioBase: number
  valorHora: number
  valorHoraExtra: number
  mediaVariaveis: number
  horasSobreaviso: number
  sobreavisoLancado: boolean
  banco: { valor: number; lancado: BancoLancado | null }
}

export function calcularSalarioMensal(c: Colaborador, p: ParametrosSimulacao, v: VariaveisMes): SalarioMensal {
  const diasSobreaviso = p.diasSobreavisoPorMes[p.mesReferencia - 1] ?? 0
  const horasSobreaviso = v.horasSobreaviso
  const proventos = {
    salario: v.salarioBase,
    horasExtrasMedias: v.mediaVariaveis,
    sobreaviso: (horasSobreaviso * v.valorHora) / 3,
    acionamentoSobreaviso: p.horasAcionamentoMes * v.valorHoraExtra,
    bancoDeHoras: v.banco.valor,
  }
  const bruto = Object.values(proventos).reduce((s, x) => s + x, 0)
  const inss = calcularINSS(bruto)
  const irrf = calcularIRRF(bruto, { inss, dependentes: c.dependentes, permitirSimplificado: true })
  const descontoVA = Math.min(p.descontoValeAlimentacao, p.valeAlimentacao)
  const outrosDescontos = p.descontoConvenioMedico + p.descontoConvenioOdontologico + p.contribuicaoSindical
  const liquido = bruto - inss - irrf.imposto - descontoVA - outrosDescontos

  const quintoDiaUtil = quintoDiaUtilAposCompetencia(p.ano, p.mesReferencia)
  const pagamentos: Pagamento[] =
    p.formaPagamento === 'adiantamento'
      ? (() => {
          const adiantamento = v.salarioBase * p.percentualAdiantamento
          return [
            { descricao: `Adiantamento (${Math.round(p.percentualAdiantamento * 100)}%)`, data: dataAdiantamento(p.ano, p.mesReferencia), valor: r(adiantamento) },
            { descricao: 'Saldo do salário', data: quintoDiaUtil, valor: r(liquido - adiantamento) },
          ]
        })()
      : [{ descricao: 'Salário integral', data: quintoDiaUtil, valor: r(liquido) }]

  return {
    mesReferencia: p.mesReferencia,
    salarioDoHistorico: v.salarioBase !== c.salario,
    diasSobreaviso,
    horasSobreaviso: r(horasSobreaviso),
    sobreavisoLancado: v.sobreavisoLancado,
    bancoLancado: v.banco.lancado,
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
    descontoConvenioMedico: r(p.descontoConvenioMedico),
    descontoConvenioOdontologico: r(p.descontoConvenioOdontologico),
    contribuicaoSindical: r(p.contribuicaoSindical),
    liquido: r(liquido),
    formaPagamento: p.formaPagamento,
    pagamentos,
    valeAlimentacao: r(p.valeAlimentacao),
    totalComBeneficios: r(liquido + p.valeAlimentacao),
    fgts: r(bruto * ALIQUOTA_FGTS),
    cargaTributaria: r(inss + irrf.imposto),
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
  let faturamentoMeses = 0
  for (let m = 1; m <= 12; m++) faturamentoMeses += salarioDoMes(c, m)
  const faturamentoAnual = faturamentoMeses + valorExcedentes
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
    periodoFechamentoBanco: c.clt?.periodoFechamentoBanco ?? 3,
    diaFechamentoBanco: c.clt?.diaFechamentoBanco ?? 20,
    mesReferenciaFechamentoBanco: c.clt?.mesReferenciaFechamentoBanco ?? 12,
    diasFeriasDireito: 30,
    diasVendidos: 0,
    mesReferencia: new Date().getMonth() + 1,
    formaPagamento: c.clt?.formaPagamento ?? 'integral',
    percentualAdiantamento: c.clt?.percentualAdiantamento ?? 0.4,
    diasSobreavisoPorMes: [...(c.diasSobreavisoPorMes ?? Array(12).fill(0))],
    horasPorDiaSobreaviso: c.clt?.horasPorDiaSobreaviso ?? 24,
    horasAcionamentoMes: 0,
    valeAlimentacao: c.clt?.valeAlimentacao ?? 0,
    descontoValeAlimentacao: c.clt?.descontoValeAlimentacao ?? 0,
    descontoConvenioMedico: c.clt?.descontoConvenioMedico ?? 0,
    descontoConvenioOdontologico: c.clt?.descontoConvenioOdontologico ?? 0,
    contribuicaoSindical: c.clt?.contribuicaoSindical ?? 0,
    aumentoSalarial: { tipo: 'valor', valor: 0 },
    aliquotaImpostos: c.pj?.aliquotaImpostos ?? 0.06,
    diasRecessoRemunerado: c.pj?.diasRecessoRemunerado ?? 0,
    pagaHoraExcedente: c.pj?.pagaHoraExcedente ?? false,
  }
}
