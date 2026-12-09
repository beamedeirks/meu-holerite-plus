import { parametrosIniciais, simularCLT } from './simulador.js';
import { LANCAMENTO_VAZIO, PAGO_VAZIO, type Colaborador } from './tipos.js';

/**
 * Conferência do holerite (valores de exemplo). Salário R$ 4.400 em 44h: R$ 20/h, HE 50% a
 * R$ 30/h, 100% a R$ 40/h. Março/2026: 26 dias úteis e 5 domingos (DSR = ÷ 26 × 5).
 */
const lanc = Array.from({ length: 12 }, () => ({ ...LANCAMENTO_VAZIO }));
lanc[2] = { horasSobreaviso: null, horasBancoNormal: 8 + 39 / 60, horasBanco100: 10 + 42 / 60 }; // 08:39 e 10:42
const pagos = Array.from({ length: 12 }, () => ({ ...PAGO_VAZIO }));
// holerite leu 8:39 como 8,39 h decimais (8 h 23 min) no 50%; o 100% está certo
pagos[2] = { sobreaviso: null, bancoNormal: 251.7, banco100: 428, dsr: 130.71 };

const c: Colaborador = {
  id: 'k',
  nome: 'K',
  email: 'k@exemplo.com',
  cargo: 'K',
  regime: 'CLT',
  salario: 4400,
  horasSemanaisContrato: 44,
  dependentes: 0,
  dataAdmissao: '2020-01-01',
  horasMediasSemanaisPorMes: Array(12).fill(44),
  diasSobreavisoPorMes: Array(12).fill(0),
  lancamentosPorMes: lanc,
  valoresPagosPorMes: pagos,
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
const conferir = (col: Colaborador) => simularCLT(col, { ...parametrosIniciais(col, 2026), mesReferencia: 3 }).conferenciaHolerite;

describe('conferência do holerite', () => {
  it('horas lidas como decimais: 08:39 vale 8,65 h, não 8,39 h', () => {
    const conf = conferir(c);
    expect(conf.meses).toHaveLength(1);
    const [mar] = conf.meses;
    expect(mar.mes).toBe(3);
    expect(mar.linhas.map((l) => [l.linha, l.devido, l.pago, l.diferenca])).toEqual([
      ['bancoNormal', 259.5, 251.7, 7.8], // 8,65 h × 30
      ['banco100', 428, 428, 0], // 10,70 h × 40
      ['dsr', 132.21, 130.71, 1.5], // (259,50 + 428) ÷ 26 × 5: o DSR também perde o reflexo
    ]);
    expect(mar.diferenca).toBe(9.3);
    expect(mar.fgts).toBe(0.74);
    expect(conf.total).toBe(9.3);
  });

  it('pago a mais aparece negativo; linha sem valor pago não entra', () => {
    const p = pagos.map((x) => ({ ...x }));
    p[2] = { ...PAGO_VAZIO, banco100: 440 };
    const [mar] = conferir({ ...c, valoresPagosPorMes: p }).meses;
    expect(mar.linhas).toHaveLength(1);
    expect(mar.diferenca).toBe(-12);
  });

  it('sem valores pagos, não há conferência', () => {
    expect(conferir({ ...c, valoresPagosPorMes: undefined })).toEqual({ meses: [], total: 0, fgts: 0 });
  });
});
