---
name: alterar-banco-de-dados
description: Use ao criar ou alterar tabelas e colunas do PostgreSQL do Meu Holerite+ (schema Drizzle em apps/api/src/db/schema.ts), gerar migrations, ou quando um novo dado do colaborador precisa ser persistido e editável em "Meus dados".
---

# Alterar o banco de dados

Stack: PostgreSQL 18 (Docker), Drizzle ORM v1 (`@nestjs/drizzle`), migrations em `apps/api/drizzle/`.
Para regras gerais do Nest com banco, veja também a skill `nestjs-data`.

## Passo a passo

1. **Schema** em `apps/api/src/db/schema.ts`:
   - dinheiro em centavos (`integer`, sufixo `_centavos`); horas e percentuais em `numeric({ precision, scale, mode: 'number' })`;
   - nomes de coluna em `snake_case` e propriedades em `camelCase`;
   - coluna nova em tabela existente: `notNull()` precisa de `default(...)`, senão a migration falha com linhas já gravadas;
   - FK para colaborador com `onDelete: 'cascade'`; regras simples como `check(...)`.
2. **Migration**: `npm run db:generate -- --name=<o_que_mudou>` na raiz. **Leia o SQL gerado** antes de commitar, principalmente em renomeações (o Drizzle pode gerar drop + create e perder dados). Nunca edite uma migration já commitada.
3. **Repositório** (`apps/api/src/colaboradores/colaboradores.repository.ts`): mapeie a coluna em `findById` (centavos → reais) e em `atualizar` (reais → centavos, só se o campo vier). Atualizações sempre com `where` pelo id do colaborador da sessão.
4. **Domínio / API**: campo em `Colaborador` (`tipos.ts`) e, se for editável, no `atualizacaoPerfilSchema` (`perfil.ts`) e em `AtualizacaoPerfil` (`apps/web/src/api.ts`).
5. **Seed** (`apps/api/src/db/seed.ts` + `colaboradores.seed.ts`): preencha para os usuários de demonstração.
6. **Tela**: campo em `apps/web/src/MeusDados.tsx`.
7. **Testes**: o e2e (`apps/api/test/app.e2e-spec.ts`) roda as migrations reais num PGlite. Cubra leitura e `PATCH /api/me` do campo novo.
8. **Aplicar localmente**: `npm run db:up` e reinicie a API (as migrations rodam na subida) ou `npm --prefix apps/api run db:migrate`.
9. Valide: `npm test` na raiz e `npx tsc -b` em `apps/web`.
