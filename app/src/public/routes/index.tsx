import { createFileRoute, Link } from "@tanstack/react-router";
import { fuchsiaButton } from "../components/fuchsiaButton";
import { bettyBlue, Photo, videodromeOnHome } from "../components/images";
import { PageHeader } from "../components/pageHeader";
import { PosterRow } from "../components/posterRow";
import { SectionPanel } from "../components/sectionPanel";
import { cinemaBookingUrl, voucherUrl } from "../lib/shop";
import { homePage } from "../server/home";

/**
 * The home page, at its old address, laid out as the old site's: the welcome beside the Betty
 * Blue still, then the shop's news, its Featured item above a row of its Featured Titles, a row
 * of the Titles new to rent and its cinemas, each in a panel of its own. A section with nothing to
 * show is left out, so the page works with no News item or Featured item, which the old site's
 * didn't.
 */
export const Route = createFileRoute("/")({
	loader: () => homePage(),
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "20th Century Flicks - Tiny Cinemas & Movie Rentals" },
			{
				name: "description",
				content:
					"Book our tiny cinemas and explore movie rentals at 20th Century Flicks, the world's longest running movie store. Serving Bristol since 1982.",
			},
		],
	}),
	component: HomePage,
});

/** Each panel's margins above and below, which space the page's panels as the old site's. */
const panelMargins = "my-4 md:my-6";

function HomePage() {
	const { news, featuredItem, featuredTitles, newToRent } =
		Route.useLoaderData();

	return (
		<>
			<PageHeader
				heading="Welcome to 20th Century Flicks"
				text="We are the longest running video shop in this world. Serving Bristol and beyond with movies since 1982."
				image={<Photo image={bettyBlue} fetchPriority="high" />}
			>
				<a href={cinemaBookingUrl} className={fuchsiaButton}>
					Book a cinema
				</a>
				<a href={voucherUrl} className={fuchsiaButton}>
					Buy a voucher
				</a>
			</PageHeader>
			{news ? (
				<SectionPanel className={`${panelMargins} space-y-6`}>
					<h2>News</h2>
					<h3>{news.title}</h3>
					<p>{news.content}</p>
					{news.button ? (
						<p>
							<a href={news.button.link} className={fuchsiaButton}>
								{news.button.title}
							</a>
						</p>
					) : null}
				</SectionPanel>
			) : null}
			{featuredTitles.length > 0 ? (
				<PosterRow
					heading="Featured films"
					titles={featuredTitles}
					className={panelMargins}
				>
					{featuredItem !== null ? (
						<p className="pb-4 md:pb-6">{featuredItem}</p>
					) : null}
				</PosterRow>
			) : featuredItem !== null ? (
				<SectionPanel className={panelMargins}>
					<h2 className="pb-4 md:pb-6">Featured films</h2>
					<p>{featuredItem}</p>
				</SectionPanel>
			) : null}
			{newToRent.length > 0 ? (
				<PosterRow
					heading="New to rent"
					titles={newToRent}
					className={panelMargins}
				/>
			) : null}
			<SectionPanel className="mt-4 md:mt-6">
				<h2 className="pb-4 md:pb-6">Our cinemas</h2>
				<div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
					<Photo
						image={videodromeOnHome}
						loading="lazy"
						className="sm:w-2/5 sm:shrink-0"
					/>
					<div className="flex flex-col items-start gap-4 sm:gap-6">
						<p>
							We have 2 small cinemas available for booking on a daily basis.
							The slots are for up to 2 hours and includes a movie of your
							choice.
						</p>
						<Link to="/cinemas" className={fuchsiaButton}>
							Find out more
						</Link>
					</div>
				</div>
			</SectionPanel>
		</>
	);
}
