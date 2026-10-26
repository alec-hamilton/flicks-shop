import type { ReactNode } from "react";
import { Search } from "./search";

/**
 * The old site's pages, at their old addresses. Plain links, as the router can't check a link to a
 * page not built yet: until it is, it's not found.
 */
const pages = {
	browse: { href: "/browse", name: "Browse" },
	cinemas: { href: "/cinemas", name: "Cinemas" },
	contact: { href: "/contact", name: "Contact" },
	rentLocally: { href: "/rentals/rent-locally", name: "Rent locally" },
	rentByPost: { href: "/rentals/rent-by-post", name: "Rent by post" },
	theShop: { href: "/about/the-shop", name: "The shop" },
	faqs: { href: "/about/faqs", name: "FAQs" },
};

const rentals = [pages.rentLocally, pages.rentByPost];

const about = [pages.theShop, pages.faqs];

/** The site's pages, as its header groups them. */
const navigation = [
	{ group: null, links: [pages.browse, pages.cinemas, pages.contact] },
	{ group: "Rentals", links: rentals },
	{ group: "About", links: about },
];

const usefulLinks = [pages.browse, pages.cinemas, ...rentals];

/** Every page: the site's header and navigation, the page, and its footer with the shop's details. */
export function Layout({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-dvh flex-col">
			<header className="border-b p-4">
				<nav className="mx-auto flex max-w-5xl flex-wrap items-start gap-x-8 gap-y-2">
					<a href="/" className="font-bold">
						20th Century Flicks
					</a>
					{navigation.map(({ group, links }) => (
						<div key={group ?? "pages"} className="flex gap-4">
							{group ? <span>{group}:</span> : null}
							<ul className="flex gap-4">
								{links.map(({ href, name }) => (
									<li key={href}>
										<a href={href} className="underline">
											{name}
										</a>
									</li>
								))}
							</ul>
						</div>
					))}
					<Search />
				</nav>
			</header>
			<main className="mx-auto w-full max-w-5xl grow p-4">{children}</main>
			<Footer />
		</div>
	);
}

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
							<a href="tel:01179258432" className="underline">
								0117 9258 432
							</a>
						</li>
						<li>
							<a
								href="mailto:info@20thcenturyflicks.co.uk"
								className="underline"
							>
								info@20thcenturyflicks.co.uk
							</a>
						</li>
						<li>
							<a
								href="https://goo.gl/maps/tDJJiF6kBiU7gPNK6"
								className="underline"
							>
								<address className="whitespace-pre-line not-italic">
									{
										"20th Century Flicks Ltd\n19 Christmas Steps\nBristol\nBS1 5BS"
									}
								</address>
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

function FooterLinks({
	heading,
	links,
}: {
	heading: string;
	links: { href: string; name: string }[];
}) {
	return (
		<section>
			<h2 className="font-bold">{heading}</h2>
			<ul>
				{links.map(({ href, name }) => (
					<li key={href}>
						<a href={href} className="underline">
							{name}
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}
