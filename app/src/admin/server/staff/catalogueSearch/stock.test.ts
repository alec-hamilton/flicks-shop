import { describe, expect, test } from "vitest";
import type { Stock } from "#/admin/lib/catalogueSearch";
import { rowsListed } from "#/admin/testing/catalogueSearch";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

/**
 * A Title for each way a Release can stand, each a DVD, named Film and a letter in Title number
 * order: 1001 with a Copy On the shelf, 1002 with one Out, 1003 with none in stock, only a damaged
 * one and a retired one, 1004 with no Copies, 1005 with no Release, 1006 with one Out and one On
 * the shelf, and 1007 with one On the shelf that was rented and returned.
 */
async function everyWayAReleaseStands(shop: TestShop) {
	const member = await shop.member();
	const titleNamed = (titleNumber: number, letter: string) =>
		shop.title({ title_number: titleNumber, name: `Film ${letter}` });
	await shop.copy({ title: await titleNamed(1001, "A") });
	await shop.rental(
		member,
		await shop.copy({ title: await titleNamed(1002, "B") }),
	);
	const noneInStock = await titleNamed(1003, "C");
	await shop.copy({ title: noneInStock, state: "damaged" });
	await shop.copy({ title: noneInStock, state: "retired" });
	await shop.release(await titleNamed(1004, "D"), "DVD");
	await titleNamed(1005, "E");
	const outAndOnTheShelf = await titleNamed(1006, "F");
	await shop.rental(member, await shop.copy({ title: outAndOnTheShelf }));
	await shop.copy({ title: outAndOnTheShelf });
	await shop.rental(
		member,
		await shop.copy({ title: await titleNamed(1007, "G") }),
		{
			returned_at: new Date("2026-10-12T11:00:00+01:00"),
			ending: "returned",
		},
	);
}

describe("the Stock filter", () => {
	test.each<[string, Stock, number[]]>([
		[
			"Any keeps every Release, and every Title with none",
			"any",
			[1001, 1002, 1003, 1004, 1005, 1006, 1007],
		],
		[
			"In stock keeps a Release with a Copy in stock, On the shelf or Out",
			"inStock",
			[1001, 1002, 1006, 1007],
		],
		[
			"On the shelf now keeps a Release with a Copy in stock that isn't Out",
			"onTheShelf",
			[1001, 1006, 1007],
		],
		[
			"None in stock keeps a Release with no Copy in stock, or no Copies at all, and a Title with no Release",
			"noneInStock",
			[1003, 1004, 1005],
		],
	])("%s", async (_, stock, titleNumbers) => {
		const shop = await testShop();
		await everyWayAReleaseStands(shop);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "film", filters: { stock } } }),
		);

		expect(rowsListed(found).map(([titleNumber]) => titleNumber)).toEqual(
			titleNumbers,
		);
	});

	test("keeps each of a Title's Releases by its own Copies", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		await shop.copy({ title, format: "DVD" });
		await shop.copy({ title, format: "VHS", state: "missing" });

		const inStock = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { stock: "inStock" } } }),
		);
		const noneInStock = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { stock: "noneInStock" } } }),
		);

		expect(rowsListed(inStock)).toEqual([[1001, "DVD"]]);
		expect(rowsListed(noneInStock)).toEqual([[1001, "VHS"]]);
	});
});
