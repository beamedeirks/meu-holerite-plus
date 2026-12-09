ALTER TABLE "horas_mensais" ADD COLUMN "ppr_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "ppr_positivo" CHECK ("ppr_centavos" IS NULL OR "ppr_centavos" >= 0);