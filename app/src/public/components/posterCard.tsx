import { Link } from "@tanstack/react-router";
import { Poster } from "./poster";
import { Stars } from "./stars";

/** What a poster card shows of a Title. */
export type CardTitle = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
	/** The path of its poster on TMDB's image server, or null for none. */
	posterPath: string | null;
	/** 1 to 5 stars. */
	starRating: number | null;
};

/**
 * The columns a poster grid and a sideways row lay their cards out in, as many as fit a card's
 * name, year and stars: 2 on phones, then 3, 4 and 6, so every row of a batch of 48 is full.
 */
export const cardColumns = {
	grid: "grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6",
	// Each card a column's share of the row's width, less the gaps between them.
	row: "auto-cols-[calc((100%_-_0.75rem)/2)] gap-3 sm:auto-cols-[calc((100%_-_2rem)/3)] sm:gap-4 md:auto-cols-[calc((100%_-_3rem)/4)] lg:auto-cols-[calc((100%_-_5rem)/6)]",
};

/**
 * How wide a card's poster is shown in those columns, at most, as an image's `sizes`: the page's
 * panel, less its margins, borders and padding, shared between the columns, until the panel stops
 * widening at 1152px.
 */
const posterSizes = [
	"(min-width: 1184px) 170px",
	"(min-width: 1024px) calc(100vw / 6 - 27px)",
	"(min-width: 768px) calc(25vw - 32px)",
	"(min-width: 640px) calc(100vw / 3 - 32px)",
	"calc(50vw - 33px)",
].join(", ");

/**
 * A Title as a poster card: its poster, its name in capitals, underlined under the pointer, its year
 * and stars, and an `extra` line if given, such as a Person's Role on it. The whole card links to
 * the Title's page. Lazy, its poster loads only as it nears the window.
 */
export function PosterCard({
	title,
	extra,
	loading = "lazy",
}: {
	title: CardTitle;
	extra?: string | null;
	loading?: "lazy" | "eager";
}) {
	return (
		<Link
			to="/movie/$titleNumber"
			params={{ titleNumber: String(title.titleNumber) }}
			className="group flex flex-col gap-2 text-foreground no-underline"
		>
			<Poster
				name={title.name}
				posterPath={title.posterPath}
				sizes={posterSizes}
				loading={loading}
				// The card's name says whose it is.
				decorative
				className="aspect-2/3 w-full border"
			/>
			{/* A name with a word too long for the card, such as two joined by a slash, breaks inside it. */}
			<span className="font-bold wrap-break-word text-heading uppercase group-hover:underline">
				{title.name}
			</span>
			{title.yearMade !== null || title.starRating !== null ? (
				<span className="-mt-1 flex flex-wrap items-center gap-x-1 text-sm">
					{title.yearMade !== null ? <span>{title.yearMade}</span> : null}
					{title.yearMade !== null && title.starRating !== null ? (
						<span aria-hidden="true">·</span>
					) : null}
					{title.starRating !== null ? (
						<Stars stars={title.starRating} size="1rem" />
					) : null}
				</span>
			) : null}
			{extra ? <span className="-mt-1 text-sm">{extra}</span> : null}
		</Link>
	);
}
