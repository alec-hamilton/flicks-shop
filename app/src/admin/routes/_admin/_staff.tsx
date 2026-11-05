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
import smallWarningIcon from "#/admin/icons/msg_warning_small.png";
import searchFileIcon from "#/admin/icons/search_file.png";
import worldIcon from "#/admin/icons/world.png";
import { formatTimeOnDay, memberNameAndNumber } from "#/admin/lib/format";
import { holdsAnything } from "#/admin/lib/visit";
import { backupStatus } from "#/admin/server/staff/backups";
import type { BackupStatus } from "#/admin/server/staff/backups.server";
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
	// Loaded again on every move between pages, so the counts follow what Staff just did, and the
	// status bar a Backup that lands while the admin is open.
	loader: async () => {
		// Each goes without rather than the page failing for want of it: the nav without its counts,
		// the status bar with its warning.
		const orNone = <T,>(loading: Promise<T>) =>
			loading.catch((error: unknown) => {
				console.error(error);
				return null;
			});
		const [counts, backups] = await Promise.all([
			orNone(listCounts()),
			orNone(backupStatus()),
		]);
		return { counts, backups };
	},
	component: StaffLayout,
});

function StaffLayout() {
	const { staff } = Route.useRouteContext();
	const { counts, backups } = Route.useLoaderData();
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
					<BackupPanel backups={backups} />
					<OpenVisitPanel />
				</StatusBar>
			</Window>
			<Toaster position="bottom-right" closeButton />
		</OpenVisitProvider>
	);
}

/**
 * When the last Backup was taken, or, when one is overdue, there's none or the admin can't tell,
 * a warning to tell the developer.
 */
function BackupPanel({ backups }: { backups: BackupStatus | null }) {
	if (backups?.newest && !backups.overdue) {
		return (
			// Whole, as who's signed in can be cut short instead.
			<StatusBarPanel className="shrink-0">
				Last Backup: {formatTimeOnDay(backups.newest, backups.today)}
			</StatusBarPanel>
		);
	}
	return (
		<StatusBarPanel className="shrink-0 gap-1">
			<Icon src={smallWarningIcon} />
			{backups?.newest
				? `No Backup since ${formatTimeOnDay(backups.newest, backups.today)}`
				: "No recent Backup"}
			: tell the developer
		</StatusBarPanel>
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
