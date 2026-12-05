import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

/** Tipo do banco injetado com `@InjectDrizzle()`: vale para o driver `pg` (app) e o PGlite (testes). */
export type Database = PgAsyncDatabase<PgQueryResultHKT>;

export const DATABASE_URL_PADRAO = 'postgres://holerite:holerite@localhost:5432/meu_holerite';

/** Carrega o `.env` da pasta atual, se existir (variáveis já definidas no ambiente têm prioridade). */
export function carregarEnv() {
  try {
    process.loadEnvFile();
  } catch {
    // sem .env: valem as variáveis do ambiente e os padrões de desenvolvimento
  }
}

export const databaseUrl = () => process.env.DATABASE_URL ?? DATABASE_URL_PADRAO;


/** Drizzle embrulha o erro do driver: percorre as causas. 23505 = unique_violation no PostgreSQL. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}
