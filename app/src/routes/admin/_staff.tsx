import { Mplayer10 } from "@react95/icons/Mplayer10";
import {
	createFileRoute,
	Link,
	Outlet,
	redirect,
	useLocation,
	useRouterState,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DownloadCatalogueSpreadsheet } from "#/components/catalogueSpreadsheet";
import { buttonVariants } from "#/components/ui/button";
import { Separator } from "#/components/ui/separator";
import { Toaster } from "#/components/ui/sonner";
import {
	StatusBar,
	StatusBarPanel,
	TitleBar,
	Window,
	WindowControls,
} from "#/components/ui/window";
import { cn } from "#/lib/utils";
import { currentStaff } from "#/server/staff/currentStaff";
import { listCounts } from "#/server/staff/lists";
import { isStaffRefusal } from "#/server/staff/refusal";

/**
 * Every Staff page, in one window on the desktop. Sends anyone the admin won't serve to the
 * signed-out page: a convenience, since every Staff function refuses them anyway.
 */
export const Route = createFileRoute("/admin/_staff")({
	beforeLoad: async () => {
		try {
			return { staff: await currentStaff() };
		} catch (error) {
			if (isStaffRefusal(error)) {
				throw redirect({ to: "/admin/signed-out" });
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
	// Each page's route sets its title in its head, for the browser's tab; the title bar shows the
	// same, as the page's h1. The deepest route's title wins, as it does for the tab.
	const title = useRouterState({
		select: (state) =>
			state.matches
				.flatMap((match) => match.meta ?? [])
				.reverse()
				.find((tag) => tag?.title)?.title ?? "20th Century Flicks",
	});
	const under = (...paths: string[]) =>
		paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
	return (
		<>
			<Window className="h-dvh w-full max-w-[1232px]">
				<TitleBar>
					<Mplayer10
						variant="16x16_4"
						width={24}
						height={24}
						aria-hidden="true"
						className="shrink-0"
					/>
					<h1 className="min-w-0 flex-1 truncate">{title}</h1>
					<WindowControls />
				</TitleBar>
				<nav
					aria-label="Main"
					className="flex shrink-0 flex-wrap items-center gap-1 px-0.5 py-1"
				>
					<NavItem
						to="/admin"
						current={
							pathname.replace(/\/$/, "") === "/admin" ||
							under("/admin/members")
						}
					>
						Counter
					</NavItem>
					<NavItem
						to="/admin/titles"
						current={under("/admin/titles", "/admin/copies")}
					>
						Titles
					</NavItem>
					<NavItem to="/admin/categories" current={under("/admin/categories")}>
						Categories
					</NavItem>
					<NavItem
						to="/admin/overdue"
						current={under("/admin/overdue")}
						count={counts?.overdue}
						countClassName="text-overdue"
					>
						Overdue
					</NavItem>
					<NavItem
						to="/admin/missing"
						current={under("/admin/missing")}
						count={counts?.missing}
					>
						Missing
					</NavItem>
					<div className="ml-auto">
						<DownloadCatalogueSpreadsheet label="Catalogue CSV" />
					</div>
				</nav>
				<Separator />
				<main
					id="window-content"
					data-scroll-restoration-id="window-content"
					className="min-h-0 flex-1 overflow-y-auto px-3 py-4"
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
	current,
	count,
	countClassName,
	children,
}: {
	to:
		| "/admin"
		| "/admin/titles"
		| "/admin/categories"
		| "/admin/overdue"
		| "/admin/missing";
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
			{children}
			{count !== undefined ? (
				<span>
					(<span className={cn("tabular-nums", countClassName)}>{count}</span>)
				</span>
			) : null}
		</Link>
	);
}
