import { env } from "cloudflare:workers";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

/** The Worker's entry: every request reaches the app with the Worker's bindings and the time. */
export default createServerEntry({
	fetch(request) {
		return handler.fetch(request, {
			context: { env, now: () => new Date() },
		});
	},
});
