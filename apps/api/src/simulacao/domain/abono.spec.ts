import { parametrosIniciais, simularCLT } from './simulador.js';
import type { Colaborador } from './tipos.js';

/**
 * Abono indenizatório da convenção coletiva (diferenças pagas depois), em 2 parcelas:
 * R$ 200 em maio e R$ 200 em junho (valores de exemplo). Base: o salário de referência
 * (R$ 6.200, sem dependentes).
 */
const abono = Array(12).fill(0);
abono[4] = 200;
abono[5] = 200;
const c: Colaborador = {
  id: 'a',
  nome: 'A',
  email: 'a@exemplo.com',
  cargo: 'A',
  regime: 'CLT',
  salario: 6200,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-01-01',
  horasMediasSemanaisPorMes: Array(12).fill(44),
  diasSobreavisoPorMes: Array(12).fill(0),
  abonoPorMes: abono,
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
const mes = (m: number) => simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: m }).mensal;

describe('abono indenizatório', () => {
  it('maio: entra no bruto e no IR, mas não no INSS nem no FGTS', () => {
    const m = mes(5);
    expect(m.proventos.abonoIndenizatorio).toBe(200);
    expect(m.bruto).toBe(6400);
    expect(m.baseInss).toBe(6200);
    expect(m.inss).toBe(669.51); // igual ao mês sem abono
    expect(m.fgts).toBe(496); // 8% de 6.200
    // IR sobre 6.400: tabela (6400 − 669,51) × 27,5% − 908,73 = 667,15; redução 978,62 − 0,133145 × 6400 = 126,49
    expect(m.irrf).toMatchObject({ impostoTabela: 667.15, reducao: 126.49, imposto: 540.66 });
  });

  it('cada parcela custa ~41% de IR nessa faixa (27,5% + perda da redução)', () => {
    const semAbono = 459.03; // IR do mês de R$ 6.200 (referencia.spec.ts)
    const m = mes(5);
    expect(m.irrf.imposto - semAbono).toBeCloseTo(81.63, 2);
    expect(m.liquido).toBeCloseTo(4936.46 + 200 - 81.63, 2);
  });

  it('junho também tem a parcela; julho não', () => {
    expect(mes(6).proventos.abonoIndenizatorio).toBe(200);
    expect(mes(7).proventos.abonoIndenizatorio).toBe(0);
    expect(mes(7).baseInss).toBe(mes(7).bruto);
  });

  it('não conta como extra no "sem extras × com extras"', () => {
    expect(simularCLT(c, { ...parametrosIniciais(c, 2026), mesReferencia: 5 }).impactoExtras).toBeNull();
  });
});
