import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: { tsconfigPaths: true },
	// Start's compiler, so tests call server functions as the server does, middleware and all.
	plugins: [tanstackStart({ srcDirectory: "src/admin" })],
	test: {
		include: ["src/**/*.test.ts"],
		globalSetup: ["src/admin/testing/globalSetup.ts"],
		// So Start's server function resolver is the compiler's, not the stand-in it ships.
		server: { deps: { inline: [/@tanstack\/(react-)?start/] } },
	},
});
