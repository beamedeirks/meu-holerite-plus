import { dataPagamentoFerias, diasDeFeriasPorMes, fimDasFerias } from './calendario.js';
import { parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador, PeriodoFerias } from './tipos.js';

/**
 * Férias programadas (valores de exemplo, conferidos à mão com as tabelas de 2026).
 * Salário R$ 6.000, sem dependentes, sem variáveis e sem descontos além dos impostos.
 * Mês normal: INSS 641,51, IR 385,10, líquido 4.973,39.
 */
const base: Colaborador = {
  id: 'f',
  nome: 'F',
  email: 'f@exemplo.com',
  cargo: 'F',
  regime: 'CLT',
  salario: 6000,
  horasSemanaisContrato: 44,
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
    formaPagamento: 'adiantamento',
    horasPorDiaSobreaviso: 24,
    valeAlimentacao: 0,
    descontoValeAlimentacao: 0,
    descontoConvenioMedico: 0,
    descontoConvenioOdontologico: 0,
    contribuicaoSindical: 0,
  },
};
const com = (ferias: PeriodoFerias[]) => ({ ...base, feriasProgramadas: ferias });
const mes = (c: Colaborador, m: number) => simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: m });

describe('datas das férias', () => {
  it('fim, dias por mês e pagamento até 2 dias antes (antecipa se não for dia útil)', () => {
    expect(fimDasFerias('2026-04-20', 20)).toBe('2026-05-09');
    expect(diasDeFeriasPorMes('2026-04-20', 20, 2026).slice(3, 5)).toEqual([11, 9]);
    expect(dataPagamentoFerias('2026-04-01')).toBe('2026-03-30'); // segunda
    expect(dataPagamentoFerias('2026-03-03')).toBe('2026-02-28'); // 01/03 é domingo → sábado
    expect(diasDeFeriasPorMes('2026-12-21', 20, 2026)[11]).toBe(11); // o que passa para 2027 não conta
  });
});

describe('30 dias de férias em abril', () => {
  const c = com([{ inicio: '2026-04-01', dias: 30, diasVendidos: 0 }]);

  it('recibo: férias 6.000 + 1/3 2.000; INSS 921,51 e IR 1.037,85 no próprio recibo', () => {
    const [rec] = mes(c, 4).feriasProgramadas;
    expect(rec).toMatchObject({ mes: 4, fim: '2026-04-30', dataPagamento: '2026-03-30', diasGozados: 30 });
    expect(rec).toMatchObject({ valorFerias: 6000, tercoFerias: 2000, abono: 0, bruto: 8000, inss: 921.51 });
    expect(rec.irrf.imposto).toBe(1037.85);
    expect(rec.liquido).toBe(6040.64);
  });

  it('salário de abril: nenhum dia trabalhado; o INSS da competência já saiu no recibo', () => {
    const m = mes(c, 4).mensal;
    expect(m.ferias).toMatchObject({ diasNoMes: 30, diasTrabalhados: 0, valorNoMes: 8000, inssDoRecibo: 921.51 });
    expect(m.proventos.salario).toBe(0);
    expect(m.inss).toBe(0);
    expect(m.irrf.imposto).toBe(0);
    expect(m.liquido).toBe(0);
    expect(m.fgts).toBe(640); // 8% de férias + 1/3
    expect(m.ferias!.liquidoSemFerias).toBe(4973.39);
    expect(m.ferias!.recibos).toHaveLength(1);
    expect(m.pagamentos[0].valor).toBe(0); // sem adiantamento: não há salário no mês
  });

  it('meses sem férias não mudam', () => {
    const m = mes(c, 5).mensal;
    expect(m.ferias).toBeNull();
    expect(m.liquido).toBe(4973.39);
  });
});

describe('20 dias + 10 vendidos, de 20/04 a 09/05', () => {
  const c = com([{ inicio: '2026-04-20', dias: 20, diasVendidos: 10 }]);

  it('recibo: abono e 1/3 sem INSS e sem IR', () => {
    const [rec] = mes(c, 4).feriasProgramadas;
    expect(rec).toMatchObject({ valorFerias: 4000, tercoFerias: 1333.33, abono: 2000, tercoAbono: 666.67, inss: 548.18 });
    expect(rec.irrf.imposto).toBe(122.45);
    expect(rec.liquido).toBe(7329.37);
    expect(rec.dataPagamento).toBe('2026-04-18'); // sábado conta como dia útil
    expect(rec.diasPorMes.slice(3, 5)).toEqual([11, 9]);
  });

  it('abril: 19 dias trabalhados; INSS da competência menos a parte do recibo', () => {
    const m = mes(c, 4).mensal;
    expect(m.ferias).toMatchObject({ diasNoMes: 11, diasTrabalhados: 19, valorNoMes: 2933.33, inssDoRecibo: 301.5 });
    expect(m.proventos.salario).toBe(3800);
    expect(m.inss).toBe(442.68); // INSS(3.800 + 2.933,33) − 301,50
    expect(m.irrf.imposto).toBe(0);
    expect(m.liquido).toBe(3357.32);
    expect(m.fgts).toBe(538.67);
    expect(m.pagamentos[0].valor).toBe(1520); // 40% de 3.800
  });

  it('maio: o restante das férias (9 dias), sem recibo novo', () => {
    const m = mes(c, 5).mensal;
    expect(m.ferias).toMatchObject({ diasNoMes: 9, diasTrabalhados: 21, valorNoMes: 2400, inssDoRecibo: 246.68 });
    expect(m.ferias!.recibos).toHaveLength(0);
    expect(m.inss).toBe(478.83);
    expect(m.liquido).toBe(3721.17);
  });
});

describe('recibo com média das variáveis', () => {
  it('base = salário do mês de início + média dos meses anteriores do ano', () => {
    const c = { ...com([{ inicio: '2026-07-01', dias: 30, diasVendidos: 0 }]), diasSobreavisoPorMes: Array(12).fill(1) };
    const [rec] = mes(c, 7).feriasProgramadas;
    expect(rec.media.meses).toBe(6); // jan a jun
    expect(rec.remuneracaoBase).toBeCloseTo(6000 + rec.media.valor, 2);
    expect(rec.media.valor).toBeGreaterThan(0);
  });

  it('férias em janeiro: ainda sem média no ano', () => {
    const c = { ...com([{ inicio: '2026-01-05', dias: 15, diasVendidos: 0 }]), diasSobreavisoPorMes: Array(12).fill(1) };
    expect(mes(c, 1).feriasProgramadas[0].media.valor).toBe(0);
  });
});

describe('card Férias: saldo depois das programadas', () => {
  const sim = (ferias: PeriodoFerias[], diasVendidos = 0) =>
    simularCLT(com(ferias), { ...parametrosIniciais(com(ferias), 2026), mesReferencia: 2, diasVendidos }).ferias;

  it('15 dias programados: calcula só os 15 restantes', () => {
    const f = sim([{ inicio: '2026-04-06', dias: 15, diasVendidos: 0 }]);
    expect(f).toMatchObject({ diasDireito: 30, diasProgramados: 15, diasRestantes: 15, diasGozados: 15, vendaMaxima: 10 });
    expect(f.valorFerias).toBe(3000); // 6.000 ÷ 30 × 15
    expect(f.tercoFerias).toBe(1000);
  });

  it('venda: 1/3 do direito menos o que já foi vendido', () => {
    const f = sim([{ inicio: '2026-04-06', dias: 15, diasVendidos: 5 }], 10);
    expect(f).toMatchObject({ diasRestantes: 10, vendaMaxima: 5, diasVendidos: 5, diasGozados: 5 });
  });

  it('tudo programado: nada a receber', () => {
    const f = sim([{ inicio: '2026-04-06', dias: 20, diasVendidos: 10 }]);
    expect(f).toMatchObject({ diasRestantes: 0, diasGozados: 0, liquido: 0 });
  });

  it('sem férias programadas, continua com os 30 dias', () => {
    expect(sim([])).toMatchObject({ diasProgramados: 0, diasRestantes: 30, diasGozados: 30 });
  });
});
