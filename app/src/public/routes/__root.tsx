import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { Layout } from "../components/layout";
import { StarSymbols } from "../components/stars";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "20th Century Flicks" },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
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
			<h1>Page not found</h1>
			<p className="mt-4">There's nothing at this address.</p>
		</>
	);
}
