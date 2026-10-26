import type { CatalogueDatabase } from "../connection";
import {
	type BrowsedTitle,
	browsedTitle,
	browsedTitleColumns,
	browsedTitles,
} from "./browsePage";

/** What the home page shows: each section null or empty when it has nothing to show. */
export type HomePage = {
	/** The newest News item, or null if there's none. */
	news: NewsItem | null;
	/** The newest Featured item's text, or null if there's none or its text is empty. */
	featuredItem: string | null;
	/** The publicly visible Featured Titles, in Staff's order, as browse lists them. */
	featuredTitles: BrowsedTitle[];
	/** The Titles new to rent, newest first, as browse lists them. */
	newToRent: BrowsedTitle[];
};

/** How many Titles are new to rent. */
const newToRentCount = 15;

/** A News item, as the home page shows it. */
export type NewsItem = {
	title: string;
	content: string;
	/** Where its button goes, and what it says: null unless it has both, neither empty. */
	button: { title: string; link: string } | null;
};

/** The home page: the shop's news, its Featured item and Titles, and the Titles new to rent. */
export async function homePage(db: CatalogueDatabase): Promise<HomePage> {
	// Each newest by when it was created, as Staff change them by adding one.
	const news = await db
		.selectFrom("news_item")
		.select([
			"news_item.title",
			"news_item.content",
			"news_item.button_title",
			"news_item.button_link",
		])
		.orderBy("news_item.created_at", (order) => order.desc().nullsLast())
		.orderBy("news_item.id", "desc")
		.limit(1)
		.executeTakeFirst();
	const featuredItem = await db
		.selectFrom("featured_item")
		.select("featured_item.description")
		.orderBy("featured_item.created_at", (order) => order.desc().nullsLast())
		.orderBy("featured_item.id", "desc")
		.limit(1)
		.executeTakeFirst();
	// Those that aren't publicly visible stay on Staff's list, but not on the home page.
	const featuredTitles = await db
		.selectFrom("featured_title")
		.innerJoin("title", "title.title_number", "featured_title.title_number")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.where("title_visibility.publicly_visible", "=", true)
		.select(browsedTitleColumns)
		.orderBy("featured_title.position")
		.execute();
	// Empty text counts as none, as the old website's admin could save it and its home page hid it.
	return {
		news: news
			? {
					title: news.title,
					content: news.content,
					button:
						news.button_title && news.button_link
							? { title: news.button_title, link: news.button_link }
							: null,
				}
			: null,
		featuredItem: featuredItem?.description || null,
		featuredTitles: featuredTitles.map(browsedTitle),
		// Browse's newest first, unfiltered: by the latest bought date of the Copies that make each
		// Title publicly visible.
		newToRent: await browsedTitles(
			db,
			{ categoryIds: [], languageCode: null, sort: "newest" },
			{ limit: newToRentCount, offset: 0 },
		),
	};
}
