import { sql, type Transaction } from "kysely";
import type { NewsItemDetails } from "#/admin/lib/websiteDetails";
import type { DB } from "../database.gen";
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

/** A Featured Title as the Website page lists it. */
export type ListedFeaturedTitle = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
	/** Whether the home page shows it: only while it's publicly visible. */
	publiclyVisible: boolean;
};

/**
 * Every Featured Title, in Staff's order, the home page's first. Those that aren't publicly
 * visible stay on the list, so they're back on the home page in their place once they are.
 */
export async function featuredTitles(
	db: ShopStaffDatabase,
): Promise<ListedFeaturedTitle[]> {
	const titles = await db
		.selectFrom("featured_title")
		.innerJoin("title", "title.title_number", "featured_title.title_number")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"featured_title.title_number",
		)
		.select([
			"title.title_number",
			"title.name",
			"title.year_made",
			"title_visibility.publicly_visible",
		])
		.orderBy("featured_title.position")
		.execute();
	return titles.map((title) => ({
		titleNumber: title.title_number,
		name: title.name,
		yearMade: title.year_made,
		publiclyVisible: title.publicly_visible === true,
	}));
}

/** Whether a Title is now a Featured Title, once Staff featured it or took it off. */
export type TitleFeatured = { featured: boolean };

/**
 * Features the Title with this Title number, adding it to the end of the Featured Titles, or takes
 * it off them, those after it moving up a place. Featuring a Title already featured leaves it in its
 * place, so a Title is never on the list twice.
 */
export async function featureTitle(
	db: ShopStaffDatabase,
	{ titleNumber, featured }: { titleNumber: number; featured: boolean },
): Promise<TitleFeatured> {
	await db.transaction().execute(async (trx) => {
		await holdFeaturedTitles(trx);
		if (featured) {
			await trx
				.insertInto("featured_title")
				.values((eb) => ({
					title_number: titleNumber,
					position: eb
						.selectFrom("featured_title")
						.select(sql<number>`coalesce(max(position), 0) + 1`.as("last")),
				}))
				.onConflict((conflict) => conflict.column("title_number").doNothing())
				.execute();
			return;
		}
		const removed = await trx
			.deleteFrom("featured_title")
			.where("title_number", "=", titleNumber)
			.returning("position")
			.executeTakeFirst();
		if (removed) {
			await trx
				.updateTable("featured_title")
				.set((eb) => ({ position: eb("position", "-", 1) }))
				.where("position", ">", removed.position)
				.execute();
		}
	});
	return { featured };
}

/** What moving a Featured Title did: moved it, or left it where it was, at that end of the list. */
export type FeaturedTitleMoved = { moved: boolean };

/**
 * Moves the Featured Title with this Title number a place up the list, towards its start, or down,
 * swapping it with the one there. One at that end of the list, or not on it, stays where it is.
 */
export async function moveFeaturedTitle(
	db: ShopStaffDatabase,
	{ titleNumber, direction }: { titleNumber: number; direction: "up" | "down" },
): Promise<FeaturedTitleMoved> {
	return await db.transaction().execute(async (trx) => {
		await holdFeaturedTitles(trx);
		const moving = await trx
			.selectFrom("featured_title")
			.select("position")
			.where("title_number", "=", titleNumber)
			.executeTakeFirst();
		if (!moving) {
			return { moved: false };
		}
		const place = moving.position + (direction === "up" ? -1 : 1);
		// Two in one place until the second update, which the database checks only at commit.
		const swapped = await trx
			.updateTable("featured_title")
			.set({ position: moving.position })
			.where("position", "=", place)
			.returning("title_number")
			.executeTakeFirst();
		if (!swapped) {
			return { moved: false };
		}
		await trx
			.updateTable("featured_title")
			.set({ position: place })
			.where("title_number", "=", titleNumber)
			.execute();
		return { moved: true };
	});
}

/** What clearing the Featured Titles did: took this many off the list. */
export type FeaturedTitlesCleared = { cleared: number };

/** Takes every Title off the Featured Titles, so the home page shows none. */
export async function clearFeaturedTitles(
	db: ShopStaffDatabase,
): Promise<FeaturedTitlesCleared> {
	const cleared = await db.deleteFrom("featured_title").executeTakeFirst();
	return { cleared: Number(cleared.numDeletedRows) };
}

/**
 * Holds the Featured Titles until the transaction ends, so two Staff changing them at once take
 * turns, each placing Titles by the list as the other left it. The home page still reads them.
 */
async function holdFeaturedTitles(trx: Transaction<DB>): Promise<void> {
	await sql`lock table public.featured_title in exclusive mode`.execute(trx);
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
