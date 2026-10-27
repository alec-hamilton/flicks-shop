import { describe, expect, test } from "vitest";
import { chosenLanguage, languageChoices } from "./languageChoices";

const languages = [
	{ code: "ENG", name: "English", titleCount: 1234 },
	{ code: "GER", name: "German", titleCount: 56 },
	{ code: "SIL", name: "Silent", titleCount: 0 },
];

/** The names of the dropdown's choices, as visitors read them. */
function namesOf(dropdown: ReturnType<typeof languageChoices>) {
	return dropdown.choices.map(({ name }) => name);
}

describe("browse's Language dropdown", () => {
	test("offers Any Language, then each Language with how many Titles it gives, leaving out one that gives none", () => {
		expect(namesOf(languageChoices(languages, null))).toEqual([
			"Any Language",
			"English (1,234)",
			"German (56)",
		]);
	});

	test("keeps the chosen Language when it gives none", () => {
		expect(namesOf(languageChoices(languages, "SIL"))).toEqual([
			"Any Language",
			"English (1,234)",
			"German (56)",
			"Silent (0)",
		]);
	});

	test("offers a chosen Language that no publicly visible Title has as Unknown Language, after Any Language", () => {
		expect(namesOf(languageChoices(languages, "XXX"))).toEqual([
			"Any Language",
			"Unknown Language",
			"English (1,234)",
			"German (56)",
		]);
	});

	test.each([
		[null, "Any Language"],
		["GER", "German (56)"],
		["XXX", "Unknown Language"],
	])("holds the one chosen, %s, as %s", (chosen, name) => {
		const dropdown = languageChoices(languages, chosen);
		expect(
			dropdown.choices.find(({ value }) => value === dropdown.value)?.name,
		).toBe(name);
	});

	test("reads each choice back as its Language, or none for Any Language", () => {
		expect(
			languageChoices(languages, null).choices.map(({ value }) =>
				chosenLanguage(value),
			),
		).toEqual([null, "ENG", "GER"]);
	});

	test("tells a Language coded as any apart from Any Language", () => {
		const dropdown = languageChoices(
			[{ code: "any", name: "Anyish", titleCount: 3 }],
			"any",
		);
		expect(
			dropdown.choices.find(({ value }) => value === dropdown.value)?.name,
		).toBe("Anyish (3)");
		expect(dropdown.choices.map(({ value }) => chosenLanguage(value))).toEqual([
			null,
			"any",
		]);
	});
});
