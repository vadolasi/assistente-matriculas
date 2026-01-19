import { eq } from "drizzle-orm"
import { getDB } from "../../database"
import { user } from "../../database/schema"
import { tokenEndpoint, getAuthClient, m2mClientID, m2mClientSecret } from "./utils"
import type { Redis } from "@upstash/redis"

const SESSION_PREFIX = "session:"
const INACTIVITY_TIMEOUT = 60 * 60 * 24 * 7

export function generateSecureRandomString(): string {
	const alphabet = "abcdefghijkmnpqrstuvwxyz23456789"

	const bytes = new Uint8Array(24)
	crypto.getRandomValues(bytes)

	let id = ""
	for (let i = 0; i < bytes.length; i++) {
		id += alphabet[bytes[i] >> 3]
	}

	return id
}

export async function createSession(redis: Redis, userId: number) {
  const id = generateSecureRandomString()
  const secret = generateSecureRandomString()
  const secretHash = await hashSecret(secret)

  const token = id + "." + secret

  const sessionData = {
    userId,
    secretHash: Uint8ArrayToHex(secretHash),
    createdAt: Date.now()
  }

  await redis.set(SESSION_PREFIX + id, sessionData, {
    ex: INACTIVITY_TIMEOUT
  })

  return { token, userId }
}

export async function validateSessionToken(redis: Redis, token: string) {
  const [sessionId, sessionSecret] = token.split(".")
  if (!sessionId || !sessionSecret) return null

  const sessionData = await redis.get<{ 
    userId: number
    secretHash: string
    createdAt: number 
  }>(SESSION_PREFIX + sessionId)
  if (sessionData === null) return null

  const tokenSecretHash = await hashSecret(sessionSecret)
  const storedHash = hexToUint8Array(sessionData.secretHash)

  if (!constantTimeEqual(tokenSecretHash, storedHash)) return null

  return sessionData
}

async function hashSecret(secret: string) {
	const secretBytes = new TextEncoder().encode(secret)
	const secretHashBuffer = await crypto.subtle.digest("SHA-256", secretBytes)

	return new Uint8Array(secretHashBuffer)
}

function Uint8ArrayToHex(bytes: Uint8Array) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("")
}

function hexToUint8Array(hex: string) {
  return new Uint8Array(hex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)))
}

export async function deleteSession(redis: Redis, sessionId: string) {
  await redis.del(SESSION_PREFIX + sessionId)
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array) {
	if (a.byteLength !== b.byteLength) {
		return false
	}

	let c = 0

	for (let i = 0; i < a.byteLength; i++) {
		c |= a[i] ^ b[i]
	}

	return c === 0
}

export async function getValidAccessToken(env: Env, userData: typeof user.$inferSelect) {
  const isExpired = new Date() >= userData.sigaaTokenExpiresAt

  if (isExpired && userData.sigaaRefreshToken) {
    const ufrnAuth = getAuthClient(env)
    const tokens = await ufrnAuth.refreshAccessToken(tokenEndpoint, userData.sigaaRefreshToken, ["read", "sinfo", "write"])

    const newAccessToken = tokens.accessToken()
    const expiresAt = new Date(Date.now() + 3600 * 1000)

    const db = getDB(env)

    await db.update(user)
      .set({ 
        sigaaAccessToken: newAccessToken, 
        sigaaRefreshToken: tokens.refreshToken() ?? userData.sigaaRefreshToken, 
        sigaaTokenExpiresAt: expiresAt 
      })
      .where(eq(user.id, userData.id))

    return newAccessToken
  }
  
  return userData.sigaaAccessToken
}

export async function getM2MAccessToken(redis: Redis) {
  const cachedToken = await redis.get<string>("m2m:access_token")
  if (cachedToken) return cachedToken

  const params = new URLSearchParams()
  params.append("client_id", m2mClientID)
  params.append("client_secret", m2mClientSecret)
  params.append("grant_type", "client_credentials")

  const response = await fetch(tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: params
  })

  if (!response.ok) {
    throw new Error(`Failed to get M2M token: ${response.statusText}`)
  }

  const data = await response.json() as { access_token: string, expires_in: number }
  
  await redis.set("m2m:access_token", data.access_token, { ex: data.expires_in - 60 })
  
  return data.access_token
}
