import { env } from "cloudflare:workers";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { TmdbHttpClient } from "./server/tmdb";

/**
 * The Worker's entry: every request reaches the app with the Worker's bindings, the time and
 * TMDB's API.
 */
export default createServerEntry({
	fetch(request) {
		return handler.fetch(request, {
			context: {
				env,
				now: () => new Date(),
				tmdb: new TmdbHttpClient(env.TMDB_READ_ACCESS_TOKEN),
			},
		});
	},
});
