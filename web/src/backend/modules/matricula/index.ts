import { Elysia } from "elysia"
import { eq, inArray } from "drizzle-orm"
import { authMiddleware } from "../auth/middleware"
import { exposePlatform, getRedisClient } from "../../utils"
import { getDB } from "../../database"
import { componente, componenteCurriculo, turma } from "../../database/schema"
import { parseRequisitos, type NoExpressao } from "../../../lib/logic/requirementsParser"
import { buscarBoletimUsingGet } from "../../api/turma"
import type { HorarioNormalizado, TurmaWithNormalizedSchedule } from "$lib/types"

const MAPA_HORARIOS: Record<string, Record<string, [string, string]>> = {
  // ... (mantido)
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

// Helper para extrair códigos de uma árvore de requisitos
function extractCodes(node: NoExpressao | null, codes: Set<string>) {
  if (!node) return
  if (node.tipo === "materia") {
    codes.add(node.codigo)
  } else {
    node.itens.forEach(item => extractCodes(item, codes))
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
  .get("/", async ({ matrizCurricularId, vinculoId, platform, sigaaUserFetcher }) => {
    const db = getDB(platform.env)
    const redis = getRedisClient(platform.env)

    // 1. Busca Disciplinas e Histórico em paralelo
    const disciplinasPromise = (async () => {
        const disciplinasCacheKey = `disciplinas:matriz:${matrizCurricularId}`
        type Disciplinas = Awaited<ReturnType<typeof getDisciplinasFromDB>>
        
        const getDisciplinasFromDB = () => {
          return db.query.componenteCurriculo.findMany({
            where: eq(componenteCurriculo.idCurriculo, matrizCurricularId),
            columns: { semestre: true, obrigatorio: true },
            with: { componente: true }
          })
        }

        let disciplinas = await redis.get<Disciplinas>(disciplinasCacheKey)
        if (!disciplinas) {
          disciplinas = await getDisciplinasFromDB()
          platform.ctx.waitUntil(redis.set(disciplinasCacheKey, disciplinas, { ex: 60 * 60 * 24 }))
        }
        return disciplinas || []
    })()

    const historicoPromise = buscarBoletimUsingGet({
      query: { limit: 1000, "id-discente": vinculoId },
      fetch: sigaaUserFetcher
    })

    console.log(`[DEBUG] Buscando histórico para id-discente: ${vinculoId}`);

    const [disciplinas, historicoResponse] = await Promise.all([disciplinasPromise, historicoPromise])
    const { data: boletim, error: boletimError } = historicoResponse;

    if (boletimError) {
      console.error("[DEBUG] Erro ao buscar boletim:", boletimError);
    } else {
      console.log(`[DEBUG] Boletim retornado. Itens: ${boletim?.length ?? 0}`);
    }

    if (disciplinas.length === 0) return { disciplinas: [], historico: [], detalhes: {} }

    // 2. Processa Histórico e Matrículas
    const historico = new Set<string>()
    const matriculas = new Set<string>()
    
    if (boletim) {
      console.log(`Boletim recebido com ${boletim.length} itens.`)
      boletim.forEach(item => {
        const status = item.situacao?.toUpperCase() || ""
        const codigo = item["codigo-turma"]?.split(".")[0]?.trim()
        
        if (!codigo) return

        if (status.startsWith("APROVADO") || 
            status.startsWith("DISPENSADO") || 
            status.startsWith("EQUIVALENCIA") ||
            status.startsWith("CONCLUÍDO") ||
            status.startsWith("CONCLUIDO")) {
          historico.add(codigo)
        } else if (status.startsWith("MATRICULADO")) {
          matriculas.add(codigo)
        }
      })
    }

    // 3. Processa Disciplinas e Extrai Códigos de Equivalentes e Requisitos
    const disciplinasValidas = disciplinas.filter(d => d.componente !== null)
    const idsComponentes = disciplinasValidas.map(d => d.componente.idComponente)
    
    const equivalentCodes = new Set<string>()
    const requiredCodes = new Set<string>()

    const disciplinasFinal = disciplinasValidas.map((d) => {
      const requisitos = parseRequisitos(d.componente.preRequisito || "")
      const corequisitos = parseRequisitos(d.componente.coRequisito || "")
      const equivalencias = parseRequisitos(d.componente.equivalencia || "")
      
      extractCodes(requisitos, requiredCodes)
      extractCodes(corequisitos, requiredCodes)
      extractCodes(equivalencias, equivalentCodes)

      return {
        ...d,
        requisitos,
        corequisitos,
        equivalencias,
        turmas: [] as TurmaWithNormalizedSchedule[]
      }
    })

    // 4. Busca Detalhes e IDs dos Equivalentes para buscar turmas
    const codesToFetch = new Set([...equivalentCodes, ...requiredCodes])
    const detalhesMap: Record<string, unknown> = {}
    const idsEquivalentes: number[] = []

    if (codesToFetch.size > 0) {
      const detalhesDB = await db.query.componente.findMany({
        where: inArray(componente.codigo, Array.from(codesToFetch)),
        columns: {
          idComponente: true,
          codigo: true,
          nome: true,
          chTotal: true
        }
      })
      detalhesDB.forEach(det => {
        detalhesMap[det.codigo!] = det
        if (equivalentCodes.has(det.codigo!)) {
          idsEquivalentes.push(det.idComponente)
        }
      })
    }

    // 5. Busca Turmas (Currículo + Equivalentes)
    const allIdsToFetch = [...idsComponentes, ...idsEquivalentes]
    
    const turmasDB = await db.query.turma.findMany({
      where: inArray(turma.idComponente, allIdsToFetch),
      with: { docentes: { with: { docente: true } } }
    })

    // Mapeia Turmas
    const turmasPorComponente = new Map<number, TurmaWithNormalizedSchedule[]>()
    turmasDB.forEach(t => {
      const listaDocentes = t.docentes.map(d => ({ id: d.docente.id, nome: d.docente.nome }))
      const turmaFormatada: TurmaWithNormalizedSchedule = {
        idTurma: t.id,
        codigoTurma: t.codigoTurma || "",
        idComponente: t.idComponente,
        codigoComponente: t.codigoComponente || "",
        nomeComponente: t.nomeComponente || "",
        docentes: listaDocentes,
        horarios: parseHorarioSigaa(t.descricaoHorario || "")
      }
      if (!turmasPorComponente.has(t.idComponente)) turmasPorComponente.set(t.idComponente, [])
      turmasPorComponente.get(t.idComponente)?.push(turmaFormatada)
    })

    // Atribui turmas às disciplinas do currículo
    disciplinasFinal.forEach(d => {
      d.turmas = turmasPorComponente.get(d.componente.idComponente) || []
    })

    const disciplinasComTurmas = disciplinasFinal // Retorna mesmo sem turmas, para mostrar requisitos

    // Prepara objeto de turmas equivalentes (Map Codigo -> Turmas[])
    const turmasEquivalentes: Record<string, TurmaWithNormalizedSchedule[]> = {}
    idsEquivalentes.forEach(id => {
      const turmas = turmasPorComponente.get(id)
      if (turmas && turmas.length > 0) {
        // Encontra o código através do detalhesMap ou do próprio objeto turma
        // Como o ID é unico, pegamos a primeira turma para saber o código
        const code = turmas[0].codigoComponente
        if (code) turmasEquivalentes[code] = turmas
      }
    })

    return {
      disciplinas: disciplinasComTurmas,
      historico: Array.from(historico),
      matriculas: Array.from(matriculas),
      detalhes: detalhesMap,
      turmasEquivalentes
    }

  }, { exposeMatrizCurricularId: true, exposeVinculoId: true, exposeUserData: true })
  .get("/componente/:id/docentes", async ({ params: { id }, platform }) => {
    const db = getDB(platform.env)

    const turmas = await db.query.turma.findMany({
      where: eq(turma.idComponente, Number(id)),
      with: {
        docentes: {
          with: {
            docente: true
          }
        }
      }
    })

    return turmas.map(t => ({
      idTurma: t.id,
      docentes: t.docentes.map(d => d.docente.nome)
    }))
  })
