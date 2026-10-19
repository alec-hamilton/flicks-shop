import { describe, expect, test } from "vitest";
import { testShop } from "#/testing/shop";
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
		["a blank name", "   ", "blankName"],
		["no name", "", "blankName"],
		["another Category's name", "Film noir", "nameTaken"],
		["another Category's name in other case", "FILM NOIR", "nameTaken"],
		["another Category's name spaced differently", " Film   noir", "nameTaken"],
	] as const)("refuses %s, saying why, and adds nothing", async (_, name, reason) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");

		const added = await shop.call(() => addCategory({ data: { name } }));

		expect(added).toEqual({ added: false, reason });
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

	test.each([
		["a blank name", "  ", "blankName"],
		["another Category's name", "Thriller", "nameTaken"],
		[
			"another Category's name in other case and spacing",
			"thriller ",
			"nameTaken",
		],
	] as const)("refuses %s, saying why, and changes nothing", async (_, name, reason) => {
		const shop = await testShop();
		const filmNoir = await shop.category("Film noir");
		const thriller = await shop.category("Thriller");

		const renamed = await shop.call(() =>
			renameCategory({ data: { id: filmNoir.id, name } }),
		);

		expect(renamed).toEqual({ renamed: false, reason });
		expect(await shop.call(() => categories())).toEqual([
			{ id: filmNoir.id, name: "Film noir", titleCount: 0 },
			{ id: thriller.id, name: "Thriller", titleCount: 0 },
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
