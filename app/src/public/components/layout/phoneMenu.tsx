import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { BiMenu, BiSearch, BiX } from "react-icons/bi";
import { Search } from "../search";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetTitle,
	SheetTrigger,
} from "../ui/sheet";
import { box } from "./box";
import { useClosesOnNavigation } from "./menuClosing";
import { navigation } from "./pages";

/** The width at which the header shows its menus and the phone menu goes. */
const wideWindow = "(min-width: 64rem)";

/** The phone header's two buttons, and the menu's close button in the menu button's place. */
const button = `${box} w-[42px] justify-center xs:w-[62px]`;

/**
 * The header narrower than 1024px: a search button and the button that opens the phone menu, which
 * covers the whole window with every page, grouped as the header groups them. The menu closes
 * when a page opens, by one of its links or by Back, on Escape, and should the window widen to show
 * the header's own menus.
 */
export function PhoneMenu() {
	const [open, setOpen] = useState(false);

	useClosesOnNavigation(() => setOpen(false));

	useEffect(() => {
		if (!open) {
			return;
		}
		const wide = window.matchMedia(wideWindow);
		function closeOnWidening() {
			if (wide.matches) {
				setOpen(false);
			}
		}
		wide.addEventListener("change", closeOnWidening);
		return () => wide.removeEventListener("change", closeOnWidening);
	}, [open]);

	return (
		<div className="flex gap-2 lg:hidden">
			<Search>
				<button type="button" aria-label="Search" className={button}>
					<BiSearch aria-hidden className="size-6" />
				</button>
			</Search>
			<Sheet open={open} onOpenChange={setOpen}>
				<SheetTrigger asChild>
					<button type="button" aria-label="Menu" className={button}>
						<BiMenu aria-hidden className="size-8" />
					</button>
				</SheetTrigger>
				<SheetContent aria-describedby={undefined} className="gap-2 pb-2">
					<SheetTitle className="sr-only">Menu</SheetTitle>
					{/*
					 * Where the menu button was, so the menu closes where it opened: the header's padding,
					 * and the height of its logo box, with "Welcome to..." from 456px.
					 */}
					<SheetClose
						className={`${button} absolute top-2 right-2 h-[42px] xs:top-4 xs:right-4 xs:h-[59px]`}
					>
						<BiX aria-hidden className="size-8" />
						<span className="sr-only">Close</span>
					</SheetClose>
					<nav className="flex flex-col gap-2">
						{navigation.map(({ group, links }, index) => (
							<Fragment key={group ?? "pages"}>
								{index > 0 ? (
									<hr className="mx-auto w-9/12 border-foreground/40" />
								) : null}
								<ul
									aria-label={group ?? undefined}
									// The first clears the close button.
									className={`m-2 flex flex-col gap-2 xs:mx-4 ${index === 0 ? "mt-16 xs:mt-20" : ""}`}
								>
									{links.map(({ to, name }) => (
										<li key={to} className="flex">
											<SheetClose asChild>
												<Link
													to={to}
													className={`${box} w-full justify-center p-4`}
												>
													{name}
												</Link>
											</SheetClose>
										</li>
									))}
								</ul>
							</Fragment>
						))}
					</nav>
				</SheetContent>
			</Sheet>
		</div>
	);
}
