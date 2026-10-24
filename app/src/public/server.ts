import { env } from "cloudflare:workers";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

/**
 * The public Worker's entry: every request reaches the app with the catalogue's connection and the
 * time it was made. Every visitor gets the same answer (ADR-0011): the app never sees a cookie the
 * browser sends, and sets none. Browsers are told to keep nothing the Worker answers without
 * asking again, so a page's stock is never older than Hyperdrive's cache.
 */
export default createServerEntry({
	async fetch(request) {
		const now = new Date();
		const headers = new Headers(request.headers);
		headers.delete("Cookie");
		const response = await handler.fetch(new Request(request, { headers }), {
			context: { env, now: () => now },
		});
		const answer = new Response(response.body, response);
		answer.headers.delete("Set-Cookie");
		answer.headers.set("Cache-Control", "no-cache");
		return answer;
	},
});
