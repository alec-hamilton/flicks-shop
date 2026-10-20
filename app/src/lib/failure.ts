// What the error toast says about a Staff function call that failed for a reason nobody planned
// for, from the failure as the browser receives it: pure, so its tests run without a page.

/** What the error toast says: what failed, and why. */
export type FailureToast = { heading: string; message: string };

/**
 * The error toast for a Staff function call that failed: headed with what failed, such as
 * "Couldn't save the Title". Its message is the wording of each rule the function's validator
 * refused the call on, once each, or else the failure's own message, such as the database's.
 */
export function failureToast(heading: string, error: unknown): FailureToast {
	const message = error instanceof Error ? error.message : String(error);
	return { heading, message: rulesRefused(message) ?? message };
}

/**
 * The wording of each rule a validator refused a call on, once each, in order, or null if the
 * message isn't a validator's: Start throws the issues it found as JSON, and sends the browser a
 * thrown Error's message alone.
 */
function rulesRefused(message: string): string | null {
	let issues: unknown;
	try {
		issues = JSON.parse(message);
	} catch {
		return null;
	}
	if (
		!Array.isArray(issues) ||
		issues.length === 0 ||
		!issues.every((issue) => typeof issue?.message === "string")
	) {
		return null;
	}
	return [...new Set(issues.map((issue) => issue.message as string))].join(" ");
}
