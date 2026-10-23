import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	// Optimised from the start, rather than when a page first needs it, which reloads the page.
	optimizeDeps: { include: ["cmdk"] },
	plugins: [
		devtools(),
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		// The admin's own source directory, src/admin/, whose routes/ folder holds its routes.
		tanstackStart({ srcDirectory: "src/admin" }),
		viteReact(),
	],
});

export default config;
