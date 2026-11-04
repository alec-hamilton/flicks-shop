import { describe, expect, test } from "vitest";
import { sitemapXml } from "./sitemap";

/** The addresses sitemap.xml's text lists, in order. */
function addresses(text: string) {
	return [...text.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, address]) => address);
}

describe("sitemap.xml", () => {
	test("lists the home page, browse, the seven static pages and each Title's page, by their full addresses", () => {
		expect(addresses(sitemapXml([1001, 2002]))).toEqual([
			"https://20thcenturyflicks.co.uk/",
			"https://20thcenturyflicks.co.uk/browse",
			"https://20thcenturyflicks.co.uk/cinemas",
			"https://20thcenturyflicks.co.uk/contact",
			"https://20thcenturyflicks.co.uk/about/the-shop",
			"https://20thcenturyflicks.co.uk/about/faqs",
			"https://20thcenturyflicks.co.uk/rentals/rent-locally",
			"https://20thcenturyflicks.co.uk/rentals/rent-by-post",
			"https://20thcenturyflicks.co.uk/privacy",
			"https://20thcenturyflicks.co.uk/movie/1001",
			"https://20thcenturyflicks.co.uk/movie/2002",
		]);
	});

	test("is a sitemap of the sitemaps.org protocol, each address with no last modified time", () => {
		const text = sitemapXml([1001]);

		expect(text.split("\n").slice(0, 2)).toEqual([
			'<?xml version="1.0" encoding="UTF-8"?>',
			'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		]);
		expect(text).toContain(
			"<url><loc>https://20thcenturyflicks.co.uk/movie/1001</loc></url>",
		);
		expect(text.trimEnd()).toMatch(/<\/urlset>$/);
	});
});
