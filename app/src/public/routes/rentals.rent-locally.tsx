import { createFileRoute, Link } from "@tanstack/react-router";
import { formatPence } from "#/shared/format";
import {
	backCatalogueTerms,
	mostOverdueFeePence,
	newTitleTerms,
} from "#/shared/rentalTerms";
import { PageHeader } from "../components/pageHeader";
import { topUpUrl } from "../lib/shop";

/**
 * The rent-locally page, at its old address, with the old site's text. Its prices also say what
 * an Overdue fee comes to, which the old site's didn't, by back-catalogue and new-Title terms'
 * overdue rates. Built in advance, as a file, so a change to those rates or to the most an Overdue
 * fee comes to shows here at the next deploy. The old text's rental prices are typed.
 */
export const Route = createFileRoute("/rentals/rent-locally")({
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Movie Rentals in Bristol at 20th Century Flicks" },
			{
				name: "description",
				content:
					"Rent the latest movies locally in Bristol from 20th Century Flicks. Convenient, diverse selection, and personalised recommendations. Experience the joy of movie nights.",
			},
		],
	}),
	component: RentLocallyPage,
});

function RentLocallyPage() {
	return (
		<>
			<PageHeader
				heading="Rent locally"
				text="Come in and browse! The shop is usually staffed from 4pm til 9pm, but do phone or email to check before coming in case we’re not around."
			>
				<a href={topUpUrl} className="border px-2">
					Buy credit
				</a>
				<Link to="/contact" className="border px-2">
					Questions? Contact us
				</Link>
			</PageHeader>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Use our dropbox</h2>
				<p>
					Though we don’t have regular opening hours you can request your movies
					and collect them from our dropbox. Orders received before 5pm will be
					ready to collect that evening. The box is accessible 24/7. Buy credit
					using the link above and get in touch!
				</p>
			</section>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Prices</h2>
				<p>
					Movies cost £3 per week and £4 for 3 nights for brand new titles. Buy
					credit using the link above if you want to use our dropbox.
				</p>
				<p>
					The first day a movie is overdue is free. Each day after that costs{" "}
					{formatPence(backCatalogueTerms.overdueRatePence)}, or{" "}
					{formatPence(newTitleTerms.overdueRatePence)} for brand new titles, up
					to {formatPence(mostOverdueFeePence)} a movie.
				</p>
			</section>
		</>
	);
}
