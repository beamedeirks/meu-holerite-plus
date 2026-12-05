import { Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { databaseUrl, type Database } from './database.js';

/** Token da conexão: os testes trocam por um PGlite com `.overrideProvider(CONEXAO_BANCO)`. */
export const CONEXAO_BANCO = Symbol('CONEXAO_BANCO');

@Module({
  providers: [
    {
      provide: CONEXAO_BANCO,
      useFactory: async (): Promise<Database> => {
        const db = drizzle({ connection: databaseUrl() });
        // Uma instância só (dev): aplica as migrations na subida. Com várias instâncias,
        // rode `npm run db:migrate` como etapa do deploy.
        await migrate(db, { migrationsFolder: './drizzle' });
        return db;
      },
    },
  ],
  exports: [CONEXAO_BANCO],
})
class ConexaoModule {}

export const BancoModule = DrizzleModule.forRootAsync({
  imports: [ConexaoModule],
  inject: [CONEXAO_BANCO],
  useFactory: (db: Database) => ({ db }),
});
