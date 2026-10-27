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
	/** The addresses built in advance into files, which Cloudflare serves without running the Worker. */
	prerendered: string[];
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
		// None: every admin page reads the shop as it is.
		prerendered: [],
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
		// The old site's static pages, whose text is in code, and robots.txt. None reads the catalogue.
		prerendered: [
			"/cinemas",
			"/contact",
			"/about/the-shop",
			"/about/faqs",
			"/rentals/rent-locally",
			"/rentals/rent-by-post",
			"/robots.txt",
		],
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
	const {
		wranglerConfig,
		cacheDir,
		publicDir,
		optimizeDeps,
		plugins,
		prerendered,
	} = sites[site];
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
			tanstackStart({
				srcDirectory: `src/${site}`,
				pages: prerendered.map((path) => ({ path })),
				prerender: {
					enabled: prerendered.length > 0,
					// Only the addresses listed, as finding others or following links would build pages
					// that read the catalogue, which must render on request.
					autoStaticPathsDiscovery: false,
					crawlLinks: false,
					// contact.html, not contact/index.html, which Cloudflare would serve at /contact/,
					// moving /contact there.
					autoSubfolderIndex: false,
				},
			}),
			viteReact(),
		],
	});
}
