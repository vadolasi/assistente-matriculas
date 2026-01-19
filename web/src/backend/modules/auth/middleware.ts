import { Elysia, status } from "elysia"
import { getM2MAccessToken, getValidAccessToken, validateSessionToken } from "./service"
import { getDB } from "../../database"
import { user } from "../../database/schema"
import { eq } from "drizzle-orm"
import { apiKey } from "./utils"
import { getRedisClient } from "../../utils"

export const authMiddleware = new Elysia()
  .derive({ as: "scoped" }, async ({ cookie: { session_token }, request }) => {
    const env = request.platform?.env

    if (!env) {
      throw new Error("Env not found on request")
    }

    const token = session_token.value as string | null
    if (!token) return { userId: null }

    const redis = getRedisClient(env)

    const sessionData = await validateSessionToken(redis, token)
    if (!sessionData) {
      session_token.remove()
      return { userId: null }
    }

    const sigaaFetcher = async (input: RequestInfo | URL | string, init?: RequestInit) => {
      const token = await getM2MAccessToken(redis)

      const headers = new Headers(init?.headers)
      headers.set("Authorization", `Bearer ${token}`)
      headers.set("x-api-key", apiKey)

      return fetch(input, {
        ...init,
        headers
      })
    }

    return { userId: sessionData.userId, sigaaFetcher }
  })
  .macro({
    protected: { 
      resolve: ({ userId }) => { 
        if (!userId) {
          return status(401, "Unauthorized")
        }

        return {
          userId
        }
      }
    },
    exposeUserData: {
      resolve: async ({ userId, request }) => {
        const env = request.platform?.env

        if (!env) {
          throw new Error("Env not found on request")
        }

        if (!userId) {
          return status(401, "Unauthorized")
        }

        const db = getDB(env)

        const [userData] = await db.select().from(user).where(eq(user.id, userId))

        const sigaaUserFetcher = async (input: RequestInfo | URL | string, init?: RequestInit) => {
          const token = await getValidAccessToken(env, userData)
          const headers = new Headers(init?.headers)
          headers.set("Authorization", `Bearer ${token}`)
          headers.set("x-api-key", apiKey)

          return fetch(input, {
            ...init,
            headers
          })
        }

        return {
          userData,
          userId,
          sigaaUserFetcher
        }
      }
    },
    exposeVinculoId: { 
      resolve: ({ cookie: { id_vinculo } }) => {
        const vinculoId = id_vinculo.value ? parseInt(id_vinculo.value as string) : null

        if (!vinculoId) {
          return status(400, "Vínculo ID not set")
        }

        return { vinculoId }
      }
    },
    exposeMatrizCurricularId: { 
      resolve: ({ cookie: { id_matriz_curricular } }) => {
        const matrizCurricularId = id_matriz_curricular.value ? parseInt(id_matriz_curricular.value as string) : null

        if (!matrizCurricularId) {
          return status(400, "Matriz Curricular ID not set")
        }

        return { matrizCurricularId }
      }
    }
  })
