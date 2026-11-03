import { z } from "zod";
import {
	defaultSort,
	maxCategories,
	noFilters,
	sortColumns,
	sortOrders,
	stocks,
} from "#/admin/lib/catalogueSearch";
import * as catalogueSearch from "./catalogueSearch.server";
import { staffFn } from "./staffFn";

/** What narrows a search's Titles, each filter left out at its default. */
const searchFilters = z
	.object({
		categoryIds: z
			.array(z.int32().min(1))
			.max(maxCategories)
			.default(noFilters.categoryIds),
		countryCode: z.string().nullable().default(noFilters.countryCode),
		languageCode: z.string().nullable().default(noFilters.languageCode),
		formatFamily: z.string().nullable().default(noFilters.formatFamily),
		stock: z.enum(stocks).default(noFilters.stock),
	})
	.prefault({});

/** How a search's rows are sorted, in Title order, A to Z, when left out. */
const searchSort = z
	.object({ column: z.enum(sortColumns), order: z.enum(sortOrders) })
	.default(defaultSort);

/**
 * Searches the catalogue for Titles by Title number or words, or for a Person's Titles, narrowed
 * by the filters, listing a row for each Release they keep, sorted, or opening the one Title words
 * found. With no words, it lists the Titles the filters keep.
 */
export const searchTitles = staffFn({ method: "GET" })
	.validator(
		z.union([
			z.object({
				words: z.string(),
				filters: searchFilters,
				sort: searchSort,
			}),
			z.object({
				personId: z.number().int(),
				filters: searchFilters,
				sort: searchSort,
			}),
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

/**
 * What Staff filter a catalogue search by: the Categories, Countries and Languages, and the Format
 * families.
 */
export const searchFilterChoices = staffFn({ method: "GET" }).handler(
	({ context }) => catalogueSearch.searchFilterChoices(context.db),
);
