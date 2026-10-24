import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { personPage } from "./people";

describe("a Person's page", () => {
	test("gives their name and the Titles they're credited on, each with the Roles they had on it", async () => {
		const shop = await testShop();
		const welles = await shop.person({ forenames: "ORSON", surname: "WELLES" });
		const kane = await shop.title({
			title_number: 1234,
			name: "Citizen Kane",
			year_made: 1941,
			tmdb_poster_path: "/citizen-kane.jpg",
			rating: 5,
		});
		await shop.copy({ title: kane });
		await shop.credit(kane, welles, { role_id: 8 });
		await shop.credit(kane, welles, { role_id: 1 });
		await shop.credit(kane, welles, { role_id: 2 });

		expect(
			await shop.callAsVisitor(() =>
				personPage({ data: { personId: welles.id } }),
			),
		).toEqual({
			name: "ORSON WELLES",
			titles: [
				{
					titleNumber: 1234,
					name: "Citizen Kane",
					yearMade: 1941,
					posterPath: "/citizen-kane.jpg",
					starRating: 5,
					roles: ["Director", "Star", "Screenplay"],
				},
			],
		});
	});

	test("lists only the Titles that are publicly visible, one whose every Copy is Out among them", async () => {
		const shop = await testShop();
		const person = await shop.person();
		const out = await shop.title({ title_number: 1001 });
		await shop.rental(await shop.member(), await shop.copy({ title: out }));
		const noCopies = await shop.title({ title_number: 1002 });
		const hidden = await shop.title({ title_number: 1003 });
		await shop.copy({ title: hidden, hidden: true });
		const retired = await shop.title({ title_number: 1004 });
		await shop.copy({ title: retired, state: "retired" });
		for (const title of [out, noCopies, hidden, retired]) {
			await shop.credit(title, person);
		}

		expect(
			await shop.callAsVisitor(() =>
				personPage({ data: { personId: person.id } }),
			),
		).toEqual({
			name: expect.any(String),
			titles: [expect.objectContaining({ titleNumber: 1001 })],
		});
	});

	test("lists the newest year first, then by sort title, or name if it has none, whatever the case, then by Title number, and a Title with no year last", async () => {
		const shop = await testShop();
		const person = await shop.person();
		for (const fields of [
			{
				title_number: 1001,
				name: "The Third Man",
				sort_title: "Third Man, The",
				year_made: 1949,
			},
			{
				title_number: 1002,
				name: "Untitled",
				sort_title: "Untitled",
				year_made: null,
			},
			{
				title_number: 1003,
				name: "MAN ON FIRE",
				sort_title: "MAN ON FIRE",
				year_made: 1956,
			},
			{
				title_number: 1004,
				name: "Psycho",
				sort_title: "Psycho",
				year_made: 1960,
			},
			{
				title_number: 1005,
				name: "A Man Escaped",
				sort_title: "Man Escaped, A",
				year_made: 1956,
			},
			{ title_number: 1006, name: "Zulu", sort_title: "Zulu", year_made: 1964 },
			{ title_number: 1007, name: "Brazil", sort_title: null, year_made: 1956 },
			{
				title_number: 1000,
				name: "Psycho",
				sort_title: "Psycho",
				year_made: 1960,
			},
		]) {
			const title = await shop.title(fields);
			await shop.copy({ title });
			await shop.credit(title, person);
		}

		const page = await shop.callAsVisitor(() =>
			personPage({ data: { personId: person.id } }),
		);

		expect(
			page?.titles.map(({ titleNumber, name }) => [titleNumber, name]),
		).toEqual([
			[1006, "Zulu"],
			[1000, "Psycho"],
			[1004, "Psycho"],
			[1007, "Brazil"],
			[1005, "A Man Escaped"],
			[1003, "MAN ON FIRE"],
			[1001, "The Third Man"],
			[1002, "Untitled"],
		]);
	});

	test("isn't there for a Person credited only on Titles that aren't publicly visible", async () => {
		const shop = await testShop();
		const person = await shop.person();
		const title = await shop.title();
		await shop.copy({ title, hidden: true });
		await shop.credit(title, person);

		expect(
			await shop.callAsVisitor(() =>
				personPage({ data: { personId: person.id } }),
			),
		).toBeNull();
	});

	test("isn't there for an id no Person has", async () => {
		const shop = await testShop();
		const person = await shop.person();
		const title = await shop.title();
		await shop.copy({ title });
		await shop.credit(title, person);

		expect(
			await shop.callAsVisitor(() =>
				personPage({ data: { personId: person.id + 1 } }),
			),
		).toBeNull();
	});
});
