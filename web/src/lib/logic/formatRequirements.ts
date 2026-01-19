import type { NoExpressao } from "$lib/logic/requirementsParser";

export function formatRequirements(node: NoExpressao | null): string {
  if (!node) return "";

  if (node.tipo === "materia") {
    return node.codigo;
  }

  if (node.tipo === "grupo") {
    if (node.itens.length === 0) return "";
    
    const itemsStr = node.itens.map(item => {
      // Se o item for um grupo, adiciona parênteses para precedência
      if (item.tipo === "grupo" && item.itens.length > 1) {
        return `(${formatRequirements(item)})`;
      }
      return formatRequirements(item);
    }).join(` ${node.operador} `);

    return itemsStr;
  }

  return "";
}
