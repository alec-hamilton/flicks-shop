import { describe, expect, test } from "vitest";
import { z } from "zod";
import { failureToast } from "./failure";
import { countryCodes, titleName } from "./titleDetails";

/**
 * A Staff function's validator refusing what the browser sent, as the browser receives it: Start
 * throws the validator's issues as JSON in an Error's message, and sends a thrown Error's message
 * alone.
 */
async function refusedBy(validator: z.ZodType, sent: unknown): Promise<Error> {
	const { issues } = await validator["~standard"].validate(sent);
	return new Error(JSON.stringify(issues, undefined, 2));
}

describe("the error toast for a Staff function call that failed", () => {
	test("is headed with what failed", async () => {
		expect(
			failureToast("Couldn't save the Title", new Error("Failed to fetch")),
		).toMatchObject({ heading: "Couldn't save the Title" });
	});

	test("refused by its validator, gives the rule's wording", async () => {
		const refused = await refusedBy(z.object({ name: titleName }), {
			name: " ",
		});

		expect(failureToast("Couldn't save the Title", refused)).toEqual({
			heading: "Couldn't save the Title",
			message: "Type the Title's name.",
		});
	});

	test("refused by its validator on several rules, gives each one's wording once, in order", async () => {
		const refused = await refusedBy(
			z.object({ name: titleName, countryCodes, alsoName: titleName }),
			{ name: "", countryCodes: [], alsoName: "" },
		);

		expect(failureToast("Couldn't save the Title", refused).message).toBe(
			"Type the Title's name. Choose the Country it was made in.",
		);
	});

	test("refused by the database, gives the database's message", () => {
		const refused = new Error(
			'insert or update on table "title_category" violates foreign key constraint "title_category_category_id_fkey"',
		);

		expect(failureToast("Couldn't save the Title", refused).message).toBe(
			'insert or update on table "title_category" violates foreign key constraint "title_category_category_id_fkey"',
		);
	});

	test("failing to reach the server, gives the browser's message", () => {
		expect(
			failureToast(
				"Couldn't confirm the visit",
				new TypeError("Failed to fetch"),
			).message,
		).toBe("Failed to fetch");
	});
});
