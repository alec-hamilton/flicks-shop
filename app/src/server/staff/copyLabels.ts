/**
 * Copy labels as the shop writes them: a Title's number, a hyphen and a suffix of letters from one
 * of the Title's two sequences.
 */

/** The Format whose Copies take the DVD sequence. */
const dvdFormatCode = "DVD";

const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Each letter followed by each letter, in order: AA, AB … ZZ, from these first letters. */
function twoLetters(firstLetters: string[]): string[] {
	return firstLetters.flatMap((first) =>
		letters.map((second) => first + second),
	);
}

/** The DVD sequence: XA … XZ, YA … YZ, ZA … ZZ. */
const dvdSequence = twoLetters(["X", "Y", "Z"]);

/**
 * The plain sequence, which every other Format shares: A … Z, then AA … WZ. The two-letter
 * suffixes starting X, Y or Z are the DVD sequence's.
 */
const plainSequence = [
	...letters,
	...twoLetters(letters.filter((letter) => !"XYZ".includes(letter))),
];

/**
 * The Copy labels left for new Copies in the Format of the Title with this Title number, in order:
 * those after the highest suffix in the Format's sequence that any of the labels used has, so no
 * label is ever used twice. Labels used that fit neither sequence don't count.
 */
export function copyLabelsLeft(
	titleNumber: number,
	formatCode: string,
	labelsUsed: string[],
): string[] {
	const sequence = formatCode === dvdFormatCode ? dvdSequence : plainSequence;
	const prefix = `${titleNumber}-`;
	const highest = Math.max(
		-1,
		...labelsUsed
			.filter((label) => label.startsWith(prefix))
			.map((label) => sequence.indexOf(label.slice(prefix.length))),
	);
	return sequence.slice(highest + 1).map((suffix) => prefix + suffix);
}
