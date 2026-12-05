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
    clt: {
      tratamentoHorasExtras: 'banco',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 16,
      formaPagamento: 'adiantamento',
      percentualAdiantamento: 0.4,
      horasSobreavisoMes: 24,
      valeAlimentacao: 900,
      descontoValeAlimentacao: 18,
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
    clt: {
      tratamentoHorasExtras: 'pago',
      adicionalHoraExtra: 0.5,
      horasCompensadas: 0,
      formaPagamento: 'integral',
      percentualAdiantamento: 0.4,
      horasSobreavisoMes: 0,
      valeAlimentacao: 700,
      descontoValeAlimentacao: 70,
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
    pj: { aliquotaImpostos: 0.06, diasRecessoRemunerado: 15, pagaHoraExcedente: true },
  },
];
