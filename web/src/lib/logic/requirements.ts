import type { NoExpressao } from "$lib/types";

export function checkRequirements(node: NoExpressao | null, historico: string[]): boolean {
  if (!node) return true;

  if (node.tipo === "materia") {
    return historico.includes(node.codigo);
  }

  if (node.operador === "E") {
    return node.itens.every(item => checkRequirements(item, historico));
  }

  if (node.operador === "OU") {
    return node.itens.some(item => checkRequirements(item, historico));
  }

  return false;
}
