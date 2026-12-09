import { calcularINSS, calcularIRRF } from './impostos.js';
import { calcularFerias, mesesTrabalhadosNoAno, parametrosIniciais, simularCLT, simularPJ } from './simulador.js';
import type { Colaborador } from './tipos.js';

const base: Colaborador = {
  id: 't',
  nome: 'Teste',
  email: 't@t.com',
  cargo: 'Teste',
  regime: 'CLT',
  salario: 7500,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-01-01',
  horasMediasSemanaisPorMes: [45, 46, 48, 44, 47, 50, 44, 46, 49, 48, 47, 44],
  diasSobreavisoPorMes: Array(12).fill(0),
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

describe('INSS', () => {
  it('é progressivo por faixa', () => {
    expect(calcularINSS(7500)).toBe(851.51);
  });
  it('respeita o teto', () => {
    expect(calcularINSS(10000)).toBe(988.09);
    expect(calcularINSS(20000)).toBe(988.09);
  });
});

describe('IRRF', () => {
  it('usa o desconto simplificado quando é mais vantajoso', () => {
    const r = calcularIRRF(3000, { inss: calcularINSS(3000), dependentes: 0, permitirSimplificado: true });
    expect(r.usouSimplificado).toBe(true);
    expect(r.imposto).toBe(0);
  });
  it('zera o imposto até R$ 5.000 (Lei 15.270/2025)', () => {
    const r = calcularIRRF(5000, { inss: calcularINSS(5000), dependentes: 0, permitirSimplificado: true });
    expect(r.impostoTabela).toBeGreaterThan(0);
    expect(r.imposto).toBe(0);
  });
  it('aplica redução parcial entre R$ 5.000 e R$ 7.350', () => {
    const r = calcularIRRF(6000, { inss: calcularINSS(6000), dependentes: 0, permitirSimplificado: true });
    expect(r.reducao).toBe(179.75);
    expect(r.imposto).toBe(385.1);
  });
  it('não reduz acima de R$ 7.350', () => {
    const r = calcularIRRF(10000, { inss: calcularINSS(10000), dependentes: 0, permitirSimplificado: true });
    expect(r.reducao).toBe(0);
    expect(r.imposto).toBe(1569.55);
  });
});

describe('avos do 13º', () => {
  it('conta o mês de admissão com 15 dias ou mais', () => {
    expect(mesesTrabalhadosNoAno('2026-04-10', 2026)).toBe(9);
    expect(mesesTrabalhadosNoAno('2026-04-20', 2026)).toBe(8);
    expect(mesesTrabalhadosNoAno('2025-07-01', 2026)).toBe(12);
    expect(mesesTrabalhadosNoAno('2027-01-01', 2026)).toBe(0);
  });
});

describe('férias', () => {
  it('abono pecuniário e seu 1/3 não sofrem INSS nem IR', () => {
    const f = calcularFerias(3000, 30, 10, 0);
    expect(f.diasGozados).toBe(20);
    expect(f.abono).toBe(1000);
    expect(f.tercoAbono).toBeCloseTo(333.33, 2);
    expect(f.inss).toBe(calcularINSS(2000 + 2000 / 3));
    expect(f.liquido).toBeCloseTo(4000 - f.inss - f.irrf.imposto, 1);
  });
  it('limita a venda a 1/3 dos dias', () => {
    expect(calcularFerias(3000, 30, 15, 0).diasVendidos).toBe(10);
    expect(calcularFerias(3000, 18, 10, 0).diasVendidos).toBe(6);
  });
});

describe('simulação CLT', () => {
  it('horas do banco compensadas com folga não integram 13º/férias', () => {
    // jornada cumprida todo mês: nenhum fechamento paga, então não há média
    const c = { ...base, horasMediasSemanaisPorMes: Array(12).fill(44) };
    const s = simularCLT(c, parametrosIniciais(c, 2026));
    expect(s.divisor).toBe(220);
    expect(s.decimoTerceiro.media.valor).toBe(0);
    expect(s.decimoTerceiro.bruto).toBe(7500);
    expect(s.decimoTerceiro.primeiraParcela).toBe(3750);
  });

  it('banco pago no fechamento integra a média do 13º e das férias', () => {
    const s = simularCLT(base, parametrosIniciais(base, 2026));
    expect(s.horas.horasExcedentesAno).toBeCloseTo(130, 1);
    expect(s.decimoTerceiro.media.horasExtras).toBeGreaterThan(0);
    expect(s.decimoTerceiro.bruto).toBeCloseTo(7500 + s.decimoTerceiro.media.valor, 2);
    expect(s.remuneracaoBase).toBeCloseTo(7500 + s.ferias.media.valor, 2);
  });

  it('horas extras pagas em folha integram a média de 13º e férias', () => {
    const p = { ...parametrosIniciais(base, 2026), tratamentoHorasExtras: 'pago' as const };
    const s = simularCLT(base, p);
    expect(s.mediaHorasExtrasMensal).toBeGreaterThan(0);
    expect(s.decimoTerceiro.media.valor).toBeGreaterThan(0);
    expect(s.decimoTerceiro.bruto).toBeCloseTo(7500 + s.decimoTerceiro.media.valor, 2);
  });

  it('13º proporcional para quem entrou no ano', () => {
    const c = { ...base, dataAdmissao: '2026-04-10' };
    const s = simularCLT(c, parametrosIniciais(c, 2026));
    expect(s.decimoTerceiro.avos).toBe(9);
    expect(s.decimoTerceiro.media.meses).toBe(8); // média de abr a nov
    expect(s.decimoTerceiro.bruto).toBeCloseTo(((7500 + s.decimoTerceiro.media.valor) * 9) / 12, 2);
  });

  it('compara vender ou não as férias', () => {
    const p = { ...parametrosIniciais(base, 2026), diasVendidos: 10 };
    const s = simularCLT(base, p);
    expect(s.ferias.ganhoAoVender).toBeGreaterThan(0);
  });
});

describe('simulação PJ', () => {
  it('calcula provisão equivalente a 13º e férias', () => {
    const c: Colaborador = {
      ...base,
      regime: 'PJ',
      salario: 12000,
      clt: undefined,
      pj: { aliquotaImpostos: 0.06, diasRecessoRemunerado: 10, pagaHoraExcedente: false },
    };
    const s = simularPJ(c, parametrosIniciais(c, 2026));
    expect(s.provisaoMensal.decimoTerceiro).toBe(1000);
    expect(s.provisaoMensal.ferias).toBeCloseTo(1333.33, 2);
    expect(s.horasExcedentes.valor).toBe(0);
    expect(s.recessoRemunerado.valor).toBe(4000);
    expect(s.faturamentoAnual).toBe(144000);
  });
});

describe('salário mensal (CLT)', () => {
  const c: Colaborador = {
    ...base,
    salario: 4400,
    // sem horas extras: o mês 3 é de fechamento do banco e não deve somar nada
    horasMediasSemanaisPorMes: Array(12).fill(44),
    clt: {
      ...base.clt!,
      formaPagamento: 'integral',
      valeAlimentacao: 800,
      descontoValeAlimentacao: 40,
    },
  };
  const p0 = { ...parametrosIniciais(c, 2026), mesReferencia: 3 };

  it('sobreaviso: dias do mês × 24 h × 1/3 da hora normal; acionamento como hora extra', () => {
    // 4400 / 220 = R$ 20/h → sobreaviso R$ 6,67/h, hora extra R$ 30/h
    const dias = [2, 4, 5, 2, 7, 2, 3, 4, 2, 6, 2, 3];
    const s = simularCLT(c, { ...p0, diasSobreavisoPorMes: dias, horasAcionamentoMes: 2 });
    // março: 5 dias × 24 h = 120 h × 20 / 3 = 800
    expect(s.mensal.diasSobreaviso).toBe(5);
    expect(s.mensal.horasSobreaviso).toBe(120);
    expect(s.mensal.proventos.sobreaviso).toBe(800);
    expect(s.mensal.proventos.acionamentoSobreaviso).toBe(60);
    // DSR sobre o acionamento (HE): 60 ÷ 26 dias úteis × 5 domingos de março = 11,54
    expect(s.mensal.proventos.dsr).toBe(11.54);
    expect(s.mensal.bruto).toBe(5271.54);
    // ano: 42 dias × 24 h = 1008 h × 20 / 3
    expect(s.sobreavisoAno).toEqual({ dias: 42, horas: 1008, valor: 6720 });
    // maio (7 dias) paga mais que março
    const maio = simularCLT(c, { ...p0, mesReferencia: 5, diasSobreavisoPorMes: dias });
    expect(maio.mensal.proventos.sobreaviso).toBeCloseTo(1120, 2);
  });

  it('horas por dia de sobreaviso configuráveis', () => {
    const s = simularCLT(c, { ...p0, diasSobreavisoPorMes: Array(12).fill(2), horasPorDiaSobreaviso: 12 });
    expect(s.mensal.horasSobreaviso).toBe(24);
    expect(s.mensal.proventos.sobreaviso).toBe(160);
  });

  it('desconta o vale-alimentação e soma o benefício à parte', () => {
    const s = simularCLT(c, p0);
    expect(s.mensal.descontoValeAlimentacao).toBe(40);
    expect(s.mensal.liquido).toBeCloseTo(s.mensal.bruto - s.mensal.inss - s.mensal.irrf.imposto - 40, 2);
    expect(s.mensal.totalComBeneficios).toBeCloseTo(s.mensal.liquido + 800, 2);
  });

  it('convênios e contribuição sindical saem do líquido sem mexer nos impostos', () => {
    const sem = simularCLT(c, p0);
    const com = simularCLT(c, { ...p0, descontoConvenioMedico: 250, descontoConvenioOdontologico: 35.5, contribuicaoSindical: 44 });
    expect(com.mensal.inss).toBe(sem.mensal.inss);
    expect(com.mensal.irrf.imposto).toBe(sem.mensal.irrf.imposto);
    expect(com.mensal.descontoConvenioMedico).toBe(250);
    expect(com.mensal.descontoConvenioOdontologico).toBe(35.5);
    expect(com.mensal.contribuicaoSindical).toBe(44);
    expect(com.mensal.liquido).toBeCloseTo(sem.mensal.liquido - 329.5, 2);
  });

  it('com adiantamento, os descontos caem no saldo do 5º dia útil', () => {
    const s = simularCLT(c, { ...p0, formaPagamento: 'adiantamento', descontoConvenioMedico: 200 });
    const [adiant, saldo] = s.mensal.pagamentos;
    expect(adiant.valor).toBe(1760);
    expect(saldo.valor).toBeCloseTo(s.mensal.liquido - 1760, 2);
  });

  it('integral: um pagamento no 5º dia útil do mês seguinte', () => {
    const s = simularCLT(c, p0);
    // abril/2026: 1(qua) 2(qui) 3 sexta-feira santa 4(sáb) 6(seg) 7(ter) → 5º dia útil = 07/04
    expect(s.mensal.pagamentos).toEqual([{ descricao: 'Salário integral', data: '2026-04-07', valor: s.mensal.liquido }]);
  });

  it('adiantamento: 40% no dia 20 sem descontos, saldo no 5º dia útil', () => {
    const s = simularCLT(c, { ...p0, formaPagamento: 'adiantamento' });
    const [adiant, saldo] = s.mensal.pagamentos;
    expect(adiant).toMatchObject({ data: '2026-03-20', valor: 1760 });
    expect(saldo.data).toBe('2026-04-07');
    expect(adiant.valor + saldo.valor).toBeCloseTo(s.mensal.liquido, 2);
  });

  it('adiantamento no domingo é antecipado', () => {
    // 20/09/2026 é domingo → sábado 19/09
    const s = simularCLT(c, { ...p0, mesReferencia: 9, formaPagamento: 'adiantamento' });
    expect(s.mensal.pagamentos[0].data).toBe('2026-09-19');
  });
});
