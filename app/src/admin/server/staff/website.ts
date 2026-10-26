import { z } from "zod";
import { featuredText, newsItem } from "#/admin/lib/websiteDetails";
import { staffFn } from "./staffFn";
import * as websiteServer from "./website.server";

/** Every News item, newest first, as the Website page lists them. */
export const newsItems = staffFn({ method: "GET" }).handler(({ context }) =>
	websiteServer.newsItems(context.db),
);

/**
 * Posts a News item now, so the website shows it in place of the last, with a button if Staff
 * gave it what it says and where it goes (`#/admin/lib/websiteDetails`).
 */
export const postNewsItem = staffFn({ method: "POST" })
	.validator(newsItem)
	.handler(({ data, context }) =>
		websiteServer.postNewsItem(context.db, data, context.now()),
	);

/** Every Featured item, newest first, as the Website page lists them. */
export const featuredItems = staffFn({ method: "GET" }).handler(({ context }) =>
	websiteServer.featuredItems(context.db),
);

/**
 * Posts a Featured item now, so the website shows its text above the Featured Titles in place of
 * the last. Blank, it shows none.
 */
export const postFeaturedItem = staffFn({ method: "POST" })
	.validator(z.object({ text: featuredText }))
	.handler(({ data, context }) =>
		websiteServer.postFeaturedItem(context.db, data.text, context.now()),
	);

/** Every Featured Title, in Staff's order, each saying whether the home page shows it. */
export const featuredTitles = staffFn({ method: "GET" }).handler(
	({ context }) => websiteServer.featuredTitles(context.db),
);

/**
 * Features the Title with this Title number, from its page, adding it to the end of the Featured
 * Titles, or takes it off them.
 */
export const featureTitle = staffFn({ method: "POST" })
	.validator(z.object({ titleNumber: z.int32(), featured: z.boolean() }))
	.handler(({ data, context }) => websiteServer.featureTitle(context.db, data));

/** Moves the Featured Title with this Title number a place up or down the list. */
export const moveFeaturedTitle = staffFn({ method: "POST" })
	.validator(
		z.object({ titleNumber: z.int32(), direction: z.enum(["up", "down"]) }),
	)
	.handler(({ data, context }) =>
		websiteServer.moveFeaturedTitle(context.db, data),
	);

/** Takes every Title off the Featured Titles, so the home page shows none. */
export const clearFeaturedTitles = staffFn({ method: "POST" }).handler(
	({ context }) => websiteServer.clearFeaturedTitles(context.db),
);
