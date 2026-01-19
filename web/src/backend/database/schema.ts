import { relations } from "drizzle-orm"
import { pgTable, integer, text, primaryKey, timestamp, serial, boolean, pgEnum } from "drizzle-orm/pg-core"

export const roleEnum = pgEnum("role", ["admin", "user"])

export const user = pgTable("user", {
  id: serial("id").primaryKey(),
  sigaaId: integer().notNull().unique(),
  email: text().notNull().unique(),
  role: roleEnum().notNull().default("user"),
  sigaaAccessToken: text().notNull(),
  sigaaRefreshToken: text(),
  sigaaTokenExpiresAt: timestamp({ withTimezone: true, mode: "date", precision: 3 }).notNull()
})

/*
export const curso = pgTable("curso", {
  idCurso: integer("id_curso").primaryKey(),
  nome: text("nome"),

  idCoordenador: integer("id_coordenador"),
  coordenador: text("coordenador"),

  situacaoCurso: text("situacao_curso"),
  nivelEnsino: text("nivel_ensino"),
  grauAcademico: text("grau_academico"),
  modalidadeEducacao: text("modalidade_educacao"),
  areaConhecimento: text("area_conhecimento"),
  tipoOferta: text("tipo_oferta"),
  turno: text("turno"),
  tipoCicloFormacao: text("tipo_ciclo_formacao"),
  
  municipio: text("municipio"),
  campus: text("campus"),
  
  idUnidadeResponsavel: integer("id_unidade_responsavel"),
  unidadeResponsavel: text("unidade_responsavel"),
  
  website: text("website"),
  
  dataFuncionamento: text("data_funcionamento"), 
  
  codigoInep: text("codigo_inep"),
  dou: text("dou"),
  portariaReconhecimento: text("portaria_reconhecimento"),
  convenioAcademico: text("convenio_academico")
})
*/

/*
export const cursoRelations = relations(curso, ({ many }) => ({
  curriculos: many(curriculo)
}))
*/

/*
export const curriculo = pgTable("curriculo", {
  idCurriculo: integer("id_curriculo").primaryKey(),
  codigo: text("codigo"),
  nomeMatriz: text("nome_matriz"),

  idCurso: integer("id_curso").references(() => curso.idCurso),

  semestreConclusaoMinimo: integer("semestre_conclusao_minimo"),
  semestreConclusaoIdeal: integer("semestre_conclusao_ideal"),
  semestreConclusaoMaximo: integer("semestre_conclusao_maximo"),

  mesesConclusaoMinimo: integer("meses_conclusao_minimo"),
  mesesConclusaoIdeal: integer("meses_conclusao_ideal"),
  mesesConclusaoMaximo: integer("meses_conclusao_maximo"),

  crTotalMinimo: integer("cr_total_minimo"),
  chTotalMinima: integer("ch_total_minima"),
  chOptativasMinima: integer("ch_optativas_minima"),
  chComplementarMinima: integer("ch_complementar_minima"),

  maxEletivos: integer("max_eletivos"),

  chNaoAtividadeObrigatoria: integer("ch_nao_atividade_obrigatoria"),
  crNaoAtividadeObrigatorio: integer("cr_nao_atividade_obrigatorio"),
  chAtividadeObrigatoria: integer("ch_atividade_obrigatoria"),

  crMinimoSemestre: integer("cr_minimo_semestre"),
  crIdealSemestre: integer("cr_ideal_semestre"),
  crMaximoSemestre: integer("cr_maximo_semestre"),

  chMinimaSemestre: integer("ch_minima_semestre"),
  chIdealSemestre: integer("ch_ideal_semestre"),
  chMaximaSemestre: integer("ch_maxima_semestre"),

  periodoEntradaVigor: integer("periodo_entrada_vigor"),
  anoEntradaVigor: integer("ano_entrada_vigor"),

  observacao: text("observacao")
})
*/

/*
export const curriculoRelations = relations(curriculo, ({ many, one }) => ({
  curso: one(curso, {
    fields: [curriculo.idCurso],
    references: [curso.idCurso]
  }),
  componenteCurriculos: many(componenteCurriculo)
}))
*/

export const componente = pgTable("componente", {
  idComponente: integer("id_componente").primaryKey(),
  tipoComponente: text("tipo_componente"),
  codigo: text("codigo"),
  nivel: text("nivel"),
  nome: text("nome"),
  unidadeResponsavel: text("unidade_responsavel"),

  chTeorico: integer("ch_teorico"),
  chPratico: integer("ch_pratico"),
  chEstagio: integer("ch_estagio"),
  chTotal: integer("ch_total"),
  chDedicadaDocente: integer("ch_dedicada_docente"),
  chEad: integer("ch_ead"),

  crMaxEad: integer("cr_max_ead"),

  permiteHorarioFlexivel: boolean("permite_horario_flexivel"),

  qtdUnidades: integer("qtd_unidades"),

  procedimentosAvaliacao: text("procedimentos_avaliacao"),
  equivalencia: text("equivalencia"),
  preRequisito: text("pre_requisito"),
  coRequisito: text("co_requisito"),
  ementa: text("ementa"),
  bibliografia: text("bibliografia"),
  objetivos: text("objetivos"),
  conteudo: text("conteudo"),
  competenciasHabilidades: text("competencias_habilidades"),
  referencias: text("referencias"),

  anoPrograma: integer("ano_programa"),
  periodoPrograma: integer("periodo_programa"),
  modalidade: text("modalidade"),
  cursoComponente: text("curso_componente")
})

export const componenteRelations = relations(componente, ({ many }) => ({
  componenteCurriculos: many(componenteCurriculo)
}))

export const componenteCurriculo = pgTable("componente_curriculo", {
  idCurriculo: integer("id_curriculo").notNull(),
    // .references(() => curriculo.idCurriculo),
  idComponente: integer("id_componente").notNull(),
  semestre: integer("semestre").notNull(),
  obrigatorio: boolean("obrigatorio").notNull()
}, (table) => ([
  primaryKey({ columns: [table.idCurriculo, table.idComponente] })
]))

export const componenteCurriculoRelations = relations(componenteCurriculo, ({ one }) => ({
  /*
  curriculo: one(curriculo, {
    fields: [componenteCurriculo.idCurriculo],
    references: [curriculo.idCurriculo]
  }),
  */
  componente: one(componente, {
    fields: [componenteCurriculo.idComponente],
    references: [componente.idComponente]
  })
}))

export const docentes = pgTable("docentes", {
  id: integer("id").primaryKey(), // Agora é o ID do SIGAA

  nome: text("nome").notNull(),
  cpf: text("cpf"),
  email: text("email"),
  situacao: text("situacao"),
  departamento: text("departamento"), // Lotação/Unidade
  formacao: text("formacao"),
  
  isExterno: boolean("is_externo").default(false).notNull(),
})

export const turma = pgTable("turma", {
  id: integer("id").primaryKey(), // id-turma do SIGAA
  
  ano: integer("ano"),
  periodo: integer("periodo"),
  
  codigoTurma: text("codigo_turma"),
  
  idComponente: integer("id_componente").notNull(),
    // .references(() => componente.idComponente), // Pode falhar se não tivermos todos os componentes
  
  codigoComponente: text("codigo_componente"),
  nomeComponente: text("nome_componente"),
  
  descricaoHorario: text("descricao_horario"),
  
  local: text("local"),
  
  capacidadeAluno: integer("capacidade_aluno"),
  
  idSituacaoTurma: integer("id_situacao_turma"),
  
  subturma: boolean("subturma"),
  idTurmaAgrupadora: integer("id_turma_agrupadora"),
  
  tipo: integer("tipo"),
  
  totalSolicitacoes: integer("total_solicitacoes").default(0),
})

export const turmaRelations = relations(turma, ({ one, many }) => ({
  componente: one(componente, {
    fields: [turma.idComponente],
    references: [componente.idComponente]
  }),
  docentes: many(turmaDocente)
}))

export const turmaDocente = pgTable("turma_docente", {
  idTurma: integer("id_turma").notNull().references(() => turma.id),
  idDocente: integer("id_docente").notNull().references(() => docentes.id),
}, (t) => ([
  primaryKey({ columns: [t.idTurma, t.idDocente] })
]))

export const turmaDocenteRelations = relations(turmaDocente, ({ one }) => ({
  turma: one(turma, {
    fields: [turmaDocente.idTurma],
    references: [turma.id]
  }),
  docente: one(docentes, {
    fields: [turmaDocente.idDocente],
    references: [docentes.id]
  })
}))

export const docentesRelations = relations(docentes, ({ many }) => ({
  turmas: many(turmaDocente)
}))
