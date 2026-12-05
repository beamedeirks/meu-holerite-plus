ALTER TABLE "configuracoes_clt" ADD COLUMN "desconto_convenio_medico_centavos" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD COLUMN "desconto_convenio_odontologico_centavos" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD COLUMN "contribuicao_sindical_centavos" integer DEFAULT 0 NOT NULL;