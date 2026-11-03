import {
	createFileRoute,
	Link,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import { CatalogueSpreadsheetItem } from "#/admin/components/catalogueSpreadsheetItem";
import { DiscardVisit } from "#/admin/components/discardVisit";
import { NavItem, NavMenu, NavMenuItem } from "#/admin/components/nav";
import { OpenVisitProvider, useOpenVisit } from "#/admin/components/openVisit";
import { OptionsMenu } from "#/admin/components/optionsMenu";
import { DropdownMenuSeparator } from "#/admin/components/ui/dropdown-menu";
import { Icon } from "#/admin/components/ui/icon";
import { Separator } from "#/admin/components/ui/separator";
import { Toaster } from "#/admin/components/ui/sonner";
import {
	StatusBar,
	StatusBarPanel,
	TitleBar,
	TitleBarText,
	Window,
	WindowControls,
} from "#/admin/components/ui/window";
import filmIcon from "#/admin/icons/active_movie.png";
import calculatorIcon from "#/admin/icons/calculator.png";
import calendarIcon from "#/admin/icons/calendar.png";
import cassetteIcon from "#/admin/icons/cassette_tape.png";
import computerIcon from "#/admin/icons/computer_explorer.png";
import eventLogIcon from "#/admin/icons/event_log.png";
import cdFileIcon from "#/admin/icons/file_cd.png";
import homeIcon from "#/admin/icons/home.png";
import magnifyingGlassIcon from "#/admin/icons/magnifying_glass.png";
import mediaPlayerIcon from "#/admin/icons/media_player.png";
import searchFileIcon from "#/admin/icons/search_file.png";
import worldIcon from "#/admin/icons/world.png";
import { memberNameAndNumber } from "#/admin/lib/format";
import { holdsAnything } from "#/admin/lib/visit";
import { currentStaff } from "#/admin/server/staff/currentStaff";
import { listCounts } from "#/admin/server/staff/lists";
import { isStaffRefusal } from "#/admin/server/staff/refusal";

/**
 * Every Staff page, in one window on the desktop, which holds the open visit. Sends anyone the
 * admin won't serve to the signed-out page: a convenience, since every Staff function refuses them
 * anyway.
 */
export const Route = createFileRoute("/_admin/_staff")({
	beforeLoad: async () => {
		try {
			return { staff: await currentStaff() };
		} catch (error) {
			if (isStaffRefusal(error)) {
				throw redirect({ to: "/signed-out" });
			}
			throw error;
		}
	},
	// Loaded again on every move between pages, so the counts follow what Staff just did.
	loader: async () => {
		try {
			return { counts: await listCounts() };
		} catch (error) {
			// The nav goes without its counts rather than the page failing for want of them.
			console.error(error);
			return { counts: null };
		}
	},
	component: StaffLayout,
});

function StaffLayout() {
	const { staff } = Route.useRouteContext();
	const { counts } = Route.useLoaderData();
	const { pathname } = useLocation();
	const under = (...paths: string[]) =>
		paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
	return (
		<OpenVisitProvider>
			<Window className="h-dvh w-full max-w-[1232px]">
				<TitleBar>
					<Icon src={filmIcon} />
					<TitleBarText>20th Century Flicks</TitleBarText>
					<WindowControls />
				</TitleBar>
				<nav
					aria-label="Main"
					className="flex shrink-0 flex-wrap items-center gap-1 px-0.5 py-1"
				>
					<NavItem
						to="/"
						icon={homeIcon}
						current={pathname === "/" || under("/members")}
					>
						Counter
					</NavItem>
					<NavMenu
						label="Catalogue"
						icon={cdFileIcon}
						current={under("/titles", "/copies", "/categories")}
					>
						<NavMenuItem
							to="/titles"
							icon={mediaPlayerIcon}
							current={under("/titles", "/copies")}
						>
							Titles
						</NavMenuItem>
						<NavMenuItem
							to="/categories"
							icon={eventLogIcon}
							current={under("/categories")}
						>
							Categories
						</NavMenuItem>
						<DropdownMenuSeparator />
						<CatalogueSpreadsheetItem />
					</NavMenu>
					<NavMenu
						label="Whereabouts"
						icon={searchFileIcon}
						current={under("/out", "/overdue", "/missing")}
						// Overdue's count, while it isn't nought: the Rentals Staff have to chase.
						count={counts && counts.overdue > 0 ? counts.overdue : undefined}
						countClassName="text-overdue"
					>
						<NavMenuItem
							to="/out"
							icon={cassetteIcon}
							current={under("/out")}
							count={counts?.out}
						>
							Out
						</NavMenuItem>
						<NavMenuItem
							to="/overdue"
							icon={calendarIcon}
							current={under("/overdue")}
							count={counts?.overdue}
							countClassName="text-overdue"
						>
							Overdue
						</NavMenuItem>
						<NavMenuItem
							to="/missing"
							icon={magnifyingGlassIcon}
							current={under("/missing")}
							count={counts?.missing}
						>
							Missing
						</NavMenuItem>
					</NavMenu>
					<NavMenu
						label="Office"
						icon={computerIcon}
						current={under("/website", "/takings")}
					>
						<NavMenuItem
							to="/website"
							icon={worldIcon}
							current={under("/website")}
						>
							Website
						</NavMenuItem>
						<NavMenuItem
							to="/takings/{-$year}/{-$month}/{-$day}"
							icon={calculatorIcon}
							current={under("/takings")}
						>
							Takings
						</NavMenuItem>
					</NavMenu>
					<div className="ml-auto">
						<OptionsMenu />
					</div>
				</nav>
				<Separator />
				{/* Positioned, so what's absolutely positioned inside, such as the hidden select Radix
				    puts in a form, scrolls with it rather than stretching the page past the window. */}
				<main
					id="window-content"
					data-scroll-restoration-id="window-content"
					className="relative min-h-0 flex-1 overflow-y-auto px-3 py-4"
				>
					<Outlet />
				</main>
				<StatusBar>
					<StatusBarPanel className="flex-1">
						Signed in as {staff.name}
					</StatusBarPanel>
					<OpenVisitPanel />
				</StatusBar>
			</Window>
			<Toaster position="bottom-right" closeButton />
		</OpenVisitProvider>
	);
}

/**
 * The open visit, while it holds anything: whose it is, linking back to it on their page, or no
 * Member yet, linking to the Counter to find them, how many Copies are going out and coming back,
 * and Discard visit.
 */
function OpenVisitPanel() {
	const { open, discard } = useOpenVisit();
	if (!open || !holdsAnything(open)) {
		return null;
	}
	const { member } = open;
	return (
		// Whole, as who's signed in can be cut short instead.
		<StatusBarPanel className="shrink-0 gap-3">
			{member ? (
				<Link
					to="/members/$memberNumber"
					params={{ memberNumber: String(member.memberNumber) }}
				>
					Visit: {memberNameAndNumber(member)}
				</Link>
			) : (
				<Link to="/">Visit: no Member yet</Link>
			)}
			<span>
				{open.lines.length} going out,{" "}
				{open.returns.length + open.neverReturned.length} coming back
			</span>
			<DiscardVisit visit={open} variant="link" onDiscard={discard} />
		</StatusBarPanel>
	);
}
