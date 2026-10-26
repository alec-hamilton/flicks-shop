import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type PluginOption, type UserConfig } from "vite";

/** How one site's build differs from the other's. */
type SiteSettings = {
	wranglerConfig: string;
	/**
	 * Where its dev server keeps its optimised dependencies: one each, since two dev servers sharing
	 * one delete files the other needs.
	 */
	cacheDir: string;
	publicDir: UserConfig["publicDir"];
	optimizeDeps: UserConfig["optimizeDeps"];
	plugins: () => PluginOption[];
};

/** The two Workers built from this package (ADR-0011), each with its own settings. */
const sites = {
	admin: {
		wranglerConfig: "wrangler.jsonc",
		// Vite's own, as before the public website had a build, since browsers keep the dev server's
		// modules for good under URLs that don't change with it: moving it gives a page two Reacts.
		cacheDir: "node_modules/.vite",
		// None.
		publicDir: false,
		// Optimised from the start, rather than when a page first needs it, which reloads the page.
		optimizeDeps: { include: ["cmdk"] },
		plugins: () => [devtools()],
	},
	public: {
		wranglerConfig: "wrangler.public.jsonc",
		cacheDir: "node_modules/.vite/public",
		// Copied into the built assets as they are, such as `_headers`.
		publicDir: "src/public/files",
		// Optimised from the start, as the admin's are, rather than when browse first needs them.
		optimizeDeps: { include: ["cmdk", "cn", "radix-ui"] },
		// No devtools: the public website shows none.
		plugins: () => [],
	},
} satisfies Record<string, SiteSettings>;

/** One of the two Workers built from this package. */
export type Site = keyof typeof sites;

/**
 * The Vite config that builds one site's Worker: from its source directory, `src/<site>/`, whose
 * `routes/` folder holds its routes, so neither build has the other's routes or server functions.
 * Each has its own Wrangler config, output folder, `dist/<site>/`, and dependency cache.
 */
export function siteConfig(site: Site) {
	const { wranglerConfig, cacheDir, publicDir, optimizeDeps, plugins } =
		sites[site];
	return defineConfig({
		resolve: { tsconfigPaths: true },
		cacheDir,
		build: { outDir: `dist/${site}` },
		publicDir,
		optimizeDeps,
		plugins: [
			...plugins(),
			cloudflare({
				viteEnvironment: { name: "ssr" },
				configPath: wranglerConfig,
			}),
			tailwindcss(),
			tanstackStart({ srcDirectory: `src/${site}` }),
			viteReact(),
		],
	});
}
