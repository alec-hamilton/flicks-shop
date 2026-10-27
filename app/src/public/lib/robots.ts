import { websiteUrl } from "./shop";

/**
 * The AI crawlers the old site blocked, for training and for answers. Blocking them trades showing
 * up in AI assistants' answers for fewer bots. Search engines' crawlers aren't among them, and
 * Google-Extended and Applebot-Extended only gate training, not search.
 */
const aiCrawlers = [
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
];

/**
 * robots.txt's text, given the path Start serves server functions under. The AI crawlers are kept
 * off the whole site. Every other crawler is kept off browse with a query, each of whose
 * combinations is a page build, though not off browse itself, and off the server functions, which
 * answer pages' scripts, not visitors. It names the sitemap, which lists what's worth finding.
 */
export function robotsTxt(serverFnBase: string): string {
	return [
		...aiCrawlers.map((userAgent) => `User-agent: ${userAgent}`),
		"Disallow: /",
		"",
		"User-agent: *",
		"Disallow: /browse?",
		`Disallow: ${serverFnBase}`,
		"",
		`Sitemap: ${websiteUrl}/sitemap.xml`,
		"",
	].join("\n");
}
