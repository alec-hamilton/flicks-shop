import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import {
	featuredItems,
	newsItems,
	postFeaturedItem,
	postNewsItem,
} from "./website";

/** As much of the public website's home page as Staff post, typed by the public website's program. */
type HomePage = { news: unknown; featuredItem: unknown };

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
