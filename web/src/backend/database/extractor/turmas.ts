import { getLocalDB, getM2MToken, createSigaaFetcher } from "./utils"
import { turma } from "../schema"
import { buscarTurmasUsingGet } from "../../api/turma"
import { sql } from "drizzle-orm"

async function run() {
    console.log(">>> Iniciando extração de Turmas (2026.1)...")
    
    const db = getLocalDB()
    const token = await getM2MToken()
    const fetcher = createSigaaFetcher(token)

    const limit = 1000
    let offset = 0
    let totalImported = 0
    let keepRunning = true

    while (keepRunning) {
        console.log(`Buscando turmas offset: ${offset}...`)
        
        const { data: turmas, error } = await buscarTurmasUsingGet({
            query: {
                limit,
                offset,
                ano: 2026,
                periodo: 1
            },
            fetch: fetcher
        })

        if (error) {
            console.error("Erro ao buscar turmas:", error)
            break
        }

        if (!turmas || turmas.length === 0) {
            console.log("Nenhuma turma retornada. Fim da extração.")
            keepRunning = false
            break
        }

        const valuesToInsert = turmas.map(t => ({
            id: t["id-turma"],
            ano: t.ano,
            periodo: t.periodo,
            codigoTurma: t["codigo-turma"],
            idComponente: t["id-componente"],
            codigoComponente: t["codigo-componente"],
            nomeComponente: t["nome-componente"],
            descricaoHorario: t["descricao-horario"],
            local: t.local,
            capacidadeAluno: t["capacidade-aluno"],
            idSituacaoTurma: t["id-situacao-turma"],
            subturma: t.subturma,
            idTurmaAgrupadora: t["id-turma-agrupadora"],
            tipo: t.tipo,
        }))

        // Upsert
        await db.insert(turma)
            .values(valuesToInsert)
            .onConflictDoUpdate({
                target: turma.id,
                set: {
                    codigoTurma: sql`excluded.codigo_turma`,
                    descricaoHorario: sql`excluded.descricao_horario`,
                    local: sql`excluded.local`,
                    capacidadeAluno: sql`excluded.capacidade_aluno`,
                    idSituacaoTurma: sql`excluded.id_situacao_turma`
                }
            })

        totalImported += turmas.length
        console.log(`Importadas ${turmas.length} turmas. Total: ${totalImported}`)
        
        offset += limit
    }

    console.log(">>> Extração de turmas concluída.")
    process.exit(0)
}

run().catch(console.error)
