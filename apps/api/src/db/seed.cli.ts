/**
 * `npm run db:seed`: aplica as migrations e cria os colaboradores de demonstração.
 * Não roda em produção.
 */
import { PasswordHasher } from '@nestjs/authentication';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { carregarEnv, databaseUrl } from './database.js';
import { semearDemonstracao } from './seed.js';

carregarEnv();
if (process.env.NODE_ENV === 'production') {
  console.error('db:seed não roda com NODE_ENV=production.');
  process.exit(1);
}

const db = drizzle({ connection: databaseUrl() });
try {
  await migrate(db, { migrationsFolder: './drizzle' });
  const criados = await semearDemonstracao(db, new PasswordHasher());
  console.log(`Seed concluído: ${criados} colaborador(es) criado(s).`);
} finally {
  await db.$client.end();
}
