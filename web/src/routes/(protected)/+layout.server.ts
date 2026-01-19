import { getServerHttpClient } from "$lib/serverHttpClient"
import { redirect } from "@sveltejs/kit"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ fetch, url }) => {
  const httpClient = getServerHttpClient(url.origin, fetch)
  const { data } = await httpClient.auth["is-authenticated"].get()

  if (!data?.isAuthenticated) {
    redirect(302, "/login")
  } else if (!data?.hasVinculo && url.pathname !== "/selecionar-vinculo") {
    redirect(302, "/selecionar-vinculo")
  } else if (!data?.hasMatrizCurricular && url.pathname !== "/selecionar-matriz-curricular" && url.pathname !== "/selecionar-vinculo") {
    redirect(302, "/selecionar-matriz-curricular")
  }
}
