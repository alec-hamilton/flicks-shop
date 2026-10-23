import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { changeCopyState } from "../copies";
import { findCopies, findCopyOut } from "../counter";

describe("the label box", () => {
	test("finds a Copy by its label, as a line with its Title, Format, its Release's rental price and the Due date its loan period gives", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.copy({
			title,
			label: "21789-XA",
			terms: { rental_price_pence: 400, loan_period_days: 3 },
		});

		const found = await shop.call(() =>
			findCopies({ data: { labels: "21789-XA" } }),
		);

		expect(found).toEqual([
			{
				found: "copy",
				line: {
					copyLabel: "21789-XA",
					titleNumber: 21789,
					titleName: "Imaginary Picture",
					format: "DVD",
					rentalPricePence: 400,
					// Today is Thursday 15 October.
					dueDate: "2026-10-18",
					refusal: null,
				},
			},
		]);
	});

	test.each([
		["in lower case", "1234-xa"],
		["without its hyphen", "1234XA"],
		["in lower case without its hyphen", "1234xa"],
		["with spaces around it", "  1234-XA\t"],
	])("finds a Copy by its label typed %s", async (_, labels) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });

		const found = await shop.call(() => findCopies({ data: { labels } }));

		expect(found).toMatchObject([
			{ found: "copy", line: { copyLabel: "1234-XA" } },
		]);
	});

	test("makes each of several labels typed with spaces between a line, in the order typed, and each once", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });
		await shop.copy({ title, label: "1234-XB" });
		await shop.copy({ label: "21001-A", format: "BR" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "21001a  1234-XB 1234xa 1234-xb" } }),
		);

		expect(found).toMatchObject([
			{ found: "copy", line: { copyLabel: "21001-A" } },
			{ found: "copy", line: { copyLabel: "1234-XB" } },
			{ found: "copy", line: { copyLabel: "1234-XA" } },
		]);
	});

	test("refuses a Copy Out to another Member, with who has it, since when, and when it's due back at what overdue rate, to book it in from them", async () => {
		const shop = await testShop();
		const someoneElse = await shop.member({
			member_number: 4412,
			forenames: "Alex",
			surname: "Madeupson",
		});
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(someoneElse, copy, {
			out_at: new Date("2026-10-10T11:00:00+01:00"),
			due_at: new Date("2026-10-13T11:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		await shop.rental(await shop.member(), copy, {
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			returned_at: new Date("2026-09-05T10:00:00+01:00"),
			ending: "returned",
		});

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);

		expect(found).toMatchObject([
			{
				found: "copy",
				line: {
					copyLabel: "1234-XA",
					refusal: {
						refused: "out",
						member: {
							memberNumber: 4412,
							forenames: "Alex",
							surname: "Madeupson",
						},
						outDate: "2026-10-10",
						dueDate: "2026-10-13",
						overdueRatePence: 200,
					},
				},
			},
		]);
	});

	test.each([
		["damaged", "Damaged"],
		["missing", "Missing"],
		["stolen", "Stolen"],
		["retired", "Retired"],
	])("refuses a Copy that's %s, with its Copy state", async (state, copyState) => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA", state });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);

		expect(found).toMatchObject([
			{
				found: "copy",
				line: { refusal: { refused: "notInStock", copyState } },
			},
		]);
	});

	test("offers the Copies of an unknown label's Title to pick from, but Retired ones", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "Imaginary Picture",
		});
		await shop.copy({ title, label: "1234-XB", state: "damaged" });
		await shop.copy({ title, label: "1234-XA" });
		await shop.copy({ title, label: "1234-XC", state: "retired" });
		await shop.copy({ title, label: "1234-A", format: "BR" });
		await shop.copy({ label: "1235-XA" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XQ" } }),
		);

		expect(found).toEqual([
			{
				found: "none",
				copyLabel: "1234-XQ",
				title: {
					titleNumber: 1234,
					titleName: "Imaginary Picture",
					copies: [
						{
							copyLabel: "1234-A",
							format: "BR",
							copyState: "In stock",
							is: "onTheShelf",
						},
						{
							copyLabel: "1234-XA",
							format: "DVD",
							copyState: "In stock",
							is: "onTheShelf",
						},
						{
							copyLabel: "1234-XB",
							format: "DVD",
							copyState: "Damaged",
							is: "notInStock",
						},
					],
				},
			},
		]);
	});

	test("offers a Title's Copies for its Title number typed alone", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234" } }),
		);

		expect(found).toMatchObject([
			{
				found: "none",
				copyLabel: "1234",
				title: { titleNumber: 1234, copies: [{ copyLabel: "1234-XA" }] },
			},
		]);
	});

	test.each([
		["no Title has", "9999-XA"],
		["has no Title number", "XA"],
	])("offers nothing for a label that %s", async (_, labels) => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1234 }) });

		const found = await shop.call(() => findCopies({ data: { labels } }));

		expect(found).toEqual([{ found: "none", copyLabel: labels, title: null }]);
	});

	test("finds nothing in nothing typed", async () => {
		const shop = await testShop();
		await shop.copy();

		expect(
			await shop.call(() => findCopies({ data: { labels: "  " } })),
		).toEqual([]);
	});
});

describe("a Copy label typed to return it", () => {
	test("finds the Member it's Out to, typed as at the counter, so their page can open with it ready to book in", async () => {
		const shop = await testShop();
		const someone = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(await shop.member(), copy, {
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			returned_at: new Date("2026-09-05T10:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(someone, copy);

		const found = await shop.call(() =>
			findCopyOut({ data: { label: " 1234xa " } }),
		);

		expect(found).toEqual({
			found: "out",
			copyLabel: "1234-XA",
			memberNumber: 4411,
		});
	});

	test.each([
		[
			"was never rented",
			async (shop: TestShop) => {
				await shop.copy({ label: "1234-XA" });
			},
		],
		[
			"was returned",
			async (shop: TestShop) => {
				await shop.rental(
					await shop.member(),
					await shop.copy({ label: "1234-XA" }),
					{
						returned_at: new Date("2026-10-14T10:00:00+01:00"),
						ending: "returned",
					},
				);
			},
		],
		[
			"was Never returned",
			async (shop: TestShop) => {
				await shop.rental(
					await shop.member(),
					await shop.copy({ label: "1234-XA", state: "retired" }),
					{ ending: "never_returned" },
				);
			},
		],
	])("says a Copy that %s isn't Out, so it isn't booked in twice", async (_, setUp) => {
		const shop = await testShop();
		await setUp(shop);

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XA" } })),
		).toEqual({ found: "notOut", copyLabel: "1234-XA" });
	});

	test("says no Copy has a label no Copy has", async () => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA" });

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XQ" } })),
		).toEqual({ found: "none", copyLabel: "1234-XQ" });
	});

	test.each([
		["missing", "Missing"],
		["stolen", "Stolen"],
	])("offers a Copy that's %s, so isn't Out, back into stock, so a disc that turns up can be rented again", async (state, copyState) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.rental(
			await shop.member(),
			await shop.copy({ label: "1234-XA", state }),
			{ ending: "never_returned" },
		);

		const found = await shop.call(() =>
			findCopyOut({ data: { label: "1234xa" } }),
		);
		await shop.call(() =>
			changeCopyState({
				data: { copyLabel: "1234-XA", copyState: "in_stock" },
			}),
		);

		expect(found).toEqual({
			found: "missingOrStolen",
			copyLabel: "1234-XA",
			copyState,
		});
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([{ line: { refusal: null } }]);
	});

	test.each([
		"damaged",
		"retired",
	])("says a Copy that's %s isn't Out, without offering it back into stock", async (state) => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA", state });

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XA" } })),
		).toEqual({ found: "notOut", copyLabel: "1234-XA" });
	});
});
