import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { titlePage } from "./titles";

describe("a Title's page", () => {
	test("shows a publicly visible Title's details", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Third Man",
			second_title: "Der dritte Mann",
			year_made: 1949,
			certification_code: "PG",
			rating: 5,
			description: "Pulp novelist Holly Martins arrives in Vienna.",
			tmdb_poster_path: "/third-man.jpg",
			all_time_rental_count: 412,
		});
		await shop.copy({ title });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				titleNumber: 1234,
				name: "The Third Man",
				secondTitle: "Der dritte Mann",
				yearMade: 1949,
				certificate: "PG",
				starRating: 5,
				review: "Pulp novelist Holly Martins arrives in Vienna.",
				posterPath: "/third-man.jpg",
				allTimeRentalCount: 412,
			}),
		});
	});

	test("shows the Categories it's in, in order, the Languages it's spoken in, main first, and the Countries it was made in", async () => {
		const shop = await testShop();
		await shop.language("ENG", "English");
		await shop.language("GER", "German");
		await shop.language("RUS", "Russian");
		await shop.country("GB", "Britain");
		await shop.country("AT", "Austria");
		const title = await shop.title(
			{ title_number: 1234 },
			{
				mainLanguage: "GER",
				otherLanguages: ["RUS", "ENG"],
				categories: ["Thriller", "Film Noir"],
				countries: ["GB", "AT"],
			},
		);
		await shop.copy({ title });
		const thriller = await shop.category("Thriller");
		const noir = await shop.category("Film Noir");

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				categories: [
					{ id: thriller.id, name: "Thriller" },
					{ id: noir.id, name: "Film Noir" },
				],
				languages: [
					{ code: "GER", name: "German" },
					{ code: "ENG", name: "English" },
					{ code: "RUS", name: "Russian" },
				],
				countries: ["Austria", "Britain"],
			}),
		});
	});

	test("shows who's credited on it by Role, in the order the Roles are numbered, each in billing order", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title });
		const welles = await shop.person({ forenames: "ORSON", surname: "WELLES" });
		const cotten = await shop.person({
			forenames: "JOSEPH",
			surname: "COTTEN",
		});
		const reed = await shop.person({ forenames: "CAROL", surname: "REED" });
		const greene = await shop.person({
			forenames: "GRAHAM",
			surname: "GREENE",
		});
		await shop.credit(title, greene, { role_id: 8, billing_order: 1 });
		await shop.credit(title, welles, { role_id: 2, billing_order: 2 });
		await shop.credit(title, cotten, { role_id: 2, billing_order: 1 });
		await shop.credit(title, reed, { role_id: 1, billing_order: 1 });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				credits: [
					{
						role: "Directed by",
						people: [{ personId: reed.id, name: "CAROL REED" }],
					},
					{
						role: "Starring",
						people: [
							{ personId: cotten.id, name: "JOSEPH COTTEN" },
							{ personId: welles.id, name: "ORSON WELLES" },
						],
					},
					{
						role: "Screenplay",
						people: [{ personId: greene.id, name: "GRAHAM GREENE" }],
					},
				],
			}),
		});
	});

	test("is there for a Title whose every Copy is Out", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		const copy = await shop.copy({ title });
		await shop.rental(await shop.member(), copy);

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({ title: expect.objectContaining({ titleNumber: 1234 }) });
	});

	test("isn't there for a Title number no Title has", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1234 }) });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1235 } }),
			),
		).toBeNull();
	});

	test("gives the Title number a merged Title's was merged into", async () => {
		const shop = await testShop();
		const surviving = await shop.title({ title_number: 1234 });
		await shop.copy({ title: surviving });
		await shop.mergedTitle(5678, surviving);

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 5678 } }),
			),
		).toEqual({ mergedInto: 1234 });
	});

	test("isn't there for a Title with no Copies", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1234 });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});

	test("isn't there for a Title whose only Copy is Hidden", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, hidden: true });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});

	test.each([
		"damaged",
		"missing",
		"stolen",
		"retired",
	])("isn't there for a Title whose only Copy is %s", async (state) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, state });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});
});
