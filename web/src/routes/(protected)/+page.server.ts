import { getServerHttpClient } from "$lib/serverHttpClient"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ fetch, url }) => {
  const httpClient = getServerHttpClient(url.origin, fetch)

  const { data } = await httpClient.matricula.get()

  if (!data || !data.disciplinas) {
    throw new Error("Dados de matrícula não encontrados")
  }

  return { 
    disciplinas: data.disciplinas, 
    historico: data.historico || [],
    matriculas: data.matriculas || [],
    detalhes: data.detalhes || {},
    turmasEquivalentes: data.turmasEquivalentes || {}
  }
}
