import { Elysia } from "elysia"
import { generateState } from "arctic"
import { user } from "../../database/schema"
import { createSession } from "./service"
import { getDB } from "../../database"
import { exposePlatform, getRedisClient } from "../../utils"
import { apiKey, authorizationEndpoint, tokenEndpoint, getAuthClient } from "./utils"
import { authMiddleware } from "./middleware"
import { getUserData, getUserVinculos } from "../user/service"

const unauthenticatedAuthController = new Elysia()
  .use(exposePlatform)
  .get("/login", ({ cookie: { oauth_state }, platform }) => {
    if (!platform || !platform.env) {
      console.error("Login Error: Platform or Env is missing", { platform })
      return new Response("Configuration Error: Platform environment is missing.", { status: 500 })
    }

    const { env } = platform
    const state = generateState()
    const ufrnAuth = getAuthClient(env)
    const url = ufrnAuth.createAuthorizationURL(authorizationEndpoint, state, ["read", "sinfo", "write"])

    oauth_state.set({
      value: state,
      path: "/",
      httpOnly: true,
      maxAge: 600,
      secure: env.ENVIRONMENT === "production",
      sameSite: "lax"
    })

    return new Response(null, {
      status: 302,
      headers: {
        "Location": url.toString()
      }
    })
  })
  .get("/callback", async ({ query, cookie: { oauth_state, session_token, id_vinculo }, set, platform }) => {
    const { code, state } = query

    if (!platform || !platform.env) {
      console.error("Callback Error: Platform or Env is missing", { platform })
      set.status = 500
      return "Configuration Error: Platform environment is missing."
    }

    if (!code || !state || state !== oauth_state.value) {
      set.status = 400
      return "Requisição inválida ou state expirado."
    }

    const ufrnAuth = getAuthClient(platform.env)
    const tokens = await ufrnAuth.validateAuthorizationCode(tokenEndpoint, code, null)

    const sigaaUserFetcher = async (input: RequestInfo | URL | string, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      headers.set("Authorization", `Bearer ${tokens.accessToken()}`)
      headers.set("x-api-key", apiKey)

      return fetch(input, {
        ...init,
        headers
      })
    }

    const redis = getRedisClient(platform.env)

    const userData = await getUserData(redis, platform, null, sigaaUserFetcher)

    if (!userData) {
      set.status = 400
      return "Não foi possível obter informações do usuário."
    }

    const db = getDB(platform.env)

    const [currentUser] = await db.insert(user).values({
      sigaaId: userData["id-usuario"],
      email: userData.email,
      sigaaAccessToken: tokens.accessToken(),
      sigaaRefreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
      sigaaTokenExpiresAt: tokens.accessTokenExpiresAt()
    }).onConflictDoUpdate({
      target: user.sigaaId,
      set: {
        sigaaAccessToken: tokens.accessToken(),
        sigaaRefreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
        sigaaTokenExpiresAt: tokens.accessTokenExpiresAt()
      }
    }).returning()

    platform.ctx.waitUntil(redis.set(`user:me:${currentUser.id}`, userData, { ex: 60 * 60 * 24 }))

    const newSession = await createSession(redis, currentUser.id)

    session_token.set({
      value: newSession.token,
      path: "/",
      httpOnly: true,
      secure: platform.env.ENVIRONMENT === "production",
      sameSite: "lax"
    })

    const vinculos = await getUserVinculos(redis, platform, currentUser.id, userData["id-usuario"], sigaaUserFetcher)

    if (!vinculos || vinculos.length === 0) {
      throw new Error("Usuário não possui vínculos ativos.")
    }

    if (vinculos.length === 1) {
      const vinculo = vinculos[0]

      if (!vinculo["id-vinculo"]) {
        throw new Error("Vínculo inválido.")
      }

      id_vinculo.set({
        value: vinculo["id-vinculo"],
        path: "/",
        httpOnly: true,
        secure: platform.env.ENVIRONMENT === "production",
        sameSite: "lax"
      })

      return new Response(null, {
        status: 302,
        headers: {
          "Location": "/"
        }
      })
    }

    return new Response(null, {
      status: 302,
      headers: {
        "Location": "/selecionar-vinculo"
      }
    })
  })

export const authController = new Elysia({ prefix: "/auth" })
  .use(unauthenticatedAuthController)
  .use(authMiddleware)
  .get("/is-authenticated", ({ userId, cookie: { id_vinculo, id_matriz_curricular } }) => {
    return {
      isAuthenticated: !!userId,
      hasVinculo: !!id_vinculo.value,
      hasMatrizCurricular: !!id_matriz_curricular?.value
    }
  })
