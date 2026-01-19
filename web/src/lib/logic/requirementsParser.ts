export type NoExpressao = 
  | { tipo: "materia"; codigo: string }
  | { tipo: "grupo"; operador: "E" | "OU"; itens: NoExpressao[] }

export function parseRequisitos(raw: string): NoExpressao | null {
  if (!raw || raw.trim() === "") return null

  const tokens = raw
    .replace(/\(/g, " ( ")
    .replace(/\)/g, " ) ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")

  let index = 0

  function parseFator(): NoExpressao {
    let token = tokens[index]
    index++
    if (token === "(") {
      const expr = parseExpressao()
      token = tokens[index]
      index++
      return expr
    }

    return { tipo: "materia", codigo: token }
  }

  function parseExpressao(): NoExpressao {
    let esquerda = parseFator()

    while (index < tokens.length && tokens[index] !== ")") {
      const operador = tokens[index]?.toUpperCase()
      if (operador !== "E" && operador !== "OU") break
      
      index++
      const direita = parseFator()

      if (esquerda.tipo === "grupo" && esquerda.operador === operador) {
        esquerda.itens.push(direita)
      } else {
        esquerda = {
          tipo: "grupo",
          operador: operador as "E" | "OU",
          itens: [esquerda, direita]
        }
      }
    }
    return esquerda
  }

  try {
    return parseExpressao()
  } catch (e) {
    console.error("Erro ao parsear requisitos:", raw, e)
    return null
  }
}
