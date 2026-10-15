import { createFileRoute } from "@tanstack/react-router";

/** Where the admin sends anyone it won't serve. */
export const Route = createFileRoute("/admin/signed-out")({
	component: SignedOut,
});

function SignedOut() {
	return (
		<main className="mx-auto max-w-xl px-4 py-16">
			<h1 className="mb-4 text-2xl font-bold">Not signed in as Staff</h1>
			<p className="mb-4">
				The admin couldn't confirm you're Staff. Your sign-in may have expired,
				or it isn't one of the shop's Staff sign-ins.
			</p>
			<p className="mb-4">
				<a href="/cdn-cgi/access/logout" className="underline">
					Sign out of Cloudflare Access
				</a>
				, then open the admin again to sign in.
			</p>
			{import.meta.env.DEV ? (
				<p className="text-sm text-muted-foreground">
					On the dev server, set LOCAL_STAFF_EMAIL in app/.dev.vars to the email
					in the Staff file, then restart it.
				</p>
			) : null}
		</main>
	);
}
