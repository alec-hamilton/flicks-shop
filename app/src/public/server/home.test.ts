import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { homePage } from "./home";

describe("the home page's news", () => {
	test("is the newest News item, by when it was created, with its button", async () => {
		const shop = await testShop();
		await shop.newsItem({
			title: "Cinema reopens",
			created_at: new Date("2026-09-01T12:00:00+01:00"),
		});
		await shop.newsItem({
			title: "Halloween double bill",
			content: "Two tiny screenings on the 31st.",
			button_title: "Book a seat",
			button_link: "https://20thcenturyflicks.as.me",
			created_at: new Date("2026-10-20T09:00:00+01:00"),
		});
		// Added after, but created before.
		await shop.newsItem({
			title: "Summer hours",
			created_at: new Date("2026-07-01T12:00:00+01:00"),
		});

		const { news } = await shop.callAsVisitor(() => homePage());

		expect(news).toEqual({
			title: "Halloween double bill",
			content: "Two tiny screenings on the 31st.",
			button: { title: "Book a seat", link: "https://20thcenturyflicks.as.me" },
		});
	});

	test.each([
		["what it says", { button_title: "Book a seat", button_link: null }],
		[
			"where it goes",
			{ button_title: null, button_link: "https://example.com" },
		],
		// As the old website's admin could save it.
		[
			"what it says, left empty",
			{ button_title: "", button_link: "https://example.com" },
		],
	])("has no button when it's missing %s", async (_, button) => {
		const shop = await testShop();
		await shop.newsItem({ title: "Halloween double bill", ...button });

		const { news } = await shop.callAsVisitor(() => homePage());

		expect(news).toEqual(
			expect.objectContaining({ title: "Halloween double bill", button: null }),
		);
	});

	test("is left out when there's no News item", async () => {
		const shop = await testShop();

		const { news } = await shop.callAsVisitor(() => homePage());

		expect(news).toBeNull();
	});
});

describe("the home page's Featured item", () => {
	test("is the newest Featured item's text, by when it was created", async () => {
		const shop = await testShop();
		await shop.featuredItem({
			description: "Our picks for spooky season",
			created_at: new Date("2026-10-20T09:00:00+01:00"),
		});
		// Added after, but created before.
		await shop.featuredItem({
			description: "Summer blockbusters",
			created_at: new Date("2026-07-01T12:00:00+01:00"),
		});

		const { featuredItem } = await shop.callAsVisitor(() => homePage());

		expect(featuredItem).toBe("Our picks for spooky season");
	});

	test("is left out when there's no Featured item", async () => {
		const shop = await testShop();

		const { featuredItem } = await shop.callAsVisitor(() => homePage());

		expect(featuredItem).toBeNull();
	});

	test.each([
		null,
		"",
	])("is left out when the newest has no text: %j", async (description) => {
		const shop = await testShop();
		await shop.featuredItem({
			description: "Summer blockbusters",
			created_at: new Date("2026-07-01T12:00:00+01:00"),
		});
		await shop.featuredItem({
			description,
			created_at: new Date("2026-10-20T09:00:00+01:00"),
		});

		const { featuredItem } = await shop.callAsVisitor(() => homePage());

		expect(featuredItem).toBeNull();
	});
});

// Staff arrange the Featured Titles, and their order and visibility are tested through the Staff
// functions that do (`#/admin/server/staff/website.test.ts`).
describe("the home page's Featured Titles", () => {
	test("show each Title's poster, name, year, Star rating and running time", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Third Man",
			year_made: 1949,
			rating: 5,
			tmdb_poster_path: "/third-man.jpg",
			running_time_minutes: 104,
		});
		// Its DVD, as the old system recorded it, which plays 4% fast.
		await shop.copy({ title, terms: { running_time_minutes: 100 } });
		await shop.featuredTitle(title);

		const { featuredTitles } = await shop.callAsVisitor(() => homePage());

		expect(featuredTitles).toEqual([
			{
				titleNumber: 1234,
				name: "The Third Man",
				yearMade: 1949,
				posterPath: "/third-man.jpg",
				starRating: 5,
				runningTimeMinutes: 104,
			},
		]);
	});

	test("are left out when there's none", async () => {
		const shop = await testShop();
		await shop.copy();

		const { featuredTitles } = await shop.callAsVisitor(() => homePage());

		expect(featuredTitles).toEqual([]);
	});
});

describe("the home page's New to rent", () => {
	test("shows each Title's poster, name, year, Star rating and running time", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Third Man",
			year_made: 1949,
			rating: 5,
			tmdb_poster_path: "/third-man.jpg",
			running_time_minutes: 104,
		});
		// Its DVD, as the old system recorded it, which plays 4% fast.
		await shop.copy({ title, terms: { running_time_minutes: 100 } });

		const { newToRent } = await shop.callAsVisitor(() => homePage());

		expect(newToRent).toEqual([
			{
				titleNumber: 1234,
				name: "The Third Man",
				yearMade: 1949,
				posterPath: "/third-man.jpg",
				starRating: 5,
				runningTimeMinutes: 104,
			},
		]);
	});

	test("is the 15 publicly visible Titles bought most recently, judged only by the Copies that make them visible", async () => {
		const shop = await testShop();
		// Titles 1001 to 1016, bought on 1 to 16 Jan.
		for (let day = 1; day <= 16; day++) {
			await shop.copy({
				title: await shop.title({ title_number: 1000 + day }),
				boughtDate: `2026-01-${String(day).padStart(2, "0")}`,
			});
		}
		// Its latest Copy is hidden, so it's new to rent by the one bought before all the others.
		const hiddenLatest = await shop.title({ title_number: 1017 });
		await shop.copy({
			title: hiddenLatest,
			format: "BLU",
			hidden: true,
			boughtDate: "2026-06-01",
		});
		await shop.copy({ title: hiddenLatest, boughtDate: "2025-12-01" });
		// Bought last, but not publicly visible.
		await shop.copy({
			title: await shop.title({ title_number: 1018 }),
			state: "retired",
			boughtDate: "2026-07-01",
		});

		const { newToRent } = await shop.callAsVisitor(() => homePage());

		expect(newToRent.map(({ titleNumber }) => titleNumber)).toEqual([
			1016, 1015, 1014, 1013, 1012, 1011, 1010, 1009, 1008, 1007, 1006, 1005,
			1004, 1003, 1002,
		]);
	});

	test("is left out when no Title is publicly visible", async () => {
		const shop = await testShop();
		await shop.copy({ hidden: true });

		const { newToRent } = await shop.callAsVisitor(() => homePage());

		expect(newToRent).toEqual([]);
	});
});
