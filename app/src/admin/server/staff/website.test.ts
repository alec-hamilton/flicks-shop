import { describe, expect, test } from "vitest";
import { type TestShop, type TestTitle, testShop } from "#/admin/testing/shop";
import { titlePage } from "./titles";
import {
	clearFeaturedTitles,
	featuredItems,
	featuredTitles,
	featureTitle,
	moveFeaturedTitle,
	newsItems,
	postFeaturedItem,
	postNewsItem,
} from "./website";

/** As much of the public website's home page as Staff post, typed by the public website's program. */
type HomePage = {
	news: unknown;
	featuredItem: unknown;
	featuredTitles: { titleNumber: number }[];
};

/**
 * The public website's home page function. Found by Vite, as the access test finds the public
 * functions, so neither the admin's program nor its lint zone takes in the public website's code
 * (ADR-0011).
 */
const [home] = Object.values(
	import.meta.glob<{ homePage: () => Promise<HomePage> }>(
		"/src/public/server/home.ts",
		{ eager: true },
	),
);
if (!home) {
	throw new Error("The public website's home page function has moved.");
}
const { homePage } = home;

/** The home page a visitor sees now. */
function visitorsHomePage(shop: TestShop): Promise<HomePage> {
	return shop.callAsVisitor(() => homePage());
}

describe("posting a News item", () => {
	test("makes it the home page's news, with its button, and lists it first", async () => {
		const shop = await testShop();
		await shop.newsItem({
			title: "Summer hours",
			created_at: new Date("2026-07-01T12:00:00+01:00"),
		});

		await shop.call(() =>
			postNewsItem({
				data: {
					title: "Halloween double bill",
					content: "Two tiny screenings on the 31st.",
					buttonTitle: "Book a seat",
					buttonLink: "https://20thcenturyflicks.as.me",
				},
			}),
		);

		expect((await visitorsHomePage(shop)).news).toEqual({
			title: "Halloween double bill",
			content: "Two tiny screenings on the 31st.",
			button: { title: "Book a seat", link: "https://20thcenturyflicks.as.me" },
		});
		expect(await shop.call(() => newsItems())).toEqual([
			{
				id: expect.any(Number),
				title: "Halloween double bill",
				content: "Two tiny screenings on the 31st.",
				buttonTitle: "Book a seat",
				buttonLink: "https://20thcenturyflicks.as.me",
				// When the test posts it: testNow.
				posted: { date: "2026-10-15", time: "14:30" },
			},
			expect.objectContaining({ title: "Summer hours" }),
		]);
	});

	test("posts it without a button when both halves are left blank, and without spaces at either end of what Staff typed", async () => {
		const shop = await testShop();

		await shop.call(() =>
			postNewsItem({
				data: {
					title: " Halloween double bill ",
					content: "\nTwo tiny screenings on the 31st.\nBring a jumper.\n ",
					buttonTitle: "  ",
					buttonLink: "",
				},
			}),
		);

		expect((await visitorsHomePage(shop)).news).toEqual({
			title: "Halloween double bill",
			content: "Two tiny screenings on the 31st.\nBring a jumper.",
			button: null,
		});
		expect(await shop.call(() => newsItems())).toMatchObject([
			{ buttonTitle: null, buttonLink: null },
		]);
	});

	test.each([
		["without a title", { title: " " }, "Type the News item's title."],
		["saying nothing", { content: "\n" }, "Type what the News item says."],
		[
			"with a button that goes nowhere",
			{ buttonLink: " " },
			"Type where the button goes, or clear what it says for no button.",
		],
		[
			"with a button that says nothing",
			{ buttonTitle: "" },
			"Type what the button says, or clear where it goes for no button.",
		],
		[
			"with a button whose link isn't a web address",
			{ buttonLink: "20thcenturyflicks.as.me" },
			"That isn't a web address starting https://, such as https://20thcenturyflicks.as.me. Check it.",
		],
		[
			"with a button whose link isn't to a web page",
			{ buttonLink: "mailto:shop@example.com" },
			"That isn't a web address starting https://, such as https://20thcenturyflicks.as.me. Check it.",
		],
	])("is refused %s, and posts nothing", async (_, typed, refusal) => {
		const shop = await testShop();
		await shop.newsItem({ title: "Summer hours" });

		await expect(
			shop.call(() =>
				postNewsItem({
					data: {
						title: "Halloween double bill",
						content: "Two tiny screenings on the 31st.",
						buttonTitle: "Book a seat",
						buttonLink: "https://20thcenturyflicks.as.me",
						...typed,
					},
				}),
			),
		).rejects.toThrow(refusal);
		expect((await visitorsHomePage(shop)).news).toMatchObject({
			title: "Summer hours",
		});
		expect(await shop.call(() => newsItems())).toMatchObject([
			{ title: "Summer hours" },
		]);
	});
});

test("the Website page lists every News item newest first, by when it was posted in Bristol, those the old website gave no time last", async () => {
	const shop = await testShop();
	await shop.newsItem({ title: "Undated", created_at: null });
	// In summer time.
	await shop.newsItem({
		title: "Quiz night",
		created_at: new Date("2025-07-24T00:44:40Z"),
	});
	await shop.newsItem({
		title: "Open late on Fridays",
		created_at: new Date("2025-03-19T21:27:49Z"),
	});

	expect(
		(await shop.call(() => newsItems())).map(({ title, posted }) => [
			title,
			posted,
		]),
	).toEqual([
		["Quiz night", { date: "2025-07-24", time: "01:44" }],
		["Open late on Fridays", { date: "2025-03-19", time: "21:27" }],
		["Undated", null],
	]);
});

describe("posting a Featured item", () => {
	test("makes it the home page's line above its Featured Titles, without spaces at either end, and lists it first", async () => {
		const shop = await testShop();
		await shop.featuredItem({
			description: "Summer blockbusters",
			created_at: new Date("2026-07-01T12:00:00+01:00"),
		});

		await shop.call(() =>
			postFeaturedItem({ data: { text: " Our picks for spooky season\n" } }),
		);

		expect((await visitorsHomePage(shop)).featuredItem).toBe(
			"Our picks for spooky season",
		);
		expect(await shop.call(() => featuredItems())).toEqual([
			{
				id: expect.any(Number),
				text: "Our picks for spooky season",
				// When the test posts it: testNow.
				posted: { date: "2026-10-15", time: "14:30" },
			},
			expect.objectContaining({ text: "Summer blockbusters" }),
		]);
	});

	test("left blank takes the line off the home page, as the old website's admin could", async () => {
		const shop = await testShop();
		await shop.featuredItem({ description: "Summer blockbusters" });

		await shop.call(() => postFeaturedItem({ data: { text: " " } }));

		expect((await visitorsHomePage(shop)).featuredItem).toBeNull();
		expect(await shop.call(() => featuredItems())).toMatchObject([
			{ text: null },
			{ text: "Summer blockbusters" },
		]);
	});
});

test("the Website page lists every Featured item newest first, by when it was posted in Bristol, those the old website gave no time last", async () => {
	const shop = await testShop();
	await shop.featuredItem({ description: "Undated", created_at: null });
	// In summer time.
	await shop.featuredItem({
		description: "There's always music in the air...",
		created_at: new Date("2025-07-24T00:44:22Z"),
	});
	await shop.featuredItem({
		description: "Film noir season",
		created_at: new Date("2025-03-25T06:39:23Z"),
	});

	expect(
		(await shop.call(() => featuredItems())).map(({ text, posted }) => [
			text,
			posted,
		]),
	).toEqual([
		[
			"There's always music in the air...",
			{ date: "2025-07-24", time: "01:44" },
		],
		["Film noir season", { date: "2025-03-25", time: "06:39" }],
		["Undated", null],
	]);
});

/** The Title numbers of the Featured Titles the home page shows, in order. */
async function homePageFeaturedTitles(shop: TestShop): Promise<number[]> {
	return (await visitorsHomePage(shop)).featuredTitles.map(
		({ titleNumber }) => titleNumber,
	);
}

/** Adds a publicly visible Title, with a Copy in stock, with this Title number and these fields. */
async function visibleTitle(
	shop: TestShop,
	titleNumber: number,
	fields: { name?: string; year_made?: number } = {},
): Promise<TestTitle> {
	const title = await shop.title({ title_number: titleNumber, ...fields });
	await shop.copy({ title });
	return title;
}

/** Features each Title, in turn, from its page. */
async function feature(shop: TestShop, ...titles: TestTitle[]): Promise<void> {
	for (const { titleNumber } of titles) {
		await shop.call(() =>
			featureTitle({ data: { titleNumber, featured: true } }),
		);
	}
}

describe("featuring a Title from its page", () => {
	test("adds it to the end of the Featured Titles, which the home page shows in order", async () => {
		const shop = await testShop();
		const thirdMan = await visibleTitle(shop, 1234, {
			name: "The Third Man",
			year_made: 1949,
		});
		const briefEncounter = await visibleTitle(shop, 2345, {
			name: "Brief Encounter",
			year_made: 1945,
		});
		await visibleTitle(shop, 3456);

		await feature(shop, thirdMan, briefEncounter);

		expect(await shop.call(() => featuredTitles())).toEqual([
			{
				titleNumber: 1234,
				name: "The Third Man",
				yearMade: 1949,
				publiclyVisible: true,
			},
			{
				titleNumber: 2345,
				name: "Brief Encounter",
				yearMade: 1945,
				publiclyVisible: true,
			},
		]);
		expect(await homePageFeaturedTitles(shop)).toEqual([1234, 2345]);
	});

	test("shows on its page, until it's taken off", async () => {
		const shop = await testShop();
		const title = await visibleTitle(shop, 1234);
		/** Whether the Title's page says it's featured. */
		const featuredOnItsPage = async () =>
			(await shop.call(() => titlePage({ data: { titleNumber: 1234 } })))
				?.featured;
		expect(await featuredOnItsPage()).toBe(false);

		await feature(shop, title);

		expect(await featuredOnItsPage()).toBe(true);
		expect(
			await shop.call(() =>
				featureTitle({ data: { titleNumber: 1234, featured: false } }),
			),
		).toEqual({ featured: false });
		expect(await featuredOnItsPage()).toBe(false);
	});

	test("leaves a Title already featured in its place, so it's never on the list twice", async () => {
		const shop = await testShop();
		const first = await visibleTitle(shop, 1234);
		const second = await visibleTitle(shop, 2345);

		await feature(shop, first, second, first);

		expect(
			(await shop.call(() => featuredTitles())).map(
				({ titleNumber }) => titleNumber,
			),
		).toEqual([1234, 2345]);
		expect(await homePageFeaturedTitles(shop)).toEqual([1234, 2345]);
	});

	test("taken off, takes it off the home page, those after it keeping their order, and featured again, adds it to the end", async () => {
		const shop = await testShop();
		const first = await visibleTitle(shop, 1234);
		await feature(
			shop,
			first,
			await visibleTitle(shop, 2345),
			await visibleTitle(shop, 3456),
		);

		await shop.call(() =>
			featureTitle({ data: { titleNumber: 1234, featured: false } }),
		);

		expect(await homePageFeaturedTitles(shop)).toEqual([2345, 3456]);
		await feature(shop, first);
		expect(await homePageFeaturedTitles(shop)).toEqual([2345, 3456, 1234]);
	});
});

test("a Featured Title that isn't publicly visible stays on the list, marked hidden from the website, and is back on the home page in its place once it is", async () => {
	const shop = await testShop();
	const first = await visibleTitle(shop, 1234);
	// Its one Copy is hidden, so it isn't publicly visible.
	const hidden = await shop.title({ title_number: 2345 });
	await shop.copy({ title: hidden, hidden: true });
	const last = await visibleTitle(shop, 3456);

	await feature(shop, first, hidden, last);

	expect(
		(await shop.call(() => featuredTitles())).map(
			({ titleNumber, publiclyVisible }) => [titleNumber, publiclyVisible],
		),
	).toEqual([
		[1234, true],
		[2345, false],
		[3456, true],
	]);
	expect(await homePageFeaturedTitles(shop)).toEqual([1234, 3456]);
	// The shop gets a Copy of it again.
	await shop.copy({ title: hidden });
	expect(await homePageFeaturedTitles(shop)).toEqual([1234, 2345, 3456]);
});

describe("moving a Featured Title", () => {
	/** A shop featuring Titles 1234, 2345 and 3456, in that order. */
	async function featuringThree(): Promise<TestShop> {
		const shop = await testShop();
		await feature(
			shop,
			await visibleTitle(shop, 1234),
			await visibleTitle(shop, 2345),
			await visibleTitle(shop, 3456),
		);
		return shop;
	}

	test.each([
		["up", 2345, [2345, 1234, 3456]],
		["down", 2345, [1234, 3456, 2345]],
	] as const)("%s swaps it with the one there", async (direction, titleNumber, order) => {
		const shop = await featuringThree();

		expect(
			await shop.call(() =>
				moveFeaturedTitle({ data: { titleNumber, direction } }),
			),
		).toEqual({ moved: true });

		expect(await homePageFeaturedTitles(shop)).toEqual(order);
	});

	test.each([
		["up from the start", "up", 1234],
		["down from the end", "down", 3456],
		["when it isn't featured", "up", 4567],
	] as const)("%s leaves the list as it was", async (_, direction, titleNumber) => {
		const shop = await featuringThree();

		expect(
			await shop.call(() =>
				moveFeaturedTitle({ data: { titleNumber, direction } }),
			),
		).toEqual({ moved: false });

		expect(await homePageFeaturedTitles(shop)).toEqual([1234, 2345, 3456]);
	});

	test("swaps it with its neighbour once one between them is taken off", async () => {
		const shop = await featuringThree();
		await shop.call(() =>
			featureTitle({ data: { titleNumber: 2345, featured: false } }),
		);

		await shop.call(() =>
			moveFeaturedTitle({ data: { titleNumber: 3456, direction: "up" } }),
		);

		expect(await homePageFeaturedTitles(shop)).toEqual([3456, 1234]);
	});
});

test("clearing the Featured Titles takes every one off the list and the home page", async () => {
	const shop = await testShop();
	await feature(
		shop,
		await visibleTitle(shop, 1234),
		await visibleTitle(shop, 2345),
	);

	expect(await shop.call(() => clearFeaturedTitles())).toEqual({ cleared: 2 });

	expect(await shop.call(() => featuredTitles())).toEqual([]);
	expect(await homePageFeaturedTitles(shop)).toEqual([]);
	// Featured again, a Title starts the list afresh.
	await feature(shop, await visibleTitle(shop, 3456));
	expect(await homePageFeaturedTitles(shop)).toEqual([3456]);
});
