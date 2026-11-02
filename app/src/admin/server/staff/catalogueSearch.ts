import { z } from "zod";
import * as catalogueSearch from "./catalogueSearch.server";
import { staffFn } from "./staffFn";

/**
 * Searches the catalogue for Titles by Title number or words, listing a row for each Release they
 * have, or opening the one Title found.
 */
export const searchTitles = staffFn({ method: "GET" })
	.validator(z.object({ words: z.string() }))
	.handler(({ data, context }) =>
		catalogueSearch.searchTitles(context.db, data),
	);
