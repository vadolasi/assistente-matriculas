import { getLocalDB, getM2MToken, createSigaaFetcher } from "./utils"
import { docentes, turmaDocente, turma } from "../schema"
import { buscarDocentesUsingGet } from "../../api/docente"
import { buscarDocentesExternosUsingGet } from "../../api/docente-externo"
import { buscarPessoaDetalhesUsingGet } from "../../api/turma"
import { sql } from "drizzle-orm"
import PQueue from "p-queue"
import type { DocenteDto } from "../../api/docente/types.gen"
import type { DocenteExternoDto } from "../../api/docente-externo/types.gen"
import type { DocenteTurmaDto } from "../../api/turma/types.gen"

async function run() {
    console.log(">>> Iniciando Sincronização de Docentes e Vínculos (Tipagem Estrita)...")
    const db = getLocalDB()
    const token = await getM2MToken()
    const fetcher = createSigaaFetcher(token)

    // --- FASE 1: Popular Tabela Mestre de Docentes ---
    console.log("\n[FASE 1] Populando tabela mestre de docentes...")

    async function populateInternal() {
        const batchSize = 100
        let offset = 0
        let keepRunning = true
        let total = 0

        while (keepRunning) {
            console.log(`> Internos offset: ${offset}...`)
            const res = await buscarDocentesUsingGet({
                query: { limit: batchSize, offset, "id-ativo": 1 },
                fetch: fetcher
            })

            if (res.error || !res.data || res.data.length === 0) {
                keepRunning = false; break
            }

            const list: DocenteDto[] = res.data
            const values = list.map(d => ({
                id: d['id-docente'],
                nome: d.nome,
                email: d.email,
                cpf: String(d.cpf),
                departamento: d.unidade,
                isExterno: false
            }))

            await db.insert(docentes)
                .values(values)
                .onConflictDoUpdate({
                    target: docentes.id,
                    set: { 
                        nome: sql`excluded.nome`, 
                        email: sql`excluded.email`,
                        departamento: sql`excluded.departamento` 
                    }
                })
            
            total += list.length
            offset += batchSize
        }
        console.log(`> Concluído Internos: ${total}`)
    }

    async function populateExternal() {
        const batchSize = 1000
        let offset = 0
        let keepRunning = true
        let total = 0

        while (keepRunning) {
            console.log(`> Externos offset: ${offset}...`)
            const res = await buscarDocentesExternosUsingGet({
                query: { limit: batchSize, offset, ativo: true },
                fetch: fetcher
            })

            if (res.error || !res.data || res.data.length === 0) {
                keepRunning = false; break
            }

            const list: DocenteExternoDto[] = res.data
            const values = list.map(d => ({
                id: d['id-docente-externo'],
                nome: d.nome,
                email: d.email,
                cpf: String(d.cpf),
                departamento: d.unidade,
                isExterno: true
            }))

            await db.insert(docentes)
                .values(values)
                .onConflictDoUpdate({
                    target: docentes.id,
                    set: { 
                        nome: sql`excluded.nome`, 
                        email: sql`excluded.email`,
                        departamento: sql`excluded.departamento` 
                    }
                })
            
            total += list.length
            offset += batchSize
        }
        console.log(`> Concluído Externos: ${total}`)
    }

    await populateInternal()
    await populateExternal()


    // --- FASE 2: Vincular Docentes às Turmas ---
    console.log("\n[FASE 2] Vinculando docentes às turmas...")

    const allTurmas = await db.select().from(turma)
    console.log(`> Processando ${allTurmas.length} turmas.`)

    const queue = new PQueue({ concurrency: 50 })
    let processedCount = 0
    let linksCreated = 0

    // Buffer para links
    let linksBuffer: { idTurma: number, idDocente: number }[] = []

    async function flushLinks() {
        if (linksBuffer.length === 0) return
        const current = [...linksBuffer]
        linksBuffer = []
        await db.insert(turmaDocente).values(current).onConflictDoNothing()
    }

    for (const t of allTurmas) {
        queue.add(async () => {
            try {
                const response = await buscarPessoaDetalhesUsingGet({
                    path: { "id-turma": t.id },
                    fetch: fetcher
                })

                if (response.data) {
                    const list = Array.isArray(response.data) ? response.data : [response.data as DocenteTurmaDto]
                    
                    for (const d of list) {
                        const sigaaId = d["id-docente"] || d["id-docente-externo"]
                        if (!sigaaId) continue

                        // Upsert minimal para garantir que o link funciona (caso não estivesse na FASE 1)
                        await db.insert(docentes)
                            .values({ 
                                id: sigaaId, 
                                nome: d["nome-docente"] || "Sem Nome",
                                isExterno: !!d["id-docente-externo"]
                            })
                            .onConflictDoNothing()

                        linksBuffer.push({ idTurma: t.id, idDocente: sigaaId })
                        linksCreated++
                    }
                }
            } catch {
                // Silently skip failed individual fetches
            } finally {
                processedCount++
                if (processedCount % 100 === 0) {
                    console.log(`Progresso: ${processedCount}/${allTurmas.length} | Links: ${linksCreated}`)
                }
                if (linksBuffer.length >= 500) await flushLinks()
            }
        })
    }

    await queue.onIdle()
    await flushLinks()

    console.log(`\n>>> Finalizado! Vínculos: ${linksCreated}`)
    process.exit(0)
}

run().catch(console.error)
