import { defineConfig } from "@hey-api/openapi-ts"

export default defineConfig([
  {
    input: "https://api.ufrn.br/calendario/v1/v2/api-docs",
    output: "src/backend/api/calendario"
  },
  {
    input: "https://api.ufrn.br/curso/v1/v2/api-docs",
    output: "src/backend/api/curso"
  },
  {
    input: "https://api.ufrn.br/discente/v1/v2/api-docs",
    output: "src/backend/api/discente"
  },
  {
    input: "https://api.ufrn.br/docente/v1/v2/api-docs",
    output: "src/backend/api/docente"
  },
  {
    input: "https://api.ufrn.br/docente-externo/v1/v2/api-docs",
    output: "src/backend/api/docente-externo"
  },
  {
    input: "https://api.ufrn.br/matricula/v1/v2/api-docs",
    output: "src/backend/api/matricula"
  },
  {
    input: "https://api.ufrn.br/turma/v1/v2/api-docs",
    output: "src/backend/api/turma",
    plugins: [
      {
        name: "@hey-api/client-fetch",
        runtimeConfigPath: "../turmas-client.ts", 
      }
    ]
  },
  {
    input: "https://api.ufrn.br/usuario/v1/v2/api-docs",
    output: "src/backend/api/usuario"
  },
  {
    input: "https://api.ufrn.br/vinculo/v1/v2/api-docs",
    output: "src/backend/api/vinculo"
  }
])
