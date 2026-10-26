import { createFileRoute } from "@tanstack/react-router";
import { TitleList } from "../components/titleList";
import { homePage } from "../server/home";

/**
 * The home page, at its old address: the old site's welcome, then the shop's news, its Featured
 * item above its Featured Titles, the Titles new to rent and its cinemas. A section with nothing to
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

function HomePage() {
	const { news, featuredItem, featuredTitles, newToRent } =
		Route.useLoaderData();

	return (
		<>
			<h1 className="text-3xl font-bold">Welcome to 20th Century Flicks</h1>
			<p className="mt-4">
				We are the longest running video shop in this world. Serving Bristol and
				beyond with movies since 1982.
			</p>
			<p className="mt-4 flex gap-4">
				<a href="https://20thcenturyflicks.as.me" className="border px-2">
					Book a cinema
				</a>
				<a
					href="https://giftup.app/place-order/00268be0-ee11-4dff-acf0-4db8964134ab?platform=hosted"
					className="border px-2"
				>
					Buy a voucher
				</a>
			</p>
			{news ? (
				<section className="mt-8 space-y-4">
					<h2 className="text-2xl font-bold">News</h2>
					<h3 className="text-xl font-bold">{news.title}</h3>
					<p>{news.content}</p>
					{news.button ? (
						<p>
							<a href={news.button.link} className="border px-2">
								{news.button.title}
							</a>
						</p>
					) : null}
				</section>
			) : null}
			{featuredItem !== null || featuredTitles.length > 0 ? (
				<section className="mt-8">
					<h2 className="text-2xl font-bold">Featured films</h2>
					{featuredItem !== null ? (
						<p className="mt-4">{featuredItem}</p>
					) : null}
					{featuredTitles.length > 0 ? (
						<TitleList titles={featuredTitles} />
					) : null}
				</section>
			) : null}
			{newToRent.length > 0 ? (
				<section className="mt-8">
					<h2 className="text-2xl font-bold">New to rent</h2>
					<TitleList titles={newToRent} />
				</section>
			) : null}
			<section className="mt-8 space-y-4">
				<h2 className="text-2xl font-bold">Our cinemas</h2>
				<p>
					We have 2 small cinemas available for booking on a daily basis. The
					slots are for up to 2 hours and includes a movie of your choice.
				</p>
				<p>
					{/* A plain link, as the router can't check a link to a page not built yet. */}
					<a href="/cinemas" className="border px-2">
						Find out more
					</a>
				</p>
			</section>
		</>
	);
}
