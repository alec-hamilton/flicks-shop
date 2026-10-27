import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { BiSearch } from "react-icons/bi";
import { smallFuchsiaButton } from "../fuchsiaButton";
import { Search } from "../search";
import { box } from "./box";
import { HeaderMenu } from "./headerMenu";
import { about, ownLinks, rentals } from "./pages";
import { PhoneMenu } from "./phoneMenu";

/**
 * The old site's header, kept at the top as the page scrolls: the logo box, then from 1024px wide
 * the boxed links, the Rentals and About menus and the Search button, and narrower than that a
 * search button and the phone menu's button.
 */
export function Header({
	phoneMenuOpen,
	setPhoneMenuOpen,
}: {
	phoneMenuOpen: boolean;
	setPhoneMenuOpen: (open: boolean) => void;
}) {
	return (
		<header className="sticky top-0 z-40 flex justify-between border-b-2 bg-background p-2 xs:p-4 lg:justify-start">
			<Link
				to="/"
				inert={phoneMenuOpen}
				className={cn(box, "flex-col items-stretch")}
			>
				<span className="hidden border-b px-1 text-xs xs:block">
					Welcome to...
				</span>
				{/*
				 * Narrower than 360px, as on a 320px phone, smaller, so the logo and the phone header's
				 * two buttons still fit across the window.
				 */}
				<span className="flex grow items-center justify-center px-4 py-2 font-logo whitespace-nowrap text-heading max-[22.5rem]:px-2 max-[22.5rem]:text-sm/6">
					20th Century Flicks
				</span>
			</Link>
			<nav className="ml-4 hidden lg:flex">
				<ul className="flex gap-2">
					{ownLinks.map(({ to, name }) => (
						<li key={to} className="flex">
							<Link to={to} className={`${box} px-4 font-bold`}>
								{name}
							</Link>
						</li>
					))}
					<HeaderMenu name="Rentals" links={rentals} />
					<HeaderMenu name="About" links={about} />
				</ul>
			</nav>
			<Search>
				<button
					type="button"
					className={cn(
						smallFuchsiaButton,
						"ml-auto hidden items-center gap-4 bg-layer1 px-4 font-bold lg:flex",
					)}
				>
					<BiSearch aria-hidden className="size-6" />
					Search
				</button>
			</Search>
			<PhoneMenu open={phoneMenuOpen} setOpen={setPhoneMenuOpen} />
		</header>
	);
}
