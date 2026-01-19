import { getServerHttpClient } from "$lib/serverHttpClient"
import type { VinculoDto } from "../../../backend/api/vinculo"
import type { PageLoad } from "./$types"

export const load: PageLoad = async ({ url, fetch }) => {
  const httpClient = getServerHttpClient(url.origin, fetch)
  
  async function getVinculos() {
    let { data: vinculos } = await httpClient.user.vinculos.get()
    
    if (!vinculos) {
      vinculos = []
    }

    return (vinculos?.filter(vinculo => vinculo["id-vinculo"] !== null) ?? []) as Required<VinculoDto>[]
  }

  return {
    vinculos: getVinculos()
  }
}
