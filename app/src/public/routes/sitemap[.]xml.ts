import { createFileRoute } from "@tanstack/react-router";
import { sitemapXml } from "../lib/sitemap";
import { sitemapTitleNumbers } from "../server/titles";

/** sitemap.xml, rendered on request, as it lists the publicly visible Titles as they are. */
export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () =>
				new Response(sitemapXml(await sitemapTitleNumbers()), {
					headers: { "Content-Type": "application/xml; charset=utf-8" },
				}),
		},
	},
});
