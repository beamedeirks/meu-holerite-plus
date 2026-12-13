import type { Colaborador } from '../simulacao/domain/tipos.js';

/**
 * Colaboradores fictícios para desenvolvimento. Em produção, estes dados virão
 * do sistema de RH/folha (integração a definir).
 * Senha de todos: SENHA_DEMO.
 */
export const SENHA_DEMO = 'demo1234';

export const COLABORADORES_SEED: Colaborador[] = [
  {
    id: 'c-001',
    nome: 'Ana Souza',
    email: 'ana.souza@exemplo.com',
    cargo: 'Analista de Dados Pleno',
    regime: 'CLT',
    salario: 7500,
    horasSemanaisContrato: 44,
    dependentes: 1,
    dataAdmissao: '2022-03-14',
    horasMediasSemanaisPorMes: [45, 46, 48, 44, 47, 50, 44, 46, 49, 48, 47, 44],
    // escalas em fins de semana e feriados: varia de 2 a 7 dias por mês
    diasSobreavisoPorMes: [2, 4, 5, 2, 7, 2, 3, 4, 2, 6, 2, 3],
    // 15 dias de férias em julho; os outros 15 ficam de saldo (o ano é o da semeadura)
    feriasProgramadas: [{ inicio: '2000-07-06', dias: 15, diasVendidos: 0 }],
    clt: {
      tratamentoHorasExtras: 'banco',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 8,
      periodoFechamentoBanco: 3,
      diaFechamentoBanco: 20,
      mesReferenciaFechamentoBanco: 12,
      formaPagamento: 'adiantamento',
      horasPorDiaSobreaviso: 24,
      valeAlimentacao: 900,
      descontoValeAlimentacao: 18,
      descontoConvenioMedico: 180,
      descontoConvenioOdontologico: 32.9,
      contribuicaoSindical: 0,
    },
  },
  {
    id: 'c-002',
    nome: 'Bruno Lima',
    email: 'bruno.lima@exemplo.com',
    cargo: 'Desenvolvedor Back-end Júnior',
    regime: 'CLT',
    salario: 4200,
    horasSemanaisContrato: 40,
    dependentes: 0,
    dataAdmissao: '2026-04-10',
    horasMediasSemanaisPorMes: [40, 40, 40, 41, 42, 43, 41, 44, 42, 43, 42, 40],
    diasSobreavisoPorMes: Array(12).fill(0),
    clt: {
      tratamentoHorasExtras: 'pago',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 0,
      periodoFechamentoBanco: 6,
      diaFechamentoBanco: 25,
      mesReferenciaFechamentoBanco: 12,
      formaPagamento: 'integral',
      horasPorDiaSobreaviso: 24,
      valeAlimentacao: 700,
      descontoValeAlimentacao: 70,
      descontoConvenioMedico: 95,
      descontoConvenioOdontologico: 0,
      contribuicaoSindical: 42,
    },
  },
  {
    id: 'c-003',
    nome: 'Carla Mendes',
    email: 'carla.mendes@exemplo.com',
    cargo: 'Consultora de Arquitetura',
    regime: 'PJ',
    salario: 16000,
    horasSemanaisContrato: 40,
    dependentes: 2,
    dataAdmissao: '2024-08-01',
    horasMediasSemanaisPorMes: [42, 44, 40, 45, 43, 41, 40, 46, 44, 42, 43, 40],
    diasSobreavisoPorMes: Array(12).fill(0),
    pj: { aliquotaImpostos: 0.06, diasRecessoRemunerado: 15, pagaHoraExcedente: true },
  },
];
