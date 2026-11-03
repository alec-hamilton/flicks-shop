import { z } from "zod";
import * as catalogueSearch from "./catalogueSearch.server";
import { staffFn } from "./staffFn";

/**
 * Searches the catalogue for Titles by Title number or words, or for a Person's Titles, listing a
 * row for each Release they have, or opening the one Title words found.
 */
export const searchTitles = staffFn({ method: "GET" })
	.validator(
		z.union([
			z.object({ words: z.string() }),
			z.object({ personId: z.number().int() }),
		]),
	)
	.handler(({ data, context }) =>
		catalogueSearch.searchTitles(context.db, data),
	);

/**
 * Searches the catalogue for People by words of their names, listing those credited on Titles, or
 * opening the one Person found.
 */
export const searchPeople = staffFn({ method: "GET" })
	.validator(z.object({ words: z.string() }))
	.handler(({ data, context }) =>
		catalogueSearch.searchPeople(context.db, data.words),
	);
