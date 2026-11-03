import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { searchPeople } from "../catalogueSearch";

describe("finding People", () => {
	test("by their name opens the one Person it matches", async () => {
		const shop = await testShop();
		const statham = await shop.person({
			forenames: "JASON",
			surname: "STATHAM",
		});
		await shop.credit(await shop.title(), statham);
		await shop.credit(
			await shop.title(),
			await shop.person({ forenames: "ORSON", surname: "WELLES" }),
		);

		const found = await shop.call(() =>
			searchPeople({ data: { words: "jason statham" } }),
		);

		expect(found).toEqual({ found: "one", personId: statham.id });
	});

	test.each([
		["words of their name", "statham", "JASON", "STATHAM"],
		["part of a word of their name", "stath", "JASON", "STATHAM"],
		["their name in lower case", "jason statham", "JASON", "STATHAM"],
		["their name without its accents", "zizek", "SLAVOJ", "ŽIŽEK"],
		["their name with accents it doesn't have", "józef", "JOZEF", "PILSUDSKI"],
		["a name that is only a surname", "toto", null, "TOTÒ"],
		["a name that is only forenames", "madonna", "MADONNA", null],
		[
			"their name, with punctuation either side",
			"“Statham”,",
			"JASON",
			"STATHAM",
		],
	])("by %s opens the one Person it matches", async (_, words, forenames, surname) => {
		const shop = await testShop();
		const person = await shop.person({ forenames, surname });
		await shop.credit(await shop.title(), person);
		await shop.credit(
			await shop.title(),
			await shop.person({ forenames: "ORSON", surname: "WELLES" }),
		);

		const found = await shop.call(() => searchPeople({ data: { words } }));

		expect(found).toEqual({ found: "one", personId: person.id });
	});

	test.each([
		["a pseudonym", "charlie chaplin", "Charlie Chaplin"],
		["part of a pseudonym", "charli", "Charlie Chaplin"],
		[
			"words from their name and their pseudonyms",
			"charlie charles",
			"Charlie",
		],
		[
			"one of several pseudonyms, without its accents",
			"carlitos",
			"Charlot, Carlitós",
		],
	])("by %s opens the one Person it matches", async (_, words, pseudonyms) => {
		const shop = await testShop();
		const chaplin = await shop.person({
			forenames: "CHARLES",
			surname: "CHAPLIN",
			pseudonyms,
		});
		await shop.credit(await shop.title(), chaplin);
		await shop.credit(
			await shop.title(),
			await shop.person({
				forenames: "ORSON",
				surname: "WELLES",
				pseudonyms: "George Orson Welles",
			}),
		);

		const found = await shop.call(() => searchPeople({ data: { words } }));

		expect(found).toEqual({ found: "one", personId: chaplin.id });
	});

	test.each([
		["a word neither their name nor their pseudonyms has", "jason stathem"],
		["their forenames and surname run together", "jasonstatham"],
		["a wildcard their name doesn't have", "jason_statham"],
		["a word split between their name and their pseudonyms", "jasonthe"],
		["nothing", " "],
	])("by %s finds none", async (_, words) => {
		const shop = await testShop();
		await shop.credit(
			await shop.title(),
			await shop.person({
				forenames: "JASON",
				surname: "STATHAM",
				pseudonyms: "The Transporter",
			}),
		);

		const found = await shop.call(() => searchPeople({ data: { words } }));

		expect(found).toEqual({ found: "none" });
	});

	test("finds none credited on no Title", async () => {
		const shop = await testShop();
		await shop.person({ forenames: "JASON", surname: "STATHAM" });

		const found = await shop.call(() =>
			searchPeople({ data: { words: "statham" } }),
		);

		expect(found).toEqual({ found: "none" });
	});
});

describe("the People a search lists", () => {
	test("are those credited on the most Titles first, then by name, whatever the case, each with their Roles and how many Titles they're credited on", async () => {
		const shop = await testShop();
		const isaacs = await shop.person({ forenames: "JASON", surname: "ISAACS" });
		await shop.credit(await shop.title(), isaacs, { role_id: 2 });
		const eddy = await shop.person({ forenames: "Jason", surname: "Eddy" });
		await shop.credit(await shop.title(), eddy, { role_id: 2 });
		const statham = await shop.person({
			forenames: "JASON",
			surname: "STATHAM",
		});
		const transporter = await shop.title();
		await shop.credit(transporter, statham, { role_id: 4 });
		await shop.credit(transporter, statham, { role_id: 2 });
		await shop.credit(await shop.title(), statham, { role_id: 2 });
		await shop.credit(await shop.title(), statham, { role_id: 1 });
		const flemyng = await shop.person({
			forenames: "JASON",
			surname: "FLEMYNG",
		});
		await shop.credit(await shop.title(), flemyng, { role_id: 5 });
		await shop.credit(
			await shop.title(),
			await shop.person({ forenames: "ORSON", surname: "WELLES" }),
		);

		const found = await shop.call(() =>
			searchPeople({ data: { words: "jason" } }),
		);

		expect(found).toEqual({
			found: "people",
			people: [
				{
					personId: statham.id,
					name: "JASON STATHAM",
					roles: ["Director", "Star", "Producer"],
					titleCount: 3,
				},
				{
					personId: eddy.id,
					name: "Jason Eddy",
					roles: ["Star"],
					titleCount: 1,
				},
				{
					personId: flemyng.id,
					name: "JASON FLEMYNG",
					roles: ["Voice"],
					titleCount: 1,
				},
				{
					personId: isaacs.id,
					name: "JASON ISAACS",
					roles: ["Star"],
					titleCount: 1,
				},
			],
			peopleCount: 4,
		});
	});

	test("give a Role with no name as none", async () => {
		const shop = await testShop();
		await shop.role(12, null);
		const person = await shop.person({
			forenames: "JASON",
			surname: "STATHAM",
		});
		const title = await shop.title();
		await shop.credit(title, person, { role_id: 12 });
		await shop.credit(title, person, { role_id: 2 });
		await shop.credit(
			await shop.title(),
			await shop.person({ forenames: "JASON", surname: "WILLIAMS" }),
		);

		const found = await shop.call(() =>
			searchPeople({ data: { words: "jason" } }),
		);

		expect(found).toMatchObject({
			found: "people",
			people: [{ personId: person.id, roles: ["Star", null] }, {}],
		});
	});
});
