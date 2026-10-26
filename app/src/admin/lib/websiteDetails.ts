import { z } from "zod";

/**
 * The checks the Website page makes before it posts a News item or a Featured item, and the server
 * makes again when it posts one. What Staff type is kept as typed, without spaces at either end.
 */

/** A News item's title. */
export const newsTitle = z
	.string()
	.trim()
	.min(1, "Type the News item's title.");

/** What a News item says. */
export const newsContent = z
	.string()
	.trim()
	.min(1, "Type what the News item says.");

/** What a News item's button says: blank for no button. */
export const buttonTitle = z.string().trim();

/** Why a button's link is refused. */
const linkProblem =
	"That isn't a web address starting https://, such as https://20thcenturyflicks.as.me. Check it.";

/** Where a News item's button goes: blank for no button, or a web address. */
export const buttonLink = z
	.string()
	.trim()
	.refine((typed) => typed === "" || z.httpUrl().safeParse(typed).success, {
		message: linkProblem,
	});

/** Why a button that says something but goes nowhere is refused. */
export const needsButtonLink =
	"Type where the button goes, or clear what it says for no button.";

/** Why a button that goes somewhere but says nothing is refused. */
export const needsButtonTitle =
	"Type what the button says, or clear where it goes for no button.";

/** A News item's button, as Staff type it: what it says and where it goes. */
type TypedButton = { buttonTitle: string; buttonLink: string };

/**
 * The half of a News item's button left blank while the other is typed, or null when both are
 * typed or neither. The website shows a button only with both.
 */
export function missingButtonHalf(
	button: TypedButton,
): keyof TypedButton | null {
	const saysSomething = button.buttonTitle.trim() !== "";
	const goesSomewhere = button.buttonLink.trim() !== "";
	if (saysSomething === goesSomewhere) {
		return null;
	}
	return saysSomething ? "buttonLink" : "buttonTitle";
}

/** A News item as Staff post it. Its button is optional, but needs both halves or neither. */
export const newsItem = z
	.object({ title: newsTitle, content: newsContent, buttonTitle, buttonLink })
	.refine((item) => missingButtonHalf(item) !== "buttonTitle", {
		message: needsButtonTitle,
		path: ["buttonTitle"],
	})
	.refine((item) => missingButtonHalf(item) !== "buttonLink", {
		message: needsButtonLink,
		path: ["buttonLink"],
	});

/** A News item as Staff post it, checked: without spaces at either end, a blank button half "". */
export type NewsItemDetails = z.infer<typeof newsItem>;

/**
 * A Featured item's text: blank for none, which takes the line above the Featured Titles off the
 * home page, as the old website's admin could.
 */
export const featuredText = z.string().trim();
