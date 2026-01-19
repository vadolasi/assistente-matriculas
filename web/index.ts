type NoExpressao = 
  | { tipo: "materia"; codigo: string }
  | { tipo: "grupo"; operador: "E" | "OU"; itens: NoExpressao[] }

export function parseRequisitos(raw: string): NoExpressao {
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
      const operador = tokens[index].toUpperCase()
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

  return parseExpressao()
}

console.log(JSON.stringify(parseRequisitos("MAT1010 OU ( MAT1020 E MAT1030 ) OU MAT1040"), null, 2))
