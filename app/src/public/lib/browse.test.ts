import { describe, expect, test } from "vitest";
import {
	afterTitlesShown,
	type Browse,
	browseFrom,
	browseParams,
	browseRedirect,
	browseSorts,
	changedBrowse,
	defaultBrowse,
	lastBatch,
	loadMore,
	maxBatches,
} from "./browse";
import { parseSearch, stringifySearch } from "./search";

/** What the browse address with this query string browses. */
function browseAt(searchStr: string) {
	return browseFrom(parseSearch(searchStr));
}

describe("reading a browse address", () => {
	test("with no parameters, browses every Title, newest to rent first, the first batch shown", () => {
		expect(browseAt("")).toEqual({
			categoryIds: [],
			languageCode: null,
			sort: "newest",
			batches: 1,
		});
	});

	test("reads its Categories, Language, sort and how many batches are shown", () => {
		expect(
			browseAt("?category=3&category=7&language=GER&sort=year_asc&page=2"),
		).toEqual({
			categoryIds: [3, 7],
			languageCode: "GER",
			sort: "year_asc",
			batches: 2,
		});
	});

	test("reads one Category", () => {
		expect(browseAt("?category=3")).toEqual({
			...defaultBrowse,
			categoryIds: [3],
		});
	});

	test.each(browseSorts)("reads the sort %s", (sort) => {
		expect(browseAt(`?sort=${sort}`)).toEqual({ ...defaultBrowse, sort });
	});

	test.each<[string, Partial<Browse>]>([
		["?category=7&category=3&category=7", { categoryIds: [3, 7] }],
		["?category=007", { categoryIds: [7] }],
		[
			"?category=9&category=8&category=7&category=6&category=5&category=4",
			{ categoryIds: [5, 6, 7, 8, 9] },
		],
		[
			"?category=&category=abc&category=0&category=-3&category=1.5&category=2147483648&category=4",
			{ categoryIds: [4] },
		],
		["?language=", {}],
		["?language=GER&language=ENG", { languageCode: "GER" }],
		["?language=ger", {}],
		["?language=GER%00", {}],
		["?language=ABCDEFGHI", {}],
		["?language=ger&language=GER", { languageCode: "GER" }],
		["?sort=", {}],
		["?sort=title_asc", {}],
		["?sort=year_asc&sort=rating_desc", { sort: "year_asc" }],
		["?perPage=10", {}],
		["?perPage=48", {}],
		["?perPage=96&perPage=48", {}],
		["?page=02", { batches: 2 }],
		["?page=", {}],
		["?page=0", {}],
		["?page=-2", {}],
		["?page=1.5", {}],
		["?page=abc", {}],
		["?page=2147483648", {}],
		["?category=&language=&sort=&page=1&perPage=10", {}],
		["?genre=horror", {}],
	])("reads %s as the nearest it can", (searchStr, browse) => {
		expect(browseAt(searchStr)).toEqual({ ...defaultBrowse, ...browse });
	});
});

describe("a browse's canonical address", () => {
	test("gives its Categories, Language, sort and how many batches are shown, in that order", () => {
		expect(
			stringifySearch(
				browseParams({
					categoryIds: [3, 7],
					languageCode: "GER",
					sort: "year_asc",
					batches: 2,
				}),
			),
		).toBe("?category=3&category=7&language=GER&sort=year_asc&page=2");
	});

	test("leaves out what browse does by default", () => {
		expect(stringifySearch(browseParams(defaultBrowse))).toBe("");
	});
});

describe("redirecting to the canonical address", () => {
	test.each([
		"",
		"?category=3",
		"?category=3&category=7&language=GER&sort=year_asc&page=2",
		"?language=GER",
		"?sort=runtime_desc",
		"?page=3",
	])("leaves %j where it is", (searchStr) => {
		expect(browseRedirect(searchStr)).toBeNull();
	});

	test.each([
		["?category=7&category=3", "?category=3&category=7"],
		["?category=3&category=3", "?category=3"],
		["?page=2&sort=year_asc&category=3", "?category=3&sort=year_asc&page=2"],
		["?sort=newest&perPage=24&page=1", ""],
		["?category=3&genre=horror", "?category=3"],
		[
			"?category=9&category=8&category=7&category=6&category=5&category=4",
			"?category=5&category=6&category=7&category=8&category=9",
		],
		["?sort=title_asc&page=2", "?page=2"],
		["?perPage=96", ""],
		[
			"?category=3&category=7&language=GER&sort=year_asc&perPage=48&page=2",
			"?category=3&category=7&language=GER&sort=year_asc&page=2",
		],
		["?page=02", "?page=2"],
		["?category=&language=&sort=&page=1&perPage=10", ""],
	])("redirects %j to %j", (searchStr, canonical) => {
		expect(browseRedirect(searchStr)).toBe(canonical);
	});
});

describe("following an old site link with a page size", () => {
	test.each([
		["?perPage=10&page=27", "?page=6"],
		["?perPage=10&page=5", ""],
		["?perPage=10&page=2", ""],
		["?perPage=96&page=2", "?page=3"],
		["?perPage=48&page=2", "?page=2"],
		["?perPage=10&perPage=96&page=2", ""],
		["?perPage=abc&perPage=96&page=2", "?page=3"],
		[
			"?category=3&language=GER&sort=year_asc&page=27&perPage=10",
			"?category=3&language=GER&sort=year_asc&page=6",
		],
	])("redirects %j to the batch holding the old page's first Title, %j", (searchStr, canonical) => {
		expect(browseRedirect(searchStr)).toBe(canonical);
	});

	test.each([
		["?perPage=abc&page=2", "?page=2"],
		["?perPage=0&page=2", "?page=2"],
		["?perPage=&page=2", "?page=2"],
		["?perPage=2147483648&page=2", "?page=2"],
	])("drops a page size that isn't a whole number from 1, redirecting %j to %j", (searchStr, canonical) => {
		expect(browseRedirect(searchStr)).toBe(canonical);
	});
});

describe("the most batches browse shows at once", () => {
	test("is 10, 480 Titles", () => {
		expect(maxBatches * 48).toBe(480);
	});

	test.each([
		["?page=10", 10],
		["?page=11", 10],
		["?page=2147483647", 10],
		["?perPage=10&page=600", 10],
		["?perPage=96&page=2147483647", 10],
	])("caps %s at %i batches", (searchStr, batches) => {
		expect(browseAt(searchStr)).toEqual({ ...defaultBrowse, batches });
	});

	test.each([
		["?page=11", "?page=10"],
		["?language=GER&perPage=10&page=600", "?language=GER&page=10"],
	])("redirects %j to %j", (searchStr, canonical) => {
		expect(browseRedirect(searchStr)).toBe(canonical);
	});
});

describe("changing what's browsed", () => {
	test.each<Partial<Omit<Browse, "batches">>>([
		{ sort: "year_asc" },
		{ languageCode: "FRE" },
		{ categoryIds: [3, 5] },
	])("goes back to the first batch, keeping everything else, when %j changes", (changes) => {
		expect(
			changedBrowse(
				{ ...defaultBrowse, categoryIds: [3], languageCode: "GER", batches: 3 },
				changes,
			),
		).toEqual({
			...defaultBrowse,
			categoryIds: [3],
			languageCode: "GER",
			...changes,
			batches: 1,
		});
	});

	test.each([
		[
			[3, 7],
			[3, 7, 5],
			[3, 5, 7],
		],
		[
			[3, 7],
			[3, 7, 3],
			[3, 7],
		],
		[
			[1, 2, 3, 4, 5],
			[1, 2, 3, 4, 5, 6],
			[1, 2, 3, 4, 5],
		],
	])("keeps Categories %j changed to %j sorted, once each and at most 5, as %j", (from, to, categoryIds) => {
		expect(
			changedBrowse(
				{ ...defaultBrowse, categoryIds: from },
				{ categoryIds: to },
			),
		).toEqual({ ...defaultBrowse, categoryIds });
	});
});

describe("loading more", () => {
	test("shows the next batch too, keeping everything else", () => {
		expect(
			loadMore({
				...defaultBrowse,
				categoryIds: [3],
				languageCode: "GER",
				sort: "year_asc",
				batches: 3,
			}),
		).toEqual({
			categoryIds: [3],
			languageCode: "GER",
			sort: "year_asc",
			batches: 4,
		});
	});
});

describe("what follows the Titles shown", () => {
	test.each<[number, number, ReturnType<typeof afterTitlesShown>]>([
		[1, 0, "nothing"],
		[1, 48, "nothing"],
		[1, 49, "load more"],
		[2, 97, "load more"],
		[9, 481, "load more"],
		[10, 481, "narrow"],
		[10, 17_803, "narrow"],
		[10, 480, "nothing"],
	])("with %i batches shown of %i matching Titles is %s", (batches, titleCount, after) => {
		expect(afterTitlesShown({ ...defaultBrowse, batches }, titleCount)).toBe(
			after,
		);
	});
});

describe("the last batch", () => {
	test.each([
		[0, 1],
		[1, 1],
		[48, 1],
		[49, 2],
		[96, 2],
		[97, 3],
	])("of %i matching Titles is batch %i, the first being there even with none", (titleCount, last) => {
		expect(lastBatch(titleCount)).toBe(last);
	});
});
