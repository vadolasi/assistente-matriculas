import { Elysia } from "elysia"
import { Packr } from "msgpackr"
import { captureException } from "@sentry/sveltekit"
import { authController } from "./modules/auth"
import { userController } from "./modules/user"
import { matriculaController } from "./modules/matricula"

const packr = new Packr({ bundleStrings: true })

const app = new Elysia({ prefix: "/api", aot: false })
  .onError(({ error, request }) => {
    console.error("Elysia Error Captured:", error)
    captureException(error, {
      extra: {
        url: request.url,
        method: request.method
      }
    })
  })
  .onParse(async ({ request }, contentType) => {
		if (request.headers.get("upgrade") === "websocket" || !contentType) {
			return request
		}

		if (contentType === "application/x-msgpack") {
			return packr.unpack(Buffer.from(await request.arrayBuffer()))
		}
	})
	.onAfterHandle(({ headers, responseValue }) => {
		if (responseValue && headers?.accept?.includes("application/x-msgpack")) {
			return new Response(Uint8Array.from(packr.pack(responseValue)), {
				headers: {
					"Content-Type": "application/x-msgpack"
				}
			})
		}
	})
  .use(authController)
  .use(userController)
  .use(matriculaController)

export type App = typeof app

export default app
