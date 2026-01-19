import { Elysia } from "elysia"
import { eq } from "drizzle-orm"
import pLimit from "p-limit"
import { authMiddleware } from "../auth/middleware"
import { exposePlatform, getRedisClient } from "../../utils"
import { getDB } from "../../database"
import { componenteCurriculo } from "../../database/schema"
import { buscarTurmasUsingGet } from "../../api/turma"
import type { HorarioNormalizado, TurmaWithNormalizedSchedule } from "$lib/types"

const MAPA_HORARIOS: Record<string, Record<string, [string, string]>> = {
  M: {
    "1": ["07:00", "07:50"],
    "2": ["07:50", "08:40"],
    "3": ["08:50", "09:40"],
    "4": ["09:40", "10:30"], 
    "5": ["10:40", "11:30"],
    "6": ["11:30", "12:20"]
  },
  T: {
    "1": ["13:00", "13:50"],
    "2": ["13:50", "14:40"],
    "3": ["14:50", "15:40"],
    "4": ["15:40", "16:30"], 
    "5": ["16:40", "17:30"], 
    "6": ["17:30", "18:20"]
  },
  N: {
    "1": ["18:40", "19:30"], 
    "2": ["19:30", "20:20"], 
    "3": ["20:30", "21:20"],
    "4": ["21:20", "22:10"]
  }
}

export function parseHorarioSigaa(raw: string): HorarioNormalizado[] {
  if (!raw) return []

  try {
    const segmentos = raw.split(",").map(s => s.trim())
    const regex = /^([2-7]+)([MTN])([1-6]+)\s*\(\s*(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})\s*\)$/

    return segmentos.map(seg => {
      const match = seg.match(regex)
      if (!match) return null

      const [, diasStr, turno, slotsStr, dataIni, dataFim] = match

      const diasSemana = diasStr.split("").map(Number)

      const slots = slotsStr.split("")
      const slotInicio = slots[0]
      const slotFim = slots[slots.length - 1]
      
      const horaInicio = MAPA_HORARIOS[turno][slotInicio][0]
      const horaFim = MAPA_HORARIOS[turno][slotFim][1]

      const parseData = (d: string) => {
        const [dia, mes, ano] = d.split("/").map(Number)
        return new Date(ano, mes - 1, dia)
      }

      return {
        diasSemana,
        horaInicio,
        horaFim,
        vigenciaInicio: parseData(dataIni),
        vigenciaFim: parseData(dataFim)
      }
    }).filter(Boolean) as HorarioNormalizado[]
  } catch (e) {
    console.error("Erro ao fazer parse do horario:", raw, e)
    return []
  }
}

export const matriculaController = new Elysia({ prefix: "/matricula" })
  .use(exposePlatform)
  .use(authMiddleware)
  .get("/", async ({ matrizCurricularId, platform, sigaaFetcher }) => {
    const db = getDB(platform.env)

    const redis = getRedisClient(platform.env)

    const getDisciplinasFromDB = () => {
      return db.query.componenteCurriculo.findMany({
        where: eq(componenteCurriculo.idCurriculo, matrizCurricularId),
        columns: {
          semestre: true,
          obrigatorio: true
        },
        with: {
          componente: true
        }
      })
    }

    const disciplinasCacheKey = `disciplinas:matriz:${matrizCurricularId}`

    let disciplinas = await redis.get<ReturnType<typeof getDisciplinasFromDB>>(disciplinasCacheKey)

    if (!disciplinas) {
      disciplinas = await getDisciplinasFromDB()
      platform.ctx.waitUntil(redis.set(disciplinasCacheKey, disciplinas, { ex: 60 * 60 * 24 }))
    }

    const turmasPorComponente: Map<number, TurmaWithNormalizedSchedule[]> = new Map()
    const limit = pLimit(10)

    const pipeline = redis.pipeline()

    const keys = disciplinas.map(d => `turmas:componente:${d.componente.idComponente}`)

    const cachedResults = await redis.mget<TurmaWithNormalizedSchedule[][]>(keys)

    disciplinas.forEach((disciplina, idx) => {
      const cachedTurmas = cachedResults[idx]
      if (cachedTurmas !== null) {
        turmasPorComponente.set(disciplina.componente.idComponente, cachedTurmas)
      }
    })

    await Promise.allSettled(disciplinas.map((disciplina, idx) => limit(async () => {
      if (turmasPorComponente.has(disciplina.componente.idComponente)) return

      const { data: turmas, error, response } = await buscarTurmasUsingGet({
        query: {
          "id-componente": disciplina.componente.idComponente,
          ano: 2026,
          periodo: 1,
          limit: 100
        },
        fetch: sigaaFetcher
      })

      if (error) {
        console.error(`Erro ao buscar turmas para ${disciplina.componente.idComponente}:`, error)
        console.error(`Status: ${response.status}`)
      } else {
        if (turmas && turmas.length > 0) {
          console.log("Exemplo de turma raw:", JSON.stringify(turmas[0], null, 2))
        }
      }

      if (turmas && turmas.length > 0) {
        const turmasComHorarioNormalizado: TurmaWithNormalizedSchedule[] = turmas.map(turma => ({
          ...turma,
          horarios: parseHorarioSigaa(turma["descricao-horario"])
        }))
        turmasPorComponente.set(disciplina.componente.idComponente, turmasComHorarioNormalizado)
        pipeline.set(keys[idx], turmasComHorarioNormalizado, { ex: 60 * 60 * 24 })
      } else {
        console.log(`Nenhuma turma encontrada para componente ${disciplina.componente.idComponente}`)
        pipeline.set(keys[idx], [], { ex: 60 * 60 * 24 })
      }
    })))

    if (pipeline.length() > 0) {
      platform.ctx.waitUntil(pipeline.exec())
    }

    return disciplinas.map(disciplina => ({
      ...disciplina,
      turmas: turmasPorComponente.get(disciplina.componente.idComponente) || []
    })).filter(d => d.turmas.length > 0)
  }, { exposeMatrizCurricularId: true, exposeUserData: true })
