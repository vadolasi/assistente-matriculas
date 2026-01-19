import { CheerioCrawler, createCheerioRouter } from "crawlee"
import { writeFile } from "node:fs/promises"

const router = createCheerioRouter()

router.addDefaultHandler(async ({ $, enqueueLinks }) => {
  const links = $("a[title=\"Visualizar Página do Curso\"]")
    .map((_, el) => {
      const href = $(el).attr("href")
      if (!href) return null

      const params = new URLSearchParams(href.split("?")[1])
      const id = params.get("id")
      if (!id) return null

      return `https://sigaa.ufrn.br/sigaa/public/curso/curriculo.jsf?lc=pt_BR&id=${id}`
    })
    .get()
    .filter((link): link is string => link !== null)
    .slice(0, 1)

  await enqueueLinks({
    urls: links,
    label: "CURSO"
  })
})

router.addHandler("CURSO", async ({ $, request, addRequests, body, session }) => {
  const viewState = $("input[name=\"javax.faces.ViewState\"]").val()
  const nivel = $("input[name=\"nivel\"]").val()
  
  if (!viewState || !nivel) {
    throw new Error("ViewState não encontrado. O SIGAA pode ter bloqueado ou a sessão expirou.")
  }

  const requests: Array<Parameters<typeof addRequests>[0][number]> = []
  const activeRows = $("#table_lt tr:has(td:contains(\"Ativa\"))")

  activeRows.map(async (_, el) => {
    const link = $(el).find("a[title=\"Visualizar Estrutura Curricular\"]")
    const onclick = link.attr("onclick")

    const idMatch = onclick?.match(/'id':'(\d+)'/)
    const submitKeyMatch = onclick?.match(/'(formCurriculosCurso:[^']+)':'/)

    if (idMatch && submitKeyMatch) {
      const id = idMatch[1]
      const submitKey = submitKeyMatch[1]

      const params = new URLSearchParams()
      params.append("formCurriculosCurso", "formCurriculosCurso")
      params.append("nivel", nivel as string)
      params.append("javax.faces.ViewState", viewState as string)
      params.append(submitKey, submitKey)
      params.append("id", id)
      requests.push({
        url: "https://sigaa.ufrn.br/sigaa/public/curso/curriculo.jsf",
        method: "POST",
        payload: params.toString(),
        label: "CURRICULO",
        useExtendedUniqueKey: true,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Origin": "https://sigaa.ufrn.br",
          "Referer": request.url,
          "Cookie": session?.getCookieString("https://sigaa.ufrn.br") || ""
        },
        userData: {
          idCurriculo: id
        }
      })
    }
  })

  await addRequests(requests)
})

router.addHandler("CURRICULO", async ({ $, request, log, body }) => {
  log.info(`A processar currículo ID: ${request.userData.idCurriculo}`)
  
  const disciplinas: string[] = []

  $("a[title=\"Visualizar Programa\"]").each((_, el) => {
    const onclick = $(el).attr("onclick")

    const idMatch = onclick?.match(/'id':'(\d+)'/)
    if (idMatch) {
      disciplinas.push(idMatch[1])
    }
  })

  console.log(disciplinas)
})

const crawler = new CheerioCrawler({
  requestHandler: router,
  useSessionPool: true, 
  persistCookiesPerSession: true,
  maxRequestsPerMinute: 30
})

crawler.run(["https://sigaa.ufrn.br/sigaa/public/curso/lista.jsf?nivel=G&aba=p-ensino"])
