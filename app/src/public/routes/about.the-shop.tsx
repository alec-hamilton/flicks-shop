import { createFileRoute, Link } from "@tanstack/react-router";
import { fuchsiaButton } from "../components/fuchsiaButton";
import { shopIllustration } from "../components/images";
import { PageHeader } from "../components/pageHeader";
import { SectionPanel } from "../components/sectionPanel";
import { ShopAddress } from "../components/shopAddress";

/**
 * The shop's page, at its old address: where it is, when it's open and how to get in. Jim'll Paint
 * It's illustration sits beside the opening, then the address and opening times in panels side by
 * side, and access in a panel under them. Built in advance, as a file.
 */
export const Route = createFileRoute("/about/the-shop")({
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
				image={shopIllustration}
			>
				<Link to="/browse" className={fuchsiaButton}>
					Browse our collection
				</Link>
			</PageHeader>
			<div className="my-4 grid gap-4 sm:grid-cols-2 sm:gap-6 md:my-6">
				<SectionPanel>
					<h2 className="pb-4">Address</h2>
					<ShopAddress />
				</SectionPanel>
				<SectionPanel>
					<h2 className="pb-4">Opening times</h2>
					<p>
						The shop is open 7 days a week: 5pm to 9pm Monday to Friday and 1pm
						to 9pm Saturday and Sunday. If you’re coming close to opening or
						closing time, we suggest you phone or email to check before making
						the journey in case we are being slackers. Any emailed movie
						requests made before 5pm will be in the dropbox to collect that
						evening and the dropbox is accessible 24/7.
					</p>
				</SectionPanel>
			</div>
			<SectionPanel>
				<h2 className="pb-4">Accessibility</h2>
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
			</SectionPanel>
		</>
	);
}
