import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"
import { upstashCache } from "drizzle-orm/cache/upstash"

export const getDB = (env: Env) =>  {
  const sql = postgres(env.HYPERDRIVE.connectionString, {
    max: 5,
    fetch_types: false
  })

  return drizzle(
    sql,
    {
      schema,
      cache: upstashCache({
        url: env.UPSTASH_REDIS_REST_URL,
        token: env.UPSTASH_REDIS_REST_TOKEN
      })
    }
  )
}

export type DB = ReturnType<typeof getDB>
