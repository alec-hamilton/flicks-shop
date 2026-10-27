import { describe, expect, test } from "vitest";
import { robotsTxt } from "./robots";

/** The groups of robots.txt's text: the crawlers each names, and what it disallows them. */
function groups(text: string) {
	return text
		.split(/\n\s*\n/)
		.map((group) => group.split("\n").map((line) => line.split(/:\s*/, 2)))
		.filter((lines) => lines.some(([field]) => field === "User-agent"))
		.map((lines) => ({
			userAgents: lines
				.filter(([field]) => field === "User-agent")
				.map(([, value]) => value),
			disallowed: lines
				.filter(([field]) => field === "Disallow")
				.map(([, value]) => value),
		}));
}

/** What robots.txt's text disallows a crawler, by the name it goes by. */
function disallowedFor(text: string, userAgent: string) {
	return groups(text).find(({ userAgents }) => userAgents.includes(userAgent))
		?.disallowed;
}

describe("robots.txt", () => {
	test.each([
		"GPTBot",
		"ChatGPT-User",
		"OAI-SearchBot",
		"ClaudeBot",
		"Claude-User",
		"Claude-SearchBot",
		"anthropic-ai",
		"CCBot",
		"Google-Extended",
		"Applebot-Extended",
		"PerplexityBot",
		"Perplexity-User",
		"Bytespider",
		"meta-externalagent",
		"cohere-training-data-crawler",
		"Amazonbot",
		"AI2Bot",
		"Diffbot",
	])("blocks %s, an AI crawler the old site blocked, from the whole site", (userAgent) => {
		expect(disallowedFor(robotsTxt("/_serverFn/"), userAgent)).toEqual(["/"]);
	});

	test("keeps every other crawler off browse with a query, each of its combinations, but not off browse itself", () => {
		const disallowed = disallowedFor(robotsTxt("/_serverFn/"), "*");

		expect(disallowed).toContain("/browse?");
		expect(disallowed).not.toContain("/browse");
	});

	test("keeps every other crawler off the server functions, at the path Start gives them", () => {
		expect(disallowedFor(robotsTxt("/_serverFn/"), "*")).toContain(
			"/_serverFn/",
		);
		expect(disallowedFor(robotsTxt("/_fns/"), "*")).toContain("/_fns/");
	});

	test("names the sitemap, by its full address", () => {
		expect(robotsTxt("/_serverFn/").split("\n")).toContain(
			"Sitemap: https://20thcenturyflicks.co.uk/sitemap.xml",
		);
	});
});
