/** An amount in pence as a price box shows it, in pounds without the £: 3.50. */
export function penceAsPounds(pence: number): string {
	return (pence / 100).toFixed(2);
}

/** The most pence Postgres stores in an integer. */
const mostPence = 2_147_483_647;

/**
 * An amount typed in pounds, as pence, or null if it isn't one: whole pounds, or pounds and
 * pence, with or without the £: "3" is 300 pence, and "3.5", "3.50" and "£3.50" are 350. Never
 * below 0.
 */
export function parsePounds(typed: string): number | null {
	const amount = /^£?(\d+)(?:\.(\d{1,2}))?$/.exec(typed.trim());
	if (!amount) {
		return null;
	}
	const [, pounds = "", pence = ""] = amount;
	const total = Number(pounds) * 100 + Number(pence.padEnd(2, "0"));
	return total <= mostPence ? total : null;
}

/**
 * An amount typed in pounds that may be negative, as pence, or null if it isn't one: as
 * `parsePounds` reads it, with a minus sign in front for a negative amount, so "-3.50" and
 * "-£3.50" are -350.
 */
export function parseSignedPounds(typed: string): number | null {
	const trimmed = typed.trim();
	if (!trimmed.startsWith("-")) {
		return parsePounds(trimmed);
	}
	const pence = parsePounds(trimmed.slice(1));
	return pence === null ? null : -pence;
}
