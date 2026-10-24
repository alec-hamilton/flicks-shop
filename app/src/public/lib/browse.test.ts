import { describe, expect, test } from "vitest";
import {
	type Browse,
	browseFrom,
	browseParams,
	browseRedirect,
	browseSorts,
	changedBrowse,
	defaultBrowse,
	lastPage,
} from "./browse";
import { parseSearch, stringifySearch } from "./search";

/** What the browse address with this query string browses. */
function browseAt(searchStr: string) {
	return browseFrom(parseSearch(searchStr));
}

describe("reading a browse address", () => {
	test("with no parameters, browses every Title, newest to rent first, 24 to a page, from the first", () => {
		expect(browseAt("")).toEqual({
			categoryIds: [],
			languageCode: null,
			sort: "newest",
			pageSize: 24,
			page: 1,
		});
	});

	test("reads its Categories, Language, sort, page size and page", () => {
		expect(
			browseAt(
				"?category=3&category=7&language=GER&sort=year_asc&perPage=48&page=2",
			),
		).toEqual({
			categoryIds: [3, 7],
			languageCode: "GER",
			sort: "year_asc",
			pageSize: 48,
			page: 2,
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
		["?sort=", {}],
		["?sort=title_asc", {}],
		["?sort=year_asc&sort=rating_desc", { sort: "year_asc" }],
		["?perPage=10", {}],
		["?perPage=50", {}],
		["?perPage=abc", {}],
		["?perPage=96&perPage=48", { pageSize: 96 }],
		["?page=02", { page: 2 }],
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
	test("gives its Categories, Language, sort, page size and page, in that order", () => {
		expect(
			stringifySearch(
				browseParams({
					categoryIds: [3, 7],
					languageCode: "GER",
					sort: "year_asc",
					pageSize: 48,
					page: 2,
				}),
			),
		).toBe(
			"?category=3&category=7&language=GER&sort=year_asc&perPage=48&page=2",
		);
	});

	test("leaves out what browse does by default", () => {
		expect(stringifySearch(browseParams(defaultBrowse))).toBe("");
	});
});

describe("redirecting to the canonical address", () => {
	test.each([
		"",
		"?category=3",
		"?category=3&category=7&language=GER&sort=year_asc&perPage=48&page=2",
		"?language=GER",
		"?sort=runtime_desc",
		"?perPage=96",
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
		["?perPage=10&page=2", "?page=2"],
		["?page=02", "?page=2"],
		["?category=&language=&sort=&page=1&perPage=10", ""],
	])("redirects %j to %j", (searchStr, canonical) => {
		expect(browseRedirect(searchStr)).toBe(canonical);
	});
});

describe("changing what's browsed", () => {
	test("goes back to the first page, keeping everything else, when anything but the page changes", () => {
		expect(
			changedBrowse(
				{ ...defaultBrowse, categoryIds: [3], pageSize: 48, page: 3 },
				{ sort: "year_asc" },
			),
		).toEqual({
			...defaultBrowse,
			categoryIds: [3],
			sort: "year_asc",
			pageSize: 48,
		});
	});

	test("keeps everything else when the page changes", () => {
		expect(
			changedBrowse(
				{ ...defaultBrowse, categoryIds: [3], pageSize: 48, page: 3 },
				{ page: 4 },
			),
		).toEqual({ ...defaultBrowse, categoryIds: [3], pageSize: 48, page: 4 });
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

describe("the last page", () => {
	test.each([
		[0, 24, 1],
		[1, 24, 1],
		[24, 24, 1],
		[25, 24, 2],
		[49, 24, 3],
		[49, 48, 2],
		[49, 96, 1],
	] as const)("of %i Titles at %i to a page is %i, the first page being there even with none", (titleCount, pageSize, last) => {
		expect(lastPage({ ...defaultBrowse, pageSize }, titleCount)).toBe(last);
	});
});
