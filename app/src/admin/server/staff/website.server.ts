import type { NewsItemDetails } from "#/admin/lib/websiteDetails";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf, timeInBristolOf } from "./days";

/** When a News item or a Featured item was posted, in Bristol. */
export type PostedAt = {
	/** The day, as YYYY-MM-DD. */
	date: string;
	/** The time of day, as HH:MM on the 24-hour clock. */
	time: string;
};

/** A News item as the Website page lists it. */
export type ListedNewsItem = {
	/** Its identity: its internal key, never shown. */
	id: number;
	title: string;
	content: string;
	/** What its button says and where it goes: the website shows a button only with both. */
	buttonTitle: string | null;
	buttonLink: string | null;
	/** When it was posted, or null if the old website didn't say. */
	posted: PostedAt | null;
};

/**
 * Every News item, newest first, by when it was posted, as the website judges the newest it
 * shows. Those the old website gave no time come last.
 */
export async function newsItems(
	db: ShopStaffDatabase,
): Promise<ListedNewsItem[]> {
	const items = await db
		.selectFrom("news_item")
		.select([
			"id",
			"title",
			"content",
			"button_title",
			"button_link",
			dayInBristolOf("created_at").as("posted_date"),
			timeInBristolOf("created_at").as("posted_time"),
		])
		.orderBy("created_at", (order) => order.desc().nullsLast())
		.orderBy("id", "desc")
		.execute();
	return items.map((item) => ({
		id: item.id,
		title: item.title,
		content: item.content,
		buttonTitle: item.button_title,
		buttonLink: item.button_link,
		posted: postedAt(item),
	}));
}

/** What posting a News item or a Featured item did: posted it, with this identity. */
export type PostedItem = { id: number };

/**
 * Posts a News item now, making it the newest, so the website shows it in place of the last. A
 * button left blank is none. Staff change the news only this way: a News item is never edited or
 * deleted.
 */
export async function postNewsItem(
	db: ShopStaffDatabase,
	item: NewsItemDetails,
	now: Date,
): Promise<PostedItem> {
	return await db
		.insertInto("news_item")
		.values({
			title: item.title,
			content: item.content,
			button_title: item.buttonTitle || null,
			button_link: item.buttonLink || null,
			created_at: now,
		})
		.returning("id")
		.executeTakeFirstOrThrow();
}

/** A Featured item as the Website page lists it. */
export type ListedFeaturedItem = {
	/** Its identity: its internal key, never shown. */
	id: number;
	/** The line it puts above the Featured Titles, or null for none. */
	text: string | null;
	/** When it was posted, or null if the old website didn't say. */
	posted: PostedAt | null;
};

/**
 * Every Featured item, newest first, by when it was posted, as the website judges the newest it
 * shows. Those the old website gave no time come last.
 */
export async function featuredItems(
	db: ShopStaffDatabase,
): Promise<ListedFeaturedItem[]> {
	const items = await db
		.selectFrom("featured_item")
		.select([
			"id",
			"description",
			dayInBristolOf("created_at").as("posted_date"),
			timeInBristolOf("created_at").as("posted_time"),
		])
		.orderBy("created_at", (order) => order.desc().nullsLast())
		.orderBy("id", "desc")
		.execute();
	return items.map((item) => ({
		id: Number(item.id),
		// Empty text, as the old website's admin could save, is none, as the website has it.
		text: item.description || null,
		posted: postedAt(item),
	}));
}

/**
 * Posts a Featured item now, making it the newest, so the website shows its text above the
 * Featured Titles in place of the last: blank, it shows none. Staff change it only this way: a
 * Featured item is never edited or deleted.
 */
export async function postFeaturedItem(
	db: ShopStaffDatabase,
	text: string,
	now: Date,
): Promise<PostedItem> {
	const posted = await db
		.insertInto("featured_item")
		.values({ description: text || null, created_at: now })
		.returning("id")
		.executeTakeFirstOrThrow();
	return { id: Number(posted.id) };
}

/** When an item was posted, from its day and time in Bristol, or null if the old website didn't say. */
function postedAt(item: {
	posted_date: string | null;
	posted_time: string;
}): PostedAt | null {
	return item.posted_date === null
		? null
		: { date: item.posted_date, time: item.posted_time };
}
