import { sentrySvelteKit } from "@sentry/sveltekit";
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vitest/config"
import { playwright } from "@vitest/browser-playwright"
import { sveltekit } from "@sveltejs/kit/vite"

export default defineConfig({
	plugins: [
    sentrySvelteKit({
      org: "unova-nn",
      project: "save",
      authToken: process.env.SENTRY_AUTH_TOKEN
    }),
    tailwindcss(),
    sveltekit()
  ],

  ssr: {
		noExternal: ["@sentry/sveltekit", "@sentry/core", "@tanstack/svelte-query"]
	},

	test: {
		expect: { requireAssertions: true },

		projects: [
			{
				extends: "./vite.config.ts",

				test: {
					name: "client",

					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: "chromium", headless: true }]
					},

					include: ["src/**/*.svelte.{test,spec}.{js,ts}"],
					exclude: ["src/lib/server/**"]
				}
			},

			{
				extends: "./vite.config.ts",

				test: {
					name: "server",
					environment: "node",
					include: ["src/**/*.{test,spec}.{js,ts}"],
					exclude: ["src/**/*.svelte.{test,spec}.{js,ts}"]
				}
			}
		]
	},

  server: {
    host: true,
    allowedHosts: true
  }
})
