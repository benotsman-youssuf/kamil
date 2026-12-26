import { bindings, defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env, .env.template. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
	worker: {
		name: "kamil",
		compatibilityDate: "2026-12-26",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "./worker/index.ts",
		assets: {
			notFoundHandling: "single-page-application",
		},
		env: {
			DB: bindings.d1({
				name: "kamil",
			}),
		},
	},
});
