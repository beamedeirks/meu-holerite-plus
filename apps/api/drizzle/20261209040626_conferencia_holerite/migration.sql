ALTER TABLE "horas_mensais" ADD COLUMN "sobreaviso_pago_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "banco_normal_pago_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "banco_100_pago_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD COLUMN "dsr_pago_centavos" integer;--> statement-breakpoint
ALTER TABLE "horas_mensais" ADD CONSTRAINT "valores_pagos_validos" CHECK (COALESCE("sobreaviso_pago_centavos", 0) >= 0 AND COALESCE("banco_normal_pago_centavos", 0) >= 0 AND COALESCE("banco_100_pago_centavos", 0) >= 0 AND COALESCE("dsr_pago_centavos", 0) >= 0);