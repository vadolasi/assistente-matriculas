import { captureException } from "@sentry/sveltekit"
import app from "../../../backend"

declare global {
  interface Request {
    platform?: App.Platform
  }
}

export const fallback = async ({ request, platform }) => {
  try {
    request.platform = platform
    return await app.handle(request)
  } catch (err) {
    console.error("Critical Error in API Fallback:", err)
    captureException(err)
    return new Response("Internal Server Error", { status: 500 })
  }
}
