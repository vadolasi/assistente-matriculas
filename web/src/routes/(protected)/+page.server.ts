import { getServerHttpClient } from "$lib/serverHttpClient"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ fetch, url }) => {
  const httpClient = getServerHttpClient(url.origin, fetch)

  const { data: disciplinas } = await httpClient.matricula.get()

  if (!disciplinas) {
    throw new Error("Disciplinas não encontradas")
  }

  return { disciplinas }
}
