import { calcularINSS, calcularIRRF } from './impostos.js';
import { parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador } from './tipos.js';

/**
 * Caso de referência (valores de exemplo, conferidos à mão com as tabelas de 2026).
 * Salário R$ 6.200, sem dependentes, VR R$ 120, sindicato R$ 15; projeção com +R$ 1.000.
 * Como no holerite, cada linha é arredondada ao centavo antes de somar.
 */
const colaboradora: Colaborador = {
  id: 'ref',
  nome: 'Referência',
  email: 'ref@exemplo.com',
  cargo: 'Ref',
  regime: 'CLT',
  salario: 6200,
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
    formaPagamento: 'integral',
    horasPorDiaSobreaviso: 24,
    valeAlimentacao: 120,
    descontoValeAlimentacao: 120,
    descontoConvenioMedico: 0,
    descontoConvenioOdontologico: 0,
    contribuicaoSindical: 15,
  },
};
const params = { ...parametrosIniciais(colaboradora, 2026), mesReferencia: 11 }; // mês sem fechamento do banco

describe('salário de referência', () => {
  it('dados atuais: R$ 6.200', () => {
    const m = simularCLT(colaboradora, params).mensal;
    expect(m.inss).toBe(669.51);
    // (6.200 − 669,51) × 27,5% − 908,73 = 612,15; redução 978,62 − 0,133145 × 6.200 = 153,12
    expect(m.irrf).toMatchObject({ impostoTabela: 612.15, reducao: 153.12, imposto: 459.03, usouSimplificado: false });
    expect(m.fgts).toBe(496);
    expect(m.cargaTributaria).toBe(1128.54);
    expect(m.liquido).toBe(4936.46); // 6.200 − 669,51 − 459,03 − 120 − 15
  });

  it('resultado projetado: +R$ 1.000 (16,13%)', () => {
    const s = simularCLT(colaboradora, { ...params, aumentoSalarial: { tipo: 'valor', valor: 1000 } });
    const proj = s.projecaoAumento!;
    expect(proj.projetado.bruto).toBe(7200);
    expect(proj.projetado.inss).toBe(809.51);
    expect(proj.projetado.irrf.imposto).toBe(828.67); // 848,65 − redução 19,98
    expect(proj.projetado.fgts).toBe(576);
    expect(proj.projetado.liquido).toBe(5426.82);
    expect(proj.crescimentoLiquido).toBe(490.36);
    expect(proj.aumentoCargaTributaria).toBe(509.64);
    expect(proj.percentual).toBeCloseTo(0.1613, 4);
    expect(proj.aproveitamento).toBeCloseTo(0.49, 2);
  });

  it('aumento em percentual', () => {
    const s = simularCLT(colaboradora, { ...params, aumentoSalarial: { tipo: 'percentual', valor: 10 } });
    expect(s.projecaoAumento!.aumentoBruto).toBe(620);
    expect(s.projecaoAumento!.projetado.bruto).toBe(6820);
  });

  it('sem aumento, sem projeção', () => {
    expect(simularCLT(colaboradora, params).projecaoAumento).toBeNull();
  });

  it('até R$ 5.000 o IR é zero mesmo sem desconto simplificado (ex.: 13º)', () => {
    expect(calcularIRRF(5000, { inss: calcularINSS(5000), dependentes: 0, permitirSimplificado: false }).imposto).toBe(0);
    // logo acima, volta a ter imposto (com a redução parcial)
    expect(calcularIRRF(5100, { inss: calcularINSS(5100), dependentes: 0, permitirSimplificado: false }).imposto).toBeGreaterThan(0);
  });

  it('impacto dos extras: sobreaviso + fechamento do banco no mesmo mês', () => {
    const dias = Array(12).fill(0);
    dias[11] = 5; // dezembro: 5 dias de sobreaviso
    const horas = Array(12).fill(44);
    horas[9] = horas[10] = 48; // out e nov acima da jornada → saldo no fechamento de 20/dez
    const s = simularCLT(
      { ...colaboradora, horasMediasSemanaisPorMes: horas },
      { ...params, horasMediasSemanaisPorMes: horas, diasSobreavisoPorMes: dias, mesReferencia: 12 },
    );
    const i = s.impactoExtras!;
    // sem extras = o salário de referência
    expect(i.semExtras.bruto).toBe(6200);
    expect(i.semExtras.liquido).toBe(4936.46);
    expect(i.brutoExtras).toBeCloseTo(s.mensal.proventos.sobreaviso + s.mensal.proventos.bancoDeHoras + s.mensal.proventos.dsr, 2);
    // DSR sobre o banco: dezembro tem 26 dias úteis e 5 de descanso (4 domingos + Natal)
    expect(s.mensal.proventos.dsr).toBeCloseTo((s.mensal.proventos.bancoDeHoras / 26) * 5, 2);
    expect(i.liquidoExtras).toBeCloseTo(i.brutoExtras - i.aumentoCargaTributaria, 2);
    expect(i.aumentoFgts).toBeCloseTo(i.brutoExtras * 0.08, 1);
    // nessa faixa, cerca de metade do extra vira imposto
    expect(i.aproveitamento).toBeGreaterThan(0.45);
    expect(i.aproveitamento).toBeLessThan(0.65);
  });

  it('mês sem extras: sem comparação', () => {
    expect(simularCLT(colaboradora, params).impactoExtras).toBeNull();
  });
});
