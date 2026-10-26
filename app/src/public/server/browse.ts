import { z } from "zod";
import { browseSorts, maxCategories, pageSizes } from "../lib/browse";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/**
 * A page of the publicly visible Titles that match the visitor's filters, as they sorted them, and
 * the Categories and Languages they can filter by.
 */
export const browsePage = publicFn({ method: "GET" })
	.validator(
		z.object({
			categoryIds: z.array(z.int32().min(1)).max(maxCategories),
			languageCode: z.string().nullable(),
			sort: z.enum(browseSorts),
			pageSize: z.literal(pageSizes),
			page: z.int32().min(1),
		}),
	)
	.handler(({ data, context }) => catalogue.browsePage(context.db, data));
