import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

describe("a Person's Titles", () => {
	test("are the rows of the Titles they're credited on, in Title order, each with their Roles on it", async () => {
		const shop = await testShop();
		const statham = await shop.person({
			forenames: "JASON",
			surname: "STATHAM",
		});
		const transporter = await shop.title({
			title_number: 4410,
			name: "The Transporter",
			sort_title: "Transporter, The",
		});
		await shop.release(transporter, "DVD");
		await shop.release(transporter, "BR");
		await shop.credit(transporter, statham, { role_id: 4 });
		await shop.credit(transporter, statham, { role_id: 2 });
		const snatch = await shop.title({ title_number: 1866, name: "Snatch" });
		await shop.credit(snatch, statham, { role_id: 2 });
		const crank = await shop.title({ name: "Crank" });
		await shop.release(crank, "DVD");
		await shop.credit(crank, await shop.person(), { role_id: 2 });

		const found = await shop.call(() =>
			searchTitles({ data: { personId: statham.id } }),
		);

		expect(found).toMatchObject({
			found: "personTitles",
			person: { personId: statham.id, name: "JASON STATHAM" },
			rows: [
				{
					titleNumber: 1866,
					name: "Snatch",
					release: null,
					roles: ["Star"],
				},
				{
					titleNumber: 4410,
					name: "The Transporter",
					release: { format: { code: "BR" } },
					roles: ["Star", "Producer"],
				},
				{
					titleNumber: 4410,
					name: "The Transporter",
					release: { format: { code: "DVD" } },
					roles: ["Star", "Producer"],
				},
			],
			rowCount: 3,
		});
	});

	test("lists their only Title rather than opening it", async () => {
		const shop = await testShop();
		const person = await shop.person();
		const title = await shop.title({ title_number: 1866 });
		await shop.release(title, "DVD");
		await shop.credit(title, person, { role_id: 1 });

		const found = await shop.call(() =>
			searchTitles({ data: { personId: person.id } }),
		);

		expect(found).toMatchObject({
			found: "personTitles",
			rows: [{ titleNumber: 1866, roles: ["Director"] }],
			rowCount: 1,
		});
	});

	test("are none for a Person credited on no Title", async () => {
		const shop = await testShop();
		const person = await shop.person({
			forenames: "JASON",
			surname: "STATHAM",
		});
		await shop.title();

		const found = await shop.call(() =>
			searchTitles({ data: { personId: person.id } }),
		);

		expect(found).toEqual({
			found: "personTitles",
			person: { personId: person.id, name: "JASON STATHAM" },
			rows: [],
			rowCount: 0,
		});
	});

	test("finds none for an id no Person has", async () => {
		const shop = await testShop();
		const person = await shop.person();
		await shop.credit(await shop.title(), person);

		const found = await shop.call(() =>
			searchTitles({ data: { personId: person.id + 1 } }),
		);

		expect(found).toEqual({ found: "none" });
	});
});
