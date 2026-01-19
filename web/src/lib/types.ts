import type { TurmaDto } from "../backend/api/turma"

export type HorarioNormalizado = {
  diasSemana: number[]
  horaInicio: string
  horaFim: string
  vigenciaInicio: Date
  vigenciaFim: Date
}

export type TurmaWithNormalizedSchedule = TurmaDto & {
  horarios: HorarioNormalizado[]
}
