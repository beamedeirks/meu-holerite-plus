import { fatorDSR } from './calendario.js';
import { parametrosIniciais, simularCLT } from './simulador.js';
import { LANCAMENTO_VAZIO, type Colaborador, type LancamentoHolerite } from './tipos.js';

/**
 * 13º e férias com média das variáveis (valores de exemplo).
 * Salário R$ 4.400 até julho (R$ 20/h) e R$ 5.500 a partir de agosto (R$ 25/h), jornada 44 h;
 * sobreaviso e banco lançados do holerite mês a mês; banco pago em março e setembro.
 * Como no holerite: 13º salário + média de horas (horas médias × valor-hora atual) +
 * média de valor (DSR das horas, em reais, com o valor-hora de cada mês).
 */
const hhmm = (h: number, m = 0) => h + m / 60;
const sobreaviso = [96, 72, hhmm(100, 30), 144, 96, 72, hhmm(120, 15), 168, 144, 96, 120, null];
const lancamentos: LancamentoHolerite[] = sobreaviso.map((h) => ({ ...LANCAMENTO_VAZIO, horasSobreaviso: h }));
lancamentos[2] = { ...lancamentos[2], horasBancoNormal: 40, horasBanco100: 8 };
lancamentos[8] = { ...lancamentos[8], horasBancoNormal: 12, horasBanco100: 6 };

const c: Colaborador = {
  id: 'ex13',
  nome: 'Exemplo 13º',
  email: 'ex13@exemplo.com',
  cargo: 'Ref',
  regime: 'CLT',
  salario: 5500,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-02-10',
  horasMediasSemanaisPorMes: Array(12).fill(44),
  diasSobreavisoPorMes: Array(12).fill(0),
  salarioPorMes: [4400, 4400, 4400, 4400, 4400, 4400, 4400, null, null, null, null, null],
  lancamentosPorMes: lancamentos,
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
    contribuicaoSindical: 13,
  },
};
const simular = (dsr: 'nenhum' | 'horas_extras' | 'todas') =>
  simularCLT(c, { ...parametrosIniciais(c, 2026), dsrSobreVariaveis: dsr });

const soma = (a: (number | null)[], ate: number) => a.slice(0, ate).reduce<number>((s, x) => s + (x ?? 0), 0);
/** Média de horas esperada até `ate`, com o valor-hora `vh`. */
const mediaHoras = (ate: number, vh: number) =>
  ((soma(sobreaviso, ate) / ate) * vh) / 3 + (((ate >= 9 ? 52 : 40) / ate) * vh * 1.5) + (((ate >= 9 ? 14 : 8) / ate) * vh * 2);
/** DSR em reais de março (R$ 20/h) e setembro (R$ 25/h). */
const dsrMar = (40 * 1.5 + 8 * 2) * 20 * fatorDSR(2026, 3);
const dsrSet = (12 * 1.5 + 6 * 2) * 25 * fatorDSR(2026, 9);

describe('fator de DSR', () => {
  it('domingos e feriados nacionais ÷ dias úteis (seg a sáb)', () => {
    expect(fatorDSR(2026, 3)).toBeCloseTo(5 / 26, 6); // 5 domingos, sem feriado
    expect(fatorDSR(2026, 9)).toBeCloseTo(5 / 25, 6); // 4 domingos + 7/set
  });
});

describe('13º com média das variáveis', () => {
  it('média de horas de jan a out: horas médias × valor-hora de outubro (R$ 25)', () => {
    const m = simular('nenhum').decimoTerceiro.mediaPrimeiraParcela;
    expect(m).toMatchObject({ meses: 10, ate: 10, valorHora: 25, valorDsr: 0 });
    expect(m.horasSobreaviso).toBeCloseTo(soma(sobreaviso, 10) / 10, 2);
    expect(m.horasExtras).toBeCloseTo(5.2, 2); // (40 + 12) ÷ 10
    expect(m.horasExtras100).toBeCloseTo(1.4, 2); // (8 + 6) ÷ 10
    expect(m.valorHoras).toBeCloseTo(mediaHoras(10, 25), 1);
  });

  it('média de valor: DSR das HE/banco em reais, com o valor-hora de cada mês', () => {
    const m = simular('horas_extras').decimoTerceiro.mediaPrimeiraParcela;
    expect(m.valorDsr).toBeCloseTo((dsrMar + dsrSet) / 10, 1);
    expect(m.valorHoras).toBeCloseTo(mediaHoras(10, 25), 1); // o DSR não mexe na média de horas
    expect(m.valor).toBeCloseTo(m.valorHoras + m.valorDsr, 2);
  });

  it('1ª parcela como no holerite: metade do salário de out + metade das médias', () => {
    const d = simular('horas_extras').decimoTerceiro;
    const c1 = d.composicaoPrimeiraParcela;
    expect(c1.salario).toBe(2750);
    expect(c1.mediaHoras).toBeCloseTo(mediaHoras(10, 25) / 2, 1);
    expect(c1.mediaValor).toBeCloseTo((dsrMar + dsrSet) / 20, 1);
    expect(d.primeiraParcela).toBeCloseTo(c1.salario + c1.mediaHoras + c1.mediaValor, 2);
    expect(d.primeiraParcela).toBeGreaterThan(2750 + 500); // nunca só a metade do salário
  });

  it('sem DSR: só a média de horas', () => {
    const d = simular('nenhum').decimoTerceiro;
    expect(d.composicaoPrimeiraParcela.mediaValor).toBe(0);
    expect(d.primeiraParcela).toBeCloseTo(2750 + mediaHoras(10, 25) / 2, 1);
  });

  it('13º final: salário de dezembro + médias de jan a nov; INSS e IR na 2ª parcela', () => {
    const d = simular('horas_extras').decimoTerceiro;
    expect(d.media).toMatchObject({ meses: 11, ate: 11 });
    expect(d.composicao.salario).toBe(5500);
    expect(d.composicao.mediaHoras).toBeCloseTo(mediaHoras(11, 25), 1);
    expect(d.composicao.mediaValor).toBeCloseTo((dsrMar + dsrSet) / 11, 1);
    expect(d.bruto).toBeCloseTo(d.composicao.salario + d.composicao.mediaHoras + d.composicao.mediaValor, 2);
    expect(d.segundaParcela).toBeCloseTo(d.bruto - d.primeiraParcela - d.inss - d.irrf.imposto, 2);
  });

  it('férias: salário atual + média das variáveis do ano', () => {
    const s = simular('nenhum');
    expect(s.ferias.media).toMatchObject({ meses: 12, ate: 12, valorHora: 25 });
    expect(s.remuneracaoBase).toBeCloseTo(5500 + s.ferias.media.valor, 2);
    expect(s.ferias.valorFerias).toBeCloseTo(s.remuneracaoBase, 1); // 30 dias = 1 remuneração
  });

  it('DSR também no sobreaviso aumenta a média', () => {
    expect(simular('todas').decimoTerceiro.media.valor).toBeGreaterThan(simular('horas_extras').decimoTerceiro.media.valor);
  });

  it('admitida no ano: média só dos meses trabalhados', () => {
    const nova = { ...c, dataAdmissao: '2026-08-03' };
    const m = simularCLT(nova, { ...parametrosIniciais(nova, 2026), dsrSobreVariaveis: 'nenhum' }).decimoTerceiro.mediaPrimeiraParcela;
    expect(m.meses).toBe(3); // ago, set, out
    expect(m.horasSobreaviso).toBeCloseTo((168 + 144 + 96) / 3, 2);
  });
});

describe('variáveis por mês (gráfico do ano)', () => {
  const v = simular('horas_extras').variaveisPorMes;
  it('sobreaviso e HE de cada mês, sem DSR, com o valor-hora do mês e a origem', () => {
    expect(v).toHaveLength(12);
    expect(v[2]).toMatchObject({ mes: 3, horasSobreaviso: 100.5, sobreavisoDoHolerite: true, horasExtras: 40, horasExtras100: 8, extrasDoHolerite: true });
    expect(v[2].valorSobreaviso).toBeCloseTo((100.5 * 20) / 3, 2);
    expect(v[8].valorExtras).toBeCloseTo(12 * 25 * 1.5 + 6 * 25 * 2, 2);
  });
  it('mês sem lançamento: estimado (dezembro sem sobreaviso, fechamento sem saldo)', () => {
    expect(v[11]).toMatchObject({ horasSobreaviso: 0, sobreavisoDoHolerite: false, horasExtras: 0, extrasDoHolerite: false });
  });
});
