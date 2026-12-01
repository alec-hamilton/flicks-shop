import { z } from "zod";
import {
	browseSorts,
	languageCodePattern,
	maxBatches,
	maxCategories,
} from "../lib/browse";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/**
 * The publicly visible Titles that match the visitor's filters, as they sorted them, from the first
 * through the end of the batches shown, how many match, and the Categories and Languages they can
 * filter by.
 */
export const browsePage = publicFn({ method: "GET" })
	.validator(
		z.object({
			categoryIds: z.array(z.int32().min(1)).max(maxCategories),
			languageCode: z.string().regex(languageCodePattern).nullable(),
			sort: z.enum(browseSorts),
			batches: z.int32().min(1).max(maxBatches),
		}),
	)
	.handler(({ data, context }) => catalogue.browsePage(context.db, data));
