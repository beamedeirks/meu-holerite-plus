import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import type { Colaborador } from '../simulacao/domain/tipos.js';
import { ColaboradoresRepository } from './colaboradores.repository.js';

const horas = z.number().min(0).max(100);
const dinheiro = z.number().min(0).max(10_000_000);
/** Horas de um mês inteiro, no máximo (31 dias × 24 h). */
const horasLancadas = z.number().min(0).max(744);

/**
 * O que o colaborador pode alterar no próprio perfil. Todos os campos são opcionais:
 * só o que vier é atualizado. E-mail e senha ficam fora (fluxos próprios, a definir).
 */
export const atualizacaoPerfilSchema = z
  .object({
    nome: z.string().trim().min(1).max(120),
    cargo: z.string().trim().min(1).max(120),
    regime: z.enum(['CLT', 'PJ']),
    salario: dinheiro,
    horasSemanaisContrato: z.number().gt(0).max(60),
    dependentes: z.number().int().min(0).max(20),
    dataAdmissao: z.iso.date(),
    horasMediasSemanaisPorMes: z.array(horas).length(12),
    diasSobreavisoPorMes: z.array(z.number().int().min(0).max(31)).length(12),
    /** Salário de cada mês do ano (reajustes). null = salário atual. */
    salarioPorMes: z.array(dinheiro.nullable()).length(12),
    /** PLR/PPR bruto pago em cada mês de referência (0 = sem PPR). */
    pprPorMes: z.array(dinheiro).length(12),
    /** Abono indenizatório pago em cada mês de referência (0 = sem abono). */
    abonoPorMes: z.array(dinheiro).length(12),
    /** Lançado do holerite em cada mês, em horas decimais (null = não lançado). */
    lancamentosPorMes: z
      .array(
        z
          .object({
            horasSobreaviso: horasLancadas.nullable(),
            horasBancoNormal: horasLancadas.nullable(),
            horasBanco100: horasLancadas.nullable(),
          })
          .strict(),
      )
      .length(12),
    clt: z
      .object({
        tratamentoHorasExtras: z.enum(['banco', 'pago']),
        adicionalHoraExtra: z.number().min(0.5).max(2),
        horasCompensadas: z.number().min(0).max(2000),
        periodoFechamentoBanco: z.union([z.literal(3), z.literal(6)]),
        diaFechamentoBanco: z.number().int().min(1).max(31),
        mesReferenciaFechamentoBanco: z.number().int().min(1).max(12),
        formaPagamento: z.enum(['integral', 'adiantamento']),
        horasPorDiaSobreaviso: z.number().gt(0).max(24),
        valeAlimentacao: dinheiro,
        descontoValeAlimentacao: dinheiro,
        descontoConvenioMedico: dinheiro,
        descontoConvenioOdontologico: dinheiro,
        contribuicaoSindical: dinheiro,
        dsrSobreVariaveis: z.enum(['nenhum', 'horas_extras', 'todas']),
      })
      .partial()
      .strict(),
    pj: z
      .object({
        aliquotaImpostos: z.number().min(0).max(0.5),
        diasRecessoRemunerado: z.number().int().min(0).max(30),
        pagaHoraExcedente: z.boolean(),
      })
      .partial()
      .strict(),
  })
  .partial()
  .strict();

export type AtualizacaoPerfil = z.infer<typeof atualizacaoPerfilSchema>;

const campos = atualizacaoPerfilSchema.shape;

/** E-mail aparado e em minúsculas antes de validar (o banco guarda normalizado). */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/**
 * Cadastro na home: conta + dados mínimos para simular. O resto (horas por mês, folha,
 * vale-alimentação...) começa com valores padrão e é completado em "Meus dados".
 */
export const cadastroSchema = z
  .object({
    email: emailSchema,
    // Regra de tamanho só no cadastro (no login não), para senhas antigas continuarem valendo.
    password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(128),
    nome: campos.nome.unwrap(),
    cargo: campos.cargo.unwrap(),
    regime: campos.regime.unwrap(),
    salario: campos.salario.unwrap(),
    horasSemanaisContrato: campos.horasSemanaisContrato.unwrap(),
    dependentes: campos.dependentes.unwrap().default(0),
    dataAdmissao: campos.dataAdmissao.unwrap(),
  })
  .strict();

export type Cadastro = z.infer<typeof cadastroSchema>;
export type NovoColaborador = Omit<Cadastro, 'password'>;

/** Perfil do colaborador logado: sempre pelo usuário da sessão, nunca por id vindo do cliente. */
@Controller('me')
export class PerfilController {
  constructor(private readonly repo: ColaboradoresRepository) {}

  @Get()
  me(@CurrentUser() colaborador: Colaborador) {
    return colaborador;
  }

  @Patch()
  atualizar(
    @CurrentUser('id') id: string,
    @Body({ schema: atualizacaoPerfilSchema }) alteracoes: AtualizacaoPerfil,
  ) {
    return this.repo.atualizar(id, alteracoes);
  }
}
