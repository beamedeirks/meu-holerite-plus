import { parametrosIniciais, salarioDoMes, simularCLT, simularPJ } from './simulador.js';
import { LANCAMENTO_VAZIO, type Colaborador, type LancamentoHolerite } from './tipos.js';

/**
 * Reajuste no meio do ano + lançamento do holerite de março (mês de fechamento do banco):
 *   HORAS SOBREAVISO      90:20
 *   BANCO DE HORAS 50%    50:30
 *   BANCO DE HORAS 100%   08:45
 * Salário de R$ 5.500 até junho (R$ 25/h) e R$ 6.600 a partir de julho (R$ 30/h), jornada 44 h.
 * Todos os valores são de exemplo.
 */
const hhmm = (h: number, m: number) => h + m / 60;
const lancamentos: LancamentoHolerite[] = Array.from({ length: 12 }, () => ({ ...LANCAMENTO_VAZIO }));
lancamentos[2] = { horasSobreaviso: hhmm(90, 20), horasBancoNormal: hhmm(50, 30), horasBanco100: hhmm(8, 45) };

const colaboradora: Colaborador = {
  id: 'h',
  nome: 'Holerite',
  email: 'h@exemplo.com',
  cargo: 'Ref',
  regime: 'CLT',
  salario: 6600,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-01-01',
  horasMediasSemanaisPorMes: Array(12).fill(44),
  diasSobreavisoPorMes: Array(12).fill(2),
  salarioPorMes: [5500, 5500, 5500, 5500, 5500, 5500, null, null, null, null, null, null],
  lancamentosPorMes: lancamentos,
  clt: {
    tratamentoHorasExtras: 'banco',
    adicionalHoraExtra: 0.5,
    horasCompensadas: 0,
    periodoFechamentoBanco: 3,
    diaFechamentoBanco: 20,
    mesReferenciaFechamentoBanco: 12,
    formaPagamento: 'adiantamento',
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
    expect(salarioDoMes(colaboradora, 3)).toBe(5500);
    expect(salarioDoMes(colaboradora, 7)).toBe(6600);
    expect(salarioDoMes({ ...colaboradora, salarioPorMes: undefined }, 3)).toBe(6600);
  });

  it('valor-hora, salário-base e adiantamento seguem o mês', () => {
    const mar = simularCLT(colaboradora, params(3));
    expect(mar.valorHora).toBe(25); // 5500 / 220
    expect(mar.mensal.proventos.salario).toBe(5500);
    expect(mar.mensal.salarioDoHistorico).toBe(true);
    expect(mar.mensal.pagamentos[0].valor).toBe(2200); // 40% de 5500
    const ago = simularCLT(colaboradora, params(8));
    expect(ago.mensal.proventos.salario).toBe(6600);
    expect(ago.mensal.salarioDoHistorico).toBe(false);
  });

  it('13º pelo salário de dezembro (+ média das variáveis com o valor-hora de dezembro)', () => {
    const d = simularCLT(colaboradora, params(3)).decimoTerceiro;
    expect(d.media.valorHora).toBe(30); // 6600 / 220
    expect(d.bruto).toBeCloseTo(6600 + d.media.valor, 2);
  });

  it('PJ: faturamento soma o valor de cada mês', () => {
    const pj = simularPJ({ ...colaboradora, regime: 'PJ', clt: undefined }, { ...params(3), aliquotaImpostos: 0 });
    expect(pj.faturamentoAnual).toBe(5500 * 6 + 6600 * 6);
  });
});

describe('lançamento do holerite (março)', () => {
  const mar = simularCLT(colaboradora, params(3)).mensal;

  it('sobreaviso: horas lançadas (90:20) no lugar de dias × 24 h, com o valor-hora de março', () => {
    expect(mar.sobreavisoLancado).toBe(true);
    expect(mar.horasSobreaviso).toBeCloseTo(90.33, 2);
    expect(mar.proventos.sobreaviso).toBe(752.78); // 90,333 × 25 / 3
  });

  it('banco: 50:30 a 50% e 08:45 a 100% no lugar do saldo estimado do ciclo', () => {
    expect(mar.bancoLancado).toMatchObject({ horasNormal: 50.5, horas100: 8.75, valorNormal: 1893.75, valor100: 437.5 });
    expect(mar.proventos.bancoDeHoras).toBe(2331.25);
    // DSR sobre o banco (HE): 2.331,25 ÷ 26 dias úteis × 5 domingos = 448,32
    expect(mar.dsr).toEqual({ sobre: 'horas_extras', base: 2331.25, diasUteis: 26, diasDescanso: 5 });
    expect(mar.proventos.dsr).toBe(448.32);
    expect(mar.bruto).toBe(9032.35); // 5.500 + 752,78 + 2.331,25 + 448,32
  });

  it('DSR sobre todas as variáveis inclui o sobreaviso; "nenhum" zera', () => {
    const todas = simularCLT(colaboradora, { ...params(3), dsrSobreVariaveis: 'todas' }).mensal;
    expect(todas.proventos.dsr).toBe(593.08); // (752,78 + 2.331,25) ÷ 26 × 5
    expect(simularCLT(colaboradora, { ...params(3), dsrSobreVariaveis: 'nenhum' }).mensal.proventos.dsr).toBe(0);
  });

  it('o ciclo de março mostra o lançado e o total do ano usa esse valor', () => {
    const banco = simularCLT(colaboradora, params(3)).bancoDeHoras.fechamento!;
    const ciclo = banco.ciclos.find((c) => c.mesFechamento === 3)!;
    expect(ciclo.lancado).not.toBeNull();
    expect(ciclo.valor).toBe(2331.25);
    expect(banco.totalPagoNoAno).toBe(2331.25); // jornada cumprida nos outros ciclos: saldo zero
    expect(banco.horasPagasNoAno).toBeCloseTo(59.25, 2);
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
    expect(mai.proventos.bancoDeHoras).toBeCloseTo(10 * 25 * 1.5, 2);
  });

  it('sem extras × com extras zera também o que foi lançado', () => {
    const i = simularCLT(colaboradora, params(3)).impactoExtras!;
    expect(i.semExtras.bruto).toBe(5500);
    expect(i.semExtras.proventos.dsr).toBe(0);
    expect(i.brutoExtras).toBe(3532.35); // 752,78 + 2.331,25 + DSR 448,32
  });

  it('projeção de aumento parte do salário do mês simulado', () => {
    const s = simularCLT(colaboradora, { ...params(3), aumentoSalarial: { tipo: 'percentual', valor: 10 } });
    expect(s.projecaoAumento!.aumentoBruto).toBe(550);
    expect(s.projecaoAumento!.projetado.proventos.salario).toBe(6050);
  });
});

describe('datas de pagamento por mês de referência', () => {
  it('cada competência é paga no 5º dia útil do mês seguinte; com adiantamento, também no dia 20', () => {
    const datas = simularCLT(colaboradora, params(3)).pagamentosDoAno;
    expect(datas).toHaveLength(12);
    expect(datas[2]).toEqual({ mes: 3, adiantamento: '2026-03-20', saldo: '2026-04-07' });
    expect(datas[11].saldo).toBe('2027-01-07'); // dezembro cai em janeiro
  });

  it('pagamento integral: sem adiantamento', () => {
    const datas = simularCLT(colaboradora, { ...params(3), formaPagamento: 'integral' }).pagamentosDoAno;
    expect(datas[2]).toEqual({ mes: 3, adiantamento: null, saldo: '2026-04-07' });
  });
});
