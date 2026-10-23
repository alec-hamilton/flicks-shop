import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import {
	addCategory,
	categories,
	deleteCategory,
	renameCategory,
} from "./categories";
import { titleFormChoices, titlePage } from "./titles";

test("the Categories page lists every Category by name, A to Z, with how many Titles are in it", async () => {
	const shop = await testShop();
	await shop.title({}, { categories: ["Thriller", "Film noir"] });
	await shop.title({}, { categories: ["Thriller"] });
	const war = await shop.category("War");
	const thriller = await shop.category("Thriller");
	const filmNoir = await shop.category("Film noir");

	expect(await shop.call(() => categories())).toEqual([
		{ id: filmNoir.id, name: "Film noir", titleCount: 1 },
		{ id: thriller.id, name: "Thriller", titleCount: 2 },
		{ id: war.id, name: "War", titleCount: 0 },
	]);
});

describe("adding a Category", () => {
	test("lists it by its name as typed, without spaces at either end, in no Titles, and offers it on the Title form", async () => {
		const shop = await testShop();
		const thriller = await shop.category("Thriller");

		const added = await shop.call(() =>
			addCategory({ data: { name: "  Film noir " } }),
		);

		if (!added.added) {
			throw new Error(`Refused: ${added.reason}`);
		}
		expect(await shop.call(() => categories())).toEqual([
			{ id: added.id, name: "Film noir", titleCount: 0 },
			{ id: thriller.id, name: "Thriller", titleCount: 0 },
		]);
		expect((await shop.call(() => titleFormChoices())).categories).toEqual([
			{ id: added.id, name: "Film noir" },
			{ id: thriller.id, name: "Thriller" },
		]);
	});

	test.each([
		["a run of spaces", "Film   noir"],
		["a tab", "Film\tnoir"],
		["a non-breaking space", "Film\u00a0noir"],
		["a run of spaces, tabs and non-breaking spaces", "Film \t\u00a0 noir"],
	])("lists it with %s in its name as one space", async (_, name) => {
		const shop = await testShop();

		const added = await shop.call(() => addCategory({ data: { name } }));

		expect(added).toMatchObject({ added: true });
		expect(await shop.call(() => categories())).toMatchObject([
			{ name: "Film noir" },
		]);
	});

	test.each([
		["another Category's name", "Film noir"],
		["another Category's name in other case", "FILM NOIR"],
		["another Category's name spaced differently", " Film   noir"],
		["another Category's name spaced with a tab", "Film\tnoir"],
		[
			"another Category's name spaced with a non-breaking space",
			"Film\u00a0noir",
		],
	])("refuses %s as taken, and adds nothing", async (_, name) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		const added = await shop.call(() => addCategory({ data: { name } }));

		expect(added).toEqual({ added: false, reason: "nameTaken" });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
		]);
	});

	test.each([
		["no name", ""],
		["a name of spaces", "   "],
		["a name of tabs and non-breaking spaces", "\t\u00a0"],
	])("refuses %s, adding nothing", async (_, name) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		await expect(
			shop.call(() => addCategory({ data: { name } })),
		).rejects.toThrow();

		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
		]);
	});
});

describe("renaming a Category", () => {
	test("renames it as typed, without spaces at either end, on the Titles in it too", async () => {
		const shop = await testShop();
		const { titleNumber } = await shop.title(
			{},
			{ categories: ["Thriller", "Film noir"] },
		);
		const thriller = await shop.category("Thriller");
		const filmNoir = await shop.category("Film noir");

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: filmNoir.id, name: " Noir  " } }),
		);

		expect(renamed).toEqual({ renamed: true });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Noir", titleCount: 1 },
			{ id: thriller.id, name: "Thriller", titleCount: 1 },
		]);
		expect((await shop.call(() => titleFormChoices())).categories).toEqual([
			{ id: filmNoir.id, name: "Noir" },
			{ id: thriller.id, name: "Thriller" },
		]);
		expect(
			await shop.call(() => titlePage({ data: { titleNumber } })),
		).toMatchObject({
			categories: [
				{ id: thriller.id, name: "Thriller" },
				{ id: filmNoir.id, name: "Noir" },
			],
		});
	});

	test("changes the case of its own name", async () => {
		const shop = await testShop();
		const drama = await shop.category("drama");

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: drama.id, name: "Drama" } }),
		);

		expect(renamed).toEqual({ renamed: true });
		expect(await shop.call(() => categories())).toEqual([
			{ id: drama.id, name: "Drama", titleCount: 0 },
		]);
	});

	test("renames it with a run of spaces, tabs or non-breaking spaces in its name as one space", async () => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: filmNoir.id, name: "Neo\t\u00a0 noir" } }),
		);

		expect(renamed).toEqual({ renamed: true });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Neo noir", titleCount: 0 },
		]);
	});

	test.each([
		["another Category's name", "Thriller"],
		["another Category's name in other case and spacing", "thriller "],
		["another Category's name with a non-breaking space", "Neo\u00a0noir"],
	])("refuses %s as taken, and changes nothing", async (_, name) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");
		const neoNoir = await shop.category("Neo noir");
		const thriller = await shop.category("Thriller");

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: filmNoir.id, name } }),
		);

		expect(renamed).toEqual({ renamed: false, reason: "nameTaken" });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
			{ id: neoNoir.id, name: "Neo noir", titleCount: 0 },
			{ id: thriller.id, name: "Thriller", titleCount: 0 },
		]);
	});

	test.each([
		["a name of spaces", "  "],
		["a name of tabs and non-breaking spaces", "\u00a0\t"],
	])("refuses %s, changing nothing", async (_, name) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		await expect(
			shop.call(() => renameCategory({ data: { id: filmNoir.id, name } })),
		).rejects.toThrow();

		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
		]);
	});

	test("refuses a Category no longer in the catalogue", async () => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");
		const war = await shop.category("War");
		await shop.call(() => deleteCategory({ data: { id: war.id } }));

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: war.id, name: "Noir" } }),
		);

		expect(renamed).toEqual({ renamed: false, reason: "noSuchCategory" });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
		]);
	});
});

describe("deleting a Category", () => {
	test("takes it off every Title, each keeping its other Categories in order, and the Title form stops offering it", async () => {
		const shop = await testShop();
		const noirSecond = await shop.title(
			{},
			{ categories: ["Thriller", "Film noir", "British"] },
		);
		const onlyNoir = await shop.title({}, { categories: ["Film noir"] });
		const noNoir = await shop.title({}, { categories: ["War", "British"] });
		const thriller = await shop.category("Thriller");
		const filmNoir = await shop.category("Film noir");
		const british = await shop.category("British");
		const war = await shop.category("War");

		const deleted = await shop.call(() =>
			deleteCategory({ data: { id: filmNoir.id } }),
		);

		expect(deleted).toEqual({ deleted: true });
		expect(await shop.call(() => categories())).toEqual([
			{ id: british.id, name: "British", titleCount: 2 },
			{ id: thriller.id, name: "Thriller", titleCount: 1 },
			{ id: war.id, name: "War", titleCount: 1 },
		]);
		expect((await shop.call(() => titleFormChoices())).categories).toEqual([
			{ id: british.id, name: "British" },
			{ id: thriller.id, name: "Thriller" },
			{ id: war.id, name: "War" },
		]);
		const categoriesOf = async (title: { titleNumber: number }) =>
			(
				await shop.call(() =>
					titlePage({ data: { titleNumber: title.titleNumber } }),
				)
			)?.categories;
		expect(await categoriesOf(noirSecond)).toEqual([
			{ id: thriller.id, name: "Thriller" },
			{ id: british.id, name: "British" },
		]);
		expect(await categoriesOf(onlyNoir)).toEqual([]);
		expect(await categoriesOf(noNoir)).toEqual([
			{ id: war.id, name: "War" },
			{ id: british.id, name: "British" },
		]);
	});

	test("deletes one no Title is in", async () => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		const deleted = await shop.call(() =>
			deleteCategory({ data: { id: filmNoir.id } }),
		);

		expect(deleted).toEqual({ deleted: true });
		expect(await shop.call(() => categories())).toEqual([]);
	});

	test("refuses a Category no longer in the catalogue", async () => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");
		const war = await shop.category("War");
		await shop.call(() => deleteCategory({ data: { id: war.id } }));

		const deleted = await shop.call(() =>
			deleteCategory({ data: { id: war.id } }),
		);

		expect(deleted).toEqual({ deleted: false, reason: "noSuchCategory" });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
		]);
	});
});
