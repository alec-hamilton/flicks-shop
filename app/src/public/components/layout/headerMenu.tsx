import { Link } from "@tanstack/react-router";
import { BiChevronDown } from "react-icons/bi";
import {
	Popover,
	PopoverClose,
	PopoverContent,
	PopoverTrigger,
} from "../ui/popover";
import { box } from "./box";
import type { Page } from "./pages";

/**
 * One of the header's menus, Rentals or About: a button that shows its pages under it and hides
 * them again. It closes when one of its pages is chosen, on Escape and on a click anywhere else.
 */
export function HeaderMenu({ name, links }: { name: string; links: Page[] }) {
	return (
		<li className="flex">
			<Popover>
				<PopoverTrigger asChild>
					<button
						type="button"
						className={`${box} font-bold data-[state=open]:bg-hover`}
					>
						<span className="flex items-center self-stretch px-4">{name}</span>
						<span className="flex items-center self-stretch border-l px-1">
							<BiChevronDown aria-hidden className="size-6" />
						</span>
					</button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-60 bg-background p-3">
					<ul className="flex flex-col gap-2">
						{links.map(({ to, name }) => (
							<li key={to} className="flex">
								<PopoverClose asChild>
									<Link
										to={to}
										className={`${box} w-full justify-center p-3 font-bold`}
									>
										{name}
									</Link>
								</PopoverClose>
							</li>
						))}
					</ul>
				</PopoverContent>
			</Popover>
		</li>
	);
}
