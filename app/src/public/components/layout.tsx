import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { contactDetails } from "../lib/shop";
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

const rentals = [pages.rentLocally, pages.rentByPost];

const about = [pages.theShop, pages.faqs];

/** The site's pages, as its header groups them. */
const navigation = [
	{ group: null, links: [pages.browse, pages.cinemas, pages.contact] },
	{ group: "Rentals", links: rentals },
	{ group: "About", links: about },
];

const usefulLinks = [pages.browse, pages.cinemas, ...rentals];

/**
 * Every page: the site's header and navigation, the page in its bordered panel, and its footer
 * with the shop's details.
 */
export function Layout({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-dvh flex-col">
			<header className="border-b p-4">
				<nav className="mx-auto flex max-w-5xl flex-wrap items-start gap-x-8 gap-y-2">
					<Link to="/" className="font-bold">
						20th Century Flicks
					</Link>
					{navigation.map(({ group, links }) => (
						<div key={group ?? "pages"} className="flex gap-4">
							{group ? <span>{group}:</span> : null}
							<ul className="flex gap-4">
								{links.map(({ to, name }) => (
									<li key={to}>
										<Link to={to} className="underline">
											{name}
										</Link>
									</li>
								))}
							</ul>
						</div>
					))}
					<Search />
				</nav>
			</header>
			<main className="grow p-2 xs:p-4">
				<div className="mx-auto max-w-page border bg-layer1 p-4 md:p-6">
					{children}
				</div>
			</main>
			<Footer />
		</div>
	);
}

const { phone, email, address } = contactDetails;

function Footer() {
	return (
		<footer className="border-t p-4 text-sm">
			<div className="mx-auto flex max-w-5xl flex-wrap gap-8">
				<FooterLinks heading="Useful links" links={usefulLinks} />
				<FooterLinks heading="About" links={about} />
				<section>
					<h2 className="font-bold">Contact</h2>
					<ul>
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
					</ul>
				</section>
				<section>
					<h2 className="font-bold">Follow us</h2>
					<ul>
						<li>
							<a
								href="https://bsky.app/profile/20thcflicks.bsky.social"
								className="underline"
							>
								Bluesky
							</a>
						</li>
						<li>
							<a
								href="https://www.facebook.com/20thcflicks/"
								className="underline"
							>
								Facebook
							</a>
						</li>
						<li>
							<a
								href="https://www.instagram.com/20thcenturyflicks/"
								className="underline"
							>
								Instagram
							</a>
						</li>
					</ul>
				</section>
			</div>
			<p className="mx-auto mt-4 max-w-5xl">
				<a href="https://forms.gle/tmXMfncD3meUpvVS7" className="underline">
					Spotted a bug? Want a new feature? Let us know!
				</a>
			</p>
		</footer>
	);
}

function FooterLinks({ heading, links }: { heading: string; links: Page[] }) {
	return (
		<section>
			<h2 className="font-bold">{heading}</h2>
			<ul>
				{links.map(({ to, name }) => (
					<li key={to}>
						<Link to={to} className="underline">
							{name}
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}
