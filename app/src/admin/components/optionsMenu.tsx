import { useRouteContext, useRouter } from "@tanstack/react-router";
import { Button } from "#/admin/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/admin/components/ui/dropdown-menu";
import { Icon } from "#/admin/components/ui/icon";
import fontIcon from "#/admin/icons/font_tt.png";
import keyWinIcon from "#/admin/icons/key_win.png";
import settingsGearIcon from "#/admin/icons/settings_gear.png";
import { smoothFontCookie } from "#/admin/lib/smoothFont";

/**
 * The nav's last button, opening a menu of what's neither a page nor part of one: the smooth font
 * for Staff who'd rather not read the pixel font, and signing out, for Staff handing the counter
 * over or closing up.
 */
export function OptionsMenu() {
	const smoothFont = useRouteContext({
		from: "/_admin",
		select: (context) => context.smoothFont,
	});
	const router = useRouter();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant="outline">
					<Icon src={settingsGearIcon} />
					Options
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuCheckboxItem
					icon={fontIcon}
					checked={smoothFont}
					onCheckedChange={(on) => {
						// biome-ignore lint/suspicious/noDocumentCookie: every browser has document.cookie, and Safari only got the Cookie Store API in 2025.
						document.cookie = smoothFontCookie(on);
						// So the admin route reads the cookie again, and the page changes font. The page's
						// data loads again with it, a moment's wait for something Staff do once.
						void router.invalidate();
					}}
				>
					Smooth font
				</DropdownMenuCheckboxItem>
				<DropdownMenuSeparator />
				{/* Access ends the sign-in itself and shows its own page saying so, and the next Staff
				    member opens the admin again to sign in. The dev server has no Access to sign out of. */}
				<DropdownMenuItem asChild className="gap-2 pl-2">
					<a href="/cdn-cgi/access/logout">
						<Icon src={keyWinIcon} />
						Sign out
					</a>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
