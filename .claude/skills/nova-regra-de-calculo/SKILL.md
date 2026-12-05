---
name: nova-regra-de-calculo
description: Use ao incluir ou alterar uma regra de cálculo do simulador, como um novo provento (adicional noturno, periculosidade, DSR), um desconto (vale-transporte, plano de saúde), um benefício ou um parâmetro que o colaborador ajusta na tela. Guia a mudança do domínio até a interface, com testes.
---

# Nova regra de cálculo

O cálculo vive só na API. O front apenas coleta parâmetros e exibe o resultado. Siga esta ordem:

1. **Tipos** (`apps/api/src/simulacao/domain/tipos.ts`)
   - Dado fixo do colaborador (vem do RH)? Adicione em `Colaborador` (`clt` ou `pj`).
   - Algo que ele ajusta na tela? Adicione em `ParametrosSimulacao`.
2. **Regra** (`apps/api/src/simulacao/domain/simulador.ts`)
   - Função pura, com comentário citando a base legal (artigo da CLT, súmula, lei).
   - Defina explicitamente se o valor tem incidência de INSS e IR e se integra 13º e férias.
   - Valor inicial em `parametrosIniciais()` a partir do perfil.
3. **Testes** (`simulador.spec.ts`): pelo menos um caso com valor calculado à mão e os limites (zero, máximo, regra que não se aplica).
4. **Validação da API** (`apps/api/src/simulacao/simulacao.ts`): campo no `parametrosSchema` com limites coerentes. O `satisfies z.ZodType<ParametrosSimulacao>` acusa campos faltando.
5. **Persistência**, se o dado for do perfil (`Colaborador`): siga a skill `alterar-banco-de-dados` (coluna, migration, repositório, `atualizacaoPerfilSchema` e tela "Meus dados"). Preencha também `colaboradores.seed.ts`.
6. **Tela** (`apps/web/src/Painel.tsx`): controle + linha no detalhamento. Os tipos chegam automaticamente via `apps/web/src/api.ts`.
7. **Documentação**: se for regra de negócio, acrescente em "Regras de negócio já decididas" no `CLAUDE.md` da raiz.
8. Valide: `npm test` na raiz, `npx tsc -b` em `apps/web` e, se mexeu na tela, abra o app e confira.
