/** Text for a `like` pattern that matches it literally: its wildcards and escapes escaped. */
export function likeLiteral(text: string): string {
	return text.replace(/[\\%_]/g, "\\$&");
}
