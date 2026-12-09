import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/*
 * Convenções:
 * - dinheiro em centavos (integer), nunca float;
 * - horas e percentuais em numeric com mode 'number' (chegam como number no JS);
 * - timestamps em timestamptz (UTC).
 */

export const regimeEnum = pgEnum('regime', ['CLT', 'PJ']);
export const tratamentoHorasExtrasEnum = pgEnum('tratamento_horas_extras', ['banco', 'pago']);
export const formaPagamentoEnum = pgEnum('forma_pagamento', ['integral', 'adiantamento']);
export const dsrSobreVariaveisEnum = pgEnum('dsr_sobre_variaveis', ['nenhum', 'horas_extras', 'todas']);

const criadoAtualizado = {
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
};

export const colaboradores = pgTable(
  'colaboradores',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull().unique(),
    passwordHash: text('password_hash'),
    nome: text().notNull(),
    cargo: text().notNull(),
    regime: regimeEnum().notNull(),
    salarioCentavos: integer('salario_centavos').notNull(),
    horasSemanaisContrato: numeric('horas_semanais_contrato', { precision: 4, scale: 1, mode: 'number' }).notNull(),
    dependentes: smallint().notNull().default(0),
    dataAdmissao: date('data_admissao', { mode: 'string' }).notNull(),
    ...criadoAtualizado,
  },
  (t) => [
    check('salario_positivo', sql`${t.salarioCentavos} >= 0`),
    check('horas_contrato_validas', sql`${t.horasSemanaisContrato} > 0 AND ${t.horasSemanaisContrato} <= 60`),
  ],
);

/** Média de horas semanais trabalhadas em cada mês: guarda o histórico de todos os anos. */
export const horasMensais = pgTable(
  'horas_mensais',
  {
    colaboradorId: uuid('colaborador_id')
      .notNull()
      .references(() => colaboradores.id, { onDelete: 'cascade' }),
    ano: smallint().notNull(),
    mes: smallint().notNull(),
    horasSemanais: numeric('horas_semanais', { precision: 4, scale: 1, mode: 'number' }).notNull(),
    /** Dias de escala de sobreaviso no mês (fins de semana/feriados). */
    diasSobreaviso: smallint('dias_sobreaviso').notNull().default(0),
    /** Salário vigente no mês (reajuste no meio do ano). null = salário atual do colaborador. */
    salarioCentavos: integer('salario_centavos'),
    /** PLR/PPR pago no mês de referência (bruto). null = sem PPR. */
    pprCentavos: integer('ppr_centavos'),
    /** Abono indenizatório pago no mês de referência. null = sem abono. */
    abonoCentavos: integer('abono_centavos'),
    /*
     * Lançado do holerite (null = não lançado, vale a estimativa). Em minutos para guardar
     * hh:mm exato (90:20 = 5420).
     */
    minutosSobreavisoLancados: integer('minutos_sobreaviso_lancados'),
    minutosBancoNormalLancados: integer('minutos_banco_normal_lancados'),
    minutosBanco100Lancados: integer('minutos_banco_100_lancados'),
    /** Quanto o holerite pagou em cada linha (conferência com o devido). null = não informado. */
    sobreavisoPagoCentavos: integer('sobreaviso_pago_centavos'),
    bancoNormalPagoCentavos: integer('banco_normal_pago_centavos'),
    banco100PagoCentavos: integer('banco_100_pago_centavos'),
    dsrPagoCentavos: integer('dsr_pago_centavos'),
  },
  (t) => [
    primaryKey({ columns: [t.colaboradorId, t.ano, t.mes] }),
    check('mes_valido', sql`${t.mes} BETWEEN 1 AND 12`),
    check('dias_sobreaviso_validos', sql`${t.diasSobreaviso} BETWEEN 0 AND 31`),
    check('salario_mes_positivo', sql`${t.salarioCentavos} IS NULL OR ${t.salarioCentavos} >= 0`),
    check('ppr_positivo', sql`${t.pprCentavos} IS NULL OR ${t.pprCentavos} >= 0`),
    check('abono_positivo', sql`${t.abonoCentavos} IS NULL OR ${t.abonoCentavos} >= 0`),
    check(
      'lancamentos_validos',
      sql`COALESCE(${t.minutosSobreavisoLancados}, 0) >= 0 AND COALESCE(${t.minutosBancoNormalLancados}, 0) >= 0 AND COALESCE(${t.minutosBanco100Lancados}, 0) >= 0`,
    ),
    check(
      'valores_pagos_validos',
      sql`COALESCE(${t.sobreavisoPagoCentavos}, 0) >= 0 AND COALESCE(${t.bancoNormalPagoCentavos}, 0) >= 0 AND COALESCE(${t.banco100PagoCentavos}, 0) >= 0 AND COALESCE(${t.dsrPagoCentavos}, 0) >= 0`,
    ),
  ],
);

/**
 * Períodos de férias programados (CLT arts. 134 e 143): início, dias de descanso e dias
 * vendidos (abono pecuniário). Até 3 por ano; a regra de fracionamento é validada na API.
 */
export const feriasPeriodos = pgTable(
  'ferias_periodos',
  {
    id: uuid().primaryKey().defaultRandom(),
    colaboradorId: uuid('colaborador_id')
      .notNull()
      .references(() => colaboradores.id, { onDelete: 'cascade' }),
    inicio: date({ mode: 'string' }).notNull(),
    dias: smallint().notNull(),
    diasVendidos: smallint('dias_vendidos').notNull().default(0),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('ferias_periodos_colaborador_inicio_idx').on(t.colaboradorId, t.inicio),
    check('ferias_dias_validos', sql`${t.dias} BETWEEN 5 AND 30`),
    check('ferias_vendidos_validos', sql`${t.diasVendidos} BETWEEN 0 AND 10`),
    check('ferias_total_valido', sql`${t.dias} + ${t.diasVendidos} <= 30`),
  ],
);

export const configuracoesClt = pgTable(
  'configuracoes_clt',
  {
  colaboradorId: uuid('colaborador_id')
    .primaryKey()
    .references(() => colaboradores.id, { onDelete: 'cascade' }),
  tratamentoHorasExtras: tratamentoHorasExtrasEnum('tratamento_horas_extras').notNull().default('banco'),
  adicionalHoraExtra: numeric('adicional_hora_extra', { precision: 4, scale: 2, mode: 'number' }).notNull().default(0.5),
  horasCompensadas: numeric('horas_compensadas', { precision: 6, scale: 1, mode: 'number' }).notNull().default(0),
  periodoFechamentoBanco: smallint('periodo_fechamento_banco').notNull().default(3),
  diaFechamentoBanco: smallint('dia_fechamento_banco').notNull().default(20),
  mesReferenciaFechamentoBanco: smallint('mes_referencia_fechamento_banco').notNull().default(12),
  formaPagamento: formaPagamentoEnum('forma_pagamento').notNull().default('integral'),
  horasPorDiaSobreaviso: numeric('horas_por_dia_sobreaviso', { precision: 3, scale: 1, mode: 'number' })
    .notNull()
    .default(24),
  valeAlimentacaoCentavos: integer('vale_alimentacao_centavos').notNull().default(0),
  descontoValeAlimentacaoCentavos: integer('desconto_vale_alimentacao_centavos').notNull().default(0),
  descontoConvenioMedicoCentavos: integer('desconto_convenio_medico_centavos').notNull().default(0),
  descontoConvenioOdontologicoCentavos: integer('desconto_convenio_odontologico_centavos').notNull().default(0),
  contribuicaoSindicalCentavos: integer('contribuicao_sindical_centavos').notNull().default(0),
  /** Reflexo do DSR nas médias de variáveis do 13º e das férias. */
  dsrSobreVariaveis: dsrSobreVariaveisEnum('dsr_sobre_variaveis').notNull().default('horas_extras'),
  ...criadoAtualizado,
  },
  (t) => [
    check('periodo_fechamento_valido', sql`${t.periodoFechamentoBanco} IN (3, 6)`),
    check('dia_fechamento_valido', sql`${t.diaFechamentoBanco} BETWEEN 1 AND 31`),
    check('mes_referencia_fechamento_valido', sql`${t.mesReferenciaFechamentoBanco} BETWEEN 1 AND 12`),
    check('horas_por_dia_sobreaviso_validas', sql`${t.horasPorDiaSobreaviso} > 0 AND ${t.horasPorDiaSobreaviso} <= 24`),
  ],
);

export const configuracoesPj = pgTable('configuracoes_pj', {
  colaboradorId: uuid('colaborador_id')
    .primaryKey()
    .references(() => colaboradores.id, { onDelete: 'cascade' }),
  aliquotaImpostos: numeric('aliquota_impostos', { precision: 5, scale: 4, mode: 'number' }).notNull().default(0.06),
  diasRecessoRemunerado: smallint('dias_recesso_remunerado').notNull().default(0),
  pagaHoraExcedente: boolean('paga_hora_excedente').notNull().default(false),
  ...criadoAtualizado,
});
