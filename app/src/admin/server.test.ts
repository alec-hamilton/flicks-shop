import { readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { expect, test, vi } from "vitest";
import { titlePage } from "#/admin/server/staff/titles";
import { testNow, testShop } from "#/admin/testing/shop";
import worker from "./server";

// The Workers runtime's module, which only the Worker has. Requests read their bindings from it,
// and none are made here.
vi.mock("cloudflare:workers", () => ({ env: {} }));

/** The Worker's cron triggers, as app/wrangler.jsonc sets them. */
async function crons(): Promise<string[]> {
	const file = path.resolve(import.meta.dirname, "../../wrangler.jsonc");
	const { config, error } = ts.parseConfigFileTextToJson(
		file,
		await readFile(file, "utf8"),
	);
	if (error) {
		throw new Error(`Can't read ${file}.`);
	}
	return config.triggers?.crons ?? [];
}

test("the Worker has one trigger, once a week", async () => {
	expect(await crons()).toEqual([
		expect.stringMatching(/^\d+ \d+ \* \* [A-Z]{3}$/),
	]);
});

test("the weekly trigger moves Releases on dearer terms to back-catalogue terms", async () => {
	const shop = await testShop();
	const title = await shop.title({ title_number: 21237 });
	await shop.copy({
		title,
		boughtDate: "2026-04-15",
		terms: {
			rental_price_pence: 400,
			loan_period_days: 3,
			overdue_rate_pence: 200,
		},
	});

	await worker.scheduled({ scheduledTime: testNow.getTime() }, shop.env);

	expect(
		(await shop.call(() => titlePage({ data: { titleNumber: 21237 } })))
			?.releases,
	).toEqual([
		expect.objectContaining({
			terms: {
				rentalPricePence: 300,
				loanPeriodDays: 7,
				overdueRatePence: 100,
			},
			movedToBackCatalogueOn: "2026-10-15",
		}),
	]);
});
