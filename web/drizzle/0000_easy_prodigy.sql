CREATE TYPE "public"."role" AS ENUM('admin', 'user');--> statement-breakpoint
CREATE TABLE "componente" (
	"id_componente" integer PRIMARY KEY NOT NULL,
	"tipo_componente" text,
	"codigo" text,
	"nivel" text,
	"nome" text,
	"unidade_responsavel" text,
	"ch_teorico" integer,
	"ch_pratico" integer,
	"ch_estagio" integer,
	"ch_total" integer,
	"ch_dedicada_docente" integer,
	"ch_ead" integer,
	"cr_max_ead" integer,
	"permite_horario_flexivel" boolean,
	"qtd_unidades" integer,
	"procedimentos_avaliacao" text,
	"equivalencia" text,
	"pre_requisito" text,
	"co_requisito" text,
	"ementa" text,
	"bibliografia" text,
	"objetivos" text,
	"conteudo" text,
	"competencias_habilidades" text,
	"referencias" text,
	"ano_programa" integer,
	"periodo_programa" integer,
	"modalidade" text,
	"curso_componente" text
);
--> statement-breakpoint
CREATE TABLE "componente_curriculo" (
	"id_curriculo" integer NOT NULL,
	"id_componente" integer NOT NULL,
	"semestre" integer NOT NULL,
	"obrigatorio" boolean NOT NULL,
	CONSTRAINT "componente_curriculo_id_curriculo_id_componente_pk" PRIMARY KEY("id_curriculo","id_componente")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" serial PRIMARY KEY NOT NULL,
	"sigaaId" integer NOT NULL,
	"email" text NOT NULL,
	"role" "role" DEFAULT 'user' NOT NULL,
	"sigaaAccessToken" text NOT NULL,
	"sigaaRefreshToken" text,
	"sigaaTokenExpiresAt" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "user_sigaaId_unique" UNIQUE("sigaaId"),
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "componente_curriculo" ADD CONSTRAINT "componente_curriculo_id_componente_componente_id_componente_fk" FOREIGN KEY ("id_componente") REFERENCES "public"."componente"("id_componente") ON DELETE no action ON UPDATE no action;
