import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

/**
 * Adds The Third Man, Title 21237, and Man on Fire, so a search for "man" lists rows rather than
 * opening The Third Man. Gives back The Third Man.
 */
async function thirdMan(shop: TestShop) {
	await shop.title({ title_number: 21238, name: "Man on Fire" });
	return await shop.title({ title_number: 21237, name: "The Third Man" });
}

/** The Copies of The Third Man's rows that a search for "man" lists, by its Releases' Formats. */
async function thirdMansCopies(shop: TestShop) {
	const found = await shop.call(() => searchTitles({ data: { words: "man" } }));
	return found.found === "rows"
		? found.rows
				.filter((row) => row.titleNumber === 21237)
				.map((row) => [row.release?.format.code, row.release?.copies])
		: found;
}

describe("the Copies a row lists", () => {
	test("are its Release's but Retired ones, by Copy label: those in stock On the shelf or Out with their Due dates, and the rest with their Copy states", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		const member = await shop.member();
		const out = await shop.copy({ title, label: "21237-XB" });
		await shop.rental(member, out, {
			due_at: new Date("2026-10-17T11:00:00+01:00"),
		});
		await shop.copy({ title, label: "21237-XE", state: "stolen" });
		await shop.copy({ title, label: "21237-XA" });
		await shop.copy({ title, label: "21237-XC", state: "damaged" });
		await shop.copy({ title, label: "21237-XF", state: "retired" });
		await shop.copy({ title, label: "21237-XD", state: "missing" });

		expect(await thirdMansCopies(shop)).toEqual([
			[
				"DVD",
				[
					{ copyLabel: "21237-XA", is: "onTheShelf" },
					{ copyLabel: "21237-XB", is: "out", dueDate: "2026-10-17" },
					{ copyLabel: "21237-XC", is: "notInStock", copyState: "Damaged" },
					{ copyLabel: "21237-XD", is: "notInStock", copyState: "Missing" },
					{ copyLabel: "21237-XE", is: "notInStock", copyState: "Stolen" },
				],
			],
		]);
	});

	test("are each Release's own", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		await shop.copy({ title, format: "DVD", label: "21237-XA" });
		await shop.copy({ title, format: "VHS", label: "21237-VA" });
		await shop.copy({ title, format: "DVD", label: "21237-XB" });

		expect(await thirdMansCopies(shop)).toEqual([
			[
				"DVD",
				[
					{ copyLabel: "21237-XA", is: "onTheShelf" },
					{ copyLabel: "21237-XB", is: "onTheShelf" },
				],
			],
			["VHS", [{ copyLabel: "21237-VA", is: "onTheShelf" }]],
		]);
	});

	test("show a Hidden Copy like any other", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		await shop.copy({ title, label: "21237-XA", hidden: true });

		expect(await thirdMansCopies(shop)).toEqual([
			["DVD", [{ copyLabel: "21237-XA", is: "onTheShelf" }]],
		]);
	});

	test("show a Copy back from its Rentals On the shelf", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		const member = await shop.member();
		const copy = await shop.copy({ title, label: "21237-XA" });
		await shop.rental(member, copy, {
			returned_at: new Date("2026-10-12T16:00:00+01:00"),
			ending: "returned",
		});

		expect(await thirdMansCopies(shop)).toEqual([
			["DVD", [{ copyLabel: "21237-XA", is: "onTheShelf" }]],
		]);
	});

	test("show an Out Copy whose Rental has no Due date as Out without one", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		const member = await shop.member();
		const copy = await shop.copy({ title, label: "21237-XA" });
		await shop.rental(member, copy, {
			due_at: null,
			provenance: "legacy_2001_onwards",
		});

		expect(await thirdMansCopies(shop)).toEqual([
			["DVD", [{ copyLabel: "21237-XA", is: "out", dueDate: null }]],
		]);
	});

	test("show an Out Copy due in the small hours as due that day in Bristol", async () => {
		const shop = await testShop();
		const title = await thirdMan(shop);
		const member = await shop.member();
		const copy = await shop.copy({ title, label: "21237-XA" });
		await shop.rental(member, copy, {
			due_at: new Date("2026-10-17T23:30:00Z"),
		});

		expect(await thirdMansCopies(shop)).toEqual([
			["DVD", [{ copyLabel: "21237-XA", is: "out", dueDate: "2026-10-18" }]],
		]);
	});
});
