import { z } from "zod";
import { longestSearch } from "../lib/searchQuery";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/** The publicly visible Titles, and the People credited on them, that a search finds. */
export const searchCatalogue = publicFn({ method: "GET" })
	.validator(z.object({ query: z.string().max(longestSearch) }))
	.handler(({ data, context }) =>
		catalogue.searchCatalogue(context.db, data.query),
	);
