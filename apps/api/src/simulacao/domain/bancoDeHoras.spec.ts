import { calcularBancoDeHoras, mesesDeFechamento } from './bancoDeHoras.js';
import { parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador } from './tipos.js';

// Jornada 40 h e média de 44 h todo mês → +4 h/semana × 52/12 = 17,33 h por mês.
const SALDO_MES = 17.33;
const fonte = { ano: 2026, saldoPorMes: Array(12).fill(SALDO_MES) };
const trimestralDia20 = { periodoMeses: 3 as const, dia: 20, mesReferencia: 12 };
// valor-hora R$ 20 + 50% → hora extra R$ 30
const opcoes = { valorHoraPorMes: Array(12).fill(20), adicional: 0.5, horasCompensadas: 0, mesCompensacao: 12 };

describe('meses de fechamento', () => {
  it('3 em 3 meses a partir de dezembro', () => {
    expect(mesesDeFechamento(trimestralDia20)).toEqual([3, 6, 9, 12]);
  });
  it('6 em 6 meses', () => {
    expect(mesesDeFechamento({ periodoMeses: 6, dia: 20, mesReferencia: 12 })).toEqual([6, 12]);
    expect(mesesDeFechamento({ periodoMeses: 6, dia: 20, mesReferencia: 1 })).toEqual([1, 7]);
  });
});

describe('ciclos do banco de horas', () => {
  const b = calcularBancoDeHoras(fonte, trimestralDia20, opcoes);
  const dez = b.ciclos.find((c) => c.mesFechamento === 12)!;
  const mar = b.ciclos.find((c) => c.mesFechamento === 3)!;

  it('ciclo de 21/set a 20/dez, com meses cortados proporcionais aos dias', () => {
    expect(dez.inicio).toBe('2026-09-21');
    expect(dez.fim).toBe('2026-12-20');
    // set 10/30 + out + nov + dez 20/31
    expect(dez.saldoHoras).toBeCloseTo(SALDO_MES * (10 / 30 + 2 + 20 / 31), 2);
    expect(dez.valor).toBeCloseTo(dez.saldoHoras * 30, 1);
  });

  it('fechamento de 20/dez cai no pagamento de janeiro (5º dia útil)', () => {
    expect(dez.dataPagamento).toBe('2027-01-07');
    expect(mar.dataPagamento).toBe('2026-04-07');
  });

  it('ciclo que começa no ano anterior: sem registro, considera a jornada e avisa', () => {
    expect(mar.inicio).toBe('2025-12-21');
    expect(mar.semDadosAnoAnterior).toBe(true);
    expect(mar.saldoHoras).toBeCloseTo(SALDO_MES * (2 + 20 / 31), 2);

    const comAnterior = calcularBancoDeHoras(
      { ...fonte, saldoPorMesAnoAnterior: Array(12).fill(SALDO_MES) },
      trimestralDia20,
      opcoes,
    ).ciclos[0];
    expect(comAnterior.semDadosAnoAnterior).toBe(false);
    expect(comAnterior.saldoHoras).toBeCloseTo(SALDO_MES * (11 / 31 + 2 + 20 / 31), 2);
  });

  it('horas depois do último fechamento vão para o próximo (20/mar do ano seguinte)', () => {
    expect(b.emAberto).toMatchObject({ inicio: '2026-12-21', fim: '2026-12-31', proximoFechamento: '2027-03-20' });
    expect(b.emAberto.horas).toBeCloseTo((SALDO_MES * 11) / 31, 2);
  });

  it('compensações abatem o ciclo atual e saldo negativo não gera pagamento', () => {
    const comp = calcularBancoDeHoras(fonte, trimestralDia20, { ...opcoes, horasCompensadas: 10 });
    const d = comp.ciclos.find((c) => c.mesFechamento === 12)!;
    expect(d.horasCompensadas).toBe(10);
    expect(d.saldoFinal).toBeCloseTo(dez.saldoHoras - 10, 2);
    expect(comp.ciclos.find((c) => c.mesFechamento === 9)!.horasCompensadas).toBe(0);

    const negativo = calcularBancoDeHoras({ ano: 2026, saldoPorMes: Array(12).fill(-5) }, trimestralDia20, opcoes);
    expect(negativo.ciclos.every((c) => c.saldoFinal < 0 && c.valor === 0)).toBe(true);
    expect(negativo.totalPagoNoAno).toBe(0);
  });

  it('dia de fechamento maior que o mês usa o último dia', () => {
    const fev = calcularBancoDeHoras(fonte, { periodoMeses: 3, dia: 31, mesReferencia: 2 }, opcoes).ciclos[0];
    expect(fev.mesFechamento).toBe(2);
    expect(fev.fim).toBe('2026-02-28');
  });

  it('total do ano soma os quatro fechamentos', () => {
    expect(b.totalPagoNoAno).toBeCloseTo(b.ciclos.reduce((s, c) => s + c.valor, 0), 2);
  });
});

describe('banco de horas na simulação CLT', () => {
  const c: Colaborador = {
    id: 't',
    nome: 'T',
    email: 't@t.com',
    cargo: 'T',
    regime: 'CLT',
    salario: 4000,
    horasSemanaisContrato: 40,
    dependentes: 0,
    dataAdmissao: '2020-01-01',
    horasMediasSemanaisPorMes: Array(12).fill(44),
    diasSobreavisoPorMes: Array(12).fill(0),
    clt: {
      tratamentoHorasExtras: 'banco',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 0,
      periodoFechamentoBanco: 3,
      diaFechamentoBanco: 20,
      mesReferenciaFechamentoBanco: 12,
      formaPagamento: 'integral',
      percentualAdiantamento: 0.4,
      horasPorDiaSobreaviso: 24,
      valeAlimentacao: 0,
      descontoValeAlimentacao: 0,
      descontoConvenioMedico: 0,
      descontoConvenioOdontologico: 0,
      contribuicaoSindical: 0,
    },
  };

  it('no mês de fechamento, o saldo do ciclo entra no salário', () => {
    const dez = simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: 12 });
    const ciclo = dez.bancoDeHoras.fechamento!.ciclos.find((x) => x.mesFechamento === 12)!;
    // 4000 / 200 = R$ 20/h → hora extra R$ 30
    expect(dez.mensal.proventos.bancoDeHoras).toBeCloseTo(ciclo.saldoFinal * 30, 1);
    expect(dez.mensal.pagamentos[0].data).toBe('2027-01-07');
  });

  it('fora do mês de fechamento, não entra banco no salário', () => {
    const nov = simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: 11 });
    expect(nov.mensal.proventos.bancoDeHoras).toBe(0);
  });

  it('horas extras pagas em folha não usam ciclos', () => {
    const pago = simularCLT(c, { ...parametrosIniciais(c, 2026), tratamentoHorasExtras: 'pago' });
    expect(pago.bancoDeHoras.fechamento).toBeNull();
    expect(pago.mediaVariaveis).toBeGreaterThan(0);
  });
});
