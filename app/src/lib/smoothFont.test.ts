import { describe, expect, test } from "vitest";
import { smoothFontChosen, smoothFontCookie } from "./smoothFont";

describe("whether a browser chose the smooth font", () => {
	test("it did when its font cookie says smooth", () => {
		expect(smoothFontChosen("font=smooth")).toBe(true);
	});

	test("it did when its font cookie is among others, as Access's sign-in is", () => {
		expect(
			smoothFontChosen("CF_Authorization=eyJhbGciOi; font=smooth; theme=x"),
		).toBe(true);
	});

	test.each([
		["no cookies", ""],
		["a font cookie for another font", "font=pixel"],
		["another cookie ending in font", "webfont=smooth"],
	])("it didn't with %s", (_, cookies) => {
		expect(smoothFontChosen(cookies)).toBe(false);
	});
});

describe("the cookie a browser keeps its choice in", () => {
	test("turns the smooth font on for every admin page, for as long as a browser keeps a cookie", () => {
		expect(smoothFontCookie(true)).toBe(
			"font=smooth; Path=/; Max-Age=34560000; SameSite=Lax",
		);
	});

	test("turns it off by going, leaving the pixel font a browser has by default", () => {
		expect(smoothFontCookie(false)).toBe(
			"font=; Path=/; Max-Age=0; SameSite=Lax",
		);
	});
});
