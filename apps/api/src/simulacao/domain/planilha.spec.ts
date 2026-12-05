import { calcularINSS, calcularIRRF } from './impostos.js';
import { parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador } from './tipos.js';

/**
 * Caso de referência: planilha da colaboradora que bate com um holerite real (2026).
 * Salário R$ 5.940, sem dependentes, VR R$ 114,36, sindicato R$ 13; projeção com +R$ 1.080.
 *
 * Diferença conhecida de 1 centavo no líquido e na carga: a planilha soma valores sem
 * arredondar (INSS 633,1144; IR 362,9248), enquanto o holerite (e o app) arredonda cada linha.
 */
const colaboradora: Colaborador = {
  id: 'ref',
  nome: 'Referência',
  email: 'ref@exemplo.com',
  cargo: 'Ref',
  regime: 'CLT',
  salario: 5940,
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
    percentualAdiantamento: 0.4,
    horasPorDiaSobreaviso: 24,
    valeAlimentacao: 114.36,
    descontoValeAlimentacao: 114.36,
    descontoConvenioMedico: 0,
    descontoConvenioOdontologico: 0,
    contribuicaoSindical: 13,
  },
};
const params = { ...parametrosIniciais(colaboradora, 2026), mesReferencia: 11 }; // mês sem fechamento do banco

describe('planilha de referência (holerite real)', () => {
  it('dados atuais: R$ 5.940', () => {
    const m = simularCLT(colaboradora, params).mensal;
    expect(m.inss).toBe(633.11);
    expect(m.irrf).toMatchObject({ impostoTabela: 550.66, reducao: 187.74, imposto: 362.92, usouSimplificado: false });
    expect(m.fgts).toBe(475.2);
    expect(m.cargaTributaria).toBe(996.03); // planilha: 996,04 (sem arredondar)
    expect(m.liquido).toBe(4816.61); // planilha: 4.816,60 (sem arredondar)
  });

  it('resultado projetado: +R$ 1.080 (18,18%)', () => {
    const s = simularCLT(colaboradora, { ...params, aumentoSalarial: { tipo: 'valor', valor: 1080 } });
    const proj = s.projecaoAumento!;
    expect(proj.projetado.bruto).toBe(7020);
    expect(proj.projetado.inss).toBe(784.31);
    expect(proj.projetado.irrf.imposto).toBe(762.14);
    expect(proj.projetado.fgts).toBe(561.6);
    expect(proj.projetado.liquido).toBe(5346.19); // planilha: 5.346,18 (sem arredondar)
    expect(proj.crescimentoLiquido).toBe(529.58);
    expect(proj.aumentoCargaTributaria).toBe(550.42);
    expect(proj.percentual).toBeCloseTo(0.1818, 4);
    expect(proj.aproveitamento).toBeCloseTo(0.49, 2);
  });

  it('aumento em percentual', () => {
    const s = simularCLT(colaboradora, { ...params, aumentoSalarial: { tipo: 'percentual', valor: 10 } });
    expect(s.projecaoAumento!.aumentoBruto).toBe(594);
    expect(s.projecaoAumento!.projetado.bruto).toBe(6534);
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
    // sem extras = os R$ 5.940 da planilha
    expect(i.semExtras.bruto).toBe(5940);
    expect(i.semExtras.liquido).toBe(4816.61);
    expect(i.brutoExtras).toBeCloseTo(s.mensal.proventos.sobreaviso + s.mensal.proventos.bancoDeHoras, 2);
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
