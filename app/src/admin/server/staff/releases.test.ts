import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { findCopies } from "./counter";
import { memberPage } from "./members";
import {
	addRelease,
	newReleaseChoices,
	removeRelease,
	updateReleaseTerms,
} from "./releases";
import { titlePage } from "./titles";

/** £4 for 3 days, then £2 a day overdue. */
const newTitleTerms = {
	rentalPricePence: 400,
	loanPeriodDays: 3,
	overdueRatePence: 200,
};

/** £3 for 7 days, then £1 a day overdue. */
const backCatalogueTerms = {
	rentalPricePence: 300,
	loanPeriodDays: 7,
	overdueRatePence: 100,
};

describe("the Title page", () => {
	test("lists each Release with its terms, and its Copies with their Copy labels, Copy states, bought dates and screen ratios", async () => {
		const shop = await testShop();
		await shop.format("DVD", "DVD Only");
		await shop.format("BR", "Blu-Ray");
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({
			title,
			format: "DVD",
			label: "1866-XB",
			state: "damaged",
			boughtDate: "2025-06-30",
			screenRatio: "2.35",
		});
		await shop.copy({ title, format: "DVD", label: "1866-XA" });
		await shop.copy({
			title,
			format: "BR",
			label: "1866-A",
			terms: {
				rental_price_pence: 400,
				loan_period_days: 3,
				overdue_rate_pence: 200,
			},
		});

		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 1866 } }),
		);

		expect(page?.releases).toEqual([
			{
				format: { code: "BR", description: "Blu-Ray" },
				terms: newTitleTerms,
				movedToBackCatalogueOn: null,
				copies: [
					{
						copyLabel: "1866-A",
						copyState: "In stock",
						out: null,
						boughtDate: "2026-01-01",
						screenRatio: null,
					},
				],
				newCopies: { boughtDate: "2026-10-15", screenRatio: null },
			},
			{
				format: { code: "DVD", description: "DVD Only" },
				terms: backCatalogueTerms,
				movedToBackCatalogueOn: null,
				copies: [
					{
						copyLabel: "1866-XA",
						copyState: "In stock",
						out: null,
						boughtDate: "2026-01-01",
						screenRatio: null,
					},
					{
						copyLabel: "1866-XB",
						copyState: "Damaged",
						out: null,
						boughtDate: "2025-06-30",
						screenRatio: "2.35",
					},
				],
				newCopies: { boughtDate: "2026-10-15", screenRatio: "2.35" },
			},
		]);
	});

	test("shows a Copy that's Out as Out, with who has it and when it's due, whatever its earlier Rentals", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		const outCopy = await shop.copy({ title, label: "1866-XA" });
		const backCopy = await shop.copy({ title, label: "1866-XB" });
		const neverReturnedCopy = await shop.copy({
			title,
			label: "1866-XC",
			state: "retired",
		});
		const member = await shop.member({
			member_number: 64183,
			forenames: "Anna",
			surname: "Schmidt",
		});
		const earlierMember = await shop.member();
		await shop.rental(earlierMember, outCopy, {
			out_at: new Date("2026-09-26T11:00:00+01:00"),
			due_at: new Date("2026-10-03T11:00:00+01:00"),
			returned_at: new Date("2026-10-03T16:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, outCopy, {
			out_at: new Date("2026-10-10T11:00:00+01:00"),
			due_at: new Date("2026-10-17T11:00:00+01:00"),
		});
		await shop.rental(member, backCopy, {
			returned_at: new Date("2026-10-14T16:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, neverReturnedCopy, { ending: "never_returned" });

		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 1866 } }),
		);

		expect(page?.releases[0]?.copies).toEqual([
			{
				copyLabel: "1866-XA",
				copyState: "In stock",
				boughtDate: "2026-01-01",
				screenRatio: null,
				out: {
					member: {
						memberNumber: 64183,
						forenames: "Anna",
						surname: "Schmidt",
					},
					dueDate: "2026-10-17",
				},
			},
			expect.objectContaining({
				copyLabel: "1866-XB",
				copyState: "In stock",
				out: null,
			}),
			expect.objectContaining({
				copyLabel: "1866-XC",
				copyState: "Retired",
				out: null,
			}),
		]);
	});

	test("shows an imported Release with no rental price or overdue rate on the back-catalogue ones it rents for", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({
			title,
			terms: {
				rental_price_pence: null,
				loan_period_days: 2,
				overdue_rate_pence: null,
			},
		});

		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 1866 } }),
		);

		expect(page?.releases[0]?.terms).toEqual({
			rentalPricePence: 300,
			loanPeriodDays: 2,
			overdueRatePence: 100,
		});
	});
});

describe("adding a Release", () => {
	test("in a Title in the new-Title run starts it on new-Title terms: £4 for 3 days, then £2 a day overdue", async () => {
		const shop = await testShop();
		await shop.format("BR", "Blu-Ray");
		await shop.title({ title_number: 21237 });

		const added = await shop.call(() =>
			addRelease({ data: { titleNumber: 21237, formatCode: "BR" } }),
		);

		expect(added).toEqual({ added: true });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			{
				format: { code: "BR", description: "Blu-Ray" },
				terms: newTitleTerms,
				movedToBackCatalogueOn: null,
				copies: [],
				newCopies: { boughtDate: "2026-10-15", screenRatio: null },
			},
		]);
	});

	test.each([
		[1866, "back-catalogue", backCatalogueTerms],
		[19_999, "back-catalogue", backCatalogueTerms],
		[20_000, "new-Title", newTitleTerms],
		[29_999, "new-Title", newTitleTerms],
		[30_000, "back-catalogue", backCatalogueTerms],
	])("in Title %i starts it on %s terms", async (titleNumber, _, terms) => {
		const shop = await testShop();
		await shop.title({ title_number: titleNumber });
		await shop.format("DVD");

		await shop.call(() =>
			addRelease({ data: { titleNumber, formatCode: "DVD" } }),
		);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber } })))?.releases,
		).toEqual([expect.objectContaining({ terms })]);
	});

	test("refuses a second Release in a Format the Title has, leaving the one it has as it was", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 21237 });
		await shop.copy({ title, format: "DVD", label: "21237-XA" });

		const added = await shop.call(() =>
			addRelease({ data: { titleNumber: 21237, formatCode: "DVD" } }),
		);

		expect(added).toEqual({ added: false, reason: "formatTaken" });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				format: { code: "DVD", description: "DVD" },
				terms: backCatalogueTerms,
				copies: [
					expect.objectContaining({
						copyLabel: "21237-XA",
						copyState: "In stock",
					}),
				],
			}),
		]);
	});

	test("in a Format another Title has adds it", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1866 }) });
		await shop.title({ title_number: 21237 });

		const added = await shop.call(() =>
			addRelease({ data: { titleNumber: 21237, formatCode: "DVD" } }),
		);

		expect(added).toEqual({ added: true });
	});

	test("adds none to a Title number no Title has", async () => {
		const shop = await testShop();
		await shop.format("DVD");

		const added = await shop.call(() =>
			addRelease({ data: { titleNumber: 21237, formatCode: "DVD" } }),
		);

		expect(added).toEqual({ added: false, reason: "noSuchTitle" });
	});

	test("adds none in a Format the shop doesn't have", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 21237 });

		const added = await shop.call(() =>
			addRelease({ data: { titleNumber: 21237, formatCode: "BETAMAX" } }),
		);

		expect(added).toEqual({ added: false, reason: "noSuchFormat" });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([]);
	});
});

describe("the form for adding a Release", () => {
	test("offers the Formats the Title has no Release in, by description, and the terms a new one starts on", async () => {
		const shop = await testShop();
		await shop.format("DVD", "DVD Only");
		await shop.format("BR", "Blu-Ray");
		await shop.format("VHS", "VHS Format");
		await shop.format("4K", "4K");
		await shop.format("LD", null);
		const title = await shop.title({ title_number: 21237 });
		await shop.copy({ title, format: "DVD" });

		const choices = await shop.call(() =>
			newReleaseChoices({ data: { titleNumber: 21237 } }),
		);

		expect(choices).toEqual({
			formats: [
				{ code: "4K", description: "4K" },
				{ code: "BR", description: "Blu-Ray" },
				{ code: "VHS", description: "VHS Format" },
				{ code: "LD", description: null },
			],
			terms: newTitleTerms,
		});
	});

	test("offers back-catalogue terms for a Title outside the new-Title run", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1866 });

		const choices = await shop.call(() =>
			newReleaseChoices({ data: { titleNumber: 1866 } }),
		);

		expect(choices?.terms).toEqual(backCatalogueTerms);
	});

	test("is null for a Title number no Title has", async () => {
		const shop = await testShop();

		expect(
			await shop.call(() => newReleaseChoices({ data: { titleNumber: 1866 } })),
		).toBeNull();
	});
});

describe("editing a Release's terms", () => {
	test("changes its rental price, loan period and overdue rate, which its Copies rent on from then", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD", label: "1866-XA" });
		await shop.copy({ title, format: "BR", label: "1866-A" });

		const updated = await shop.call(() =>
			updateReleaseTerms({
				data: {
					titleNumber: 1866,
					formatCode: "DVD",
					rentalPricePence: 500,
					loanPeriodDays: 2,
					overdueRatePence: 250,
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				format: { code: "BR", description: "BR" },
				terms: backCatalogueTerms,
			}),
			expect.objectContaining({
				format: { code: "DVD", description: "DVD" },
				terms: {
					rentalPricePence: 500,
					loanPeriodDays: 2,
					overdueRatePence: 250,
				},
			}),
		]);
		expect(
			await shop.call(() => findCopies({ data: { labels: "1866-XA" } })),
		).toEqual([
			{
				found: "copy",
				line: expect.objectContaining({
					rentalPricePence: 500,
					dueDate: "2026-10-17",
				}),
			},
		]);
	});

	test("leaves Rentals already Out on the terms they went out with", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 64183 });
		const copy = await shop.copy({
			title: await shop.title({ title_number: 1866 }),
			label: "1866-XA",
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-03T11:00:00+01:00"),
			due_at: new Date("2026-10-10T11:00:00+01:00"),
			rental_price_pence: 300,
			overdue_rate_pence: 100,
		});

		await shop.call(() =>
			updateReleaseTerms({
				data: {
					titleNumber: 1866,
					formatCode: "DVD",
					rentalPricePence: 500,
					loanPeriodDays: 2,
					overdueRatePence: 250,
				},
			}),
		);

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 64183 } }),
		);
		expect(page?.copiesOut).toEqual([
			expect.objectContaining({
				copyLabel: "1866-XA",
				dueDate: "2026-10-10",
				overdueRatePence: 100,
				// 5 days Overdue on 15 Oct: £1 for each day after the first.
				overdue: { days: 5, feePence: 400 },
			}),
		]);
	});

	test.each([
		["a rental price of £0", { rentalPricePence: 0 }],
		["a negative rental price", { rentalPricePence: -300 }],
		["a loan period of 0 days", { loanPeriodDays: 0 }],
		["a loan period over a year", { loanPeriodDays: 366 }],
		["part of a day's loan period", { loanPeriodDays: 2.5 }],
		["an overdue rate of £0", { overdueRatePence: 0 }],
	])("refuses %s, changing nothing", async (_, refused) => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1866 }) });

		await expect(
			shop.call(() =>
				updateReleaseTerms({
					data: {
						titleNumber: 1866,
						formatCode: "DVD",
						rentalPricePence: 500,
						loanPeriodDays: 2,
						overdueRatePence: 250,
						...refused,
					},
				}),
			),
		).rejects.toThrow();

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases[0]?.terms,
		).toEqual(backCatalogueTerms);
	});

	test("changes nothing for a Format the Title has no Release in", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD" });
		await shop.copy({ title: await shop.title(), format: "BR" });

		const updated = await shop.call(() =>
			updateReleaseTerms({
				data: {
					titleNumber: 1866,
					formatCode: "BR",
					rentalPricePence: 500,
					loanPeriodDays: 2,
					overdueRatePence: 250,
				},
			}),
		);

		expect(updated).toEqual({ updated: false, reason: "noSuchRelease" });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				format: { code: "DVD", description: "DVD" },
				terms: backCatalogueTerms,
			}),
		]);
	});
});

describe("removing a Release", () => {
	test("removes a Release with no Copies, so its Format can be picked for a new one", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "DVD" });
		await shop.release(title, "BR");

		const removed = await shop.call(() =>
			removeRelease({ data: { titleNumber: 1866, formatCode: "BR" } }),
		);

		expect(removed).toEqual({ removed: true });
		expect(
			(
				await shop.call(() => titlePage({ data: { titleNumber: 1866 } }))
			)?.releases.map((release) => release.format.code),
		).toEqual(["DVD"]);
		expect(
			(
				await shop.call(() =>
					newReleaseChoices({ data: { titleNumber: 1866 } }),
				)
			)?.formats,
		).toEqual([{ code: "BR", description: "BR" }]);
	});

	test.each([
		["in stock", "in_stock"],
		["Retired", "retired"],
	])("keeps a Release with a Copy %s", async (_, state) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, format: "BR", label: "1866-A", state });

		const removed = await shop.call(() =>
			removeRelease({ data: { titleNumber: 1866, formatCode: "BR" } }),
		);

		expect(removed).toEqual({ removed: false, reason: "hasCopies" });
		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				format: { code: "BR", description: "BR" },
				copies: [expect.objectContaining({ copyLabel: "1866-A" })],
			}),
		]);
	});

	test("removes nothing for a Format the Title has no Release in", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.release(title, "DVD");
		await shop.release(await shop.title(), "BR");

		const removed = await shop.call(() =>
			removeRelease({ data: { titleNumber: 1866, formatCode: "BR" } }),
		);

		expect(removed).toEqual({ removed: false, reason: "noSuchRelease" });
		expect(
			(
				await shop.call(() => titlePage({ data: { titleNumber: 1866 } }))
			)?.releases.map((release) => release.format.code),
		).toEqual(["DVD"]);
	});
});
