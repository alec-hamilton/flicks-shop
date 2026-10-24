import { describe, expect, test } from "vitest";
import { testNow, testShop } from "#/admin/testing/shop";
import { moveToBackCatalogueTerms } from "./backCatalogueMove.server";
import { memberPage } from "./members";
import { updateReleaseTerms } from "./releases";
import { titlePage } from "./titles";

/** New-Title terms as a Release's columns hold them: £4 for 3 days, then £2 a day overdue. */
const newTitleTermColumns = {
	rental_price_pence: 400,
	loan_period_days: 3,
	overdue_rate_pence: 200,
};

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

describe("the weekly move to back-catalogue terms", () => {
	test("moves a Release on dearer terms 6 months to the day after its first Copy was bought, recording the day", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 21237 });
		await shop.copy({
			title,
			boughtDate: "2026-09-01",
			terms: newTitleTermColumns,
		});
		await shop.copy({ title, boughtDate: "2026-04-15", state: "retired" });

		await moveToBackCatalogueTerms(shop.env, testNow);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				terms: backCatalogueTerms,
				movedToBackCatalogueOn: "2026-10-15",
			}),
		]);
	});

	test("leaves a Release whose first Copy was bought a day short of 6 months ago", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 21237 });
		await shop.copy({
			title,
			boughtDate: "2026-04-16",
			terms: newTitleTermColumns,
		});

		await moveToBackCatalogueTerms(shop.env, testNow);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				terms: newTitleTerms,
				movedToBackCatalogueOn: null,
			}),
		]);
	});

	test("moves a Release only once, so one Staff put back on dearer terms stays on them", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 21237 });
		await shop.copy({
			title,
			boughtDate: "2026-04-15",
			terms: newTitleTermColumns,
		});
		await moveToBackCatalogueTerms(shop.env, testNow);
		await shop.call(() =>
			updateReleaseTerms({
				data: { titleNumber: 21237, formatCode: "DVD", ...newTitleTerms },
			}),
		);

		await moveToBackCatalogueTerms(
			shop.env,
			new Date("2026-10-22T05:00:00+01:00"),
		);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				terms: newTitleTerms,
				movedToBackCatalogueOn: "2026-10-15",
			}),
		]);
	});

	test.each([
		[
			"back-catalogue terms",
			{ rental_price_pence: 300, loan_period_days: 7, overdue_rate_pence: 100 },
			backCatalogueTerms,
		],
		[
			"the back-catalogue price for 2 days, as some imported ones have",
			{ rental_price_pence: 300, loan_period_days: 2, overdue_rate_pence: 100 },
			{ rentalPricePence: 300, loanPeriodDays: 2, overdueRatePence: 100 },
		],
		[
			"a rental price below the back-catalogue one",
			{ rental_price_pence: 150, loan_period_days: 7, overdue_rate_pence: 50 },
			{ rentalPricePence: 150, loanPeriodDays: 7, overdueRatePence: 50 },
		],
		[
			"no rental price, as some imported ones have",
			{
				rental_price_pence: null,
				loan_period_days: 2,
				overdue_rate_pence: null,
			},
			{ rentalPricePence: 300, loanPeriodDays: 2, overdueRatePence: 100 },
		],
	])("leaves alone a Release with %s", async (_, columns, terms) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1866 });
		await shop.copy({ title, boughtDate: "2004-03-01", terms: columns });

		await moveToBackCatalogueTerms(shop.env, testNow);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 1866 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({ terms, movedToBackCatalogueOn: null }),
		]);
	});

	test.each([
		["no Copies", []],
		["only Copies the old system recorded no bought date for", [null, null]],
	])("leaves alone a Release with %s, as it has no first Copy to count from", async (_, boughtDates) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 21237 });
		await shop.release(title, "DVD", newTitleTermColumns);
		for (const boughtDate of boughtDates) {
			await shop.copy({ title, boughtDate });
		}

		await moveToBackCatalogueTerms(shop.env, testNow);

		expect(
			(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
				?.releases,
		).toEqual([
			expect.objectContaining({
				terms: newTitleTerms,
				movedToBackCatalogueOn: null,
			}),
		]);
	});

	test("leaves the Rentals of a moved Release already Out on the terms they went out with", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 64183 });
		const copy = await shop.copy({
			title: await shop.title({ title_number: 21237 }),
			label: "21237-XA",
			boughtDate: "2026-04-15",
			terms: newTitleTermColumns,
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-14T11:00:00+01:00"),
			due_at: new Date("2026-10-17T11:00:00+01:00"),
			rental_price_pence: 400,
			overdue_rate_pence: 200,
		});

		await moveToBackCatalogueTerms(shop.env, testNow);

		const page = await shop.call(
			() => memberPage({ data: { memberNumber: 64183 } }),
			{ now: new Date("2026-10-20T14:30:00+01:00") },
		);
		expect(page?.copiesOut).toEqual([
			expect.objectContaining({
				copyLabel: "21237-XA",
				dueDate: "2026-10-17",
				overdueRatePence: 200,
				// 3 days Overdue on 20 Oct: £2 for each day after the first.
				overdue: { days: 3, feePence: 400 },
			}),
		]);
	});
});
