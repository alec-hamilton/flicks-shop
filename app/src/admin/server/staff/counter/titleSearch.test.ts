import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { findTitleCopies } from "../counter";

describe("searching by Title", () => {
	test("finds a Title by words of its name, with its year and each of its Copies but Retired ones: those On the shelf first, then by label", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Imaginary Picture",
			year_made: 1949,
		});
		const out = await shop.copy({ title, label: "1234-XA" });
		await shop.rental(await shop.member(), out);
		await shop.copy({ title, label: "1234-XB", state: "missing" });
		await shop.copy({ title, label: "1234-XC" });
		await shop.copy({ title, label: "1234-XD", state: "retired" });
		await shop.copy({ title, label: "1234-A", format: "BR" });
		await shop.copy({ title: await shop.title({ name: "Another Picture" }) });

		const found = await shop.call(() =>
			findTitleCopies({ data: { query: "imaginary pict" } }),
		);

		expect(found).toEqual({
			found: "titles",
			titles: [
				{
					titleNumber: 1234,
					titleName: "The Imaginary Picture",
					yearMade: 1949,
					copies: [
						{
							copyLabel: "1234-A",
							format: "BR",
							copyState: "In stock",
							is: "onTheShelf",
						},
						{
							copyLabel: "1234-XC",
							format: "DVD",
							copyState: "In stock",
							is: "onTheShelf",
						},
						{
							copyLabel: "1234-XA",
							format: "DVD",
							copyState: "In stock",
							is: "out",
						},
						{
							copyLabel: "1234-XB",
							format: "DVD",
							copyState: "Missing",
							is: "notInStock",
						},
					],
				},
			],
		});
	});

	test("finds a Title by its Title number", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });
		await shop.copy({ title: await shop.title({ name: "1234 Reasons" }) });

		const found = await shop.call(() =>
			findTitleCopies({ data: { query: " 1234 " } }),
		);

		expect(found).toMatchObject({
			found: "titles",
			titles: [{ titleNumber: 1234, copies: [{ copyLabel: "1234-XA" }] }],
		});
	});

	test("lists the Titles it finds as lists sort them", async () => {
		const shop = await testShop();
		for (const fields of [
			{ title_number: 21001, name: "Picture Two" },
			{ title_number: 21002, name: "The Picture", sort_title: "Picture, The" },
			{ title_number: 21003, name: "Picture One" },
		]) {
			await shop.copy({ title: await shop.title(fields) });
		}

		const found = await shop.call(() =>
			findTitleCopies({ data: { query: "picture" } }),
		);

		expect(found).toMatchObject({
			found: "titles",
			titles: [
				{ titleName: "Picture One" },
				{ titleName: "Picture Two" },
				{ titleName: "The Picture" },
			],
		});
	});

	test("leaves out a Title with no Copy but Retired ones, since none of its can go out", async () => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({ name: "Retired Picture" }),
			state: "retired",
		});
		await shop.title({ name: "Uncopied Picture" });
		await shop.copy({
			title: await shop.title({ name: "Damaged Picture" }),
			state: "damaged",
		});

		const found = await shop.call(() =>
			findTitleCopies({ data: { query: "picture" } }),
		);

		expect(found).toMatchObject({
			found: "titles",
			titles: [{ titleName: "Damaged Picture" }],
		});
	});

	test.each([
		["no Title matches", "imaginary"],
		["only a Title with no Copy but Retired ones matches", "retired"],
		["nothing is typed but spaces and punctuation", "  , "],
		[
			"only a Title's alternative spellings have the words, as only the Titles page searches them",
			"three",
		],
		[
			"only a Title's alternative title has the words, as only the Titles page searches it",
			"dritte",
		],
	])("finds nothing when %s", async (_, query) => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({
				name: "Made-Up Picture",
				alternative_title: "Der dritte Mann",
				alternative_spellings: "three",
			}),
		});
		await shop.copy({
			title: await shop.title({ name: "Retired Picture" }),
			state: "retired",
		});

		const found = await shop.call(() => findTitleCopies({ data: { query } }));

		expect(found).toEqual({ found: "none" });
	});

	test("lists up to 50 Titles, and says there are too many for any more, so Staff narrow the search", async () => {
		const shop = await testShop();
		for (let n = 1; n <= 50; n++) {
			await shop.copy({ title: await shop.title({ name: `Picture ${n}` }) });
		}

		const fifty = await shop.call(() =>
			findTitleCopies({ data: { query: "picture" } }),
		);
		await shop.copy({ title: await shop.title({ name: "Picture 51" }) });
		const fiftyOne = await shop.call(() =>
			findTitleCopies({ data: { query: "picture" } }),
		);

		expect(fifty).toMatchObject({ found: "titles" });
		expect(fifty.found === "titles" && fifty.titles).toHaveLength(50);
		expect(fiftyOne).toEqual({ found: "tooMany" });
	});
});
