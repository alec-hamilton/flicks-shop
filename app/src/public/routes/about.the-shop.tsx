import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader } from "../components/pageHeader";
import { ShopAddress } from "../components/shopAddress";

/**
 * The shop's page, at its old address, with the old site's text: where it is, when it's open and
 * how to get in. Built in advance, as a file.
 */
export const Route = createFileRoute("/about/the-shop")({
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Visit Our Movie Store - 20th Century Flicks in Bristol" },
			{
				name: "description",
				content:
					"Experience movie magic at 20th Century Flicks' iconic shop on the Christmas Steps in Bristol. Browse our unique collection of movies to rent.",
			},
		],
	}),
	component: TheShopPage,
});

function TheShopPage() {
	return (
		<>
			<PageHeader
				heading="The Shop"
				text="The shop is on Christmas Steps, a historic, cobbled pedestrian street in the centre of Bristol. We've got a huge selection of movies to rent, come in and browse!"
			>
				<Link to="/browse" className="border px-2">
					Browse our collection
				</Link>
			</PageHeader>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Address</h2>
				<ShopAddress />
			</section>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Opening times</h2>
				<p>
					Unfixed for the time being! Someone will be in the shop everyday,
					usually between 4pm and 9pm. We suggest you phone or email to check
					before making the journey. Any movie requests made before 5pm will be
					in the dropbox to collect that evening and the dropbox is accessible
					24/7.
				</p>
			</section>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Accessibility</h2>
				<p>
					There are 22 steps up to the shop from Colston Avenue and 25 steps
					down to the shop from Colston Street. There is a loading bay at the
					bottom of the Christmas Steps on Colston Avenue which can be used as a
					parking space to drop off or pick up movies from the shop. The steps
					are uneven and there isn’t a handrail. This is because the street is
					historical and listed and can’t be changed! In the shop, we have
					chairs for customers. We have a urinal and a toilet at the shop. There
					is one step to the urinal and 5 to the toilet. The shop can be very
					busy on Saturdays, the weekdays are much quieter.
				</p>
			</section>
		</>
	);
}
