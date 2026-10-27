import type { CatalogueDatabase } from "../connection";

/** The Title numbers of the publicly visible Titles, whose pages the sitemap lists, in order. */
export async function sitemapTitleNumbers(
	db: CatalogueDatabase,
): Promise<number[]> {
	const titles = await db
		.selectFrom("title")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.where("title_visibility.publicly_visible", "=", true)
		.select("title.title_number")
		.orderBy("title.title_number")
		.execute();
	return titles.map((title) => title.title_number);
}
