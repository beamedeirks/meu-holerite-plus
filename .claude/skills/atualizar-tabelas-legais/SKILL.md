---
name: atualizar-tabelas-legais
description: Use quando for preciso atualizar as tabelas legais do simulador (faixas e teto do INSS, tabela progressiva do IRRF, dedução por dependente, desconto simplificado, redução do IR da Lei 15.270/2025, tabela exclusiva de IR sobre PLR/PPR, salário mínimo), por exemplo na virada do ano ou após uma nova lei/portaria.
---

# Atualizar tabelas legais

As tabelas ficam em um único arquivo: `apps/api/src/simulacao/domain/tabelas.ts`.

## Passo a passo

1. **Confirme os valores em fonte oficial** antes de editar. Não use valores de memória.
   - INSS: portaria interministerial MPS/MF do ano (gov.br/inss).
   - IRRF: tabela progressiva mensal da Receita Federal (gov.br/receitafederal).
   - PLR/PPR: tabela exclusiva de IR sobre participação nos lucros (Receita Federal; muda junto com a tabela mensal). Fica em `IR_PLR_2026`. Confira que a parcela a deduzir é contínua entre as faixas: sites costumam divergir em centavos.
   - Redução do IR: Lei 15.270/2025 e eventuais atualizações.
2. Atualize as constantes em `tabelas.ts` e o comentário com o ano/vigência. Se a vigência mudar no meio do ano, discuta com a pessoa antes de modelar (hoje há uma tabela por vez).
3. Ajuste os valores esperados em `apps/api/src/simulacao/domain/simulador.spec.ts` (blocos `INSS` e `IRRF`), **recalculando à mão** pelo menos:
   - INSS de um salário no meio das faixas e de um salário acima do teto;
   - IRRF com desconto simplificado, na faixa de isenção, na redução parcial e acima dela.
   - IR da PLR em cada faixa e num segundo pagamento no ano (acumulado), em `ppr.spec.ts`.
4. Atualize o texto "tabelas de INSS e IRRF de AAAA" em `apps/web/src/Painel.tsx` (aviso no rodapé).
5. Rode `npm test` na raiz.
6. Registre no resumo para a pessoa quais valores mudaram e a fonte consultada.
