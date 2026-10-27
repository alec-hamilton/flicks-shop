import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useId, useRef } from "react";
import { BiMenu, BiSearch, BiX } from "react-icons/bi";
import { Search } from "../search";
import { box } from "./box";
import { useClosesOnEscape, useClosesOnNavigation } from "./menuClosing";
import { navigation } from "./pages";

/** The width at which the header shows its menus and the phone menu goes, the old site's. */
const wideWindow = "(min-width: 64rem)";

/**
 * The header narrower than 1024px: a search button and the button that opens the phone menu, which
 * covers the whole window with every page, grouped as the header groups them. The menu closes
 * when a page opens, on Escape, and should the window widen to show the header's own menus.
 */
export function PhoneMenu({
	open,
	setOpen,
}: {
	open: boolean;
	setOpen: (open: boolean) => void;
}) {
	const button = useRef<HTMLButtonElement>(null);
	const menuId = useId();

	useClosesOnNavigation(() => setOpen(false));
	useClosesOnEscape(open, setOpen, button);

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
	}, [open, setOpen]);

	return (
		<>
			<div className="flex gap-2 lg:hidden">
				<Search>
					<button
						type="button"
						aria-label="Search"
						inert={open}
						className={`${box} w-[42px] justify-center xs:w-[62px]`}
					>
						<BiSearch aria-hidden className="size-6" />
					</button>
				</Search>
				{/* Above the menu, so it closes it. */}
				<button
					ref={button}
					type="button"
					aria-label="Menu"
					aria-expanded={open}
					aria-controls={menuId}
					onClick={() => setOpen(!open)}
					className={`${box} z-50 w-[42px] justify-center xs:w-[62px]`}
				>
					{open ? (
						<BiX aria-hidden className="size-8" />
					) : (
						<BiMenu aria-hidden className="size-8" />
					)}
				</button>
			</div>
			<nav
				id={menuId}
				hidden={!open}
				className="fixed inset-0 flex flex-col gap-2 overflow-y-auto overscroll-contain bg-background pb-2 lg:hidden"
			>
				{navigation.map(({ group, links }, index) => (
					<Fragment key={group ?? "pages"}>
						{index > 0 ? (
							<hr className="mx-auto w-9/12 border-foreground/40" />
						) : null}
						<ul
							aria-label={group ?? undefined}
							// The first clears the header's buttons, which the menu covers.
							className={`m-2 flex flex-col gap-2 xs:mx-4 ${index === 0 ? "mt-16 xs:mt-20" : ""}`}
						>
							{links.map(({ to, name }) => (
								<li key={to} className="flex">
									<Link
										to={to}
										onClick={() => setOpen(false)}
										className={`${box} w-full justify-center p-4`}
									>
										{name}
									</Link>
								</li>
							))}
						</ul>
					</Fragment>
				))}
			</nav>
		</>
	);
}
