import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { BiChevronDown } from "react-icons/bi";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { box } from "./box";
import { useClosesOnNavigation } from "./menuClosing";
import type { Page } from "./pages";

/**
 * One of the header's menus, Rentals or About: a button that shows its pages under it and hides
 * them again. It closes when a page opens, by one of its links or by Back, on Escape, and on a click
 * anywhere else. It leaves the page free to scroll and click while it's open, as the old one did.
 */
export function HeaderMenu({ name, links }: { name: string; links: Page[] }) {
	const [open, setOpen] = useState(false);

	useClosesOnNavigation(() => setOpen(false));

	return (
		<li className="flex">
			<DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
				<DropdownMenuTrigger asChild>
					<button
						type="button"
						className={`${box} font-bold data-[state=open]:bg-hover`}
					>
						<span className="flex items-center self-stretch px-4">{name}</span>
						<span className="flex items-center self-stretch border-l px-1">
							<BiChevronDown aria-hidden className="size-6" />
						</span>
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent className="flex w-60 flex-col gap-2">
					{links.map(({ to, name }) => (
						<DropdownMenuItem key={to} asChild>
							<Link to={to} className={`${box} justify-center p-3 font-bold`}>
								{name}
							</Link>
						</DropdownMenuItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</li>
	);
}
