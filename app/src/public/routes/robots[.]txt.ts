import { createFileRoute } from "@tanstack/react-router";
import { robotsTxt } from "../lib/robots";

/** robots.txt, built in advance, as a file. */
export const Route = createFileRoute("/robots.txt")({
	server: {
		handlers: {
			GET: () =>
				new Response(robotsTxt(process.env.TSS_SERVER_FN_BASE), {
					headers: { "Content-Type": "text/plain; charset=utf-8" },
				}),
		},
	},
});
