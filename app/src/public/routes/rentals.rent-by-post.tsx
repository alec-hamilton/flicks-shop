import { createFileRoute, Link } from "@tanstack/react-router";
import { fuchsiaButton } from "../components/fuchsiaButton";
import { ShopIllustration } from "../components/images";
import { PageHeader } from "../components/pageHeader";
import { SectionPanel } from "../components/sectionPanel";
import { postalTopUpUrl } from "../lib/shop";

/**
 * The rent-by-post page, at its old address, with the old site's text, laid out as its page was:
 * Jim'll Paint It's illustration beside the opening, then the postal service and requests in panels
 * side by side. Built in advance, as a file.
 */
export const Route = createFileRoute("/rentals/rent-by-post")({
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Movie Rentals by Post - 20th Century Flicks" },
			{
				name: "description",
				content:
					"Rent movies by post from 20th Century Flicks. Enjoy our extensive collection delivered to your doorstep. Choose, watch, and return at your convenience.",
			},
		],
	}),
	component: RentByPostPage,
});

function RentByPostPage() {
	return (
		<>
			<PageHeader
				heading="Rent by post"
				text="Can’t get your movies in person? No problem. We can post them out to you!"
				image={<ShopIllustration />}
			>
				<a href={postalTopUpUrl} className={fuchsiaButton}>
					Buy credit
				</a>
				<Link to="/contact" className={fuchsiaButton}>
					Questions? Contact us
				</Link>
			</PageHeader>
			<div className="mt-4 grid gap-4 sm:grid-cols-2 sm:gap-6 md:mt-6">
				<SectionPanel>
					<h2 className="pb-4">Triple bill postal service</h2>
					<p>
						For £14 we can send you 3 of our 20,000 movies, including postage
						both ways. Just pop them in the post 2 weeks after you get them. Buy
						credit using the link above and email us your choices.
					</p>
				</SectionPanel>
				<SectionPanel>
					<h2 className="pb-4">Looking for something specific?</h2>
					<p>
						If you can't find what you're looking for on our site, we might be
						able to get it in for you. Give us a call or drop us an email!
					</p>
				</SectionPanel>
			</div>
		</>
	);
}
