import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { parseSearch, stringifySearch } from "./lib/search";
import { routeTree } from "./routeTree.gen";

/**
 * The public website's router. Links aren't preloaded on hover, as each preload is a request to
 * the Worker that the shop pays for. Query parameters are text, as the old site's were, and a
 * repeated one is all its values: the router's own JSON encoding would write browse's Categories
 * as one parameter, and redirect every canonical browse address to that.
 */
export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		parseSearch,
		stringifySearch,
	});

	return router;
}

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
