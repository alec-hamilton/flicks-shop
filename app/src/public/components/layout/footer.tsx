import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
	RiBlueskyLine,
	RiFacebookCircleLine,
	RiInstagramLine,
} from "react-icons/ri";
import { contactDetails } from "../../lib/shop";
import { ShopAddress } from "../shopAddress";
import { box } from "./box";
import { about, type Page, usefulLinks } from "./pages";

const { phone, email, address } = contactDetails;

/**
 * The footer: boxes of useful links, the About pages and the shop's contact details, and under them
 * a bar with the logo, the bug-report and Privacy notice links and buttons for the shop's social
 * media.
 */
export function Footer() {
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
				{/*
				 * Under the logo and the buttons while there's no room between them, then filling the
				 * room between them, so the buttons stay beside the logo.
				 */}
				<div className="order-last flex w-full flex-wrap gap-x-4 gap-y-2 px-2 text-xs md:order-none md:w-auto md:flex-1 md:justify-center">
					<a href="https://forms.gle/tmXMfncD3meUpvVS7">
						Spotted a bug? Want a new feature? Let us know!
					</a>
					<Link to="/privacy">Privacy notice</Link>
				</div>
				<ul aria-label="Follow us" className="flex gap-2">
					<SocialLink
						href="https://bsky.app/profile/20thcflicks.bsky.social"
						name="Bluesky"
					>
						<RiBlueskyLine aria-hidden className="size-6" />
					</SocialLink>
					<SocialLink
						href="https://www.facebook.com/20thcflicks/"
						name="Facebook"
					>
						<RiFacebookCircleLine aria-hidden className="size-6" />
					</SocialLink>
					<SocialLink
						href="https://www.instagram.com/20thcenturyflicks/"
						name="Instagram"
					>
						<RiInstagramLine aria-hidden className="size-6" />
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
