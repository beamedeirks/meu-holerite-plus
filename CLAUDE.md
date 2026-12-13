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

- **Toda regra de cálculo fica na API**, em `apps/api/src/simulacao/domain/` (TypeScript puro, sem Nest), e é coberta por testes em `simulador.spec.ts`, `bancoDeHoras.spec.ts`, `referencia.spec.ts`, `holerite.spec.ts`, `decimoTerceiro.spec.ts`, `ppr.spec.ts`, `abono.spec.ts`, `feriasProgramadas.spec.ts` e `conferencia.spec.ts`.
  - `tabelas.ts`: tabelas legais (INSS, IRRF, redução da Lei 15.270/2025). Atualize todo ano.
  - `impostos.ts`: INSS progressivo e IRRF (desconto simplificado + redução).
  - `calendario.ts`: 5º dia útil, data do adiantamento, pagamento e dias por mês das férias (feriados nacionais).
  - `simulador.ts`: horas, banco de horas, 13º, férias, salário mensal (CLT) e PJ.
  - `tipos.ts`: `Colaborador` (perfil) e `ParametrosSimulacao` (o que a tela ajusta).
- `apps/api/src/simulacao/simulacao.ts`: rotas `GET /api/simulacao` (parâmetros iniciais + resultado) e `POST /api/simulacao` (recalcula). O schema Zod valida os parâmetros e deve continuar com `satisfies z.ZodType<ParametrosSimulacao>`.
- `apps/api/src/colaboradores/perfil.ts`: `GET /api/me` e `PATCH /api/me` (o colaborador altera o próprio perfil: só os campos enviados mudam; e-mail e senha ficam de fora). O schema é `.strict()`: um campo desconhecido, como `id` ou `email`, dá 400.
- `apps/api/src/auth/auth.ts`: cadastro (`POST /api/auth/sign-up`: conta + dados mínimos do contrato, já entra logado) e login por sessão com `@nestjs/authentication` (cookie `__Host-sid`). E-mail é aparado e vai para minúsculas antes de validar; e-mail repetido dá 409 pela restrição única do banco. A senha precisa ter de 8 a 128 caracteres, regra aplicada só no cadastro. Todas as rotas exigem sessão, exceto as marcadas com `@Public()`. O colaborador só enxerga os próprios dados: sempre use `@CurrentUser()`, nunca um id vindo do cliente.
- **Banco (PostgreSQL + Drizzle, `@nestjs/drizzle`)**, em `apps/api/src/db/`:
  - `schema.ts`: tabelas `colaboradores`, `horas_mensais` (uma linha por colaborador/ano/mês, ou seja, histórico de anos), `configuracoes_clt` e `configuracoes_pj` (1:1, preservadas ao trocar de regime) e `ferias_periodos` (férias programadas: início, dias, dias vendidos; o `PATCH /api/me` com `feriasProgramadas` substitui as do ano corrente).
  - `horas_mensais` guarda tudo o que varia por mês: horas semanais, dias de sobreaviso, salário do mês (`salario_centavos`, null = salário atual) o lançado do holerite em **minutos** (`minutos_sobreaviso_lancados`, `minutos_banco_normal_lancados`, `minutos_banco_100_lancados`; null = não lançado) e o valor pago em cada linha para a conferência (`*_pago_centavos`: sobreaviso, banco normal, banco 100%, DSR; null = não informado). O repositório grava tudo isso em `gravarMeses`: só as colunas enviadas mudam.
  - Convenções: dinheiro em **centavos** (`integer`); horas e percentuais em `numeric` com `mode: 'number'`; datas em `timestamptz`. A conversão reais ↔ centavos acontece só no repositório (`colaboradores.repository.ts`). O domínio e a API trabalham em reais.
  - Migrations versionadas em `apps/api/drizzle/`, aplicadas na subida da API (`db.module.ts`). Nunca edite uma migration já commitada: gere outra.
  - `seed.ts` / `seed.cli.ts`: colaboradores de demonstração (`colaboradores.seed.ts`, senha `demo1234`). É idempotente e não roda em produção.
  - O repositório retorna só `Colaborador`. O hash da senha sai apenas em `findCredentials`, usado no login.
  - Mês sem registro em `horas_mensais` vale a jornada contratada.
- O front importa **só tipos** da API (`apps/web/src/api.ts` → `../../api/src/...`). Não importe valores, porque isso levaria código do servidor para o bundle.
- **Telas do front**: "Simulação" (`Painel.tsx`, só simula; ordem CLT: salário do mês, gráfico de sobreaviso/extras, sem extras × com extras, aumento, banco, e 13º + férias lado a lado: o que é ajustado ali não é salvo, exceto as horas pelo botão da faixa), "Mês a mês" (`MesAMes.tsx`: tudo o que varia por mês, inclusive reajustes e lançamentos do holerite) e "Meus dados" (`MeusDados.tsx`: contrato e valores fixos). Dado novo por mês vai para "Mês a mês", não para "Meus dados". Todo dado por mês é indexado pelo **mês de referência (competência)** do holerite, nunca pelo mês do pagamento: a tela avisa isso e mostra a data de pagamento de cada mês (`pagamentosDoAno`, calculado na API).
- Horas no formato do holerite (hh:mm): `CampoHoras` (`apps/web/src/CampoHoras.tsx`), que aceita "90:20" ou decimal. Em branco = null.
- Campos formatados com unidade fixa (`CampoFormatado`, base de `CampoMoeda` com prefixo R$ e `CampoHora` com sufixo h): selecionam ao focar, validam enquanto digita e formatam ao sair. Use-os para valores em reais e horas; `CampoNumero` fica para quantidades e percentuais. `CampoHoras` (null = não lançado) continua nos lançamentos do holerite.
- Cabeçalho com as abas (Simulação, Mês a mês, Meus dados, Sair) fica em `App.tsx`, comum às três telas; as telas não têm cabeçalho próprio.
- Gráfico da Simulação (CLT): sobreaviso e horas extras pagas por mês (`GraficoVariaveis.tsx`, dados em `variaveisPorMes` da API). Cores da paleta de referência validada para daltonismo (azul `#257de0` + laranja `#f47230`). O laranja tem contraste abaixo de 3:1, por isso o gráfico mantém a legenda e a visão em tabela. Clicar num mês seleciona esse mês no "Salário do mês". O PJ continua com o gráfico de horas semanais (`GraficoHoras.tsx`).
- Card "Salário do mês" (CLT): componentes em `apps/web/src/salario/` (`CartaoSalarioMes` monta; `NavegadorMes`, `BarraComposicao`, `Holerite`, `LinhaPagamentos`; estilos em `salario.css`). Líquido em destaque, barra "para onde vai o bruto" (líquido azul, impostos laranja, outros descontos verde `#00b894`; todo bloco mostra a %, com largura mínima do rótulo), holerite com etiqueta de origem só nas linhas que pedem atenção (estimado, holerite, reajuste, mês a mês) e linha do tempo dos pagamentos.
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
- **Médias de variáveis no 13º e nas férias** (`decimoTerceiro.spec.ts`, caso de referência com valores de exemplo):
  - Entram as variáveis habituais: sobreaviso (lançado ou dias × horas), HE pagas em folha e **horas do banco pagas** no fechamento (lançadas ou estimadas). Horas do banco compensadas com folga não entram.
  - Duas partes, como no holerite (validado com um holerite real da 1ª parcela: 13º salário + média horas + média valor, diferença abaixo de 0,1%):
    - **média de horas** (`valorHoras`): média das **horas** × valor-hora vigente (Súmula 347 do TST);
    - **média de valor** (`valorDsr`): o DSR em reais de cada mês, com o valor-hora daquele mês, e depois a média.
  - Tudo só sobre os meses trabalhados no ano. `decimoTerceiro.composicaoPrimeiraParcela` e `composicao` trazem salário, média de horas e média de valor, já proporcionais.
  - DSR configurável (`dsrSobreVariaveis`: `horas_extras` é o padrão, pela Súmula 172; também `todas` ou `nenhum`). O fator de cada mês = (domingos + feriados nacionais) ÷ dias úteis (`fatorDSR` em `calendario.ts`).
  - **DSR no salário do mês** (`proventos.dsr`, detalhe em `mensal.dsr`): mesma configuração, sobre as variáveis pagas no mês (HE em folha, acionamentos e banco no fechamento, lançado ou estimado; com `todas`, também o sobreaviso) ÷ dias úteis × domingos e feriados nacionais. Tem INSS, IR e FGTS. "Sem extras × com extras" zera junto com os extras.
- **Fechamento do banco** (`domain/bancoDeHoras.ts`): ciclos de 3 ou 6 meses que fecham num dia fixo (ex.: dia 20 de mar/jun/set/dez). O ciclo vai do dia seguinte ao fechamento anterior até o dia do fechamento, e meses cortados entram proporcionais aos dias. O saldo positivo é pago como HE na folha do mês do fechamento (5º dia útil do mês seguinte: fechou 20/dez, cai no pagamento de janeiro). Saldo negativo não gera pagamento. As folgas informadas abatem o ciclo atual (o primeiro que fecha a partir do mês simulado). Dia maior que o mês usa o último dia. Ciclo que começa no ano anterior usa as horas desse ano, se registradas; se não houver, considera a jornada e a tela avisa.
- 13º: avos = meses com 15 dias ou mais trabalhados no ano.
  - 1ª parcela = (salário de outubro + média de jan a out) × avos/12 ÷ 2, sem descontos.
  - 13º final = (salário de dezembro + média de jan a nov) × avos/12 (Decreto 57.155/65). INSS e IR saem todos na 2ª parcela. IR sem desconto simplificado.
  - Férias: salário atual + média do ano.
- Férias: venda de até 1/3 dos dias. Abono + 1/3 do abono sem INSS e sem IR.
- **Férias programadas** (`feriasProgramadas`, `feriasProgramadas.spec.ts`; cadastro no card "Férias do ano" do Mês a mês):
  - Até 3 períodos no ano, um com 14 dias ou mais quando divididas e os demais com 5 ou mais (CLT art. 134 §1º), até 10 dias vendidos, sem sobreposição. A API valida (`perfil.ts`) e a tela avisa antes de salvar.
  - Recibo de cada período: pago até 2 dias antes do início, antecipado se cair em domingo ou feriado (art. 145). Base = salário do mês de início + média das variáveis dos meses anteriores do ano. INSS e IR no próprio recibo (IR separado do salário).
  - Mês com férias (mês comercial de 30 dias): o salário paga só os dias trabalhados e o adiantamento é 40% desse valor. O INSS é o da competência inteira (salário + férias + 1/3 dos dias gozados no mês, até o teto) menos a parte já retida no recibo. O FGTS inclui férias + 1/3. Período que atravessa o mês divide valores e INSS pelos dias de cada mês. O recibo aparece no mês de início.
  - No card "Salário do mês": etiqueta do período, barra de dias trabalhados × férias, quanto vem a menos que num mês sem férias (`liquidoSemFerias`), recibo no formato do holerite e na linha do tempo, e "· férias" no seletor de mês. O card "Férias" da Simulação lista os períodos (clicar seleciona o mês) e calcula só o **saldo**: dias de direito − dias programados no ano (descanso + vendidos), com venda até 1/3 do direito menos o já vendido (`ferias.diasProgramados`, `diasRestantes`, `vendaMaxima`). Sem saldo, mostra que não há mais férias a receber.
- Salário mensal: sobreaviso = 1/3 da hora normal (CLT art. 244 §2º). As horas de sobreaviso do mês = **dias de escala no mês** (`horas_mensais.dias_sobreaviso`, variam mês a mês) × **horas por dia** (padrão 24). Acionamento vale como HE. O banco entra no salário só nos meses de fechamento. Vale-alimentação é crédito à parte e o desconto sai da folha. Convênio médico, convênio odontológico e contribuição sindical são descontos mensais em R$ (só CLT), aplicados depois dos impostos: não reduzem a base do IRRF na fonte (saúde só é dedutível na declaração anual).
- **IRRF** (`impostos.ts`): imposto da tabela e redução da Lei 15.270 são arredondados ao centavo cada um e depois subtraídos, como no holerite. Rendimento tributável até R$ 5.000 = IR zero (inclusive no 13º, sem simplificado). Caso de referência: `referencia.spec.ts` (valores de exemplo conferidos à mão). Os testes usam só valores fictícios, nunca dados reais de colaboradores.
- **FGTS** = 8% do bruto (depósito da empresa, não sai do líquido). **Carga tributária** = INSS + IRRF do mês.
- **Impacto dos extras** (`calcularImpactoExtras`): recalcula o mês sem HE, banco, sobreaviso e acionamentos e compara com o mês completo: extras brutos, líquidos, aumento de carga tributária, de FGTS e aproveitamento (líquido ÷ bruto do extra). Fica `null` se o mês não tem extras.
- **Projeção de aumento** (`projetarAumento`, parâmetro `aumentoSalarial` em R$ ou %): recalcula a simulação com o novo salário, mantendo extras e descontos. Como HE, banco e sobreaviso dependem do valor-hora, o bruto sobe um pouco mais que o aumento.
- **Salário por mês** (reajuste no meio do ano): cada mês usa o salário da época (`salarioDoMes`) para salário-base, valor-hora, sobreaviso, banco do fechamento daquele mês e adiantamento. 13º usa o salário de dezembro; férias usam o salário atual. Projeção de aumento parte do salário do mês simulado. Na tela, mudar o salário de um mês faz os meses seguintes acompanharem.
- **Lançado do holerite** (`lancamentosPorMes`, `holerite.spec.ts`): horas de sobreaviso lançadas substituem dias × horas por dia. Banco lançado (horas com o adicional do contrato + horas a 100%) substitui o valor do ciclo que fecha naquele mês, e o saldo estimado continua visível. Se for lançado num mês sem fechamento, entra só no salário daquele mês. "Sem extras × com extras" também zera o que foi lançado.
- **Conferência do holerite** (`valoresPagosPorMes`, `conferenciaHolerite`, `conferencia.spec.ts`): o objetivo é achar erro de cálculo da folha. O colaborador informa quanto o holerite pagou em cada linha (sobreaviso, banco normal, banco 100%, DSR), no card "Conferência do holerite" do Mês a mês. A API recalcula o devido com as horas reais (hh:mm → minutos ÷ 60, Súmula 366 do TST: 08:39 = 8,65 h) e o valor-hora do mês. O DSR devido é sobre as variáveis devidas, por isso inclui o reflexo do que faltou. Diferença = devido − pago (positivo = deixaram de pagar), por mês e no ano, mais 8% de FGTS não depositado. O mês conferido mostra o quadro devido × pago no card "Salário do mês".
- **Abono indenizatório** (`abonoPorMes`, `abono.spec.ts`): valores da convenção coletiva pagos à parte (ex.: diferenças pagas depois), no mês de referência de cada parcela. Fica sem INSS e sem FGTS (Lei 8.212, art. 28 §9º, "e", 7): a base deles é `baseInss` = bruto − abono. Entra na base do IR do mês, porque convenção coletiva não cria isenção de IR. Não conta como extra.
- **PPR/PLR** (`pprPorMes`, `ppr.spec.ts`): valor bruto no mês de referência em que foi pago (pode haver mais de um no ano). Na tela é só um provento do salário daquele mês (não tem cartão próprio). Entra no bruto e no líquido do mês, mas fica fora da base do INSS, do FGTS e do IRRF mensal. Tem IR exclusivo pela tabela de PLR (`IR_PLR_2026` em `tabelas.ts`: isento até R$ 8.214,40), sobre o acumulado do ano menos o já retido (`irPpr`, que entra na carga tributária). Não conta como extra.
- Pagamento: `integral` (5º dia útil do mês seguinte) ou `adiantamento` (sempre **40%** do salário-base do mês no dia 20, constante `PERCENTUAL_ADIANTAMENTO` em `simulador.ts`, não configurável, sem descontos, antecipado se não for dia útil, e o saldo no 5º dia útil). Sábado conta como dia útil.
- PJ: sem 13º/férias/banco por lei. Mostramos a provisão mensal equivalente, as horas excedentes (se o contrato pagar), o recesso contratual e os impostos por alíquota estimada.
- Simplificações conhecidas (candidatas a evolução): ajuste do 13º em janeiro pelas variáveis de dezembro, faltas reduzindo dias de férias, férias que começam em dezembro e terminam em janeiro (o recibo fica no ano de início), feriados locais, IR combinado de férias com o salário do mês.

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
