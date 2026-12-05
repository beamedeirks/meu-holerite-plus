import { parametrosIniciais, salarioDoMes, simularCLT, simularPJ } from './simulador.js';
import { LANCAMENTO_VAZIO, type Colaborador, type LancamentoHolerite } from './tipos.js';

/**
 * Reajuste no meio do ano + lançamento do holerite de março (mês de fechamento do banco):
 *   17  HORAS SOBREAVISO      95:38
 *   252 BANCO DE HORAS 50%    56:39
 *   253 BANCO DE HORAS 100%   09:15
 * Salário de R$ 5.400 até junho e R$ 5.940 a partir de julho (valores de exemplo), jornada 44 h.
 */
const hhmm = (h: number, m: number) => h + m / 60;
const lancamentos: LancamentoHolerite[] = Array.from({ length: 12 }, () => ({ ...LANCAMENTO_VAZIO }));
lancamentos[2] = { horasSobreaviso: hhmm(95, 38), horasBancoNormal: hhmm(56, 39), horasBanco100: hhmm(9, 15) };

const colaboradora: Colaborador = {
  id: 'h',
  nome: 'Holerite',
  email: 'h@exemplo.com',
  cargo: 'Ref',
  regime: 'CLT',
  salario: 5940,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-01-01',
  horasMediasSemanaisPorMes: Array(12).fill(44),
  diasSobreavisoPorMes: Array(12).fill(2),
  salarioPorMes: [5400, 5400, 5400, 5400, 5400, 5400, null, null, null, null, null, null],
  lancamentosPorMes: lancamentos,
  clt: {
    tratamentoHorasExtras: 'banco',
    adicionalHoraExtra: 0.5,
    horasCompensadas: 0,
    periodoFechamentoBanco: 3,
    diaFechamentoBanco: 20,
    mesReferenciaFechamentoBanco: 12,
    formaPagamento: 'adiantamento',
    percentualAdiantamento: 0.4,
    horasPorDiaSobreaviso: 24,
    valeAlimentacao: 0,
    descontoValeAlimentacao: 0,
    descontoConvenioMedico: 0,
    descontoConvenioOdontologico: 0,
    contribuicaoSindical: 13,
  },
};
const params = (mes: number) => ({ ...parametrosIniciais(colaboradora, 2026), mesReferencia: mes });

describe('salário por mês (reajuste no meio do ano)', () => {
  it('cada mês usa o salário da época; sem histórico, o atual', () => {
    expect(salarioDoMes(colaboradora, 3)).toBe(5400);
    expect(salarioDoMes(colaboradora, 7)).toBe(5940);
    expect(salarioDoMes({ ...colaboradora, salarioPorMes: undefined }, 3)).toBe(5940);
  });

  it('valor-hora, salário-base e adiantamento seguem o mês', () => {
    const mar = simularCLT(colaboradora, params(3));
    expect(mar.valorHora).toBeCloseTo(24.55, 2); // 5400 / 220
    expect(mar.mensal.proventos.salario).toBe(5400);
    expect(mar.mensal.salarioDoHistorico).toBe(true);
    expect(mar.mensal.pagamentos[0].valor).toBe(2160); // 40% de 5400
    const ago = simularCLT(colaboradora, params(8));
    expect(ago.mensal.proventos.salario).toBe(5940);
    expect(ago.mensal.salarioDoHistorico).toBe(false);
  });

  it('13º pelo salário de dezembro', () => {
    expect(simularCLT(colaboradora, params(3)).decimoTerceiro.bruto).toBe(5940);
  });

  it('PJ: faturamento soma o valor de cada mês', () => {
    const pj = simularPJ({ ...colaboradora, regime: 'PJ', clt: undefined }, { ...params(3), aliquotaImpostos: 0 });
    expect(pj.faturamentoAnual).toBe(5400 * 6 + 5940 * 6);
  });
});

describe('lançamento do holerite (março)', () => {
  const mar = simularCLT(colaboradora, params(3)).mensal;

  it('sobreaviso: horas lançadas (95:38) no lugar de dias × 24 h, com o valor-hora de março', () => {
    expect(mar.sobreavisoLancado).toBe(true);
    expect(mar.horasSobreaviso).toBeCloseTo(95.63, 2);
    expect(mar.proventos.sobreaviso).toBe(782.45); // 95,633 × (5400/220) / 3
  });

  it('banco: 56:39 a 50% e 09:15 a 100% no lugar do saldo estimado do ciclo', () => {
    expect(mar.bancoLancado).toMatchObject({ horasNormal: 56.65, horas100: 9.25, valorNormal: 2085.75, valor100: 454.09 });
    expect(mar.proventos.bancoDeHoras).toBe(2539.84);
    expect(mar.bruto).toBe(5400 + 782.45 + 2539.84);
  });

  it('o ciclo de março mostra o lançado e o total do ano usa esse valor', () => {
    const banco = simularCLT(colaboradora, params(3)).bancoDeHoras.fechamento!;
    const ciclo = banco.ciclos.find((c) => c.mesFechamento === 3)!;
    expect(ciclo.lancado).not.toBeNull();
    expect(ciclo.valor).toBe(2539.84);
    expect(banco.totalPagoNoAno).toBe(2539.84); // jornada cumprida nos outros ciclos: saldo zero
    expect(banco.horasPagasNoAno).toBeCloseTo(65.9, 2);
  });

  it('mês sem lançamento continua estimado', () => {
    const abr = simularCLT(colaboradora, params(4)).mensal;
    expect(abr.sobreavisoLancado).toBe(false);
    expect(abr.horasSobreaviso).toBe(48); // 2 dias × 24 h
    expect(abr.bancoLancado).toBeNull();
  });

  it('banco lançado fora do mês de fechamento também entra no salário', () => {
    const l = lancamentos.map((x) => ({ ...x }));
    l[4] = { ...LANCAMENTO_VAZIO, horasBancoNormal: 10 };
    const mai = simularCLT({ ...colaboradora, lancamentosPorMes: l }, params(5)).mensal;
    expect(mai.proventos.bancoDeHoras).toBeCloseTo(10 * (5400 / 220) * 1.5, 2);
  });

  it('sem extras × com extras zera também o que foi lançado', () => {
    const i = simularCLT(colaboradora, params(3)).impactoExtras!;
    expect(i.semExtras.bruto).toBe(5400);
    expect(i.brutoExtras).toBe(782.45 + 2539.84);
  });

  it('projeção de aumento parte do salário do mês simulado', () => {
    const s = simularCLT(colaboradora, { ...params(3), aumentoSalarial: { tipo: 'percentual', valor: 10 } });
    expect(s.projecaoAumento!.aumentoBruto).toBe(540);
    expect(s.projecaoAumento!.projetado.proventos.salario).toBe(5940);
  });
});
