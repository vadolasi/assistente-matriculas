export type HorarioNormalizado = {
  diasSemana: number[]
  horaInicio: string
  horaFim: string
  vigenciaInicio: Date
  vigenciaFim: Date
}

export type DocenteResumo = {
  id: number
  nome: string
}

export type TurmaWithNormalizedSchedule = {
  idTurma: number
  codigoTurma: string
  idComponente: number
  codigoComponente: string
  nomeComponente: string
  docentes: DocenteResumo[]
  horarios: HorarioNormalizado[]
}
