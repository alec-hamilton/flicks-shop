import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "../components/pageHeader";
import { cinemaBookingUrl, voucherUrl } from "../lib/shop";

/** The cinemas page, at its old address, with the old site's text. Built in advance, as a file. */
export const Route = createFileRoute("/cinemas")({
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Cinemas at 20th Century Flicks - Book Your Film Experience" },
			{
				name: "description",
				content:
					"Immerse yourself in our intimate cinemas. Enjoy the magic of the big screen at 20th Century Flicks. Reserve your cinema spot now.",
			},
		],
	}),
	component: CinemasPage,
});

function CinemasPage() {
	return (
		<>
			<PageHeader
				heading="Our Cinemas"
				text="What started on beanbags in Clifton has evolved into Bristol’s finest (and tiniest) cinemas! The slots are for up to 2 hours and includes a movie of your choice (we screen from blu-ray whenever possible). It’s BYO food & drinks friendly, except popcorn, which we sell ourselves. Be seeing you!"
			>
				<a href={cinemaBookingUrl} className="border px-2">
					Book a cinema
				</a>
				<a href={voucherUrl} className="border px-2">
					Buy a voucher
				</a>
			</PageHeader>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">The Kino</h2>
				<p>
					The Kino is our Twin Peaks themed cinema. Available at 12.45pm, 3.45pm
					and 6.45pm daily. It costs £50 for up to 4 people, though 3 extra can
					come along (so 7 max in total) and pay £10 per person on arrival.
				</p>
				<p>
					<a href={cinemaBookingUrl} className="border px-2">
						Book the Kino
					</a>
				</p>
			</section>
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">The Videodrome</h2>
				<p>
					The Videodrome is available at 1pm, 4pm and 7pm every day. It costs
					£100 for up to 10 people, though up to 8 extra can come along (so 18
					max in total) and pay £10 per person on arrival.
				</p>
				<p>
					<a href={cinemaBookingUrl} className="border px-2">
						Book the videodrome
					</a>
				</p>
			</section>
		</>
	);
}
