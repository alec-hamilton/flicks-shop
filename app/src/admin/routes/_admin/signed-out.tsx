import { createFileRoute } from "@tanstack/react-router";
import { Button } from "#/admin/components/ui/button";
import { Icon } from "#/admin/components/ui/icon";
import { TitleBar, TitleBarText, Window } from "#/admin/components/ui/window";
import keyPadlockIcon from "#/admin/icons/key_padlock.png";
import keyWinIcon from "#/admin/icons/key_win.png";

/** Where the admin sends anyone it won't serve: a message box in the middle of the desktop. */
export const Route = createFileRoute("/_admin/signed-out")({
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
					<Icon src={keyPadlockIcon} large />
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
								On the dev server, set LOCAL_STAFF_EMAIL in app/.dev.vars to one
								of the Staff file's emails, then restart it.
							</p>
						) : null}
						<div className="flex justify-center pt-1">
							<Button asChild variant="default">
								<a href="/cdn-cgi/access/logout">
									<Icon src={keyWinIcon} />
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
