# Meu Holerite+

Aplicação em que o colaborador faz login e simula, com os próprios dados (salário, regime CLT/PJ, jornada semanal), quanto vai receber de **banco de horas**, **13º**, **férias** (com venda de até 10 dias) e **salário mensal**. A base de tudo são as **horas semanais médias** que ele realmente trabalha em cada mês do ano.

Idioma do produto, do código de domínio e dos commits: **português (pt-BR)**.

## Estrutura

```
apps/
  api/   NestJS 12 (ESM, Vitest). Regras de cálculo, autenticação e dados do colaborador.
  web/   React 19 + Vite + TypeScript. Só exibe e coleta parâmetros: não calcula nada.
.claude/skills/   Skills do projeto (ver "Skills" abaixo).
```

- **Toda regra de cálculo fica na API**, em `apps/api/src/simulacao/domain/` (TypeScript puro, sem Nest), e é coberta por testes em `simulador.spec.ts`.
  - `tabelas.ts`: tabelas legais (INSS, IRRF, redução da Lei 15.270/2025). Atualize todo ano.
  - `impostos.ts`: INSS progressivo e IRRF (desconto simplificado + redução).
  - `calendario.ts`: 5º dia útil e data do adiantamento (feriados nacionais).
  - `simulador.ts`: horas, banco de horas, 13º, férias, salário mensal (CLT) e PJ.
  - `tipos.ts`: `Colaborador` (perfil) e `ParametrosSimulacao` (o que a tela ajusta).
- `apps/api/src/simulacao/simulacao.ts`: rotas `GET /api/me`, `GET /api/simulacao` (parâmetros iniciais + resultado) e `POST /api/simulacao` (recalcula). O schema Zod valida os parâmetros e deve continuar com `satisfies z.ZodType<ParametrosSimulacao>`.
- `apps/api/src/auth/auth.ts`: login por sessão com `@nestjs/authentication` (cookie `__Host-sid`). Todas as rotas exigem sessão, exceto as marcadas com `@Public()`. O colaborador só enxerga os próprios dados: sempre use `@CurrentUser()`, nunca um id vindo do cliente.
- `apps/api/src/colaboradores/`: repositório **em memória** com dados fictícios (`colaboradores.seed.ts`, senha `demo1234`). Será trocado pela integração com o RH/folha.
- O front importa **só tipos** da API (`apps/web/src/api.ts` → `../../api/src/...`). Não importe valores, porque isso levaria código do servidor para o bundle.
- Em dev, o Vite repassa `/api` para `localhost:3000` mantendo o `Host`, para que cookie e CSRF tratem as chamadas como mesma origem.

## Comandos

```bash
npm run install:all     # instala api e web
npm run dev:api         # API em http://localhost:3000
npm run dev:web         # front em http://localhost:5173
npm test                # testes unitários + e2e da API
npm run build
```

Antes de concluir uma mudança: `npm test` na raiz e `npx tsc -b` em `apps/web`.

## Regras de negócio já decididas

- Valor-hora CLT = salário ÷ (jornada semanal × 5), ou seja, divisor 220 para 44h e 200 para 40h. Hora extra = valor-hora × (1 + adicional), com adicional mínimo de 50%.
- Horas do mês = (média semanal − jornada) × 52/12.
- **Banco de horas** (compensação) não integra 13º nem férias. **HE paga em folha** é habitual: a média mensal integra 13º e férias.
- 13º: avos = meses com 15 dias ou mais trabalhados no ano. 1ª parcela = 50% sem descontos. IR do 13º sem desconto simplificado.
- Férias: venda de até 1/3 dos dias. Abono + 1/3 do abono sem INSS e sem IR.
- Salário mensal: sobreaviso = 1/3 da hora normal (CLT art. 244 §2º). Acionamento e banco pago no mês valem como HE (e as horas pagas saem do saldo do banco). Vale-alimentação é crédito à parte e o desconto sai da folha.
- Pagamento: `integral` (5º dia útil do mês seguinte) ou `adiantamento` (percentual do salário-base no dia 20, sem descontos, antecipado se não for dia útil, e o saldo no 5º dia útil). Sábado conta como dia útil.
- PJ: sem 13º/férias/banco por lei. Mostramos a provisão mensal equivalente, as horas excedentes (se o contrato pagar), o recesso contratual e os impostos por alíquota estimada.
- Simplificações conhecidas (candidatas a evolução): DSR sobre HE, reflexo do sobreaviso em 13º/férias, faltas reduzindo dias de férias, feriados locais, IR combinado de férias com o salário do mês.

## Segurança e dados

- Salário e dados pessoais são sensíveis: não registre em log valores de salário nem parâmetros de simulação, e não envie esses dados a serviços externos (a telemetria do scaffold do Nest foi removida de propósito).
- Não comite `.env` nem segredos.

## Skills

As skills do projeto ficam em `.claude/skills/<nome>/SKILL.md` e são carregadas pelo Claude Code quando a tarefa combina com a descrição delas.

Para registrar uma nova skill:
1. Crie `.claude/skills/<nome-em-kebab-case>/SKILL.md` com o frontmatter `name` e `description`. A descrição diz **quando** usar a skill, e é por ela que o Claude decide carregá-la.
2. No corpo, escreva o passo a passo, os arquivos envolvidos e como validar.
3. Acrescente uma linha na tabela abaixo.

| Skill | Quando usar |
|---|---|
| [`atualizar-tabelas-legais`](.claude/skills/atualizar-tabelas-legais/SKILL.md) | Virada de ano ou mudança de lei: INSS, IRRF, salário mínimo, redução do IR. |
| [`nova-regra-de-calculo`](.claude/skills/nova-regra-de-calculo/SKILL.md) | Incluir ou alterar um provento, desconto ou parâmetro da simulação, do domínio até a tela. |

Skills oficiais do NestJS (instaladas pelo scaffold em `apps/api/.claude/skills/`, atualizáveis com `npx @nestjs/skills add --agent all` dentro de `apps/api`): `nestjs`, `nestjs-feature`, `nestjs-auth`, `nestjs-data`, `nestjs-testing` e `nestjs-production`. Elas se aplicam a arquivos de `apps/api/`. Detalhes do Nest 12 estão em `apps/api/AGENTS.md`.
