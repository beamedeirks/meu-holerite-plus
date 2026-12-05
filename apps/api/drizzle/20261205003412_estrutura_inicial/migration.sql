CREATE TYPE "forma_pagamento" AS ENUM('integral', 'adiantamento');--> statement-breakpoint
CREATE TYPE "regime" AS ENUM('CLT', 'PJ');--> statement-breakpoint
CREATE TYPE "tratamento_horas_extras" AS ENUM('banco', 'pago');--> statement-breakpoint
CREATE TABLE "colaboradores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" text NOT NULL UNIQUE,
	"password_hash" text,
	"nome" text NOT NULL,
	"cargo" text NOT NULL,
	"regime" "regime" NOT NULL,
	"salario_centavos" integer NOT NULL,
	"horas_semanais_contrato" numeric(4,1) NOT NULL,
	"dependentes" smallint DEFAULT 0 NOT NULL,
	"data_admissao" date NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salario_positivo" CHECK ("salario_centavos" >= 0),
	CONSTRAINT "horas_contrato_validas" CHECK ("horas_semanais_contrato" > 0 AND "horas_semanais_contrato" <= 60)
);
--> statement-breakpoint
CREATE TABLE "configuracoes_clt" (
	"colaborador_id" uuid PRIMARY KEY,
	"tratamento_horas_extras" "tratamento_horas_extras" DEFAULT 'banco'::"tratamento_horas_extras" NOT NULL,
	"adicional_hora_extra" numeric(4,2) DEFAULT '0.5' NOT NULL,
	"horas_compensadas" numeric(6,1) DEFAULT '0' NOT NULL,
	"forma_pagamento" "forma_pagamento" DEFAULT 'integral'::"forma_pagamento" NOT NULL,
	"percentual_adiantamento" numeric(3,2) DEFAULT '0.4' NOT NULL,
	"horas_sobreaviso_mes" numeric(5,1) DEFAULT '0' NOT NULL,
	"vale_alimentacao_centavos" integer DEFAULT 0 NOT NULL,
	"desconto_vale_alimentacao_centavos" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "configuracoes_pj" (
	"colaborador_id" uuid PRIMARY KEY,
	"aliquota_impostos" numeric(5,4) DEFAULT '0.06' NOT NULL,
	"dias_recesso_remunerado" smallint DEFAULT 0 NOT NULL,
	"paga_hora_excedente" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "horas_mensais" (
	"colaborador_id" uuid,
	"ano" smallint,
	"mes" smallint,
	"horas_semanais" numeric(4,1) NOT NULL,
	CONSTRAINT "horas_mensais_pkey" PRIMARY KEY("colaborador_id","ano","mes"),
	CONSTRAINT "mes_valido" CHECK ("mes" BETWEEN 1 AND 12)
);
--> statement-breakpoint
ALTER TABLE "configuracoes_clt" ADD CONSTRAINT "configuracoes_clt_colaborador_id_colaboradores_id_fkey" FOREIGN KEY ("colaborador_id") REFERENCES "colaboradores"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "configuracoes_pj" ADD CONSTRAINT "configuracoes_pj_colaborador_id_colaboradores_id_fkey" FOREIGN KEY ("colaborador_id") REFERENCES "colaboradores"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "horas_mensais_colaborador_id_colaboradores_id_fkey" FOREIGN KEY ("colaborador_id") REFERENCES "colaboradores"("id") ON DELETE CASCADE;