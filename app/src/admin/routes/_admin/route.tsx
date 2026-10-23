import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { smoothFontChosen } from "#/admin/lib/smoothFont";
import faviconUrl from "../../favicon.svg?url";

/**
 * The browser's cookies: from its request on the server, so a page arrives in its font. Only the
 * admin reads them, as the public website reads no cookies (ADR-0011).
 */
const browserCookies = createIsomorphicFn()
	.server(() => getRequestHeader("cookie") ?? "")
	.client(() => document.cookie);

/**
 * Every admin page: the Windows 95 desktop the admin's windows sit on. Pathless, since the admin
 * has its own hostname.
 */
export const Route = createFileRoute("/_admin")({
	// Whether the browser chose the smooth font in the Options menu.
	beforeLoad: () => ({ smoothFont: smoothFontChosen(browserCookies()) }),
	head: () => ({
		meta: [{ title: "20th Century Flicks" }],
		links: [{ rel: "icon", type: "image/svg+xml", href: faviconUrl }],
	}),
	component: Desktop,
});

function Desktop() {
	return (
		<div className="flex min-h-dvh justify-center bg-desktop">
			<Outlet />
		</div>
	);
}
