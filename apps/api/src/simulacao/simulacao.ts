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
  periodoFechamentoBanco: z.union([z.literal(3), z.literal(6)]),
  diaFechamentoBanco: z.number().int().min(1).max(31),
  mesReferenciaFechamentoBanco: z.number().int().min(1).max(12),
  diasFeriasDireito: z.number().int().min(0).max(30),
  diasVendidos: z.number().int().min(0).max(10), // CLT art. 143: até 1/3 das férias
  dsrSobreVariaveis: z.enum(['nenhum', 'horas_extras', 'todas']),
  mesReferencia: z.number().int().min(1).max(12),
  formaPagamento: z.enum(['integral', 'adiantamento']),
  diasSobreavisoPorMes: z.array(z.number().int().min(0).max(31)).length(12),
  horasPorDiaSobreaviso: z.number().gt(0).max(24),
  horasAcionamentoMes: z.number().min(0).max(744),
  valeAlimentacao: z.number().min(0).max(100_000),
  descontoValeAlimentacao: z.number().min(0).max(100_000),
  descontoConvenioMedico: z.number().min(0).max(100_000),
  descontoConvenioOdontologico: z.number().min(0).max(100_000),
  contribuicaoSindical: z.number().min(0).max(100_000),
  aumentoSalarial: z.object({
    tipo: z.enum(['valor', 'percentual']),
    valor: z.number().min(0).max(1_000_000),
  }),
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
