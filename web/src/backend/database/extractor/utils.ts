import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "../schema"
import { m2mClientID, m2mClientSecret, tokenEndpoint, apiKey } from "../../modules/auth/utils"

export const getLocalDB = () => {
    if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL not set")
    }
    const client = postgres(process.env.DATABASE_URL, { max: 1 })
    return drizzle(client, { schema })
}

export async function getM2MToken() {
    const params = new URLSearchParams()
    params.append("grant_type", "client_credentials")
    params.append("client_id", m2mClientID)
    params.append("client_secret", m2mClientSecret)

    const response = await fetch(tokenEndpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: params
    })

    if (!response.ok) {
        throw new Error(`Failed to get token: ${await response.text()}`)
    }

    const data = await response.json() as { access_token: string }
    return data.access_token
}

export const createSigaaFetcher = (token: string) => async (input: RequestInfo | URL | string, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    headers.set("Authorization", `Bearer ${token}`)
    headers.set("x-api-key", apiKey)
    
    return fetch(input, { ...init, headers })
}
