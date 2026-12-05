import { Body, Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { parametrosIniciais, simularCLT, simularPJ } from './domain/simulador.js';
import type { Colaborador, ParametrosSimulacao } from './domain/tipos.js';

const horas = z.number().min(0).max(100);

export const parametrosSchema = z.object({
  ano: z.number().int().min(2000).max(2100),
  horasMediasSemanaisPorMes: z.array(horas).length(12),
  tratamentoHorasExtras: z.enum(['banco', 'pago']),
  adicionalHoraExtra: z.number().min(0.5).max(2), // CF art. 7º XVI: mínimo de 50%
  horasCompensadas: z.number().min(0).max(2000),
  diasFeriasDireito: z.number().int().min(0).max(30),
  diasVendidos: z.number().int().min(0).max(10), // CLT art. 143: até 1/3 das férias
  mesReferencia: z.number().int().min(1).max(12),
  formaPagamento: z.enum(['integral', 'adiantamento']),
  percentualAdiantamento: z.number().min(0).max(1),
  horasSobreavisoMes: z.number().min(0).max(744), // horas de um mês de 31 dias
  horasAcionamentoMes: z.number().min(0).max(744),
  horasBancoReceberMes: z.number().min(0).max(2000),
  valeAlimentacao: z.number().min(0).max(100_000),
  descontoValeAlimentacao: z.number().min(0).max(100_000),
  aliquotaImpostos: z.number().min(0).max(0.5),
  diasRecessoRemunerado: z.number().int().min(0).max(30),
  pagaHoraExcedente: z.boolean(),
}) satisfies z.ZodType<ParametrosSimulacao>;

function simular(c: Colaborador, p: ParametrosSimulacao) {
  return c.regime === 'CLT' ? simularCLT(c, p) : simularPJ(c, p);
}

/** Todas as rotas exigem sessão: o colaborador só simula com os próprios dados. */
@Controller()
export class SimulacaoController {
  @Get('me')
  me(@CurrentUser() colaborador: Colaborador) {
    return colaborador;
  }

  /** Parâmetros iniciais (vindos do perfil) e o resultado correspondente. */
  @Get('simulacao')
  inicial(@CurrentUser() colaborador: Colaborador) {
    const parametros = parametrosIniciais(colaborador, new Date().getFullYear());
    return { parametros, resultado: simular(colaborador, parametros) };
  }

  @Post('simulacao')
  @HttpCode(200)
  simularCom(
    @CurrentUser() colaborador: Colaborador,
    @Body({ schema: parametrosSchema }) parametros: ParametrosSimulacao,
  ) {
    return { parametros, resultado: simular(colaborador, parametros) };
  }
}

@Module({ controllers: [SimulacaoController] })
export class SimulacaoModule {}
