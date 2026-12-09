import { calcularIRPLR, irTabelaPLR } from './impostos.js';
import { calcularPPRAno, parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador } from './tipos.js';

describe('IR exclusivo da PLR/PPR (tabela desde maio/2025)', () => {
  it('isento até R$ 8.214,40', () => {
    expect(irTabelaPLR(8214.4)).toBe(0);
    expect(irTabelaPLR(8300)).toBe(6.42); // 8300 × 7,5% − 616,08
  });

  it('faixas de 15%, 22,5% e 27,5%', () => {
    expect(irTabelaPLR(10000)).toBe(139.75); // 1500 − 1360,25
    expect(irTabelaPLR(15000)).toBe(1027.22); // 3375 − 2347,78
    expect(irTabelaPLR(20000)).toBe(2333.2); // 5500 − 3166,80
  });

  it('segundo pagamento no ano: IR sobre o acumulado menos o já retido', () => {
    expect(calcularIRPLR(6000, 0)).toBe(0);
    expect(calcularIRPLR(6000, 6000)).toBe(439.75); // IR de 12.000 (1800 − 1360,25) − IR de 6.000 (0)
  });

  it('cada pagamento do ano carrega o que já foi pago antes', () => {
    const ppr = Array(12).fill(0);
    ppr[2] = 6000; // março
    ppr[7] = 6000; // agosto
    expect(calcularPPRAno(ppr)).toEqual([
      { mes: 3, bruto: 6000, pagoAntesNoAno: 0, ir: 0, liquido: 6000 },
      { mes: 8, bruto: 6000, pagoAntesNoAno: 6000, ir: 439.75, liquido: 5560.25 },
    ]);
  });
});

describe('PPR no salário do mês', () => {
  const ppr = Array(12).fill(0);
  ppr[2] = 10000;
  const c: Colaborador = {
    id: 'p',
    nome: 'P',
    email: 'p@exemplo.com',
    cargo: 'P',
    regime: 'CLT',
    salario: 6200,
    horasSemanaisContrato: 44,
    dependentes: 0,
    dataAdmissao: '2020-01-01',
    horasMediasSemanaisPorMes: Array(12).fill(44),
    diasSobreavisoPorMes: Array(12).fill(0),
    pprPorMes: ppr,
    clt: {
      tratamentoHorasExtras: 'banco',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 0,
      periodoFechamentoBanco: 3,
      diaFechamentoBanco: 20,
      mesReferenciaFechamentoBanco: 12,
      formaPagamento: 'integral',
      horasPorDiaSobreaviso: 24,
      valeAlimentacao: 0,
      descontoValeAlimentacao: 0,
      descontoConvenioMedico: 0,
      descontoConvenioOdontologico: 0,
      contribuicaoSindical: 0,
    },
  };
  const mar = (col: Colaborador) => simularCLT(col, { ...parametrosIniciais(col, 2026), mesReferencia: 3 });

  it('é provento do mês: entra no bruto, mas não mexe no INSS, no IRRF mensal nem no FGTS', () => {
    const com = mar(c).mensal;
    const sem = mar({ ...c, pprPorMes: undefined }).mensal;
    expect(com.proventos.ppr).toBe(10000);
    expect(com.bruto).toBe(sem.bruto + 10000);
    expect(com.baseInss).toBe(sem.baseInss);
    expect(com.inss).toBe(sem.inss);
    expect(com.irrf.imposto).toBe(sem.irrf.imposto);
    expect(com.fgts).toBe(sem.fgts);
  });

  it('IR exclusivo desconta no mês; o líquido e o pagamento do mês já incluem o PPR', () => {
    const com = mar(c).mensal;
    const sem = mar({ ...c, pprPorMes: undefined }).mensal;
    expect(com.ppr).toMatchObject({ bruto: 10000, ir: 139.75, liquido: 9860.25 });
    expect(com.irPpr).toBe(139.75);
    expect(com.liquido).toBeCloseTo(sem.liquido + 9860.25, 2);
    expect(com.cargaTributaria).toBeCloseTo(sem.cargaTributaria + 139.75, 2);
    expect(com.pagamentos).toEqual([{ descricao: 'Salário integral', data: '2026-04-07', valor: com.liquido }]);
  });

  it('resumo do ano e meses sem PPR', () => {
    const s = mar(c);
    expect(s.pprAno).toMatchObject({ bruto: 10000, ir: 139.75, liquido: 9860.25 });
    expect(simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: 4 }).mensal.ppr).toBeNull();
  });

  it('PPR não conta como extra no "sem extras × com extras"', () => {
    expect(mar(c).impactoExtras).toBeNull();
  });
});
