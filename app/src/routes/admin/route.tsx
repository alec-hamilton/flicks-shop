import { createFileRoute, Outlet } from "@tanstack/react-router";
import faviconUrl from "../../favicon.svg?url";

/** Everything under /admin: the Windows 95 desktop the admin's windows sit on. */
export const Route = createFileRoute("/admin")({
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
