import { Elysia } from "elysia"
import { authMiddleware } from "../auth/middleware"
import { exposePlatform, getRedisClient } from "../../utils"
import { getDiscente, getMatrizesCurriculares, getUserData, getUserVinculos } from "./service"

export const userController = new Elysia({ prefix: "/user" })
  .use(exposePlatform)
  .use(authMiddleware)
  .get("/me", ({ userId, sigaaUserFetcher, platform }) => {
    const redis = getRedisClient(platform.env)
    return getUserData(redis, platform, userId, sigaaUserFetcher)
  }, { exposeUserData: true })
  .get("/vinculos", ({ userData, sigaaUserFetcher, platform }) => {
    const redis = getRedisClient(platform.env)
    return getUserVinculos(redis, platform, userData.id, userData.sigaaId, sigaaUserFetcher)
  }, { exposeUserData: true })
  .get("/matrizes-curriculares", async ({ userData, sigaaUserFetcher, platform, vinculoId }) => {
    const redis = getRedisClient(platform.env)
    const vinculos = await getUserVinculos(redis, platform, userData.id, userData.sigaaId, sigaaUserFetcher)
    const vinculo = vinculos.find(v => v["id-vinculo"] === vinculoId)

    if (!vinculo || !vinculo["id-vinculo"]) {
      throw new Error("Vínculo inválido ou não encontrado.")
    }

    const discente = await getDiscente(redis, platform, vinculo["id-vinculo"], sigaaUserFetcher)

    if (!discente || !discente["id-curso"]) {
      throw new Error("Discente inválido ou não encontrado.")
    }

    return getMatrizesCurriculares(redis, platform, discente["id-curso"], sigaaUserFetcher)
  }, { exposeUserData: true , exposeVinculoId: true })
  .post("/set-vinculo/:vinculoId", async ({ params, platform, userData, sigaaUserFetcher, cookie: { id_vinculo } }) => {
    const redis = getRedisClient(platform.env)
    const vinculos = await getUserVinculos(redis, platform, userData.id, userData.sigaaId, sigaaUserFetcher)

    const vinculoToSet = vinculos.find(vinculo => vinculo["id-vinculo"] === Number(params.vinculoId))
    if (!vinculoToSet) {
      return { success: false, message: "Vínculo não encontrado." }
    }

    id_vinculo.set({
      value: vinculoToSet["id-vinculo"],
      path: "/",
      httpOnly: true,
      secure: platform.env.ENVIRONMENT === "production",
      sameSite: "lax"
    })

    return {}
  }, { exposeUserData: true })
  .post("/set-matriz-curricular/:matrizCurricularId", async ({ params, platform: { env }, cookie: { id_matriz_curricular } }) => {
    id_matriz_curricular.set({
      value: params.matrizCurricularId,
      path: "/",
      httpOnly: true,
      secure: env.ENVIRONMENT === "production",
      sameSite: "lax"
    })

    return {}
  }, { exposeUserData: true })
