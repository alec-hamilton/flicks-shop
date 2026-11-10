import { describe, expect, test } from "vitest";
import { serverFunctionsIn } from "#/admin/testing/serverFunctions";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { defaultBrowse } from "./lib/browse";

/**
 * Every module of the public website, by path, but its tests and the Worker's entry, which imports
 * the Workers runtime's own module and defines no server function.
 */
const modules = import.meta.glob<Record<string, unknown>>(
	[
		"/src/public/**/*.{ts,tsx}",
		"!/src/public/**/*.test.ts",
		"!/src/public/server.ts",
	],
	{ eager: true },
);

/**
 * Every server function the public website exports, found in its modules, so a public function
 * added later is called here without listing it.
 */
const publicFunctions = serverFunctionsIn(modules);

/**
 * The shop's private data, which no public function may give away: each piece is a marker, a value
 * nothing public has, so a response carrying one, in any case, has leaked it.
 */
const markers = {
	memberNumber: 7_301_001,
	memberForenames: "canary-member-forenames",
	memberSurname: "canary-member-surname",
	memberAddress: "canary-member-address",
	memberHomePhone: "canary-member-home-phone",
	memberWorkPhone: "canary-member-work-phone",
	memberMobilePhone: "canary-member-mobile-phone",
	memberEmail: "canary-member@example.com",
	memberSpecialTerms: 7_301_002,
	rentalPrice: 7_301_003,
	rentalOverdueRate: 7_301_004,
	importedRentalCopyLabel: "CANARY-IMPORTED-RENTAL-LABEL",
	memberNote: "canary-member-note",
	rentalNote: "canary-rental-note",
	copyNote: "canary-copy-note",
	balanceEntryAmount: 7_301_005,
	balanceEntryNote: "canary-balance-entry-note",
	staffEmail: "canary-staff@example.com",
	staffName: "canary-staff-name",
	staffNote: "canary-staff-note",
	copyLabel: "CANARY-COPY-LABEL",
	hiddenCopyLabel: "CANARY-HIDDEN-COPY-LABEL",
	purchasePrice: 7_301_006,
	supplierInvoiceReference: "canary-supplier-invoice-reference",
};

/** The Title the canary shop rents, and a Title number merged into it. */
const canaryTitle = { titleNumber: 1234, mergedTitleNumber: 5678 };

/** The Person credited on it. */
const canaryPersonId = 4321;

/**
 * What to call each public function with on the canary shop, by the name the function is found
 * under: each call's `data`. Closed by default, so a public function added later fails here until
 * it has an entry. Each call should answer with something, so its response has the chance to leak.
 */
const calls: Record<string, unknown[]> = {
	"browsePage in /src/public/server/browse.ts": [
		defaultBrowse,
		{ ...defaultBrowse, languageCode: "ENG", sort: "runtime_asc" },
	],
	"homePage in /src/public/server/home.ts": [undefined],
	"titlePage in /src/public/server/titles.ts": [
		{ titleNumber: canaryTitle.titleNumber },
		{ titleNumber: canaryTitle.mergedTitleNumber },
	],
	"sitemapTitleNumbers in /src/public/server/titles.ts": [undefined],
	"personPage in /src/public/server/people.ts": [{ personId: canaryPersonId }],
	"searchCatalogue in /src/public/server/search.ts": [
		{ query: "third man" },
		{ query: "made-up person" },
	],
};

/**
 * A shop whose private data all carries the markers: a Member, their Rentals, notes and Balance
 * entries, Staff and their notes, and its Copies' labels, purchase prices and supplier invoice
 * references. Its one Title is publicly visible, with everything a Title has, has a merged Title
 * number, and is a Featured Title. It has news, with a button, and a Featured item.
 */
async function canaryShop(): Promise<TestShop> {
	const shop = await testShop();
	await shop.language("ENG", "English");
	const title = await shop.title(
		{
			title_number: canaryTitle.titleNumber,
			name: "The Third Man",
			alternative_title: "Der dritte Mann",
			certification_code: "PG",
			rating: 5,
			description: "Pulp novelist Holly Martins arrives in Vienna.",
			tmdb_poster_path: "/third-man.jpg",
			all_time_rental_count: 412,
		},
		{ mainLanguage: "ENG", categories: ["Film Noir"] },
	);
	await shop.mergedTitle(canaryTitle.mergedTitleNumber, title);
	await shop.credit(title, await shop.person({ id: canaryPersonId }), {
		role_id: 1,
	});
	const copy = await shop.copy({
		title,
		label: markers.copyLabel,
		boughtPricePence: markers.purchasePrice,
		supplierInvoiceReference: markers.supplierInvoiceReference,
	});
	await shop.copy({
		title,
		format: "BLU",
		label: markers.hiddenCopyLabel,
		hidden: true,
		boughtPricePence: markers.purchasePrice,
		supplierInvoiceReference: markers.supplierInvoiceReference,
	});
	const member = await shop.member({
		member_number: markers.memberNumber,
		forenames: markers.memberForenames,
		surname: markers.memberSurname,
		address: markers.memberAddress,
		home_phone: markers.memberHomePhone,
		work_phone: markers.memberWorkPhone,
		mobile_phone: markers.memberMobilePhone,
		email: markers.memberEmail,
		special_terms_pence: markers.memberSpecialTerms,
	});
	const rental = await shop.rental(member, copy, {
		rental_price_pence: markers.rentalPrice,
		overdue_rate_pence: markers.rentalOverdueRate,
	});
	await shop.importedRental(member, title, {
		copy_label: markers.importedRentalCopyLabel,
		rental_price_pence: markers.rentalPrice,
		overdue_rate_pence: markers.rentalOverdueRate,
	});
	await shop.note({ member }, { text: markers.memberNote });
	await shop.note({ rental }, { text: markers.rentalNote });
	await shop.note({ copy }, { text: markers.copyNote });
	await shop.balanceEntry(member, markers.balanceEntryAmount, {
		note: markers.balanceEntryNote,
	});
	await shop.staff(markers.staffEmail, { name: markers.staffName });
	await shop.staffNote({ text: markers.staffNote });
	await shop.newsItem({
		button_title: "Book a seat",
		button_link: "https://20thcenturyflicks.as.me",
	});
	await shop.featuredItem();
	await shop.featuredTitle(title);
	return shop;
}

/** The markers a response carries, whatever their case, wherever they are in it. */
function markersIn(response: unknown): string[] {
	const text = JSON.stringify(response ?? null).toLowerCase();
	return Object.values(markers)
		.map(String)
		.filter((marker) => text.includes(marker.toLowerCase()));
}

test("finds a marker anywhere in a response, a number or text in any case", () => {
	expect(
		markersIn({
			title: { releases: [{ copies: [{ price: markers.purchasePrice }] }] },
			heading: markers.memberSurname.toUpperCase(),
		}),
	).toEqual([markers.memberSurname, String(markers.purchasePrice)]);
});

test("has what to call each public function with, and nothing more", () => {
	expect(Object.keys(calls).sort()).toEqual(
		publicFunctions.map(({ label }) => label).sort(),
	);
});

describe.each(publicFunctions)("$label", ({ label, serverFunction }) => {
	test("gives away nothing private", async () => {
		const shop = await canaryShop();

		expect(calls, `${label} has nothing to call it with`).toHaveProperty([
			label,
		]);
		for (const data of calls[label] ?? []) {
			const response = await shop.callAsVisitor(() => serverFunction({ data }));

			expect(response, `${label} answered nothing`).not.toBeNull();
			expect(markersIn(response)).toEqual([]);
		}
	});
});
