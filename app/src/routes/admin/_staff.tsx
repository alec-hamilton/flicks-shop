import {
	createFileRoute,
	Link,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { Toaster } from "#/components/ui/sonner";
import { currentStaff } from "#/server/staff/currentStaff";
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
	component: StaffLayout,
});

function StaffLayout() {
	const { staff } = Route.useRouteContext();
	return (
		<div className="mx-auto max-w-4xl px-4 py-6">
			<header className="mb-8 flex items-baseline justify-between gap-4 border-b pb-4">
				<div className="flex items-baseline gap-6">
					<Link to="/admin" className="text-xl font-bold">
						20th Century Flicks
					</Link>
					<nav className="flex gap-4">
						<Link
							to="/admin/titles"
							className="text-sm underline-offset-4 hover:underline"
							activeProps={{ className: "font-semibold" }}
						>
							Titles
						</Link>
						<Link
							to="/admin/categories"
							className="text-sm underline-offset-4 hover:underline"
							activeProps={{ className: "font-semibold" }}
						>
							Categories
						</Link>
						<Link
							to="/admin/overdue"
							className="text-sm underline-offset-4 hover:underline"
							activeProps={{ className: "font-semibold" }}
						>
							Overdue
						</Link>
						<Link
							to="/admin/missing"
							className="text-sm underline-offset-4 hover:underline"
							activeProps={{ className: "font-semibold" }}
						>
							Missing
						</Link>
					</nav>
				</div>
				<span className="text-sm text-muted-foreground">
					Signed in as {staff.name}
				</span>
			</header>
			<main>
				<Outlet />
			</main>
			<Toaster position="bottom-right" closeButton />
		</div>
	);
}
