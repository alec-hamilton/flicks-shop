import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { Layout } from "../components/layout";
import { StarSymbols } from "../components/stars";
import bladerunner from "../fonts/bladerunner.woff2";
import robotoMono from "../fonts/roboto-mono-latin.woff2";
import appCss from "../styles.css?url";

/** Fetched with the stylesheet rather than after it, so text swaps into its font sooner. */
function preloadFont(href: string) {
	return {
		rel: "preload",
		href,
		as: "font",
		type: "font/woff2",
		crossOrigin: "anonymous",
	} as const;
}

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "20th Century Flicks" },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			preloadFont(robotoMono),
			preloadFont(bladerunner),
			// A static asset, so browsers asking for it don't run the Worker.
			{ rel: "icon", href: "/favicon.ico" },
		],
	}),
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en-GB">
			<head>
				<HeadContent />
			</head>
			<body>
				<StarSymbols />
				<Layout>{children}</Layout>
				<Scripts />
			</body>
		</html>
	);
}

function NotFound() {
	return (
		<>
			<h1 className="text-2xl font-bold">Page not found</h1>
			<p>There's nothing at this address.</p>
		</>
	);
}
