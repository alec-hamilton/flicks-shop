import { websiteUrl } from "./shop";
import { staticPages } from "./staticPages";

/**
 * sitemap.xml's text, given the publicly visible Titles' numbers: the home page, browse, the static
 * pages and those Titles' pages, so search engines find the catalogue. Person pages are left out,
 * as they're thin, and so are last modified times. No address has a character XML escapes.
 */
export function sitemapXml(titleNumbers: number[]): string {
	const paths = [
		"/",
		"/browse",
		...staticPages,
		...titleNumbers.map((titleNumber) => `/movie/${titleNumber}`),
	];
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...paths.map((path) => `<url><loc>${websiteUrl}${path}</loc></url>`),
		"</urlset>",
		"",
	].join("\n");
}
