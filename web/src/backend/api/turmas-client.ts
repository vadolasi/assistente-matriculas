import type { CreateClientConfig } from "./turma/client.gen"

export const createClientConfig: CreateClientConfig = (config) => ({
  ...config,
  baseUrl: "https://api.ufrn.br/turma/v1"
})
