import {
	createFileRoute,
	Link,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { OptionsMenu } from "#/admin/components/optionsMenu";
import { buttonVariants } from "#/admin/components/ui/button";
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
import folderIcon from "#/admin/icons/directory_closed.png";
import homeIcon from "#/admin/icons/home.png";
import magnifyingGlassIcon from "#/admin/icons/magnifying_glass.png";
import mediaPlayerIcon from "#/admin/icons/media_player.png";
import worldIcon from "#/admin/icons/world.png";
import { cn } from "#/admin/lib/utils";
import { currentStaff } from "#/admin/server/staff/currentStaff";
import { listCounts } from "#/admin/server/staff/lists";
import { isStaffRefusal } from "#/admin/server/staff/refusal";

/**
 * Every Staff page, in one window on the desktop. Sends anyone the admin won't serve to the
 * signed-out page: a convenience, since every Staff function refuses them anyway.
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
		<>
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
					<NavItem
						to="/titles"
						icon={mediaPlayerIcon}
						current={under("/titles", "/copies")}
					>
						Titles
					</NavItem>
					<NavItem
						to="/categories"
						icon={folderIcon}
						current={under("/categories")}
					>
						Categories
					</NavItem>
					<NavItem
						to="/takings/{-$year}/{-$month}/{-$day}"
						icon={calculatorIcon}
						current={under("/takings")}
					>
						Takings
					</NavItem>
					<NavItem
						to="/out"
						icon={cassetteIcon}
						current={under("/out")}
						count={counts?.out}
					>
						Out
					</NavItem>
					<NavItem
						to="/overdue"
						icon={calendarIcon}
						current={under("/overdue")}
						count={counts?.overdue}
						countClassName="text-overdue"
					>
						Overdue
					</NavItem>
					<NavItem
						to="/missing"
						icon={magnifyingGlassIcon}
						current={under("/missing")}
						count={counts?.missing}
					>
						Missing
					</NavItem>
					<NavItem to="/website" icon={worldIcon} current={under("/website")}>
						Website
					</NavItem>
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
				</StatusBar>
			</Window>
			<Toaster position="bottom-right" closeButton />
		</>
	);
}

/** One of the nav's pages, a toolbar button that stays down while Staff are on it or a page under it. */
function NavItem({
	to,
	icon,
	current,
	count,
	countClassName,
	children,
}: {
	to:
		| "/"
		| "/titles"
		| "/categories"
		| "/out"
		| "/overdue"
		| "/missing"
		| "/website"
		| "/takings/{-$year}/{-$month}/{-$day}";
	/** The page's icon, a 16-pixel image. */
	icon: string;
	current: boolean;
	/** How long the page's list is, if it has one and it's known. */
	count?: number;
	/** The count's colour: Overdue's own for Overdue, the text's for the rest. */
	countClassName?: string;
	children: ReactNode;
}) {
	return (
		<Link
			to={to}
			// The nav says which page is current itself, as a Member's page comes under Counter.
			activeOptions={{ exact: true }}
			activeProps={{}}
			aria-current={current ? "page" : undefined}
			className={cn(
				buttonVariants({ variant: current ? "pressed" : "outline" }),
				"text-foreground no-underline",
			)}
		>
			<Icon src={icon} />
			{children}
			{count !== undefined ? (
				<span>
					(<span className={cn("tabular-nums", countClassName)}>{count}</span>)
				</span>
			) : null}
		</Link>
	);
}
