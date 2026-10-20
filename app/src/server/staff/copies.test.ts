import { describe, expect, test } from "vitest";
import { type TestCopy, type TestShop, testShop } from "#/testing/shop";
import { addCopies, changeCopyState, copyPage, removeCopy } from "./copies";
import { findCopies } from "./counter";
import { titlePage } from "./titles";

/** Adds Copies to the Title's Release in the Format: one, bought today, with no screen ratio, unless said otherwise. */
function add(
	shop: TestShop,
	{
		titleNumber,
		formatCode = "DVD",
		count = 1,
		boughtDate = "2026-10-15",
		screenRatio = null,
	}: {
		titleNumber: number;
		formatCode?: string;
		count?: number;
		boughtDate?: string;
		screenRatio?: string | null;
	},
) {
	return shop.call(() =>
		addCopies({
			data: { titleNumber, formatCode, count, boughtDate, screenRatio },
		}),
	);
}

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

describe("adding Copies", () => {
	test("gives a Title's first DVD Copy the label XA, in stock and ready to rent", async () => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 21237 }), "DVD");

		const added = await add(shop, { titleNumber: 21237 });

		expect(added).toEqual({ added: true, copyLabels: ["21237-XA"] });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases[0]?.copies,
		).toEqual([
			expect.objectContaining({
				copyLabel: "21237-XA",
				copyState: "In stock",
				out: null,
			}),
		]);
		expect(
			await shop.call(() => findCopies({ data: { labels: "21237-XA" } })),
		).toEqual([
			{
				found: "copy",
				line: expect.objectContaining({ copyLabel: "21237-XA" }),
			},
		]);
	});

	test.each([
		"BR",
		"VHS",
	])("gives a Title's first %s Copy the label A", async (formatCode) => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 21237 }), formatCode);

		const added = await add(shop, { titleNumber: 21237, formatCode });

		expect(added).toEqual({ added: true, copyLabels: ["21237-A"] });
	});

	test("continues after the highest label ever used, Retired Copies' included, never filling a gap", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XA" });
		await shop.copy({ title, label: "1866-XC", state: "retired" });
		await shop.copy({ title, format: "BR", label: "1866-B", state: "retired" });

		const dvds = await add(shop, { titleNumber: 1866, count: 3 });
		const blurays = await add(shop, {
			titleNumber: 1866,
			formatCode: "BR",
			count: 2,
		});

		expect(dvds).toEqual({
			added: true,
			copyLabels: ["1866-XD", "1866-XE", "1866-XF"],
		});
		expect(blurays).toEqual({ added: true, copyLabels: ["1866-C", "1866-D"] });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				format: { code: "BR", description: "BR" },
				copies: [
					expect.objectContaining({
						copyLabel: "1866-B",
						copyState: "Retired",
					}),
					expect.objectContaining({
						copyLabel: "1866-C",
						copyState: "In stock",
					}),
					expect.objectContaining({
						copyLabel: "1866-D",
						copyState: "In stock",
					}),
				],
			}),
			expect.objectContaining({
				format: { code: "DVD", description: "DVD" },
				copies: [
					expect.objectContaining({
						copyLabel: "1866-XA",
						copyState: "In stock",
					}),
					expect.objectContaining({
						copyLabel: "1866-XC",
						copyState: "Retired",
					}),
					expect.objectContaining({
						copyLabel: "1866-XD",
						copyState: "In stock",
					}),
					expect.objectContaining({
						copyLabel: "1866-XE",
						copyState: "In stock",
					}),
					expect.objectContaining({
						copyLabel: "1866-XF",
						copyState: "In stock",
					}),
				],
			}),
		]);
	});

	test("rolls the DVD sequence over from XZ to YA, and on from YZ to ZA", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XY" });

		const first = await add(shop, { titleNumber: 1866, count: 3 });
		await shop.copy({ title, label: "1866-YZ" });
		const second = await add(shop, { titleNumber: 1866 });

		expect(first).toEqual({
			added: true,
			copyLabels: ["1866-XZ", "1866-YA", "1866-YB"],
		});
		expect(second).toEqual({ added: true, copyLabels: ["1866-ZA"] });
	});

	test("runs the plain sequence on through X, Y and Z to AA", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "VHS", label: "1866-W" });

		const added = await add(shop, {
			titleNumber: 1866,
			formatCode: "VHS",
			count: 4,
		});

		expect(added).toEqual({
			added: true,
			copyLabels: ["1866-X", "1866-Y", "1866-Z", "1866-AA"],
		});
	});

	test("runs the plain sequence on from AZ to BA, and from VZ to WA", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "BR", label: "1866-AZ" });

		const first = await add(shop, { titleNumber: 1866, formatCode: "BR" });
		await shop.copy({ title, format: "BR", label: "1866-VZ" });
		const second = await add(shop, { titleNumber: 1866, formatCode: "BR" });

		expect(first).toEqual({ added: true, copyLabels: ["1866-BA"] });
		expect(second).toEqual({ added: true, copyLabels: ["1866-WA"] });
	});

	test.each([
		["DVD", "1866-ZZ"],
		// Never on to XA, which is the DVD sequence's.
		["BR", "1866-WZ"],
	])("refuses a %s Copy once its sequence has no label left after %s", async (formatCode, last) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: formatCode, label: last });

		const added = await add(shop, { titleNumber: 1866, formatCode });

		expect(added).toEqual({
			added: false,
			reason: "noLabelsLeft",
			labelsLeft: 0,
		});
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.copies,
		).toEqual([expect.objectContaining({ copyLabel: last })]);
	});

	test("adds none of several Copies when their sequence has labels left for only some", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-ZW", state: "retired" });

		const added = await add(shop, { titleNumber: 1866, count: 4 });

		expect(added).toEqual({
			added: false,
			reason: "noLabelsLeft",
			labelsLeft: 3,
		});
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.copies,
		).toEqual([expect.objectContaining({ copyLabel: "1866-ZW" })]);
	});

	test("continues DVD and other Formats each in their own sequence, which every other Format shares", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD", label: "1866-XA" });
		await shop.copy({ title, format: "DVD", label: "1866-XB" });
		await shop.copy({ title, format: "VHS", label: "1866-A" });
		await shop.copy({ title, format: "VHS", label: "1866-B" });
		await shop.copy({ title, format: "BR", label: "1866-C" });

		const dvd = await add(shop, { titleNumber: 1866, formatCode: "DVD" });
		const vhs = await add(shop, { titleNumber: 1866, formatCode: "VHS" });
		const bluray = await add(shop, { titleNumber: 1866, formatCode: "BR" });

		expect([dvd, vhs, bluray]).toEqual([
			{ added: true, copyLabels: ["1866-XC"] },
			{ added: true, copyLabels: ["1866-D"] },
			{ added: true, copyLabels: ["1866-E"] },
		]);
	});

	test("counts an imported label in the sequence its suffix is in, whatever its Copy's Format", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD", label: "1866-F" });
		await shop.copy({ title, format: "VHS", label: "1866-XD" });

		const dvd = await add(shop, { titleNumber: 1866, formatCode: "DVD" });
		const vhs = await add(shop, { titleNumber: 1866, formatCode: "VHS" });

		expect([dvd, vhs]).toEqual([
			{ added: true, copyLabels: ["1866-XE"] },
			{ added: true, copyLabels: ["1866-G"] },
		]);
	});

	test("doesn't count imported labels that fit neither sequence", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 3597 });
		await shop.copy({ title, format: "DVD", label: "3597-XXA" });
		await shop.copy({ title, format: "VHS", label: "3597-2" });

		const dvd = await add(shop, { titleNumber: 3597, formatCode: "DVD" });
		const vhs = await add(shop, { titleNumber: 3597, formatCode: "VHS" });

		expect([dvd, vhs]).toEqual([
			{ added: true, copyLabels: ["3597-XA"] },
			{ added: true, copyLabels: ["3597-A"] },
		]);
	});

	test("never takes a label with the Title number that another Title's Copy has", async () => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 1866 }), "DVD");
		await shop.copy({
			title: await shop.title({ title_number: 1867 }),
			label: "1866-XA",
		});

		const added = await add(shop, { titleNumber: 1866 });

		expect(added).toEqual({ added: true, copyLabels: ["1866-XB"] });
	});

	test("never takes the label of a Copy no longer in the catalogue that a Rental records, however legacy wrote it", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, label: "1866-XA" });
		await shop.release(title, "VHS");
		const member = await shop.member();
		await shop.importedRental(member, title, { copy_label: "1866-XC" });
		// The 1997–2001 system wrote Copy labels in lower case.
		await shop.importedRental(member, title, {
			copy_label: "1866-d",
			provenance: "legacy_pre_2001",
		});

		const dvd = await add(shop, { titleNumber: 1866 });
		const vhs = await add(shop, { titleNumber: 1866, formatCode: "VHS" });

		expect([dvd, vhs]).toEqual([
			{ added: true, copyLabels: ["1866-XD"] },
			{ added: true, copyLabels: ["1866-E"] },
		]);
	});

	test("saves the bought date and screen ratio given, on each Copy", async () => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 1866 }), "DVD");

		await add(shop, {
			titleNumber: 1866,
			count: 2,
			boughtDate: "2026-09-30",
			screenRatio: "1.78",
		});

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.copies,
		).toEqual([
			expect.objectContaining({
				copyLabel: "1866-XA",
				boughtDate: "2026-09-30",
				screenRatio: "1.78",
			}),
			expect.objectContaining({
				copyLabel: "1866-XB",
				boughtDate: "2026-09-30",
				screenRatio: "1.78",
			}),
		]);
	});

	test("takes Copies bought today in Bristol, by the shop's clock, though it's yesterday by UTC", async () => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 1866 }), "DVD");

		const added = await shop.call(
			() =>
				addCopies({
					data: {
						titleNumber: 1866,
						formatCode: "DVD",
						count: 1,
						boughtDate: "2026-10-16",
						screenRatio: null,
					},
				}),
			{ now: new Date("2026-10-15T23:30:00Z") },
		);

		expect(added).toEqual({ added: true, copyLabels: ["1866-XA"] });
	});

	test("gives Copies added at the same time to one Title labels of their own", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.release(title, "BR");
		await shop.release(title, "VHS");

		const added = await Promise.all([
			add(shop, { titleNumber: 1866, formatCode: "BR", count: 2 }),
			add(shop, { titleNumber: 1866, formatCode: "VHS", count: 2 }),
		]);

		expect(
			added.flatMap((copies) => (copies.added ? copies.copyLabels : [])).sort(),
		).toEqual(["1866-A", "1866-B", "1866-C", "1866-D"]);
	});

	test("adds none to a Format the Title has no Release in", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD" });
		await shop.copy({ title: await shop.title(), format: "BR" });

		const added = await add(shop, { titleNumber: 1866, formatCode: "BR" });

		expect(added).toEqual({ added: false, reason: "noSuchRelease" });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({ format: { code: "DVD", description: "DVD" } }),
		]);
	});

	test("adds none to a Title number no Title has", async () => {
		const shop = await testShop();
		await shop.format("DVD");

		const added = await add(shop, { titleNumber: 1866 });

		expect(added).toEqual({ added: false, reason: "noSuchRelease" });
	});

	test.each([
		["no Copies", { count: 0 }],
		["more than 20 Copies at once", { count: 21 }],
		["part of a Copy", { count: 1.5 }],
		["a bought date that isn't a day", { boughtDate: "2026-02-30" }],
		["a bought date after today", { boughtDate: "2026-10-16" }],
		["a screen ratio of 0", { screenRatio: "0" }],
		["a screen ratio that isn't a number", { screenRatio: "wide" }],
		["a screen ratio to 3 decimal places", { screenRatio: "1.855" }],
		["a screen ratio of 1000", { screenRatio: "1000" }],
	])("refuses %s, adding none", async (_, refused) => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 1866 }), "DVD");

		await expect(
			add(shop, { titleNumber: 1866, ...refused }),
		).rejects.toThrow();

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.copies,
		).toEqual([]);
	});
});

describe("new Copies", () => {
	test("start bought today, with the screen ratio of the Copy last added to their Release that has one", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({
			title,
			boughtDate: "2026-03-01",
			screenRatio: "1.85",
		});
		// Added after the first, though bought before it.
		await shop.copy({
			title,
			boughtDate: "2025-01-01",
			screenRatio: "2.35",
		});
		await shop.copy({ title, boughtDate: "2026-05-01", screenRatio: null });
		await shop.copy({
			title,
			format: "BR",
			boughtDate: "2026-09-01",
			screenRatio: "2.39",
		});
		await shop.release(title, "VHS");

		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 1866 } }),
		);

		expect(
			page?.releases.map(({ format, newCopies }) => [format.code, newCopies]),
		).toEqual([
			["BR", { boughtDate: "2026-10-15", screenRatio: "2.39" }],
			["DVD", { boughtDate: "2026-10-15", screenRatio: "2.35" }],
			["VHS", { boughtDate: "2026-10-15", screenRatio: null }],
		]);
	});

	test("start bought on the day it is in Bristol", async () => {
		const shop = await testShop();
		await shop.release(await shop.title({ title_number: 1866 }), "DVD");

		const page = await shop.call(
			() => titlePage({ data: { titleNumber: 1866 } }),
			// Half past midnight on the 16th in Bristol.
			{ now: new Date("2026-10-15T23:30:00Z") },
		);

		expect(page?.releases[0]?.newCopies.boughtDate).toBe("2026-10-16");
	});

	test("start with the screen ratio Staff gave the last ones added, whenever those were bought", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, boughtDate: "2026-03-01", screenRatio: "2.35" });

		await add(shop, {
			titleNumber: 1866,
			boughtDate: "2026-01-10",
			screenRatio: "1.85",
		});

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.newCopies,
		).toEqual({ boughtDate: "2026-10-15", screenRatio: "1.85" });
	});
});
