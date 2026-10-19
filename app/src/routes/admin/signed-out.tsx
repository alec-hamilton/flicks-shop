import { Key } from "@react95/icons/Key";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { TitleBar, TitleBarText, Window } from "#/components/ui/window";

/** Where the admin sends anyone it won't serve: a message box in the middle of the desktop. */
export const Route = createFileRoute("/admin/signed-out")({
	component: SignedOut,
});

function SignedOut() {
	return (
		<div className="flex min-h-dvh w-full items-center justify-center p-4">
			<Window className="w-full max-w-lg">
				<TitleBar>
					<TitleBarText>20th Century Flicks</TitleBarText>
				</TitleBar>
				<main className="flex gap-4 px-3 pt-4 pb-3">
					<Key
						variant="32x32_4"
						width={48}
						height={48}
						aria-hidden="true"
						className="shrink-0"
					/>
					<div className="min-w-0 flex-1 space-y-3">
						<h1 className="font-bold">Not signed in as Staff</h1>
						<p>
							The admin couldn't confirm you're Staff. Your sign-in may have
							expired, or it isn't one of the shop's Staff sign-ins.
						</p>
						<p>
							Sign out of Cloudflare Access, then open the admin again to sign
							in.
						</p>
						{import.meta.env.DEV ? (
							<p>
								On the dev server, set LOCAL_STAFF_EMAIL in app/.dev.vars to the
								email in the Staff file, then restart it.
							</p>
						) : null}
						<div className="flex justify-center pt-1">
							<Button asChild variant="default">
								<a href="/cdn-cgi/access/logout">
									Sign out of Cloudflare Access
								</a>
							</Button>
						</div>
					</div>
				</main>
			</Window>
		</div>
	);
}
