import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { searchPeople, searchTitles } from "../catalogueSearch";

describe("a search matching more than 500 rows", () => {
	test("lists the first 500 in Title order, with how many match in all, counting each Release", async () => {
		const shop = await testShop();
		// 251 Titles on DVD and VHS, 502 rows, added last to first, so Title order isn't Title
		// number order.
		for (let n = 250; n >= 0; n--) {
			const title = await shop.title({
				name: `Made-Up Film ${String(n).padStart(3, "0")}`,
			});
			await shop.release(title, "DVD");
			await shop.release(title, "VHS");
		}

		const found = await shop.call(() =>
			searchTitles({ data: { words: "made-up" } }),
		);

		expect(
			found.found === "rows" && {
				rows: found.rows.map((row) => [row.name, row.release?.format.code]),
				rowCount: found.rowCount,
			},
		).toEqual({
			rows: Array.from({ length: 250 }, (_, n) => [
				[`Made-Up Film ${String(n).padStart(3, "0")}`, "DVD"],
				[`Made-Up Film ${String(n).padStart(3, "0")}`, "VHS"],
			]).flat(),
			rowCount: 502,
		});
	});
});

describe("a Person search matching more than 500 People", () => {
	test("lists the first 500 by name, with how many match in all", async () => {
		const shop = await testShop();
		const title = await shop.title();
		// Added last to first, so name order isn't the order they were added in.
		for (let n = 500; n >= 0; n--) {
			await shop.credit(
				title,
				await shop.person({
					forenames: "MADE-UP",
					surname: `PERSON ${String(n).padStart(3, "0")}`,
				}),
			);
		}

		const found = await shop.call(() =>
			searchPeople({ data: { words: "made-up" } }),
		);

		expect(
			found.found === "people" && {
				people: found.people.map((person) => person.name),
				peopleCount: found.peopleCount,
			},
		).toEqual({
			people: Array.from(
				{ length: 500 },
				(_, n) => `MADE-UP PERSON ${String(n).padStart(3, "0")}`,
			),
			peopleCount: 501,
		});
	});
});
