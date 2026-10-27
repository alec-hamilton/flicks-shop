import { z } from "zod";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/**
 * The page of the publicly visible Title with this Title number, the Title number it was merged
 * into if a merged Title had it, or null if neither.
 */
export const titlePage = publicFn({ method: "GET" })
	.validator(z.object({ titleNumber: z.int32() }))
	.handler(({ data, context }) =>
		catalogue.titlePage(context.db, data.titleNumber, context.now()),
	);

/**
 * The Title numbers of the publicly visible Titles, whose pages the sitemap lists, in order.
 *
 * Only the sitemap's server route calls it, and Start's production build leaves out a server
 * function that only server code calls, unless it happens to compile it in time
 * (TanStack/router#8731): the sitemap then fails. So it sits here, in a module that Title pages'
 * loaders load in the browser too, whose server functions the build finds first.
 */
export const sitemapTitleNumbers = publicFn({ method: "GET" }).handler(
	({ context }) => catalogue.sitemapTitleNumbers(context.db),
);
