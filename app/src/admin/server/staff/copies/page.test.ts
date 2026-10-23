import { describe, expect, test } from "vitest";
import { type TestCopy, type TestShop, testShop } from "#/admin/testing/shop";
import { changeCopyState, copyPage, removeCopy } from "../copies";
import { findCopies } from "../counter";
import { titlePage } from "../titles";

/** Opens the page of the Copy with the label typed. */
function openCopy(shop: TestShop, typed: string) {
	return shop.call(() => copyPage({ data: { copyLabel: typed } }));
}

/** Every Copy state, in the order Staff pick from. */
const copyStates = [
	{ code: "in_stock", description: "In stock" },
	{ code: "damaged", description: "Damaged" },
	{ code: "missing", description: "Missing" },
	{ code: "stolen", description: "Stolen" },
	{ code: "retired", description: "Retired" },
];

describe("the Copy page", () => {
	test("shows a Copy's Title, Release, Copy state, bought date and screen ratio, with the Copy states to pick from", async () => {
		const shop = await testShop();
		await shop.format("DVD", "DVD Only");
		const title = await shop.title({
			title_number: 1866,
			name: "The Third Man",
		});
		await shop.release(title, "DVD", {
			rental_price_pence: 400,
			loan_period_days: 3,
			overdue_rate_pence: 200,
		});
		await shop.copy({ title, label: "1866-XA" });
		await shop.copy({
			title,
			label: "1866-XB",
			state: "damaged",
			boughtDate: "2025-06-30",
			screenRatio: "1.37",
		});

		const page = await openCopy(shop, "1866-XB");

		expect(page).toEqual({
			copyLabel: "1866-XB",
			titleNumber: 1866,
			titleName: "The Third Man",
			release: {
				format: { code: "DVD", description: "DVD Only" },
				terms: {
					rentalPricePence: 400,
					loanPeriodDays: 3,
					overdueRatePence: 200,
				},
			},
			copyState: { code: "damaged", description: "Damaged" },
			boughtDate: "2025-06-30",
			screenRatio: "1.37",
			out: null,
			rentalCount: 0,
			lastRentedDate: null,
			notes: [],
			removable: true,
			copyStates,
		});
	});

	test.each([
		"1866-xb",
		"1866xb",
		"1866XB",
		" 1866-XB ",
	])("opens the Copy whose label is typed as %j", async (typed) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XA" });
		await shop.copy({ title, label: "1866-XB" });

		const page = await openCopy(shop, typed);

		expect(page?.copyLabel).toBe("1866-XB");
	});

	test("shows who has a Copy that's Out and when it's due, whatever its earlier Rentals", async () => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await shop.rental(await shop.member(), copy, {
			out_at: new Date("2026-09-26T11:00:00+01:00"),
			due_at: new Date("2026-10-03T11:00:00+01:00"),
			returned_at: new Date("2026-10-03T16:00:00+01:00"),
			ending: "returned",
		});
		const member = await shop.member({
			member_number: 64183,
			forenames: "Anna",
			surname: "Schmidt",
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-10T11:00:00+01:00"),
			due_at: new Date("2026-10-17T11:00:00+01:00"),
		});

		const page = await openCopy(shop, "1866-XA");

		expect(page).toEqual(
			expect.objectContaining({
				copyState: { code: "in_stock", description: "In stock" },
				out: {
					member: {
						memberNumber: 64183,
						forenames: "Anna",
						surname: "Schmidt",
					},
					dueDate: "2026-10-17",
				},
			}),
		);
	});

	test("shows how many times a Copy has been rented, Out and ended alike, and the day it last went out", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		const copy = await shop.copy({ title, label: "1866-XA" });
		const otherCopy = await shop.copy({ title, label: "1866-XB" });
		const member = await shop.member();
		await shop.rental(member, copy, {
			out_at: new Date("2026-09-19T11:00:00+01:00"),
			due_at: new Date("2026-09-26T11:00:00+01:00"),
			returned_at: new Date("2026-09-25T16:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-09-26T11:00:00+01:00"),
			due_at: new Date("2026-10-03T11:00:00+01:00"),
			returned_at: new Date("2026-10-03T16:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(await shop.member(), copy, {
			// Half past midnight on the 10th in Bristol.
			out_at: new Date("2026-10-09T23:30:00Z"),
			due_at: new Date("2026-10-16T23:30:00Z"),
		});
		await shop.rental(member, otherCopy, {
			out_at: new Date("2026-10-14T11:00:00+01:00"),
			due_at: new Date("2026-10-21T11:00:00+01:00"),
		});

		const page = await openCopy(shop, "1866-XA");

		expect(page).toEqual(
			expect.objectContaining({ rentalCount: 3, lastRentedDate: "2026-10-10" }),
		);
	});

	test("shows a Copy whose Rentals have all ended as not Out", async () => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
			state: "retired",
		});
		const member = await shop.member();
		await shop.rental(member, copy, {
			returned_at: new Date("2026-10-14T16:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-14T17:00:00+01:00"),
			due_at: new Date("2026-10-21T17:00:00+01:00"),
			ending: "never_returned",
		});

		const page = await openCopy(shop, "1866-XA");

		expect(page?.out).toBeNull();
	});

	test("shows the notes about a Copy, imported ones included, newest first, then those whose day isn't known", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		const copy = await shop.copy({ title, label: "1866-XA" });
		const otherCopy = await shop.copy({ title, label: "1866-XB" });
		await shop.note(
			{ copy },
			{
				text: "Case cracked - DH",
				created_at: new Date("2019-05-01T12:00:00+01:00"),
			},
		);
		await shop.note({ copy }, { text: "Disc 2 not in box", created_at: null });
		await shop.note(
			{ copy },
			{
				text: "New case - SK",
				// Half past midnight on the 15th in Bristol.
				created_at: new Date("2026-10-14T23:30:00Z"),
			},
		);
		await shop.note({ copy: otherCopy }, { text: "Skips at 1:02:00" });

		const page = await openCopy(shop, "1866-XA");

		expect(page?.notes).toEqual([
			{ text: "New case - SK", writtenDate: "2026-10-15" },
			{ text: "Case cracked - DH", writtenDate: "2019-05-01" },
			{ text: "Disc 2 not in box", writtenDate: null },
		]);
	});

	test("has no page for a label no Copy has", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1866 }) });

		const page = await openCopy(shop, "1866-XZ");

		expect(page).toBeNull();
	});
});

/** Changes the Copy state of the Copy with this label to the one with this code. */
function changeState(shop: TestShop, copyLabel: string, copyState: string) {
	return shop.call(() =>
		changeCopyState({
			// As a page might send any code.
			data: { copyLabel, copyState: copyState as "in_stock" },
		}),
	);
}

describe("changing a Copy's Copy state", () => {
	test.each([
		["in_stock", "damaged", "Damaged"],
		["in_stock", "missing", "Missing"],
		["in_stock", "stolen", "Stolen"],
		["in_stock", "retired", "Retired"],
		["damaged", "in_stock", "In stock"],
		["retired", "missing", "Missing"],
	])("saves a change from %s to %s", async (from, to, description) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XA", state: from });
		await shop.copy({ title, label: "1866-XB", state: from });

		const changed = await changeState(shop, "1866-XA", to);

		expect(changed).toEqual({ changed: true });
		expect((await openCopy(shop, "1866-XA"))?.copyState).toEqual({
			code: to,
			description,
		});
		expect((await openCopy(shop, "1866-XB"))?.copyState.code).toBe(from);
	});

	test("puts a missing Copy that's turned up back in stock, so it can go out again", async () => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
			state: "missing",
		});

		await changeState(shop, "1866-XA", "in_stock");

		expect(
			await shop.call(() => findCopies({ data: { labels: "1866-XA" } })),
		).toEqual([
			{
				found: "copy",
				line: expect.objectContaining({ copyLabel: "1866-XA", refusal: null }),
			},
		]);
	});

	test.each([
		"damaged",
		"missing",
		"stolen",
		"retired",
	])("refuses to change a Copy that's Out to %s, keeping it in stock", async (to) => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await shop.rental(await shop.member(), copy);

		const changed = await changeState(shop, "1866-XA", to);

		expect(changed).toEqual({ changed: false, reason: "out" });
		expect((await openCopy(shop, "1866-XA"))?.copyState.code).toBe("in_stock");
	});

	test("keeps a Copy that's Out in stock when asked to, as it is already", async () => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await shop.rental(await shop.member(), copy);

		const changed = await changeState(shop, "1866-XA", "in_stock");

		expect(changed).toEqual({ changed: true });
	});

	test("changes a Copy whose Rentals have all ended", async () => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await shop.rental(await shop.member(), copy, {
			returned_at: new Date("2026-10-14T16:00:00+01:00"),
			ending: "returned",
		});

		const changed = await changeState(shop, "1866-XA", "damaged");

		expect(changed).toEqual({ changed: true });
		expect((await openCopy(shop, "1866-XA"))?.copyState.code).toBe("damaged");
	});

	test("changes nothing for a label no Copy has", async () => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});

		const changed = await changeState(shop, "1866-XB", "damaged");

		expect(changed).toEqual({ changed: false, reason: "noSuchCopy" });
	});

	test.each([
		// Out is never set by hand: a Copy is Out while it's rented.
		"out",
		"on_hire",
		"In stock",
	])("refuses the Copy state %j, which Staff can't pick", async (to) => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});

		await expect(changeState(shop, "1866-XA", to)).rejects.toThrow();

		expect((await openCopy(shop, "1866-XA"))?.copyState.code).toBe("in_stock");
	});
});

/** Removes the Copy with this label. */
function remove(shop: TestShop, copyLabel: string) {
	return shop.call(() => removeCopy({ data: { copyLabel } }));
}

describe("removing a Copy", () => {
	test("removes a Copy added by mistake completely, when it has no Rentals and no notes", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XA" });
		await shop.copy({ title, label: "1866-XB" });

		const page = await openCopy(shop, "1866-XB");
		const removed = await remove(shop, "1866-XB");

		expect(page?.removable).toBe(true);
		expect(removed).toEqual({ removed: true });
		expect(await openCopy(shop, "1866-XB")).toBeNull();
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.copies,
		).toEqual([expect.objectContaining({ copyLabel: "1866-XA" })]);
	});

	test.each<[string, (shop: TestShop, copy: TestCopy) => Promise<unknown>]>([
		[
			"a Rental that's ended",
			async (shop, copy) =>
				shop.rental(await shop.member(), copy, {
					returned_at: new Date("2026-10-14T16:00:00+01:00"),
					ending: "returned",
				}),
		],
		[
			"a Rental that's Out",
			async (shop, copy) => shop.rental(await shop.member(), copy),
		],
		["a note", (shop, copy) => shop.note({ copy })],
	])("keeps a Copy with %s, so Staff retire it instead", async (_, history) => {
		const shop = await testShop();
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await history(shop, copy);

		const page = await openCopy(shop, "1866-XA");
		const removed = await remove(shop, "1866-XA");

		expect(page?.removable).toBe(false);
		expect(removed).toEqual({ removed: false, reason: "hasHistory" });
		expect(await openCopy(shop, "1866-XA")).toEqual(
			expect.objectContaining({ copyLabel: "1866-XA" }),
		);
	});

	test("removes nothing for a label no Copy has", async () => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});

		const removed = await remove(shop, "1866-XB");

		expect(removed).toEqual({ removed: false, reason: "noSuchCopy" });
		expect(await openCopy(shop, "1866-XA")).not.toBeNull();
	});
});
