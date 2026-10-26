import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { confirmVisit } from "../counter";

/** As much of the public website's Title page as the counter changes, typed by its program. */
type TitlePage = { title: { allTimeRentalCount: number } } | null;

/**
 * The public website's Title page function. Found by Vite, as the access test finds the public
 * functions, so neither the admin's program nor its lint zone takes in the public website's code
 * (ADR-0011).
 */
const [titles] = Object.values(
	import.meta.glob<{
		titlePage: (input: { data: { titleNumber: number } }) => Promise<TitlePage>;
	}>("/src/public/server/titles.ts", { eager: true }),
);
if (!titles) {
	throw new Error("The public website's Title page function has moved.");
}
const { titlePage } = titles;

/** How many times a visitor reads that the Title with this Title number has been rented. */
async function rentedTimes(
	shop: TestShop,
	titleNumber: number,
): Promise<number | undefined> {
	const page = await shop.callAsVisitor(() =>
		titlePage({ data: { titleNumber } }),
	);
	return page?.title.allTimeRentalCount;
}

describe("a Title's all-time rental count", () => {
	test("goes up by one for each of its Copies a visit rents out", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		const rentedTwice = await shop.title({
			title_number: 21789,
			all_time_rental_count: 412,
		});
		await shop.copy({ title: rentedTwice, label: "21789-XA" });
		await shop.copy({ title: rentedTwice, label: "21789-A", format: "BR" });
		const rentedOnce = await shop.title({
			title_number: 21790,
			all_time_rental_count: 0,
		});
		await shop.copy({ title: rentedOnce, label: "21790-XA" });
		const leftOnTheShelf = await shop.title({
			title_number: 21791,
			all_time_rental_count: 7,
		});
		await shop.copy({ title: leftOnTheShelf, label: "21791-XA" });

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: ["21789-XA", "21789-A", "21790-XA"].map((copyLabel) => ({
						copyLabel,
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					})),
				},
			}),
		);

		expect(await rentedTimes(shop, 21789)).toBe(414);
		expect(await rentedTimes(shop, 21790)).toBe(1);
		expect(await rentedTimes(shop, 21791)).toBe(7);
	});

	test("stays as it was after a refused visit, even for a Copy of it whose line wasn't refused", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		const title = await shop.title({
			title_number: 21789,
			all_time_rental_count: 412,
		});
		await shop.copy({ title, label: "21789-XA" });
		await shop.copy({ title, label: "21789-A", state: "missing" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: ["21789-XA", "21789-A"].map((copyLabel) => ({
						copyLabel,
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					})),
				},
			}),
		);

		expect(confirmed).toMatchObject({
			confirmed: false,
			refusals: { rentals: [{ copyLabel: "21789-A" }] },
		});
		expect(await rentedTimes(shop, 21789)).toBe(412);
	});
});
