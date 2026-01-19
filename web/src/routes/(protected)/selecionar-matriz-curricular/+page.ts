import { getServerHttpClient } from "$lib/serverHttpClient"
import type { PageLoad } from "./$types"

export const load: PageLoad = async ({ url, fetch }) => {
  const httpClient = getServerHttpClient(url.host, fetch)
  
  async function getMatrizesCurriculares() {
    let { data: matrizesCurriculares } = await httpClient.user["matrizes-curriculares"].get()
    
    if (!matrizesCurriculares) {
      matrizesCurriculares = []
    }

    return matrizesCurriculares
  }

  return {
    matrizesCurriculares: getMatrizesCurriculares()
  }
}
