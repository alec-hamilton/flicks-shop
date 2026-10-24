import { env } from "cloudflare:workers";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import type { Env } from "./server/context";
import { moveToBackCatalogueTerms } from "./server/staff/backCatalogueMove.server";
import { TmdbHttpClient } from "./server/tmdb";

/**
 * The Worker's entry: every request reaches the app with the Worker's bindings, the time and
 * TMDB's API, and its weekly trigger runs the weekly move to back-catalogue terms.
 */
export default {
	...createServerEntry({
		fetch(request) {
			return handler.fetch(request, {
				context: {
					env,
					now: () => new Date(),
					tmdb: new TmdbHttpClient(env.TMDB_READ_ACCESS_TOKEN),
				},
			});
		},
	}),
	/**
	 * The Worker's one cron trigger, once a week (wrangler.jsonc), as of the time it was due, so a
	 * retry runs as of the same day. With the bindings the trigger is given, which tests give a
	 * test shop's.
	 */
	async scheduled(controller: { scheduledTime: number }, bindings: Env) {
		await moveToBackCatalogueTerms(
			bindings,
			new Date(controller.scheduledTime),
		);
	},
};
