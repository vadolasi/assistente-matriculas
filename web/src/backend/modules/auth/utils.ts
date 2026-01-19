import { OAuth2Client } from "arctic"

export const clientID = "mobile-sigaa-id"
export const clientSecret = "fith6spEgUDE7itIWROFR7phI3re2EVa"
export const m2mClientID = "comde-auth-id"
export const m2mClientSecret = "3aKacHEthA3OZ3y0prIDLvoH5HlRidro"
export const apiKey = "KhjwaVPMRo8yN6EtUbhKUY8N6dq11l2z9B7qoEoe"

export function getAuthClient(env: Env) {
  return new OAuth2Client(
    clientID,
    clientSecret,
    `${env.HOST}/api/auth/callback`
  )
}

export const authorizationEndpoint = "https://autenticacao.ufrn.br/authz-server/oauth/authorize"
export const tokenEndpoint = "https://autenticacao.ufrn.br/authz-server/oauth/token"
