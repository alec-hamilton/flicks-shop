import { Link } from "@tanstack/react-router";
import { createContext, type ReactNode, useContext, useState } from "react";
import { Button, buttonVariants } from "#/admin/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/admin/components/ui/dropdown-menu";
import { Icon } from "#/admin/components/ui/icon";
import { cn } from "#/admin/lib/utils";

/** The pages the nav opens. */
type NavPage =
	| "/"
	| "/titles"
	| "/categories"
	| "/out"
	| "/overdue"
	| "/missing"
	| "/website"
	| "/takings/{-$year}/{-$month}/{-$day}";

/** How long a page's list is, beside its name. */
function NavCount({ count, className }: { count: number; className?: string }) {
	return (
		<span>
			(<span className={cn("tabular-nums", className)}>{count}</span>)
		</span>
	);
}

/** One of the nav's pages, a toolbar button that stays down while Staff are on it or a page under it. */
export function NavItem({
	to,
	icon,
	current,
	children,
}: {
	to: NavPage;
	/** The page's icon, a 16-pixel image. */
	icon: string;
	current: boolean;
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
		</Link>
	);
}

/**
 * Closes the nav menu an item is in. Radix closes a menu when one of its items is chosen, but not
 * when the item is a link that opens a page itself, nor when the item keeps it open to say what
 * it's doing.
 */
const CloseNavMenu = createContext<() => void>(() => {});

export function useCloseNavMenu(): () => void {
	return useContext(CloseNavMenu);
}

/**
 * One of the nav's menus, a toolbar button opening a menu of a group of its pages, which stays down
 * while Staff are on one of them.
 */
export function NavMenu({
	label,
	icon,
	current,
	count,
	countClassName,
	children,
}: {
	label: string;
	/** The group's icon, a 16-pixel image. */
	icon: string;
	current: boolean;
	/** A count Staff should see without opening the menu, if there's one to see. */
	count?: number;
	countClassName?: string;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	return (
		<DropdownMenu open={open} onOpenChange={setOpen}>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant={current ? "pressed" : "outline"}>
					<Icon src={icon} />
					{label}
					{count !== undefined ? (
						<NavCount count={count} className={countClassName} />
					) : null}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				<CloseNavMenu value={() => setOpen(false)}>{children}</CloseNavMenu>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** One of a nav menu's pages, which closes the menu as it opens the page. */
export function NavMenuItem({
	to,
	icon,
	current,
	count,
	countClassName,
	children,
}: {
	to: NavPage;
	/** The page's icon, a 16-pixel image. */
	icon: string;
	current: boolean;
	/** How long the page's list is, if it has one and it's known. */
	count?: number;
	/** The count's colour: Overdue's own for Overdue, the text's for the rest. */
	countClassName?: string;
	children: ReactNode;
}) {
	const close = useCloseNavMenu();
	return (
		// Its icon takes the gutter a ticked item's tick has.
		<DropdownMenuItem asChild className="gap-2 pl-2">
			<Link
				to={to}
				activeOptions={{ exact: true }}
				activeProps={{}}
				aria-current={current ? "page" : undefined}
				onClick={close}
			>
				<Icon src={icon} />
				{children}
				{count !== undefined ? (
					<NavCount
						count={count}
						// The highlighted item's colours, so the count stays readable on the title bar's blue.
						className={cn(countClassName, "in-data-highlighted:text-inherit")}
					/>
				) : null}
			</Link>
		</DropdownMenuItem>
	);
}
