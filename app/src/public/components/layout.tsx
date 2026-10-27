import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import {
	Fragment,
	type ReactNode,
	type RefObject,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { contactDetails } from "../lib/shop";
import { smallFuchsiaButton } from "./fuchsiaButton";
import {
	BlueskyIcon,
	BurgerIcon,
	ChevronIcon,
	CloseIcon,
	FacebookIcon,
	InstagramIcon,
	SearchIcon,
} from "./icons";
import { Search } from "./search";
import { ShopAddress } from "./shopAddress";

/** The old site's pages, at their old addresses. */
const pages = {
	browse: { to: "/browse", name: "Browse" },
	cinemas: { to: "/cinemas", name: "Cinemas" },
	contact: { to: "/contact", name: "Contact" },
	rentLocally: { to: "/rentals/rent-locally", name: "Rent locally" },
	rentByPost: { to: "/rentals/rent-by-post", name: "Rent by post" },
	theShop: { to: "/about/the-shop", name: "The shop" },
	faqs: { to: "/about/faqs", name: "FAQs" },
} as const;

/** One of the old site's pages. */
type Page = (typeof pages)[keyof typeof pages];

/** The header's pages that are links of their own, not in a menu. */
const ownLinks = [pages.browse, pages.cinemas, pages.contact];

const rentals = [pages.rentLocally, pages.rentByPost];

const about = [pages.theShop, pages.faqs];

/** The site's pages, as its header groups them: on their own, then in its menus. */
const navigation = [
	{ group: null, links: ownLinks },
	{ group: "Rentals", links: rentals },
	{ group: "About", links: about },
];

const usefulLinks = [pages.browse, pages.cinemas, ...rentals];

/** The old site's boxed links and buttons, in the header and footer, tinted under the pointer. */
const box = "flex items-center border bg-layer1 text-foreground hover:bg-hover";

/** The width at which the header shows its menus and the phone menu goes, the old site's. */
const wideWindow = "(min-width: 64rem)";

/**
 * Every page: the site's header, the page in its bordered panel, and its footer with the shop's
 * details. While the phone menu covers them, the page and its footer can't be reached.
 */
export function Layout({ children }: { children: ReactNode }) {
	const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);

	return (
		<div className="flex min-h-dvh flex-col">
			<Header
				phoneMenuOpen={phoneMenuOpen}
				setPhoneMenuOpen={setPhoneMenuOpen}
			/>
			<div inert={phoneMenuOpen} className="flex grow flex-col">
				<main className="grow p-2 xs:p-4">
					<div className="mx-auto max-w-page border bg-layer1 p-4 md:p-6">
						{children}
					</div>
				</main>
				<Footer />
			</div>
		</div>
	);
}

/** Calls `close` each time another page opens, by a link or by Back. */
function useClosesOnNavigation(close: () => void) {
	const href = useRouterState({ select: (state) => state.location.href });

	// biome-ignore lint/correctness/useExhaustiveDependencies: closes on each page opened
	useEffect(() => {
		close();
	}, [href]);
}

/**
 * While a menu is open, closes it on Escape and hands the focus back to `button`, the one that
 * opens and closes it, so a keyboard user carries on from there.
 */
function useClosesOnEscape(
	open: boolean,
	setOpen: (open: boolean) => void,
	button: RefObject<HTMLButtonElement | null>,
) {
	useEffect(() => {
		if (!open) {
			return;
		}
		function closeOnEscape(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setOpen(false);
				button.current?.focus();
			}
		}
		document.addEventListener("keydown", closeOnEscape);
		return () => document.removeEventListener("keydown", closeOnEscape);
	}, [open, setOpen, button]);
}

/**
 * The old site's header, kept at the top as the page scrolls: the logo box, then from 1024px wide
 * the boxed links, the Rentals and About menus and the Search button, and narrower than that a
 * search button and the phone menu's button.
 */
function Header({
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
				<span className="flex grow items-center justify-center px-4 py-2 font-logo whitespace-nowrap text-heading">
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
					<SearchIcon />
					Search
				</button>
			</Search>
			<PhoneMenu open={phoneMenuOpen} setOpen={setPhoneMenuOpen} />
		</header>
	);
}

/**
 * One of the header's menus, Rentals or About: a button that shows its pages under it and hides
 * them again. It closes when a page opens, on Escape, on a click anywhere else, and when the focus
 * moves on past it.
 */
function HeaderMenu({ name, links }: { name: string; links: Page[] }) {
	const [open, setOpen] = useState(false);
	const menu = useRef<HTMLLIElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const panelId = useId();

	useClosesOnNavigation(() => setOpen(false));
	useClosesOnEscape(open, setOpen, button);

	useEffect(() => {
		if (!open) {
			return;
		}
		function closeOnClickElsewhere(event: PointerEvent) {
			if (!menu.current?.contains(event.target as Node)) {
				setOpen(false);
			}
		}
		document.addEventListener("pointerdown", closeOnClickElsewhere);
		return () =>
			document.removeEventListener("pointerdown", closeOnClickElsewhere);
	}, [open]);

	return (
		<li
			ref={menu}
			className="relative flex"
			onBlur={(event) => {
				// A click on nothing in particular moves the focus nowhere, and leaves the menu open.
				if (
					event.relatedTarget &&
					!event.currentTarget.contains(event.relatedTarget)
				) {
					setOpen(false);
				}
			}}
		>
			<button
				ref={button}
				type="button"
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(!open)}
				className={`${box} font-bold`}
			>
				<span className="flex items-center self-stretch px-4">{name}</span>
				<span className="flex items-center self-stretch border-l px-1">
					<ChevronIcon />
				</span>
			</button>
			<div
				id={panelId}
				hidden={!open}
				className="absolute top-full left-0 mt-1 w-60 border bg-background p-3"
			>
				<ul className="flex flex-col gap-2">
					{links.map(({ to, name }) => (
						<li key={to} className="flex">
							<Link
								to={to}
								onClick={() => setOpen(false)}
								className={`${box} w-full justify-center p-3 font-bold`}
							>
								{name}
							</Link>
						</li>
					))}
				</ul>
			</div>
		</li>
	);
}

/**
 * The header narrower than 1024px: a search button and the button that opens the phone menu, which
 * covers the whole window with every page, grouped as the header groups them. The menu closes
 * when a page opens, on Escape, and should the window widen to show the header's own menus.
 */
function PhoneMenu({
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
						<SearchIcon />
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
						<CloseIcon className="size-8" />
					) : (
						<BurgerIcon className="size-8" />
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

const { phone, email, address } = contactDetails;

/**
 * The old site's footer: boxes of useful links, the About pages and the shop's contact details, and
 * under them a bar with the logo, the bug-report link and buttons for the shop's social media.
 */
function Footer() {
	return (
		<footer className="flex flex-col border-t-2 pt-2 xs:pt-4">
			<div className="mx-2 flex flex-col gap-2 xs:mx-4 xs:gap-4 md:flex-row">
				<FooterBox heading="Useful links">
					<PageLinks links={usefulLinks} />
				</FooterBox>
				<FooterBox heading="About">
					<PageLinks links={about} />
				</FooterBox>
				<FooterBox heading="Contact">
					<li>
						<a href={phone.href} className="underline">
							{phone.text}
						</a>
					</li>
					<li>
						<a href={email.href} className="underline">
							{email.text}
						</a>
					</li>
					<li>
						<a href={address.href} className="underline">
							<ShopAddress />
						</a>
					</li>
				</FooterBox>
			</div>
			<div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t p-2 xs:mt-4 xs:p-4">
				<p className="p-2 font-logo text-xs font-bold whitespace-nowrap text-heading">
					20th Century Flicks
				</p>
				{/* Under the logo and the buttons while there's no room between them. */}
				<a
					href="https://forms.gle/tmXMfncD3meUpvVS7"
					className="order-last w-full px-2 text-xs hover:underline md:order-none md:w-auto"
				>
					Spotted a bug? Want a new feature? Let us know!
				</a>
				<ul aria-label="Follow us" className="flex gap-2">
					<SocialLink
						href="https://bsky.app/profile/20thcflicks.bsky.social"
						name="Bluesky"
					>
						<BlueskyIcon />
					</SocialLink>
					<SocialLink
						href="https://www.facebook.com/20thcflicks/"
						name="Facebook"
					>
						<FacebookIcon />
					</SocialLink>
					<SocialLink
						href="https://www.instagram.com/20thcenturyflicks/"
						name="Instagram"
					>
						<InstagramIcon />
					</SocialLink>
				</ul>
			</div>
		</footer>
	);
}

function FooterBox({
	heading,
	children,
}: {
	heading: string;
	children: ReactNode;
}) {
	return (
		<section className="border bg-layer1 md:flex-1">
			<h2 className="border-b p-4 text-lg">{heading}</h2>
			<ul className="flex flex-col gap-2 p-4 text-sm">{children}</ul>
		</section>
	);
}

function PageLinks({ links }: { links: Page[] }) {
	return links.map(({ to, name }) => (
		<li key={to}>
			<Link to={to} className="underline">
				{name}
			</Link>
		</li>
	));
}

/** A boxed icon, named for where it goes. */
function SocialLink({
	href,
	name,
	children,
}: {
	href: string;
	name: string;
	children: ReactNode;
}) {
	return (
		<li className="flex">
			<a href={href} aria-label={name} className={`${box} p-2`}>
				{children}
			</a>
		</li>
	);
}
