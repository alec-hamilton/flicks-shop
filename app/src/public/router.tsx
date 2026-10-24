import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

/**
 * The public website's router. Links aren't preloaded on hover, as each preload is a request to
 * the Worker that the shop pays for.
 */
export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
	});

	return router;
}

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
