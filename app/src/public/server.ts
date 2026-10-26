import { env } from "cloudflare:workers";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { browseRedirect } from "./lib/browse";

/**
 * The public Worker's entry: every request reaches the app with the catalogue's connection and the
 * time it was made. Every visitor gets the same answer (ADR-0011): the app never sees a cookie the
 * browser sends, and sets none. Browsers are told to keep nothing the Worker answers without
 * asking again, so a page's stock is never older than Hyperdrive's cache.
 *
 * A browse address that isn't canonical is moved for good to the one that is (ADR-0011), here,
 * before the router, which would move it only for now, with a 307, to an address of its own.
 */
export default createServerEntry({
	async fetch(request) {
		const now = new Date();
		const url = new URL(request.url);
		const canonicalSearch =
			url.pathname === "/browse" ? browseRedirect(url.search) : null;
		const headers = new Headers(request.headers);
		headers.delete("Cookie");
		const response =
			canonicalSearch === null
				? await handler.fetch(new Request(request, { headers }), {
						context: { env, now: () => now },
					})
				: new Response(null, {
						status: 301,
						headers: { Location: `/browse${canonicalSearch}` },
					});
		const answer = new Response(response.body, response);
		answer.headers.delete("Set-Cookie");
		answer.headers.set("Cache-Control", "no-cache");
		return answer;
	},
});
