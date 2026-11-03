import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { EmailAddress } from "../components/emailAddress";
import { fuchsiaButton } from "../components/fuchsiaButton";
import { PageHeader } from "../components/pageHeader";
import { SectionPanel } from "../components/sectionPanel";
import { contactDetails } from "../lib/shop";

/**
 * The Privacy notice: what the shop records about the people it deals with, why, for how long, who
 * else handles it and their rights, for Members, the shop's other customers and website visitors.
 * Its opening, then a panel for each section. Built in advance, as a file.
 */
export const Route = createFileRoute("/privacy")({
	head: () => ({
		meta: [
			{ title: "Privacy notice - 20th Century Flicks" },
			{
				name: "description",
				content:
					"What 20th Century Flicks records about its members, customers and website visitors, why, how long it keeps it, who else handles it, and your rights.",
			},
		],
	}),
	component: PrivacyPage,
});

const { email } = contactDetails;

/** When the notice's text last changed: change it whenever the text does. */
const lastUpdated = "3 November 2026";

function PrivacyPage() {
	return (
		<>
			<PageHeader
				heading="Privacy notice"
				text={`What we record about you, why, how long we keep it, who else handles it and what your rights are. It covers our members, everyone else who books, buys from or gets in touch with us, and visitors to this website. Last updated ${lastUpdated}.`}
			>
				<Link to="/contact" className={fuchsiaButton}>
					Questions? Contact us
				</Link>
			</PageHeader>
			<div className="mt-4 flex flex-col gap-4 md:mt-6 md:gap-6">
				<Section heading="Who we are">
					<p>
						We’re 20TH CENTURY FLICKS LIMITED, company number 06977180, at 19
						Christmas Steps, Bristol BS1 5BS. We’re responsible for your
						information, and we’re registered with the Information Commission,
						the UK’s data protection regulator, under ZC288373.
					</p>
					<p>
						To ask about your information, or to use your rights, email us at{" "}
						<EmailLink />, ask us in the shop or write to us at the address
						above.
					</p>
				</Section>
				<Section heading="What we keep, and why">
					<p>
						For each thing we keep, the law asks us to say our lawful basis:
						what allows us to use it.
					</p>
					<Purpose heading="Your membership" basis="contract">
						When you join, we record your name, address, phone numbers and email
						address, the day you joined and whether you’re a student. Then we
						record each film you rent, when it went out and came back, your
						balance (the credit you hold with us, or what you owe) with each
						payment and charge on it, and any special rental price we’ve agreed
						with you. We need these to run your membership and your rentals.
					</Purpose>
					<Purpose
						heading="Keeping you as a member"
						basis="legitimate interests"
					>
						Our ethos is “once a member, always a member”. We keep your details,
						your rentals and your balance after you stop renting, however long
						it’s been, so that when you come back you still have your member
						number, your history and your balance. You can object to this, and
						we’ll treat it as a request to erase you (see Your rights, below).
					</Purpose>
					<Purpose
						heading="Notes about you"
						basis="legitimate interests, to run the counter"
					>
						Our staff sometimes write a note about a member to help at the
						counter, such as a film to put aside for you. You can ask to see
						them.
					</Purpose>
					<Purpose
						heading="Money owed and films not returned"
						basis="legitimate interests, and our legal claims"
					>
						If you owe us money, or haven’t brought a film back, we use your
						details to get it back.
					</Purpose>
					<Purpose
						heading="Payments"
						basis="contract, and keeping them for our accounts is a legal obligation"
					>
						We record each payment you make, in the shop or by topping up
						online. When you top up online, the payment service keeps your card
						details: we see only your name, email address and the amount.
					</Purpose>
					<Purpose
						heading="Cinemas, packages, the Supporters Club and vouchers"
						basis="contract"
					>
						When you book a cinema or a package, join the Supporters Club or buy
						a voucher, we use what you give us to provide it. You don’t need to
						be a member.
					</Purpose>
					<Purpose
						heading="Emails, messages and calls"
						basis="legitimate interests"
					>
						When you email, message or phone us, we use what you send to answer
						you.
					</Purpose>
					<Purpose heading="Feedback" basis="legitimate interests">
						Our feedback form, linked at the bottom of each page, asks for your
						email address, but you don’t have to give it: we use it only to
						reply to you. We use your feedback to improve the website.
					</Purpose>
					<Purpose heading="Backups" basis="legitimate interests">
						Each night we take a copy of our records, so that we can get them
						back if they’re ever lost.
					</Purpose>
				</Section>
				<Section heading="Marketing">
					<p>
						We don’t send marketing, and we don’t use your email address for it.
						If we ever start a newsletter, we’ll ask whether you want it first,
						and change this notice before it starts.
					</p>
				</Section>
				<Section heading="This website">
					<p>
						Our website sets no cookies of its own and runs no analytics, so it
						doesn’t track you. The company that hosts it may set one strictly
						necessary security cookie, if it has to check that you’re a person
						and not a bot.
					</p>
					<p>
						Film posters load straight from The Movie Database, a US company,
						which sees your IP address when your browser fetches them.
					</p>
				</Section>
				<Section heading="Who else handles your information">
					<List>
						<li>
							Our developer, who builds and looks after our systems, and the
							companies that host them (our database, website, backups, code,
							email and feedback form), in the UK, the EU and the US.
						</li>
						<li>
							The payment, booking and voucher services you use to pay us
							online, book a cinema or buy a voucher. Each has its own privacy
							notice.
						</li>
						<li>Messaging services, when you message us.</li>
						<li>The Movie Database, for film posters.</li>
					</List>
					<p>
						Where we send your information outside the UK, it’s protected by the
						UK’s adequacy regulations or by the UK’s addendum to the standard
						contract clauses.
					</p>
				</Section>
				<Section heading="How long we keep it">
					<List>
						<li>
							Members: indefinitely, so that you’re still a member whenever you
							come back, unless you ask us to erase you.
						</li>
						<li>
							Payments, for our accounts: 6 years from the end of the financial
							year they fall in.
						</li>
						<li>
							Bookings, vouchers, messages and feedback: as long as we need them
							to deal with what they’re about, then 6 years where they’re part
							of our accounts. We tidy them up once a year.
						</li>
						<li>
							Our nightly backups: 30 days, so a note we delete, or a member we
							erase, stays in them for up to 30 days. Our database host also
							keeps its own backups, for 7 days.
						</li>
						<li>
							The copies of our old computer system, which our new one was built
							from: destroyed within six months of the move to the new one.
						</li>
					</List>
				</Section>
				<Section heading="Your rights">
					<List>
						<li>
							To see it: you can ask for a copy of what we hold about you, notes
							included.
						</li>
						<li>
							To correct it: if anything we hold is wrong or missing, we’ll put
							it right.
						</li>
						<li>
							To erase it: you can ask us to delete what we hold about you,
							apart from what we must keep for our accounts. We’ll do it once
							you have no films out and your balance is zero, since until then
							we may need your details to get a film or money back.
						</li>
						<li>
							To restrict it: you can ask us to stop using it, other than
							keeping it, while something’s sorted out, such as whether it’s
							correct.
						</li>
						<li>
							To object: you can object to anything we do in our legitimate
							interests, such as keeping you as a member.
						</li>
						<li>
							To take it with you: you can ask for what you gave us in a form a
							computer can read.
						</li>
					</List>
					<p>We don’t make any decisions about you by computer alone.</p>
					<p>
						To make a request, email us, ask in the shop or write to us. It’s
						free. We’ll check it’s you before we act, so that we never give your
						information to someone else, and we’ll answer within a month. If a
						request is complicated, we may need up to two months more, and we’ll
						tell you so within the first month.
					</p>
				</Section>
				<Section heading="Complaints">
					<p>
						If you’re unhappy with how we’ve handled your information, please
						tell us first, by email, in the shop or by post. We’ll acknowledge
						your complaint within 30 days and tell you what we’ll do about it.
					</p>
					<p>
						If you’re still unhappy, you can complain to the Information
						Commission, the regulator that replaced the Information
						Commissioner’s Office (ICO), at{" "}
						<a
							href="https://ico.org.uk/make-a-complaint/"
							className="underline"
						>
							ico.org.uk/make-a-complaint
						</a>{" "}
						or on its helpline,{" "}
						<a href="tel:03031231113" className="underline">
							0303 123 1113
						</a>
						.
					</p>
				</Section>
			</div>
		</>
	);
}

/** One section of the notice, in its panel. */
function Section({
	heading,
	children,
}: {
	heading: string;
	children: ReactNode;
}) {
	return (
		<SectionPanel>
			<h2>{heading}</h2>
			<div className="mt-4 flex flex-col gap-4">{children}</div>
		</SectionPanel>
	);
}

/** One thing the shop keeps: what and why, then its lawful basis. */
function Purpose({
	heading,
	basis,
	children,
}: {
	heading: string;
	basis: string;
	children: ReactNode;
}) {
	return (
		<section>
			<h3>{heading}</h3>
			<p className="mt-2">{children}</p>
			<p className="mt-2">Lawful basis: {basis}.</p>
		</section>
	);
}

/** A bulleted list, its items spaced like the notice's paragraphs. */
function List({ children }: { children: ReactNode }) {
	return <ul className="flex list-disc flex-col gap-2 pl-6">{children}</ul>;
}

/** The shop's email address, as a link that writes to it. */
function EmailLink() {
	return (
		<a href={email.href} className="underline">
			<EmailAddress />
		</a>
	);
}
