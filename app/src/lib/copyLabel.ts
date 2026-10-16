/**
 * A Copy label typed, as Copy labels are written: without spaces at either end, uppercased, with
 * the hyphen after the Title number added if it was left out, so "1234xa" is 1234-XA.
 */
export function copyLabelTyped(typed: string): string {
	return typed
		.trim()
		.toUpperCase()
		.replace(/^(\d+)(?=[^\d-])/, "$1-");
}
