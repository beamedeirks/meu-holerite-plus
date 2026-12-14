CREATE TABLE "ferias_periodos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"colaborador_id" uuid NOT NULL,
	"inicio" date NOT NULL,
	"dias" smallint NOT NULL,
	"dias_vendidos" smallint DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ferias_dias_validos" CHECK ("dias" BETWEEN 5 AND 30),
	CONSTRAINT "ferias_vendidos_validos" CHECK ("dias_vendidos" BETWEEN 0 AND 10),
	CONSTRAINT "ferias_total_valido" CHECK ("dias" + "dias_vendidos" <= 30)
);
--> statement-breakpoint
CREATE INDEX "ferias_periodos_colaborador_inicio_idx" ON "ferias_periodos" ("colaborador_id","inicio");--> statement-breakpoint
ALTER TABLE "ferias_periodos" ADD CONSTRAINT "ferias_periodos_colaborador_id_colaboradores_id_fkey" FOREIGN KEY ("colaborador_id") REFERENCES "colaboradores"("id") ON DELETE CASCADE;