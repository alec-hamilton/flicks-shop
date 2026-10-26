import { describe, expect, test } from "vitest";
import { searchQuery } from "./searchQuery";

describe("a search as the catalogue search compares it", () => {
	test("is trimmed and lower-cased, with each run of spaces as one", () => {
		expect(searchQuery("  The   Third\tMAN ")).toBe("the third man");
	});

	test("is nothing under 2 characters, spaces aside", () => {
		expect(searchQuery("")).toBeNull();
		expect(searchQuery("  K  ")).toBeNull();
		expect(searchQuery(" Ka ")).toBe("ka");
	});
});
