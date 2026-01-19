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
CREATE TABLE "docentes" (
	"id" integer PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"cpf" text,
	"email" text,
	"situacao" text,
	"departamento" text,
	"formacao" text,
	"is_externo" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turma" (
	"id" integer PRIMARY KEY NOT NULL,
	"ano" integer,
	"periodo" integer,
	"codigo_turma" text,
	"id_componente" integer NOT NULL,
	"codigo_componente" text,
	"nome_componente" text,
	"descricao_horario" text,
	"local" text,
	"capacidade_aluno" integer,
	"id_situacao_turma" integer,
	"subturma" boolean,
	"id_turma_agrupadora" integer,
	"tipo" integer,
	"total_solicitacoes" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "turma_docente" (
	"id_turma" integer NOT NULL,
	"id_docente" integer NOT NULL,
	CONSTRAINT "turma_docente_id_turma_id_docente_pk" PRIMARY KEY("id_turma","id_docente")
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
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_id_turma_turma_id_fk" FOREIGN KEY ("id_turma") REFERENCES "public"."turma"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_id_docente_docentes_id_fk" FOREIGN KEY ("id_docente") REFERENCES "public"."docentes"("id") ON DELETE no action ON UPDATE no action;
