import { z } from "zod";

/**
 * The checks the new Copies form makes as Staff type, and the server makes again when it saves,
 * as the catalogue's schema has them.
 */

/** The most Copies added in one go: a box of discs, well short of the 37 of the Release with the most. */
export const mostCopiesAtOnce = 20;

/** Why a number of Copies is refused. */
const copyCountProblem = `Add from 1 to ${mostCopiesAtOnce} Copies at once.`;

/** How many Copies to add in one go. */
export const copyCount = z
	.int(copyCountProblem)
	.min(1, copyCountProblem)
	.max(mostCopiesAtOnce, copyCountProblem);

/** A Copy state's code. Its options are in the order Staff pick from. */
export const copyStateCode = z.enum([
	"in_stock",
	"damaged",
	"missing",
	"stolen",
	"retired",
]);

/** A Copy state's code: in_stock, damaged, missing, stolen or retired. */
export type CopyStateCode = z.infer<typeof copyStateCode>;

/** The day a Copy was bought, as YYYY-MM-DD. */
export const boughtDate = z.iso.date("Pick the day it was bought.");

/** Why a screen ratio is refused. */
const screenRatioProblem =
	"A screen ratio is a number such as 1.85, up to 2 decimal places.";

/** A Copy's screen ratio, such as "1.85": from 0.01 up to 999.99, as the schema stores it. */
export const screenRatio = z
	.string()
	.regex(/^\d{1,3}(\.\d{1,2})?$/, screenRatioProblem)
	.refine((ratio) => Number(ratio) > 0, screenRatioProblem);

/** The number of Copies typed, or null if it isn't a whole number of them. */
export function parseCopyCount(text: string): number | null {
	const digits = text.trim();
	return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** The screen ratio typed, or null if none was. */
export function parseScreenRatio(text: string): string | null {
	const ratio = text.trim();
	return ratio === "" ? null : ratio;
}
