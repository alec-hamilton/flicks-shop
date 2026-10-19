import {
	createFileRoute,
	Link,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DownloadCatalogueSpreadsheet } from "#/components/catalogueSpreadsheet";
import { Badge } from "#/components/ui/badge";
import { Toaster } from "#/components/ui/sonner";
import { cn } from "#/lib/utils";
import { currentStaff } from "#/server/staff/currentStaff";
import { listCounts } from "#/server/staff/lists";
import { isStaffRefusal } from "#/server/staff/refusal";

/**
 * Every Staff page. Sends anyone the admin won't serve to the signed-out page: a convenience,
 * since every Staff function refuses them anyway.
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
	const under = (...paths: string[]) =>
		paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
	return (
		<>
			<header className="border-b bg-[var(--header-bg)]">
				<div className="mx-auto flex max-w-[1232px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2.5">
					<Link to="/admin" className="text-lg font-bold no-underline">
						20th Century Flicks
					</Link>
					<nav aria-label="Main" className="flex flex-wrap gap-1">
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
						<NavItem
							to="/admin/categories"
							current={under("/admin/categories")}
						>
							Categories
						</NavItem>
						<NavItem
							to="/admin/overdue"
							current={under("/admin/overdue")}
							count={counts?.overdue}
							countVariant="overdue"
						>
							Overdue
						</NavItem>
						<NavItem
							to="/admin/missing"
							current={under("/admin/missing")}
							count={counts?.missing}
							countVariant="secondary"
						>
							Missing
						</NavItem>
					</nav>
					<div className="ml-auto flex flex-wrap items-center gap-4">
						<DownloadCatalogueSpreadsheet label="Catalogue CSV" size="sm" />
						<span className="text-sm text-muted-foreground">
							Signed in as {staff.name}
						</span>
					</div>
				</div>
			</header>
			<main className="mx-auto max-w-[1232px] px-6 py-6">
				<Outlet />
			</main>
			<Toaster position="bottom-right" closeButton />
		</>
	);
}

/** One of the nav's pages, filled in while Staff are on it or a page under it. */
function NavItem({
	to,
	current,
	count,
	countVariant,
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
	/** The count's Badge: Overdue's own colour for Overdue, muted for the rest. */
	countVariant?: "overdue" | "secondary";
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
				"inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium no-underline",
				current
					? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
					: "text-foreground hover:bg-muted hover:text-foreground",
			)}
		>
			{children}
			{count !== undefined ? (
				<Badge variant={countVariant} className="tabular-nums">
					{count}
				</Badge>
			) : null}
		</Link>
	);
}
