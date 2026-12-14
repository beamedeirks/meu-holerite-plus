import { PasswordHasher } from '@nestjs/authentication';
import { COLABORADORES_SEED, SENHA_DEMO } from '../colaboradores/colaboradores.seed.js';
import { normalizarEmail, paraCentavos } from '../colaboradores/colaboradores.repository.js';
import type { Database } from './database.js';
import { colaboradores, configuracoesClt, configuracoesPj, feriasPeriodos, horasMensais } from './schema.js';

/**
 * Cria os colaboradores de demonstração. Idempotente: quem já existe (mesmo e-mail)
 * é mantido como está, inclusive com as alterações que tenha feito no perfil.
 * Retorna quantos foram criados.
 */
export async function semearDemonstracao(db: Database, hasher: PasswordHasher, ano = new Date().getFullYear()) {
  const passwordHash = await hasher.hash(SENHA_DEMO);
  let criados = 0;

  for (const c of COLABORADORES_SEED) {
    await db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(colaboradores)
        .values({
          email: normalizarEmail(c.email),
          passwordHash,
          nome: c.nome,
          cargo: c.cargo,
          regime: c.regime,
          salarioCentavos: paraCentavos(c.salario),
          horasSemanaisContrato: c.horasSemanaisContrato,
          dependentes: c.dependentes,
          dataAdmissao: c.dataAdmissao,
        })
        .onConflictDoNothing({ target: colaboradores.email })
        .returning({ id: colaboradores.id });
      if (!novo) return;
      criados++;

      await tx.insert(horasMensais).values(
        c.horasMediasSemanaisPorMes.map((horasSemanais, i) => ({
          colaboradorId: novo.id,
          ano,
          mes: i + 1,
          horasSemanais,
          diasSobreaviso: c.diasSobreavisoPorMes[i] ?? 0,
        })),
      );
      if (c.feriasProgramadas?.length)
        await tx.insert(feriasPeriodos).values(
          c.feriasProgramadas.map((f) => ({ colaboradorId: novo.id, ...f, inicio: `${ano}${f.inicio.slice(4)}` })),
        );
      if (c.clt) {
        const {
          valeAlimentacao,
          descontoValeAlimentacao,
          descontoConvenioMedico,
          descontoConvenioOdontologico,
          contribuicaoSindical,
          ...resto
        } = c.clt;
        await tx.insert(configuracoesClt).values({
          colaboradorId: novo.id,
          ...resto,
          valeAlimentacaoCentavos: paraCentavos(valeAlimentacao),
          descontoValeAlimentacaoCentavos: paraCentavos(descontoValeAlimentacao),
          descontoConvenioMedicoCentavos: paraCentavos(descontoConvenioMedico),
          descontoConvenioOdontologicoCentavos: paraCentavos(descontoConvenioOdontologico),
          contribuicaoSindicalCentavos: paraCentavos(contribuicaoSindical),
        });
      }
      if (c.pj) await tx.insert(configuracoesPj).values({ colaboradorId: novo.id, ...c.pj });
    });
  }
  return criados;
}
