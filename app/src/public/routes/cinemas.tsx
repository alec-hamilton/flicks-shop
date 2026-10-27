import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { fuchsiaButton } from "../components/fuchsiaButton";
import {
	kino,
	Photo,
	ShopIllustration,
	type SiteImage,
	videodrome,
} from "../components/images";
import { PageHeader } from "../components/pageHeader";
import { SectionPanel } from "../components/sectionPanel";
import { cinemaBookingUrl, voucherUrl } from "../lib/shop";

/**
 * The cinemas page, at its old address, with the old site's text, laid out as its page was: Jim'll
 * Paint It's illustration beside the opening, then each cinema in its panel, with its photo beside
 * it. Built in advance, as a file.
 */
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
				image={<ShopIllustration />}
			>
				<a href={cinemaBookingUrl} className={fuchsiaButton}>
					Book a cinema
				</a>
				<a href={voucherUrl} className={fuchsiaButton}>
					Buy a voucher
				</a>
			</PageHeader>
			<div className="mt-4 flex flex-col gap-4 md:mt-6 md:gap-6">
				<Cinema heading="The Kino" image={kino} booking="Book the Kino">
					The Kino is our Twin Peaks themed cinema. Available at 12.45pm, 3.45pm
					and 6.45pm daily. It costs £50 for up to 4 people, though 3 extra can
					come along (so 7 max in total) and pay £10 per person on arrival.
				</Cinema>
				<Cinema
					heading="The Videodrome"
					image={videodrome}
					booking="Book the videodrome"
				>
					The Videodrome is available at 1pm, 4pm and 7pm every day. It costs
					£100 for up to 10 people, though up to 8 extra can come along (so 18
					max in total) and pay £10 per person on arrival.
				</Cinema>
			</div>
		</>
	);
}

/**
 * One cinema's panel: its text and booking link across two-thirds, with its photo in the third
 * beside them, or under them on phones.
 */
function Cinema({
	heading,
	image,
	booking,
	children,
}: {
	heading: string;
	image: SiteImage;
	/** The booking link's words. */
	booking: string;
	children: ReactNode;
}) {
	return (
		<SectionPanel>
			<h2>{heading}</h2>
			<div className="flex flex-col sm:grid sm:grid-cols-3 sm:gap-6">
				<div className="sm:col-span-2">
					<p className="py-4">{children}</p>
					<p className="mb-4">
						<a href={cinemaBookingUrl} className={fuchsiaButton}>
							{booking}
						</a>
					</p>
				</div>
				<Photo image={image} loading="lazy" className="sm:mt-4" />
			</div>
		</SectionPanel>
	);
}
