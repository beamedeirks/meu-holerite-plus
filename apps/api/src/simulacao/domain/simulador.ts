import { arredondar, calcularINSS, calcularIRPLR, calcularIRRF, type ResultadoIRRF } from './impostos.js'
import { calcularBancoDeHoras, valorBancoLancado, type BancoLancado, type ResumoBanco } from './bancoDeHoras.js'
import {
  dataAdiantamento,
  dataPagamentoFerias,
  diasDeFeriasPorMes,
  diasUteisEDescanso,
  fatorDSR,
  fimDasFerias,
  quintoDiaUtilAposCompetencia,
} from './calendario.js'
import { ALIQUOTA_FGTS, SEMANAS_POR_MES } from './tabelas.js'
import type { Colaborador, DsrSobreVariaveis, LancamentoHolerite, ParametrosSimulacao } from './tipos.js'

const r = arredondar

/** Adiantamento no dia 20: sempre 40% do salário-base do mês (sem descontos). */
export const PERCENTUAL_ADIANTAMENTO = 0.4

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
  /** Média mensal de horas extras pagas em folha (provento mensal no modo 'pago'). */
  mediaHorasExtrasMensal: number
  /** Base das férias: salário atual + média das variáveis habituais do ano. */
  remuneracaoBase: number
  mensal: SalarioMensal
  /** Sobreaviso e horas extras pagas em cada mês (sem DSR), para o gráfico do ano. */
  variaveisPorMes: VariaveisDoMes[]
  /** PLR/PPR do ano: cada pagamento com o IR exclusivo retido. */
  pprAno: { pagamentos: PagamentoPPR[]; bruto: number; ir: number; liquido: number }
  /** Quando cai o pagamento de cada mês de referência (competência) do ano. */
  pagamentosDoAno: PagamentoDoMes[]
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
    /** Média de jan a out (com o salário de outubro): base da 1ª parcela. */
    mediaPrimeiraParcela: MediaVariaveis
    /** Média de jan a nov (com o salário de dezembro): base do 13º final. */
    media: MediaVariaveis
    /** 1ª parcela como no holerite: metade do salário de out + metade das médias. */
    composicaoPrimeiraParcela: Composicao13
    /** 13º final: salário de dez + médias (proporcionais aos avos). */
    composicao: Composicao13
    bruto: number
    primeiraParcela: number
    inss: number
    irrf: ResultadoIRRF
    segundaParcela: number
    liquido: number
  }
  ferias: CalculoFerias & {
    semVender: CalculoFerias
    ganhoAoVender: number
    media: MediaVariaveis
    /** Dias de direito (descanso + vendidos), como ajustado na tela. */
    diasDireito: number
    /** Já programados no ano (descanso + vendidos dos períodos cadastrados). */
    diasProgramados: number
    /** O que ainda falta tirar ou vender: é sobre ele que o card calcula. */
    diasRestantes: number
    /** Quanto ainda dá para vender: 1/3 do direito menos o já vendido nos períodos. */
    vendaMaxima: number
  }
  /** Recibos das férias programadas no ano, em ordem de início. */
  feriasProgramadas: ReciboFerias[]
  /** Pago no holerite × devido pela lei, nos meses em que o colaborador informou o valor pago. */
  conferenciaHolerite: ConferenciaHolerite
}

/** Uma linha do holerite conferida: o que a lei manda pagar × o que foi pago. */
export interface LinhaConferencia {
  linha: 'sobreaviso' | 'bancoNormal' | 'banco100' | 'dsr'
  descricao: string
  /** Horas da linha (null no DSR, que é sobre valores). */
  horas: number | null
  devido: number
  pago: number
  /** devido − pago: positivo = deixou de pagar; negativo = pagou a mais. */
  diferenca: number
}

export interface ConferenciaMes {
  mes: number
  linhas: LinhaConferencia[]
  diferenca: number
  /** FGTS que deixou de ser depositado sobre a diferença (8%). */
  fgts: number
}

export interface ConferenciaHolerite {
  meses: ConferenciaMes[]
  /** Soma das diferenças do ano (positivo = a receber). */
  total: number
  fgts: number
}

/**
 * Média mensal das variáveis habituais que integram 13º e férias, em duas partes, como no holerite:
 * - média de horas: sobreaviso e horas extras pagas (em folha ou no banco), média das HORAS ×
 *   valor-hora vigente (Súmula 347 do TST);
 * - média de valor: o reflexo de DSR, se configurado, apurado em reais em cada mês (com o
 *   valor-hora daquele mês) e depois tirada a média.
 * Sempre sobre os meses trabalhados do período.
 */
export interface MediaVariaveis {
  /** Meses considerados (ex.: 1 a 10). 0 = nenhum mês trabalhado no período. */
  meses: number
  ate: number // último mês do período
  horasSobreaviso: number // média por mês
  horasExtras: number // média por mês, com o adicional do contrato
  horasExtras100: number // média por mês, a 100%
  valorHora: number
  dsr: DsrSobreVariaveis
  valorHoras: number // "média de horas": R$ por mês
  valorDsr: number // "média de valor": DSR médio, R$ por mês
  valor: number // total, R$ por mês
}

/** Composição de um valor do 13º, como sai no holerite (já proporcional aos avos). */
export interface Composicao13 {
  salario: number
  mediaHoras: number
  mediaValor: number
}

/** Variáveis de um mês: horas e valores pagos (com o valor-hora do mês) e de onde vieram. */
export interface VariaveisDoMes {
  mes: number
  horasSobreaviso: number
  valorSobreaviso: number
  sobreavisoDoHolerite: boolean
  /** HE pagas: em folha (modo 'pago') ou no fechamento/lançamento do banco. */
  horasExtras: number // com o adicional do contrato
  horasExtras100: number
  valorExtras: number
  extrasDoHolerite: boolean
}

/** Horas variáveis de cada mês (jan..dez) e o DSR de cada mês, em reais. */
interface HorasVariaveis {
  sobreaviso: number[]
  extras: number[]
  extras100: number[]
  dsr: number[]
}

function calcularMedia(
  h: HorasVariaveis,
  periodo: { inicio: number; ate: number },
  valorHora: number,
  adicional: number,
  dsr: DsrSobreVariaveis,
): MediaVariaveis {
  const meses = Math.max(0, periodo.ate - periodo.inicio + 1)
  const media = (a: number[]) => (meses ? a.slice(periodo.inicio - 1, periodo.ate).reduce((s, x) => s + x, 0) / meses : 0)
  const horasSobreaviso = media(h.sobreaviso)
  const horasExtras = media(h.extras)
  const horasExtras100 = media(h.extras100)
  const valorHoras = (horasSobreaviso * valorHora) / 3 + horasExtras * valorHora * (1 + adicional) + horasExtras100 * valorHora * 2
  const valorDsr = media(h.dsr)
  return {
    meses,
    ate: periodo.ate,
    horasSobreaviso: r(horasSobreaviso),
    horasExtras: r(horasExtras),
    horasExtras100: r(horasExtras100),
    valorHora: r(valorHora),
    dsr,
    valorHoras: r(valorHoras),
    valorDsr: r(valorDsr),
    valor: r(r(valorHoras) + r(valorDsr)), // soma das linhas, como no holerite
  }
}

/** Primeiro mês trabalhado no ano (mês de admissão, se for no próprio ano). */
function primeiroMesNoAno(dataAdmissao: string, ano: number): number {
  const [aa, mm] = dataAdmissao.split('-').map(Number)
  if (aa < ano) return 1
  if (aa > ano) return 13
  return mm
}

/** Um pagamento de PLR/PPR: tributação exclusiva, fora do salário (sem INSS e sem FGTS). */
export interface PagamentoPPR {
  mes: number // mês de referência
  bruto: number
  /** PPR já pago antes no ano (entra no cálculo do IR acumulado). */
  pagoAntesNoAno: number
  ir: number
  liquido: number
}

/** IR exclusivo de cada PPR do ano, acumulando os pagamentos anteriores. */
export function calcularPPRAno(pprPorMes: number[] | undefined): PagamentoPPR[] {
  const pagamentos: PagamentoPPR[] = []
  let acumulado = 0
  ;(pprPorMes ?? []).forEach((bruto, i) => {
    if (!(bruto > 0)) return
    const ir = calcularIRPLR(bruto, acumulado)
    pagamentos.push({ mes: i + 1, bruto: r(bruto), pagoAntesNoAno: r(acumulado), ir, liquido: r(bruto - ir) })
    acumulado += bruto
  })
  return pagamentos
}

/** Datas de pagamento de um mês de referência: adiantamento (se houver) e saldo/integral. */
export interface PagamentoDoMes {
  mes: number // 1..12, mês de referência (competência) do holerite
  adiantamento: string | null // ISO, dia 20 (antecipado se não for dia útil)
  saldo: string // ISO, 5º dia útil do mês seguinte
}

/** Datas de pagamento das 12 competências do ano. */
export function pagamentosDoAno(ano: number, formaPagamento: 'integral' | 'adiantamento'): PagamentoDoMes[] {
  return Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    adiantamento: formaPagamento === 'adiantamento' ? dataAdiantamento(ano, i + 1) : null,
    saldo: quintoDiaUtilAposCompetencia(ano, i + 1),
  }))
}

export interface Pagamento {
  descricao: string
  data: string // ISO
  valor: number
}

/**
 * Recibo de um período de férias programado (CLT arts. 142 a 145): pago até 2 dias antes do
 * início, separado da folha. Base = salário do mês de início + média das variáveis dos meses
 * anteriores do ano. Férias + 1/3 têm INSS e IR (calculados no recibo, IR em separado do
 * salário); abono pecuniário + 1/3 é indenizatório (sem INSS, sem IR, sem FGTS).
 */
export interface ReciboFerias {
  inicio: string
  fim: string
  /** Mês de referência em que o período começa (é nele que o recibo aparece). */
  mes: number
  dataPagamento: string
  diasGozados: number
  diasVendidos: number
  salario: number
  media: MediaVariaveis
  remuneracaoBase: number
  valorFerias: number
  tercoFerias: number
  abono: number
  tercoAbono: number
  bruto: number
  inss: number
  irrf: ResultadoIRRF
  liquido: number
  /** Dias de descanso em cada mês do ano (jan..dez). */
  diasPorMes: number[]
}

/** Como as férias mexem num mês de competência. */
export interface FeriasDoMes {
  /** Dias de férias gozados neste mês (todos os períodos). */
  diasNoMes: number
  /** Mês comercial de 30 dias menos as férias: base do salário proporcional. */
  diasTrabalhados: number
  /** Férias + 1/3 dos dias gozados neste mês: entram na base do INSS e do FGTS da competência. */
  valorNoMes: number
  /** INSS que o recibo já reteve sobre esses dias (descontado do INSS do mês). */
  inssDoRecibo: number
  periodos: { inicio: string; fim: string; diasNoMes: number; dataPagamento: string }[]
  /** Recibos dos períodos que começam neste mês. */
  recibos: ReciboFerias[]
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
  /** PPR pago neste mês: entra no bruto e no líquido, mas fora do INSS, do IRRF mensal e do FGTS. */
  ppr: PagamentoPPR | null
  proventos: {
    salario: number
    horasExtrasMedias: number // só quando HE são pagas em folha
    sobreaviso: number
    acionamentoSobreaviso: number
    bancoDeHoras: number
    /** DSR sobre as variáveis pagas no mês (Súmula 172 do TST, Lei 605/49 art. 7º). */
    dsr: number
    /** Sem INSS e sem FGTS; tributável no IR do mês. */
    abonoIndenizatorio: number
    /** PLR/PPR do mês de referência: IR exclusivo (`irPpr`), sem INSS e sem FGTS. */
    ppr: number
  }
  bruto: number
  /** Base do INSS e do FGTS: o bruto sem o abono indenizatório e sem o PPR. */
  baseInss: number
  /** IR exclusivo sobre o PPR do mês (tabela de PLR, acumulado no ano). */
  irPpr: number
  /** Como o DSR do mês foi calculado: base (variáveis) ÷ dias úteis × domingos e feriados. */
  dsr: { sobre: ParametrosSimulacao['dsrSobreVariaveis']; base: number; diasUteis: number; diasDescanso: number }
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
  /** INSS + IRRF do mês (+ IR exclusivo do PPR, quando houver). */
  cargaTributaria: number
  /** Férias no mês: salário proporcional, recibo e quanto viria sem férias. */
  ferias: (FeriasDoMes & { liquidoSemFerias: number }) | null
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
  /** Máximo que dá para vender (padrão: 1/3 dos dias, CLT art. 143). */
  limiteVenda = Math.floor(diasDireito / 3),
): CalculoFerias {
  const vendidos = Math.max(0, Math.min(diasVendidos, limiteVenda, diasDireito))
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

  // HE pagas em folha todo mês: entram como provento pela média mensal.
  const mediaVariaveis = pago ? horas.mediaHorasExcedentesMes * valorHoraExtra : 0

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
  const pprAno = calcularPPRAno(c.pprPorMes)
  const variaveis: VariaveisMes = {
    abonoIndenizatorio: c.abonoPorMes?.[p.mesReferencia - 1] ?? 0,
    ppr: pprAno.find((x) => x.mes === p.mesReferencia) ?? null,
    salarioBase: salarioDoMes(c, p.mesReferencia),
    valorHora,
    valorHoraExtra,
    mediaVariaveis,
    horasSobreaviso: horasSobreavisoDoMes(p.mesReferencia),
    sobreavisoLancado: lancMes?.horasSobreaviso != null,
    banco,
    ferias: null,
  }

  // Variáveis habituais de cada mês, para as médias do 13º e das férias.
  const extras = Array<number>(12).fill(0)
  const extras100 = Array<number>(12).fill(0)
  const extrasDoHolerite = Array<boolean>(12).fill(false)
  for (let m = 1; m <= 12; m++) {
    if (pago) {
      extras[m - 1] = Math.max(0, horas.saldoPorMes[m - 1])
      continue
    }
    // Banco: só as horas pagas (no fechamento ou lançadas do holerite); as compensadas com folga não integram.
    const ciclo = fechamento?.ciclos.find((ci) => ci.mesFechamento === m)
    const lanc = lancamentoDoMes(c, m)
    if (ciclo?.lancado) {
      extras[m - 1] = ciclo.lancado.horasNormal
      extras100[m - 1] = ciclo.lancado.horas100
      extrasDoHolerite[m - 1] = true
    } else if (ciclo) {
      extras[m - 1] = Math.max(0, ciclo.saldoFinal)
    } else if (lanc && (lanc.horasBancoNormal !== null || lanc.horasBanco100 !== null)) {
      extras[m - 1] = lanc.horasBancoNormal ?? 0
      extras100[m - 1] = lanc.horasBanco100 ?? 0
      extrasDoHolerite[m - 1] = true
    }
  }
  const variaveisPorMes: VariaveisDoMes[] = Array.from({ length: 12 }, (_, i) => {
    const vhMes = valorHoraPorMes[i]
    const sob = horasSobreavisoDoMes(i + 1)
    return {
      mes: i + 1,
      horasSobreaviso: r(sob),
      valorSobreaviso: r((sob * vhMes) / 3),
      sobreavisoDoHolerite: lancamentoDoMes(c, i + 1)?.horasSobreaviso != null,
      horasExtras: r(extras[i]),
      horasExtras100: r(extras100[i]),
      valorExtras: r(extras[i] * vhMes * (1 + p.adicionalHoraExtra) + extras100[i] * vhMes * 2),
      extrasDoHolerite: extrasDoHolerite[i],
    }
  })
  const dsr = p.dsrSobreVariaveis
  // DSR (Súmula 172): valor das variáveis do mês ÷ dias úteis × domingos e feriados, em reais.
  const dsrPorMes = variaveisPorMes.map((v, i) =>
    dsr === 'nenhum' ? 0 : ((dsr === 'todas' ? v.valorSobreaviso : 0) + v.valorExtras) * fatorDSR(p.ano, i + 1),
  )
  const variaveisAno: HorasVariaveis = {
    sobreaviso: Array.from({ length: 12 }, (_, i) => horasSobreavisoDoMes(i + 1)),
    extras,
    extras100,
    dsr: dsrPorMes,
  }
  const inicio = primeiroMesNoAno(c.dataAdmissao, p.ano)
  const media = (ate: number, salario: number) =>
    calcularMedia(variaveisAno, { inicio, ate }, salario / divisor, p.adicionalHoraExtra, dsr)

  // Férias programadas: um recibo por período; o mês simulado sabe quantos dias tem de férias.
  const feriasProgramadas = calcularRecibosFerias(c, p.ano, media)
  variaveis.ferias = feriasDoMes(feriasProgramadas, p.mesReferencia)

  // 13º (Lei 4.090/62 e 4.749/65; Decreto 57.155/65): 1ª parcela = metade do salário de
  // outubro + média até outubro; o 13º final usa o salário de dezembro + média até novembro.
  // Tributação exclusiva, na 2ª parcela: deduções legais apenas (sem desconto simplificado).
  const avos = mesesTrabalhadosNoAno(c.dataAdmissao, p.ano)
  const mediaPrimeira = media(10, salarioDoMes(c, 10))
  const media13 = media(11, salarioDoMes(c, 12))
  /** Salário + média de horas + média de valor, proporcionais aos avos (e à metade, na 1ª parcela). */
  const compor = (salario: number, m: MediaVariaveis, fracao: number): Composicao13 => ({
    salario: r(salario * fracao),
    mediaHoras: r(m.valorHoras * fracao),
    mediaValor: r(m.valorDsr * fracao),
  })
  const soma = (x: Composicao13) => x.salario + x.mediaHoras + x.mediaValor
  const composicaoPrimeira = compor(salarioDoMes(c, 10), mediaPrimeira, avos / 12 / 2)
  const composicao13 = compor(salarioDoMes(c, 12), media13, avos / 12)
  const bruto13 = soma(composicao13)
  const primeira = soma(composicaoPrimeira)

  // Férias: salário atual + média das variáveis do ano.
  const mediaFerias = media(12, c.salario)
  const remuneracaoBase = c.salario + mediaFerias.valor
  const inss13 = calcularINSS(bruto13)
  const irrf13 = calcularIRRF(bruto13, { inss: inss13, dependentes: c.dependentes, permitirSimplificado: false })
  const segunda = bruto13 - primeira - inss13 - irrf13.imposto

  const mensal = calcularSalarioMensal(c, p, variaveis)

  // Férias já programadas no ano saem do saldo: o card mostra só o que falta receber.
  const programadasNoAno = feriasProgramadas.filter((x) => x.inicio.startsWith(`${p.ano}-`))
  const diasProgramados = programadasNoAno.reduce((s, x) => s + x.diasGozados + x.diasVendidos, 0)
  const vendidosProgramados = programadasNoAno.reduce((s, x) => s + x.diasVendidos, 0)
  const diasRestantes = Math.max(0, p.diasFeriasDireito - diasProgramados)
  const vendaMaxima = Math.max(0, Math.min(Math.floor(p.diasFeriasDireito / 3) - vendidosProgramados, diasRestantes))
  const ferias = calcularFerias(remuneracaoBase, diasRestantes, p.diasVendidos, c.dependentes, vendaMaxima)
  const semVender = calcularFerias(remuneracaoBase, diasRestantes, 0, c.dependentes)

  return {
    regime: 'CLT',
    horas,
    valorHora: r(valorHora),
    valorHoraExtra: r(valorHoraExtra),
    divisor,
    mediaHorasExtrasMensal: r(mediaVariaveis),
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
    pagamentosDoAno: pagamentosDoAno(p.ano, p.formaPagamento),
    variaveisPorMes,
    pprAno: {
      pagamentos: pprAno,
      bruto: r(pprAno.reduce((a, x) => a + x.bruto, 0)),
      ir: r(pprAno.reduce((a, x) => a + x.ir, 0)),
      liquido: r(pprAno.reduce((a, x) => a + x.liquido, 0)),
    },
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
      mediaPrimeiraParcela: mediaPrimeira,
      media: media13,
      composicaoPrimeiraParcela: composicaoPrimeira,
      composicao: composicao13,
      bruto: r(bruto13),
      primeiraParcela: r(primeira),
      inss: inss13,
      irrf: irrf13,
      segundaParcela: r(segunda),
      liquido: r(primeira + segunda),
    },
    ferias: {
      ...ferias,
      semVender,
      ganhoAoVender: r(ferias.liquido - semVender.liquido),
      media: mediaFerias,
      diasDireito: p.diasFeriasDireito,
      diasProgramados,
      diasRestantes,
      vendaMaxima,
    },
    feriasProgramadas,
    conferenciaHolerite: conferirHolerite(c, p.adicionalHoraExtra, variaveisPorMes, dsrPorMes),
  }
}

/**
 * Conferência do holerite: para cada linha cujo valor pago foi informado, recalcula o devido
 * pelas horas reais (hh:mm convertido em horas decimais: minutos ÷ 60, Súmula 366 do TST) e
 * pelo valor-hora do mês, e compara. O DSR devido é sobre as variáveis devidas, então inclui o
 * reflexo das horas pagas a menos. Todas as linhas são salariais: a diferença também tem FGTS.
 */
function conferirHolerite(
  c: Colaborador,
  adicional: number,
  variaveisPorMes: VariaveisDoMes[],
  dsrPorMes: number[],
): ConferenciaHolerite {
  const meses: ConferenciaMes[] = []
  for (const v of variaveisPorMes) {
    const pago = c.valoresPagosPorMes?.[v.mes - 1]
    if (!pago) continue
    const vh = salarioDoMes(c, v.mes) / (c.horasSemanaisContrato * 5) // divisor 220 (44h) / 200 (40h)
    const candidatas: [LinhaConferencia['linha'], string, number | null, number, number | null][] = [
      ['sobreaviso', 'Sobreaviso', v.horasSobreaviso, v.valorSobreaviso, pago.sobreaviso],
      ['bancoNormal', `Banco de horas ${Math.round(adicional * 100)}%`, v.horasExtras, v.horasExtras * vh * (1 + adicional), pago.bancoNormal],
      ['banco100', 'Banco de horas 100%', v.horasExtras100, v.horasExtras100 * vh * 2, pago.banco100],
      ['dsr', 'DSR', null, dsrPorMes[v.mes - 1], pago.dsr],
    ]
    const linhas = candidatas
      .filter(([, , , , valorPago]) => valorPago !== null)
      .map(([linha, descricao, horas, devido, valorPago]) => ({
        linha,
        descricao,
        horas,
        devido: r(devido),
        pago: valorPago!,
        diferenca: r(r(devido) - valorPago!),
      }))
    if (linhas.length === 0) continue
    const diferenca = r(linhas.reduce((s, l) => s + l.diferenca, 0))
    meses.push({ mes: v.mes, linhas, diferenca, fgts: r(diferenca * ALIQUOTA_FGTS) })
  }
  const total = r(meses.reduce((s, m) => s + m.diferenca, 0))
  return { meses, total, fgts: r(total * ALIQUOTA_FGTS) }
}

/** Recibo de cada período de férias com dias no ano (ou que começa nele). */
function calcularRecibosFerias(
  c: Colaborador,
  ano: number,
  media: (ate: number, salario: number) => MediaVariaveis,
): ReciboFerias[] {
  return (c.feriasProgramadas ?? [])
    .map((f) => ({ f, diasPorMes: diasDeFeriasPorMes(f.inicio, f.dias, ano) }))
    .filter(({ f, diasPorMes }) => f.inicio.startsWith(`${ano}-`) || diasPorMes.some((d) => d > 0))
    .sort((a, b) => a.f.inicio.localeCompare(b.f.inicio))
    .map(({ f, diasPorMes }) => {
      const noAno = f.inicio.startsWith(`${ano}-`)
      const mes = noAno ? Number(f.inicio.slice(5, 7)) : 1
      const salario = salarioDoMes(c, mes)
      // Média dos meses do ano antes do início (no 1º mês do ano, ainda não há média).
      const m = media(noAno ? mes - 1 : 0, salario)
      const base = salario + m.valor
      // A venda já foi validada no cadastro (até 10 dias no período aquisitivo).
      const calc = calcularFerias(base, f.dias + f.diasVendidos, f.diasVendidos, c.dependentes, f.diasVendidos)
      return {
        inicio: f.inicio,
        fim: fimDasFerias(f.inicio, f.dias),
        mes,
        dataPagamento: dataPagamentoFerias(f.inicio),
        diasGozados: calc.diasGozados,
        diasVendidos: calc.diasVendidos,
        salario: r(salario),
        media: m,
        remuneracaoBase: r(base),
        valorFerias: calc.valorFerias,
        tercoFerias: calc.tercoFerias,
        abono: calc.abono,
        tercoAbono: calc.tercoAbono,
        bruto: r(calc.valorFerias + calc.tercoFerias + calc.abono + calc.tercoAbono),
        inss: calc.inss,
        irrf: calc.irrf,
        liquido: calc.liquido,
        diasPorMes,
      }
    })
}

/** Férias que caem no mês (e recibos que começam nele). null = mês sem férias. */
export function feriasDoMes(recibos: ReciboFerias[], mes: number): FeriasDoMes | null {
  const noMes = recibos.filter((x) => x.diasPorMes[mes - 1] > 0)
  const recibosDoMes = recibos.filter((x) => x.mes === mes && x.diasPorMes.some((d) => d > 0))
  if (noMes.length === 0 && recibosDoMes.length === 0) return null
  const diasNoMes = Math.min(30, noMes.reduce((s, x) => s + x.diasPorMes[mes - 1], 0))
  // Parte do recibo que pertence a este mês, pelos dias de descanso nele.
  const parte = (x: ReciboFerias) => (x.diasGozados > 0 ? x.diasPorMes[mes - 1] / x.diasGozados : 0)
  return {
    diasNoMes,
    diasTrabalhados: 30 - diasNoMes,
    valorNoMes: r(noMes.reduce((s, x) => s + (x.valorFerias + x.tercoFerias) * parte(x), 0)),
    inssDoRecibo: r(noMes.reduce((s, x) => s + x.inss * parte(x), 0)),
    periodos: noMes.map((x) => ({ inicio: x.inicio, fim: x.fim, diasNoMes: x.diasPorMes[mes - 1], dataPagamento: x.dataPagamento })),
    recibos: recibosDoMes,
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
  ppr: PagamentoPPR | null
  abonoIndenizatorio: number
  ferias: FeriasDoMes | null
}

export function calcularSalarioMensal(c: Colaborador, p: ParametrosSimulacao, v: VariaveisMes): SalarioMensal {
  const diasSobreaviso = p.diasSobreavisoPorMes[p.mesReferencia - 1] ?? 0
  const horasSobreaviso = v.horasSobreaviso
  const f = v.ferias
  // Mês com férias: salário só dos dias trabalhados (mês comercial de 30 dias); as férias
  // vieram antes, no recibo.
  const salario = f ? (v.salarioBase * f.diasTrabalhados) / 30 : v.salarioBase
  const variaveis = {
    horasExtrasMedias: v.mediaVariaveis,
    sobreaviso: (horasSobreaviso * v.valorHora) / 3,
    acionamentoSobreaviso: p.horasAcionamentoMes * v.valorHoraExtra,
    bancoDeHoras: v.banco.valor,
  }
  // DSR sobre as variáveis do mês (Súmula 172): HE pagas (em folha, acionamentos e banco no
  // fechamento) ÷ dias úteis × domingos e feriados; com 'todas', o sobreaviso também entra.
  const { uteis: diasUteis, descanso: diasDescanso } = diasUteisEDescanso(p.ano, p.mesReferencia)
  const baseDsr =
    p.dsrSobreVariaveis === 'nenhum'
      ? 0
      : variaveis.horasExtrasMedias + variaveis.acionamentoSobreaviso + variaveis.bancoDeHoras +
        (p.dsrSobreVariaveis === 'todas' ? variaveis.sobreaviso : 0)
  const proventos = {
    salario,
    ...variaveis,
    dsr: r((r(baseDsr) / diasUteis) * diasDescanso),
    abonoIndenizatorio: v.abonoIndenizatorio,
    ppr: v.ppr?.bruto ?? 0,
  }
  const bruto = Object.values(proventos).reduce((s, x) => s + x, 0)
  // Abono indenizatório: fora do INSS e do FGTS (Lei 8.212, art. 28 §9º, "e", 7), mas tributável no IR.
  // PPR: fora do INSS, do FGTS e do IRRF mensal (Lei 10.101/2000): tem IR exclusivo próprio.
  const baseInss = bruto - v.abonoIndenizatorio - proventos.ppr
  const irPpr = v.ppr?.ir ?? 0
  // Com férias, o INSS é da competência inteira (salário + férias gozadas no mês, até o teto),
  // menos o que o recibo de férias já reteve sobre esses dias. O IR das férias fica no recibo.
  const inss = f ? r(Math.max(0, calcularINSS(baseInss + f.valorNoMes) - f.inssDoRecibo)) : calcularINSS(baseInss)
  const irrf = calcularIRRF(bruto - proventos.ppr, { inss, dependentes: c.dependentes, permitirSimplificado: true })
  const descontoVA = Math.min(p.descontoValeAlimentacao, p.valeAlimentacao)
  const outrosDescontos = p.descontoConvenioMedico + p.descontoConvenioOdontologico + p.contribuicaoSindical
  const liquido = bruto - inss - irrf.imposto - irPpr - descontoVA - outrosDescontos

  const quintoDiaUtil = quintoDiaUtilAposCompetencia(p.ano, p.mesReferencia)
  const pagamentos: Pagamento[] =
    p.formaPagamento === 'adiantamento'
      ? (() => {
          const adiantamento = salario * PERCENTUAL_ADIANTAMENTO
          return [
            { descricao: `Adiantamento (${Math.round(PERCENTUAL_ADIANTAMENTO * 100)}%)`, data: dataAdiantamento(p.ano, p.mesReferencia), valor: r(adiantamento) },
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
    ppr: v.ppr,
    proventos: {
      salario: r(proventos.salario),
      horasExtrasMedias: r(proventos.horasExtrasMedias),
      sobreaviso: r(proventos.sobreaviso),
      acionamentoSobreaviso: r(proventos.acionamentoSobreaviso),
      bancoDeHoras: r(proventos.bancoDeHoras),
      dsr: proventos.dsr,
      abonoIndenizatorio: r(proventos.abonoIndenizatorio),
      ppr: r(proventos.ppr),
    },
    bruto: r(bruto),
    baseInss: r(baseInss),
    irPpr,
    dsr: { sobre: p.dsrSobreVariaveis, base: r(baseDsr), diasUteis, diasDescanso },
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
    fgts: r((baseInss + (f?.valorNoMes ?? 0)) * ALIQUOTA_FGTS),
    cargaTributaria: r(inss + irrf.imposto + irPpr),
    ferias: f ? { ...f, liquidoSemFerias: calcularSalarioMensal(c, p, { ...v, ferias: null }).liquido } : null,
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
    dsrSobreVariaveis: c.clt?.dsrSobreVariaveis ?? 'horas_extras',
    mesReferencia: new Date().getMonth() + 1,
    formaPagamento: c.clt?.formaPagamento ?? 'integral',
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
