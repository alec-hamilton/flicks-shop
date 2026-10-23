// What a Title's page shows of its Releases and their Copies, and of adding Copies to one: pure,
// so its tests run it without a page.

import { type CopyStateCode, parseCopyCount } from "#/admin/lib/copyDetails";
import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import {
	backCatalogueTerms,
	newTitleTerms,
} from "#/admin/server/staff/rentalTerms";

/** Which of the shop's usual terms a Release rents on. */
export type TermsKind = "newTitle" | "backCatalogue";

/**
 * Which of the shop's usual terms a Release's terms are: new-Title terms or back-catalogue terms,
 * or null for terms of its own.
 */
export function termsKind(terms: ReleaseTerms): TermsKind | null {
	if (sameTerms(terms, newTitleTerms)) {
		return "newTitle";
	}
	if (sameTerms(terms, backCatalogueTerms)) {
		return "backCatalogue";
	}
	return null;
}

function sameTerms(one: ReleaseTerms, other: ReleaseTerms): boolean {
	return (
		one.rentalPricePence === other.rentalPricePence &&
		one.loanPeriodDays === other.loanPeriodDays &&
		one.overdueRatePence === other.overdueRatePence
	);
}

/** The Copy state codes by their descriptions, as the transform writes them. */
const copyStateCodes = new Map<string, CopyStateCode>([
	["In stock", "in_stock"],
	["Damaged", "damaged"],
	["Missing", "missing"],
	["Stolen", "stolen"],
	["Retired", "retired"],
]);

/**
 * The code of a Copy state as Staff read it, as the transform describes them, or null for a
 * description it doesn't write. A Title's page has its Copies' Copy states by description only.
 */
export function copyStateCodeNamed(description: string): CopyStateCode | null {
	return copyStateCodes.get(description) ?? null;
}

/** A Release's Copies as its Title's page lists them: in the order given, Retired ones last. */
export function copiesInListOrder<Copy extends { copyState: string }>(
	copies: Copy[],
): Copy[] {
	const retired = (copy: Copy) =>
		copyStateCodeNamed(copy.copyState) === "retired";
	return [
		...copies.filter((copy) => !retired(copy)),
		...copies.filter(retired),
	];
}

/**
 * What the button adding Copies says, by how many are typed: Add 3 Copies, Add 1 Copy, or Add
 * Copies while what's typed isn't a number of them.
 */
export function addCopiesButtonText(typed: string): string {
	const count = parseCopyCount(typed);
	if (count === null) {
		return "Add Copies";
	}
	return count === 1 ? "Add 1 Copy" : `Add ${count} Copies`;
}
