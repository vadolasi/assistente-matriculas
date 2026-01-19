import { Redis } from "@upstash/redis"

import { buscarMatrizesCurricularesUsingGet, type MatrizCurricularDto } from "../../api/curso"
import { buscarDiscenteUsingGet, type DiscenteDto } from "../../api/discente"
import { buscarUsuarioInfoUsingGet, type UsuarioDto } from "../../api/usuario"
import { buscarVinculosUsingGet, type VinculoDto } from "../../api/vinculo"

export async function getUserData(
  redis: Redis,
  platform: App.Platform,
  userId: number | null,
  fetcher: typeof globalThis.fetch
) {
  let userData: UsuarioDto

  if (userId !== null) {
    const cached = await redis.get<UsuarioDto>(`user:me:${userId}`)
    if (cached !== null) {
      return cached
    }
  }

  const { data } = await buscarUsuarioInfoUsingGet({ fetch: fetcher })

  if (!data) {
    throw new Error("User data not found")
  }

  // eslint-disable-next-line prefer-const
  userData = data

  if (userId !== null) {
    platform.ctx.waitUntil(
      redis.set(`user:me:${userId}`, userData, { ex: 60 * 60 * 24 })
    )
  }

  return userData
}

export async function getUserVinculos(
  redis: Redis,
  platform: App.Platform,
  userId: number,
  sigaaId: number,
  sigaaUserFetcher: typeof globalThis.fetch
) {
  const cached = await redis.get<VinculoDto[]>(`user:vinculos:${userId}`)
  if (cached !== null) {
    return cached
  }

  const { data: vinculos } = await buscarVinculosUsingGet({
    query: {
      "id-usuario": sigaaId,
      "id-tipo-vinculo": [1, 2, 14, 15],
      "ativo": true
    },
    fetch: sigaaUserFetcher
  })

  if (!vinculos || vinculos.length === 0) {
    throw new Error("No vinculos found for user")
  }

  platform.ctx.waitUntil(
    redis.set(`user:vinculos:${userId}`, vinculos, { ex: 60 * 60 * 24 })
  )

  return vinculos
}

export async function getDiscente(
  redis: Redis,
  platform: App.Platform,
  vinculoId: number,
  sigaaUserFetcher: typeof globalThis.fetch
) {
  const cached = await redis.get<DiscenteDto>(`vinculo:discente:${vinculoId}`)
  if (cached !== null) {
    return cached
  }

  const { data: discente } = await buscarDiscenteUsingGet({
    path: {
      "id-discente": vinculoId
    },
    fetch: sigaaUserFetcher
  })

  if (!discente) {
    throw new Error("Discente not found for vinculo")
  }

  platform.ctx.waitUntil(
    redis.set(`vinculo:discente:${vinculoId}`, discente, { ex: 60 * 60 * 24 })
  )

  return discente
}

export async function getMatrizesCurriculares(
  redis: Redis,
  platform: App.Platform,
  cursoId: number,
  sigaaUserFetcher: typeof globalThis.fetch
) {
  const cached = await redis.get<MatrizCurricularDto[]>(`curso:matrizes-curriculares:${cursoId}`)
  if (cached !== null) {
    return cached
  }

  const { data: matrizes } = await buscarMatrizesCurricularesUsingGet({
    query: {
      "id-curso": cursoId,
      ativo: true
    },
    fetch: sigaaUserFetcher
  })

  if (!matrizes || matrizes.length === 0) {
    throw new Error("No matrizes curriculares found for curso")
  }

  platform.ctx.waitUntil(
    redis.set(`curso:matrizes-curriculares:${cursoId}`, matrizes, { ex: 60 * 60 * 24 })
  )

  return matrizes
}
