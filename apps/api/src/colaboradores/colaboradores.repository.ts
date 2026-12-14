import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, between, eq, inArray, sql } from 'drizzle-orm';
import { isUniqueViolation, type Database } from '../db/database.js';
import { colaboradores, configuracoesClt, configuracoesPj, feriasPeriodos, horasMensais } from '../db/schema.js';
import type { Colaborador, LancamentoHolerite, ValoresPagosHolerite } from '../simulacao/domain/tipos.js';
import type { AtualizacaoPerfil, NovoColaborador } from './perfil.js';

export const paraCentavos = (reais: number) => Math.round(reais * 100);
const paraReais = (centavos: number) => centavos / 100;
const paraMinutos = (horas: number | null) => (horas === null ? null : Math.round(horas * 60));
const paraHoras = (minutos: number | null) => (minutos === null ? null : minutos / 60);

/**
 * Acesso aos dados do colaborador. Fora daqui só circula `Colaborador`:
 * o hash da senha não sai do repositório (exceto em `findCredentials`, usado no login).
 */
@Injectable()
export class ColaboradoresRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findById(id: string, ano = new Date().getFullYear()): Promise<Colaborador | null> {
    const [linha] = await this.db
      .select({ c: colaboradores, clt: configuracoesClt, pj: configuracoesPj })
      .from(colaboradores)
      .leftJoin(configuracoesClt, eq(configuracoesClt.colaboradorId, colaboradores.id))
      .leftJoin(configuracoesPj, eq(configuracoesPj.colaboradorId, colaboradores.id))
      .where(eq(colaboradores.id, id));
    if (!linha) return null;

    // Ano simulado e o anterior (ciclos do banco de horas podem começar no ano anterior).
    const horas = await this.db
      .select({
        ano: horasMensais.ano,
        mes: horasMensais.mes,
        horasSemanais: horasMensais.horasSemanais,
        diasSobreaviso: horasMensais.diasSobreaviso,
        salarioCentavos: horasMensais.salarioCentavos,
        pprCentavos: horasMensais.pprCentavos,
        abonoCentavos: horasMensais.abonoCentavos,
        minutosSobreaviso: horasMensais.minutosSobreavisoLancados,
        minutosBancoNormal: horasMensais.minutosBancoNormalLancados,
        minutosBanco100: horasMensais.minutosBanco100Lancados,
        sobreavisoPago: horasMensais.sobreavisoPagoCentavos,
        bancoNormalPago: horasMensais.bancoNormalPagoCentavos,
        banco100Pago: horasMensais.banco100PagoCentavos,
        dsrPago: horasMensais.dsrPagoCentavos,
      })
      .from(horasMensais)
      .where(and(eq(horasMensais.colaboradorId, id), inArray(horasMensais.ano, [ano - 1, ano])));

    // Férias que começam no ano ou no fim do anterior (podem atravessar a virada do ano).
    const ferias = await this.db
      .select({ inicio: feriasPeriodos.inicio, dias: feriasPeriodos.dias, diasVendidos: feriasPeriodos.diasVendidos })
      .from(feriasPeriodos)
      .where(and(eq(feriasPeriodos.colaboradorId, id), between(feriasPeriodos.inicio, `${ano - 1}-12-01`, `${ano}-12-31`)))
      .orderBy(asc(feriasPeriodos.inicio));

    const { c, clt, pj } = linha;
    // Mês sem registro: assume a jornada contratada.
    const doAno = (a: number) =>
      Array.from(
        { length: 12 },
        (_, i) => horas.find((h) => h.ano === a && h.mes === i + 1)?.horasSemanais ?? c.horasSemanaisContrato,
      );
    const porMes = doAno(ano);
    const linhaDoMes = (i: number) => horas.find((h) => h.ano === ano && h.mes === i + 1);
    const sobreaviso = Array.from({ length: 12 }, (_, i) => linhaDoMes(i)?.diasSobreaviso ?? 0);
    const salarioPorMes = Array.from({ length: 12 }, (_, i) => {
      const centavos = linhaDoMes(i)?.salarioCentavos;
      return centavos == null ? null : paraReais(centavos);
    });
    const pprPorMes = Array.from({ length: 12 }, (_, i) => paraReais(linhaDoMes(i)?.pprCentavos ?? 0));
    const abonoPorMes = Array.from({ length: 12 }, (_, i) => paraReais(linhaDoMes(i)?.abonoCentavos ?? 0));
    const lancamentosPorMes: LancamentoHolerite[] = Array.from({ length: 12 }, (_, i) => {
      const l = linhaDoMes(i);
      return {
        horasSobreaviso: paraHoras(l?.minutosSobreaviso ?? null),
        horasBancoNormal: paraHoras(l?.minutosBancoNormal ?? null),
        horasBanco100: paraHoras(l?.minutosBanco100 ?? null),
      };
    });
    const reaisOuNull = (centavos: number | null | undefined) => (centavos == null ? null : paraReais(centavos));
    const valoresPagosPorMes: ValoresPagosHolerite[] = Array.from({ length: 12 }, (_, i) => {
      const l = linhaDoMes(i);
      return {
        sobreaviso: reaisOuNull(l?.sobreavisoPago),
        bancoNormal: reaisOuNull(l?.bancoNormalPago),
        banco100: reaisOuNull(l?.banco100Pago),
        dsr: reaisOuNull(l?.dsrPago),
      };
    });
    const temAnoAnterior = horas.some((h) => h.ano === ano - 1);

    return {
      id: c.id,
      nome: c.nome,
      email: c.email,
      cargo: c.cargo,
      regime: c.regime,
      salario: paraReais(c.salarioCentavos),
      horasSemanaisContrato: c.horasSemanaisContrato,
      dependentes: c.dependentes,
      dataAdmissao: c.dataAdmissao,
      horasMediasSemanaisPorMes: porMes,
      ...(temAnoAnterior && { horasMediasSemanaisAnoAnterior: doAno(ano - 1) }),
      diasSobreavisoPorMes: sobreaviso,
      salarioPorMes,
      pprPorMes,
      abonoPorMes,
      lancamentosPorMes,
      valoresPagosPorMes,
      feriasProgramadas: ferias,
      clt:
        c.regime === 'CLT' && clt
          ? {
              tratamentoHorasExtras: clt.tratamentoHorasExtras,
              adicionalHoraExtra: clt.adicionalHoraExtra,
              horasCompensadas: clt.horasCompensadas,
              periodoFechamentoBanco: clt.periodoFechamentoBanco === 6 ? 6 : 3,
              diaFechamentoBanco: clt.diaFechamentoBanco,
              mesReferenciaFechamentoBanco: clt.mesReferenciaFechamentoBanco,
              formaPagamento: clt.formaPagamento,
              horasPorDiaSobreaviso: clt.horasPorDiaSobreaviso,
              valeAlimentacao: paraReais(clt.valeAlimentacaoCentavos),
              descontoValeAlimentacao: paraReais(clt.descontoValeAlimentacaoCentavos),
              descontoConvenioMedico: paraReais(clt.descontoConvenioMedicoCentavos),
              descontoConvenioOdontologico: paraReais(clt.descontoConvenioOdontologicoCentavos),
              contribuicaoSindical: paraReais(clt.contribuicaoSindicalCentavos),
              dsrSobreVariaveis: clt.dsrSobreVariaveis,
            }
          : undefined,
      pj:
        c.regime === 'PJ' && pj
          ? {
              aliquotaImpostos: pj.aliquotaImpostos,
              diasRecessoRemunerado: pj.diasRecessoRemunerado,
              pagaHoraExcedente: pj.pagaHoraExcedente,
            }
          : undefined,
    };
  }

  /**
   * Cadastro: cria o colaborador e a configuração do regime (valores padrão) numa transação.
   * E-mail repetido vira 409 pela restrição única do banco (sem consulta prévia, que teria corrida).
   */
  async criar(novo: NovoColaborador, passwordHash: string): Promise<{ id: string }> {
    try {
      return await this.db.transaction(async (tx) => {
        const [criado] = await tx
          .insert(colaboradores)
          .values({
            email: normalizarEmail(novo.email),
            passwordHash,
            nome: novo.nome,
            cargo: novo.cargo,
            regime: novo.regime,
            salarioCentavos: paraCentavos(novo.salario),
            horasSemanaisContrato: novo.horasSemanaisContrato,
            dependentes: novo.dependentes,
            dataAdmissao: novo.dataAdmissao,
          })
          .returning({ id: colaboradores.id });
        if (novo.regime === 'CLT') await tx.insert(configuracoesClt).values({ colaboradorId: criado.id });
        else await tx.insert(configuracoesPj).values({ colaboradorId: criado.id });
        return criado;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe uma conta com este e-mail');
      throw error;
    }
  }

  async findCredentials(email: string): Promise<{ id: string; passwordHash: string | null } | null> {
    const [linha] = await this.db
      .select({ id: colaboradores.id, passwordHash: colaboradores.passwordHash })
      .from(colaboradores)
      .where(eq(colaboradores.email, normalizarEmail(email)));
    return linha ?? null;
  }

  /**
   * Atualiza o perfil do próprio colaborador numa transação: dados básicos, horas do ano
   * e a configuração do regime. Trocar de regime cria a configuração do novo regime com
   * valores padrão e preserva a do anterior.
   */
  async atualizar(id: string, a: AtualizacaoPerfil, ano = new Date().getFullYear()): Promise<Colaborador> {
    await this.db.transaction(async (tx) => {
      const basico = {
        ...(a.nome !== undefined && { nome: a.nome }),
        ...(a.cargo !== undefined && { cargo: a.cargo }),
        ...(a.regime !== undefined && { regime: a.regime }),
        ...(a.salario !== undefined && { salarioCentavos: paraCentavos(a.salario) }),
        ...(a.horasSemanaisContrato !== undefined && { horasSemanaisContrato: a.horasSemanaisContrato }),
        ...(a.dependentes !== undefined && { dependentes: a.dependentes }),
        ...(a.dataAdmissao !== undefined && { dataAdmissao: a.dataAdmissao }),
      };
      const [atual] = await tx
        .update(colaboradores)
        .set({ ...basico, atualizadoEm: sql`now()` })
        .where(eq(colaboradores.id, id))
        .returning({ regime: colaboradores.regime, horasSemanaisContrato: colaboradores.horasSemanaisContrato });
      if (!atual) throw new NotFoundException('Colaborador não encontrado');

      await this.gravarMeses(tx, id, ano, atual.horasSemanaisContrato, a);

      // Férias do ano: a lista enviada substitui a do ano (só as do colaborador da sessão).
      if (a.feriasProgramadas) {
        await tx
          .delete(feriasPeriodos)
          .where(and(eq(feriasPeriodos.colaboradorId, id), between(feriasPeriodos.inicio, `${ano}-01-01`, `${ano}-12-31`)));
        if (a.feriasProgramadas.length > 0)
          await tx.insert(feriasPeriodos).values(a.feriasProgramadas.map((f) => ({ colaboradorId: id, ...f })));
      }

      if (atual.regime === 'CLT' || a.clt) {
        const clt = {
          ...(a.clt?.tratamentoHorasExtras !== undefined && { tratamentoHorasExtras: a.clt.tratamentoHorasExtras }),
          ...(a.clt?.adicionalHoraExtra !== undefined && { adicionalHoraExtra: a.clt.adicionalHoraExtra }),
          ...(a.clt?.horasCompensadas !== undefined && { horasCompensadas: a.clt.horasCompensadas }),
          ...(a.clt?.periodoFechamentoBanco !== undefined && { periodoFechamentoBanco: a.clt.periodoFechamentoBanco }),
          ...(a.clt?.diaFechamentoBanco !== undefined && { diaFechamentoBanco: a.clt.diaFechamentoBanco }),
          ...(a.clt?.mesReferenciaFechamentoBanco !== undefined && {
            mesReferenciaFechamentoBanco: a.clt.mesReferenciaFechamentoBanco,
          }),
          ...(a.clt?.formaPagamento !== undefined && { formaPagamento: a.clt.formaPagamento }),
          ...(a.clt?.horasPorDiaSobreaviso !== undefined && { horasPorDiaSobreaviso: a.clt.horasPorDiaSobreaviso }),
          ...(a.clt?.valeAlimentacao !== undefined && { valeAlimentacaoCentavos: paraCentavos(a.clt.valeAlimentacao) }),
          ...(a.clt?.descontoValeAlimentacao !== undefined && {
            descontoValeAlimentacaoCentavos: paraCentavos(a.clt.descontoValeAlimentacao),
          }),
          ...(a.clt?.descontoConvenioMedico !== undefined && {
            descontoConvenioMedicoCentavos: paraCentavos(a.clt.descontoConvenioMedico),
          }),
          ...(a.clt?.descontoConvenioOdontologico !== undefined && {
            descontoConvenioOdontologicoCentavos: paraCentavos(a.clt.descontoConvenioOdontologico),
          }),
          ...(a.clt?.contribuicaoSindical !== undefined && {
            contribuicaoSindicalCentavos: paraCentavos(a.clt.contribuicaoSindical),
          }),
          ...(a.clt?.dsrSobreVariaveis !== undefined && { dsrSobreVariaveis: a.clt.dsrSobreVariaveis }),
        };
        await tx
          .insert(configuracoesClt)
          .values({ colaboradorId: id, ...clt })
          .onConflictDoUpdate({ target: configuracoesClt.colaboradorId, set: { ...clt, atualizadoEm: sql`now()` } });
      }

      if (atual.regime === 'PJ' || a.pj) {
        const pj = {
          ...(a.pj?.aliquotaImpostos !== undefined && { aliquotaImpostos: a.pj.aliquotaImpostos }),
          ...(a.pj?.diasRecessoRemunerado !== undefined && { diasRecessoRemunerado: a.pj.diasRecessoRemunerado }),
          ...(a.pj?.pagaHoraExcedente !== undefined && { pagaHoraExcedente: a.pj.pagaHoraExcedente }),
        };
        await tx
          .insert(configuracoesPj)
          .values({ colaboradorId: id, ...pj })
          .onConflictDoUpdate({ target: configuracoesPj.colaboradorId, set: { ...pj, atualizadoEm: sql`now()` } });
      }
    });

    return (await this.findById(id, ano))!;
  }

  /**
   * Dados mês a mês do ano (horas, sobreaviso, salário, PPR, abono, lançamentos do holerite) numa linha
   * por mês. Mês ainda sem linha é criado com a jornada como horas; numa linha existente,
   * só as colunas enviadas mudam.
   */
  private async gravarMeses(tx: Database, id: string, ano: number, jornada: number, a: AtualizacaoPerfil) {
    const colunas = {
      ...(a.horasMediasSemanaisPorMes && { horasSemanais: sql`excluded.horas_semanais` }),
      ...(a.diasSobreavisoPorMes && { diasSobreaviso: sql`excluded.dias_sobreaviso` }),
      ...(a.salarioPorMes && { salarioCentavos: sql`excluded.salario_centavos` }),
      ...(a.pprPorMes && { pprCentavos: sql`excluded.ppr_centavos` }),
      ...(a.abonoPorMes && { abonoCentavos: sql`excluded.abono_centavos` }),
      ...(a.lancamentosPorMes && {
        minutosSobreavisoLancados: sql`excluded.minutos_sobreaviso_lancados`,
        minutosBancoNormalLancados: sql`excluded.minutos_banco_normal_lancados`,
        minutosBanco100Lancados: sql`excluded.minutos_banco_100_lancados`,
      }),
      ...(a.valoresPagosPorMes && {
        sobreavisoPagoCentavos: sql`excluded.sobreaviso_pago_centavos`,
        bancoNormalPagoCentavos: sql`excluded.banco_normal_pago_centavos`,
        banco100PagoCentavos: sql`excluded.banco_100_pago_centavos`,
        dsrPagoCentavos: sql`excluded.dsr_pago_centavos`,
      }),
    };
    if (Object.keys(colunas).length === 0) return;

    const linhas = Array.from({ length: 12 }, (_, i) => {
      const l = a.lancamentosPorMes?.[i];
      const pago = a.valoresPagosPorMes?.[i];
      const centavosOuNull = (v: number | null) => (v === null ? null : paraCentavos(v));
      const salario = a.salarioPorMes?.[i];
      return {
        colaboradorId: id,
        ano,
        mes: i + 1,
        horasSemanais: a.horasMediasSemanaisPorMes?.[i] ?? jornada,
        ...(a.diasSobreavisoPorMes && { diasSobreaviso: a.diasSobreavisoPorMes[i] }),
        ...(a.salarioPorMes && { salarioCentavos: salario == null ? null : paraCentavos(salario) }),
        ...(a.pprPorMes && { pprCentavos: a.pprPorMes[i] > 0 ? paraCentavos(a.pprPorMes[i]) : null }),
        ...(a.abonoPorMes && { abonoCentavos: a.abonoPorMes[i] > 0 ? paraCentavos(a.abonoPorMes[i]) : null }),
        ...(l && {
          minutosSobreavisoLancados: paraMinutos(l.horasSobreaviso),
          minutosBancoNormalLancados: paraMinutos(l.horasBancoNormal),
          minutosBanco100Lancados: paraMinutos(l.horasBanco100),
        }),
        ...(pago && {
          sobreavisoPagoCentavos: centavosOuNull(pago.sobreaviso),
          bancoNormalPagoCentavos: centavosOuNull(pago.bancoNormal),
          banco100PagoCentavos: centavosOuNull(pago.banco100),
          dsrPagoCentavos: centavosOuNull(pago.dsr),
        }),
      };
    });
    await tx
      .insert(horasMensais)
      .values(linhas)
      .onConflictDoUpdate({ target: [horasMensais.colaboradorId, horasMensais.ano, horasMensais.mes], set: colunas });
  }
}

/** Como o pacote de autenticação compara e-mails: acentos em NFC, minúsculas, sem espaços. */
export const normalizarEmail = (email: string) => email.trim().normalize('NFC').toLowerCase();
