ALTER TABLE "horas_mensais" ADD COLUMN "salario_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "minutos_sobreaviso_lancados" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "minutos_banco_normal_lancados" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "minutos_banco_100_lancados" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "salario_mes_positivo" CHECK ("salario_centavos" IS NULL OR "salario_centavos" >= 0);--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "lancamentos_validos" CHECK (COALESCE("minutos_sobreaviso_lancados", 0) >= 0 AND COALESCE("minutos_banco_normal_lancados", 0) >= 0 AND COALESCE("minutos_banco_100_lancados", 0) >= 0);