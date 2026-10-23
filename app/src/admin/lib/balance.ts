/** A Member's Balance as Staff read it: what they owe, what they hold in credit, or neither. */
export type Balance = {
	state: "owing" | "inCredit" | "clear";
	/** How much they owe or hold in credit, in pence: never negative. */
	pence: number;
};

/** A Balance from its signed sum, negative when the Member owes. */
export function balanceOf(pence: number): Balance {
	if (pence < 0) {
		return { state: "owing", pence: -pence };
	}
	return { state: pence > 0 ? "inCredit" : "clear", pence };
}

/** A Balance's signed sum, negative when the Member owes. */
export function penceOf(balance: Balance): number {
	return balance.state === "owing" ? -balance.pence : balance.pence;
}
