import { Elysia } from "elysia"
import { Redis, type SetCommandOptions } from "@upstash/redis"

export const exposePlatform = new Elysia()
  .derive({ as: "scoped" }, ({ request }) => {
    if (!request.platform) {
      throw new Error("Platform not found on request")
    }

    return {
      platform: request.platform
    }
  })

export async function withCache<T>(
  redis: Redis,
  key: string,
  fetcher: () => Promise<T>,
  options?: SetCommandOptions
): Promise<T> {
  const cached = await redis.get<T>(key)
  if (cached !== null) {
    return cached
  }

  const data = await fetcher()

  await redis.set(key, data, options)

  return data
}

export function getRedisClient(env: Env) {
  return new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN
  })
}
