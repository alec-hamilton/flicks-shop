import type { TestShop } from "#/admin/testing/shop";

/**
 * The details of a Title being added, as the Title form sends them, with every one it needs
 * filled in: made in 1949, Certificate PG, 3 stars, a Review, 104 minutes long, English (GB) as its
 * main Language, in the first Category in the test's database, and made in Britain (GB). It has no
 * alternative title or spellings. The test adds what they pick from (`choices`) unless a Title it
 * adds has them.
 */
export const titleDetails = {
	name: "Made-Up Film",
	alternativeTitle: null,
	alternativeSpellings: null,
	yearMade: 1949,
	certificationCode: "PG",
	rating: 3,
	review: "A made-up Review.",
	runningTimeMinutes: 104,
	mainLanguageCode: "GB",
	categoryIds: [1],
	countryCodes: ["GB"],
	tmdbMatch: null,
};

/** Adds what `titleDetails` picks from: Certificate PG, English, Drama as Category 1, and Britain. */
export async function choices(shop: TestShop) {
	await shop.certification("PG", "Parental guidance");
	await shop.language("GB", "English");
	await shop.category("Drama");
	await shop.country("GB", "Britain");
}
