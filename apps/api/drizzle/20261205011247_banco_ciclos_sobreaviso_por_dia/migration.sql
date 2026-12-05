ALTER TABLE "configuracoes_clt" ADD COLUMN "periodo_fechamento_banco" smallint DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD COLUMN "dia_fechamento_banco" smallint DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD COLUMN "mes_referencia_fechamento_banco" smallint DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD COLUMN "horas_por_dia_sobreaviso" numeric(3,1) DEFAULT '24' NOT NULL;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "dias_sobreaviso" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Conversão manual: o sobreaviso deixa de ser "horas por mês" (fixo) e vira "dias por mês".
-- Quem já tinha horas cadastradas fica com dias = horas / 24 nos meses do ano corrente.
UPDATE "horas_mensais" h
SET "dias_sobreaviso" = LEAST(31, ROUND(c."horas_sobreaviso_mes" / 24))
FROM "configuracoes_clt" c
WHERE c."colaborador_id" = h."colaborador_id"
  AND c."horas_sobreaviso_mes" > 0
  AND h."ano" = EXTRACT(YEAR FROM now());--> statement-breakpoint
ALTER TABLE "configuracoes_clt" DROP COLUMN "horas_sobreaviso_mes";--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD CONSTRAINT "periodo_fechamento_valido" CHECK ("periodo_fechamento_banco" IN (3, 6));--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD CONSTRAINT "dia_fechamento_valido" CHECK ("dia_fechamento_banco" BETWEEN 1 AND 31);--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD CONSTRAINT "mes_referencia_fechamento_valido" CHECK ("mes_referencia_fechamento_banco" BETWEEN 1 AND 12);--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD CONSTRAINT "horas_por_dia_sobreaviso_validas" CHECK ("horas_por_dia_sobreaviso" > 0 AND "horas_por_dia_sobreaviso" <= 24);--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "dias_sobreaviso_validos" CHECK ("dias_sobreaviso" BETWEEN 0 AND 31);