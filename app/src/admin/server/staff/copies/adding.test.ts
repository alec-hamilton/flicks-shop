import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { addCopies } from "../copies";
import { findCopies } from "../counter";
import { titlePage } from "../titles";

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
