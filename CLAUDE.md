# Meu Holerite+

Aplicação em que o colaborador faz login e simula, com os próprios dados (salário, regime CLT/PJ, jornada semanal), quanto vai receber de **banco de horas**, **13º**, **férias** (com venda de até 10 dias) e **salário mensal**. A base de tudo são as **horas semanais médias** que ele realmente trabalha em cada mês do ano.

Idioma do produto, do código de domínio e dos commits: **português (pt-BR)**.

## Estrutura

```
apps/
  api/   NestJS 12 (ESM, Vitest). Regras de cálculo, autenticação e dados do colaborador.
  web/   React 19 + Vite + TypeScript. Só exibe e coleta parâmetros: não calcula nada.
docker-compose.yml   PostgreSQL 18 de desenvolvimento.
.claude/skills/      Skills do projeto (ver "Skills" abaixo).
```

- **Toda regra de cálculo fica na API**, em `apps/api/src/simulacao/domain/` (TypeScript puro, sem Nest), e é coberta por testes em `simulador.spec.ts`, `bancoDeHoras.spec.ts`, `planilha.spec.ts` e `holerite.spec.ts`.
  - `tabelas.ts`: tabelas legais (INSS, IRRF, redução da Lei 15.270/2025). Atualize todo ano.
  - `impostos.ts`: INSS progressivo e IRRF (desconto simplificado + redução).
  - `calendario.ts`: 5º dia útil e data do adiantamento (feriados nacionais).
  - `simulador.ts`: horas, banco de horas, 13º, férias, salário mensal (CLT) e PJ.
  - `tipos.ts`: `Colaborador` (perfil) e `ParametrosSimulacao` (o que a tela ajusta).
- `apps/api/src/simulacao/simulacao.ts`: rotas `GET /api/simulacao` (parâmetros iniciais + resultado) e `POST /api/simulacao` (recalcula). O schema Zod valida os parâmetros e deve continuar com `satisfies z.ZodType<ParametrosSimulacao>`.
- `apps/api/src/colaboradores/perfil.ts`: `GET /api/me` e `PATCH /api/me` (o colaborador altera o próprio perfil: só os campos enviados mudam; e-mail e senha ficam de fora). O schema é `.strict()`: um campo desconhecido, como `id` ou `email`, dá 400.
- `apps/api/src/auth/auth.ts`: cadastro (`POST /api/auth/sign-up`: conta + dados mínimos do contrato, já entra logado) e login por sessão com `@nestjs/authentication` (cookie `__Host-sid`). E-mail é aparado e vai para minúsculas antes de validar; e-mail repetido dá 409 pela restrição única do banco. A senha precisa ter de 8 a 128 caracteres, regra aplicada só no cadastro. Todas as rotas exigem sessão, exceto as marcadas com `@Public()`. O colaborador só enxerga os próprios dados: sempre use `@CurrentUser()`, nunca um id vindo do cliente.
- **Banco (PostgreSQL + Drizzle, `@nestjs/drizzle`)**, em `apps/api/src/db/`:
  - `schema.ts`: tabelas `colaboradores`, `horas_mensais` (uma linha por colaborador/ano/mês, ou seja, histórico de anos), `configuracoes_clt` e `configuracoes_pj` (1:1, preservadas ao trocar de regime).
  - `horas_mensais` guarda tudo o que varia por mês: horas semanais, dias de sobreaviso, salário do mês (`salario_centavos`, null = salário atual) e o lançado do holerite em **minutos** (`minutos_sobreaviso_lancados`, `minutos_banco_normal_lancados`, `minutos_banco_100_lancados`; null = não lançado). O repositório grava tudo isso em `gravarMeses`: só as colunas enviadas mudam.
  - Convenções: dinheiro em **centavos** (`integer`); horas e percentuais em `numeric` com `mode: 'number'`; datas em `timestamptz`. A conversão reais ↔ centavos acontece só no repositório (`colaboradores.repository.ts`). O domínio e a API trabalham em reais.
  - Migrations versionadas em `apps/api/drizzle/`, aplicadas na subida da API (`db.module.ts`). Nunca edite uma migration já commitada: gere outra.
  - `seed.ts` / `seed.cli.ts`: colaboradores de demonstração (`colaboradores.seed.ts`, senha `demo1234`). É idempotente e não roda em produção.
  - O repositório retorna só `Colaborador`. O hash da senha sai apenas em `findCredentials`, usado no login.
  - Mês sem registro em `horas_mensais` vale a jornada contratada.
- O front importa **só tipos** da API (`apps/web/src/api.ts` → `../../api/src/...`). Não importe valores, porque isso levaria código do servidor para o bundle.
- **Telas do front**: "Simulação" (`Painel.tsx`, só simula: o que é ajustado ali não é salvo, exceto as horas pelo botão da faixa), "Mês a mês" (`MesAMes.tsx`: tudo o que varia por mês, inclusive reajustes e lançamentos do holerite) e "Meus dados" (`MeusDados.tsx`: contrato e valores fixos). Dado novo por mês vai para "Mês a mês", não para "Meus dados".
- Horas no formato do holerite (hh:mm): `CampoHoras` (`apps/web/src/CampoHoras.tsx`), que aceita "95:38" ou decimal. Em branco = null.
- Campos numéricos no front: sempre `CampoNumero` (`apps/web/src/CampoNumero.tsx`), nunca `<input type="number">` direto. Ele seleciona o valor ao focar (digitar substitui o 0) e permite apagar enquanto edita.
- Em dev, o Vite repassa `/api` para `localhost:3000` mantendo o `Host`, para que cookie e CSRF tratem as chamadas como mesma origem.

## Comandos

```bash
npm run install:all     # instala api e web
npm run db:up           # sobe o PostgreSQL no Docker (porta 5432)
npm run db:seed         # aplica migrations e cria os usuários de demonstração
npm run dev:api         # API em http://localhost:3000 (aplica migrations ao subir)
npm run dev:web         # front em http://localhost:5173
npm test                # testes unitários + e2e da API (e2e usa PGlite: não precisa do Docker)
npm run db:generate -- --name=<o_que_mudou>   # nova migration após mudar o schema
npm run db:studio       # navegador do banco (Drizzle Studio)
npm run build
```

Configuração: `apps/api/.env` (copie de `.env.example`). Sem `.env`, valem os padrões do `docker-compose.yml`.

Antes de concluir uma mudança: `npm test` na raiz e `npx tsc -b` em `apps/web`.

## Regras de negócio já decididas

- Valor-hora CLT = salário ÷ (jornada semanal × 5), ou seja, divisor 220 para 44h e 200 para 40h. Hora extra = valor-hora × (1 + adicional), com adicional mínimo de 50%.
- Horas do mês = (média semanal − jornada) × 52/12.
- **Banco de horas** (compensação) não integra 13º nem férias. **HE paga em folha** é habitual: a média mensal integra 13º e férias.
- **Fechamento do banco** (`domain/bancoDeHoras.ts`): ciclos de 3 ou 6 meses que fecham num dia fixo (ex.: dia 20 de mar/jun/set/dez). O ciclo vai do dia seguinte ao fechamento anterior até o dia do fechamento, e meses cortados entram proporcionais aos dias. O saldo positivo é pago como HE na folha do mês do fechamento (5º dia útil do mês seguinte: fechou 20/dez, cai no pagamento de janeiro). Saldo negativo não gera pagamento. As folgas informadas abatem o ciclo atual (o primeiro que fecha a partir do mês simulado). Dia maior que o mês usa o último dia. Ciclo que começa no ano anterior usa as horas desse ano, se registradas; se não houver, considera a jornada e a tela avisa.
- 13º: avos = meses com 15 dias ou mais trabalhados no ano. 1ª parcela = 50% sem descontos. IR do 13º sem desconto simplificado.
- Férias: venda de até 1/3 dos dias. Abono + 1/3 do abono sem INSS e sem IR.
- Salário mensal: sobreaviso = 1/3 da hora normal (CLT art. 244 §2º). As horas de sobreaviso do mês = **dias de escala no mês** (`horas_mensais.dias_sobreaviso`, variam mês a mês) × **horas por dia** (padrão 24). Acionamento vale como HE. O banco entra no salário só nos meses de fechamento. Vale-alimentação é crédito à parte e o desconto sai da folha. Convênio médico, convênio odontológico e contribuição sindical são descontos mensais em R$ (só CLT), aplicados depois dos impostos: não reduzem a base do IRRF na fonte (saúde só é dedutível na declaração anual).
- **IRRF** (`impostos.ts`): imposto da tabela e redução da Lei 15.270 são arredondados ao centavo cada um e depois subtraídos, como no holerite. Rendimento tributável até R$ 5.000 = IR zero (inclusive no 13º, sem simplificado). Caso de referência: `planilha.spec.ts` (holerite real de R$ 5.940); a planilha soma sem arredondar e pode diferir 1 centavo.
- **FGTS** = 8% do bruto (depósito da empresa, não sai do líquido). **Carga tributária** = INSS + IRRF do mês.
- **Impacto dos extras** (`calcularImpactoExtras`): recalcula o mês sem HE, banco, sobreaviso e acionamentos e compara com o mês completo: extras brutos, líquidos, aumento de carga tributária, de FGTS e aproveitamento (líquido ÷ bruto do extra). Fica `null` se o mês não tem extras.
- **Projeção de aumento** (`projetarAumento`, parâmetro `aumentoSalarial` em R$ ou %): recalcula a simulação com o novo salário, mantendo extras e descontos. Como HE, banco e sobreaviso dependem do valor-hora, o bruto sobe um pouco mais que o aumento.
- **Salário por mês** (reajuste no meio do ano): cada mês usa o salário da época (`salarioDoMes`) para salário-base, valor-hora, sobreaviso, banco do fechamento daquele mês e adiantamento. 13º usa o salário de dezembro; férias usam o salário atual. Projeção de aumento parte do salário do mês simulado. Na tela, mudar o salário de um mês faz os meses seguintes acompanharem.
- **Lançado do holerite** (`lancamentosPorMes`, `holerite.spec.ts`): horas de sobreaviso lançadas substituem dias × horas por dia. Banco lançado (horas com o adicional do contrato + horas a 100%) substitui o valor do ciclo que fecha naquele mês, e o saldo estimado continua visível. Se for lançado num mês sem fechamento, entra só no salário daquele mês. "Sem extras × com extras" também zera o que foi lançado.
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
| [`alterar-banco-de-dados`](.claude/skills/alterar-banco-de-dados/SKILL.md) | Criar ou mudar tabela/coluna no PostgreSQL: schema Drizzle, migration, repositório, seed e testes. |

Skills oficiais do NestJS (instaladas pelo scaffold em `apps/api/.claude/skills/`, atualizáveis com `npx @nestjs/skills add --agent all` dentro de `apps/api`): `nestjs`, `nestjs-feature`, `nestjs-auth`, `nestjs-data`, `nestjs-testing` e `nestjs-production`. Elas se aplicam a arquivos de `apps/api/`. Detalhes do Nest 12 estão em `apps/api/AGENTS.md`.
