import { treaty } from "@elysiajs/eden"
import { Packr } from "msgpackr"
import type { App } from "../backend"

const packr = new Packr({
	bundleStrings: true
})

export function getServerHttpClient(host: string, fetch: typeof globalThis.fetch) {
  const { api } = treaty<App>(host, {
    fetcher: fetch,
    onRequest: (_path, { body }) => {
			if (body !== undefined && typeof body !== "string") {
				return {
					headers: {
						"content-type": "application/x-msgpack",
						accept: "application/x-msgpack"
					},
					body: new Uint8Array(packr.pack(body))
				}
			}
		},
    onResponse: async (response) => {
      if (
        response.headers
          .get("Content-Type")
            ?.startsWith("application/x-msgpack")
      ) {
        return packr.unpack(new Uint8Array(await response.arrayBuffer()))
      }
    },
    headers: {
			accept: "application/x-msgpack"
		}
  })

  return api
}
