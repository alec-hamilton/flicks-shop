import {
	type NeverReturnedEnding,
	type Visit,
	type VisitEvent,
	type VisitMember,
	visitAfter,
	visitOn,
} from "#/admin/lib/visit";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/admin/server/staff/counter.server";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";

/** The visit after each of these happens to a new one for the Member visiting today, in turn. */
export function visitAfterAll(...events: VisitEvent[]): Visit {
	return events.reduce(visitAfter, visitOn(visiting, today));
}

/** The Member at the counter, whose visit it is unless a test says otherwise. */
export const visiting: VisitMember = {
	memberNumber: 4411,
	forenames: "Robin",
	surname: "Testerton",
};

/** A Member other than the one at the counter, as when Staff answer the phone. */
export const someoneElse: VisitMember = {
	memberNumber: 4412,
	forenames: "Alex",
	surname: "Madeupson",
};

/** A Copy as the label box finds it: in stock, £3 and due back on 22 October unless given otherwise. */
export function copy(
	copyLabel: string,
	fields: Partial<RentalLine> = {},
): LabelFound {
	return {
		found: "copy",
		line: {
			copyLabel,
			titleNumber: 1234,
			titleName: "Imaginary Picture",
			format: "DVD",
			rentalPricePence: 300,
			dueDate: "2026-10-22",
			refusal: null,
			...fields,
		},
	};
}

export function found(...labels: LabelFound[]): VisitEvent {
	return { type: "found", labels };
}

/** A label no Copy has, whose Title number names no Title. */
export function noCopy(copyLabel: string): LabelFound {
	return { found: "none", copyLabel, title: null };
}

export const damaged: Refusal = { refused: "notInStock", copyState: "Damaged" };

/**
 * Out to Member 4412, `someoneElse`, since 10 October, due back on the 12th at £2 a day overdue:
 * three days Overdue today, the 15th.
 */
export const outToSomeoneElse: Refusal = {
	refused: "out",
	member: someoneElse,
	outDate: "2026-10-10",
	dueDate: "2026-10-12",
	overdueRatePence: 200,
	loanPeriodDays: 7,
};

/**
 * A Copy the Member has Out, as their page lists it: out on 5 October, due back on the 12th, at
 * £2 a day overdue, on a Release with a 7-day loan period, unless given otherwise. Today, the 15th, it's three days Overdue.
 */
export function copyOut(
	copyLabel: string,
	fields: Partial<CopyOut> = {},
): CopyOut {
	return {
		titleNumber: 1234,
		titleName: "Imaginary Picture",
		copyLabel,
		outDate: "2026-10-05",
		dueDate: "2026-10-12",
		overdueRatePence: 200,
		overdue: { days: 3, feePence: 400 },
		loanPeriodDays: 7,
		...fields,
	};
}

export const today = "2026-10-15";

export function ticked(copy: CopyOut, returnedDate = today): VisitEvent {
	return { type: "returnTicked", copy, returnedDate };
}

/** The Copy labels of a visit's returns, in order. */
export function returnLabels(visit: Visit): string[] {
	return visit.returns.map((ret) => ret.copy.copyLabel);
}

/** The Copy labels of a visit's lines, in order. */
export function lineLabels(visit: Visit): string[] {
	return visit.lines.map((line) => line.copy.copyLabel);
}

/**
 * A note about the Member, as their page lists it: "Can rent Alien free, delete when taken. JT",
 * written on 12 March 2025 and never edited, unless given otherwise.
 */
export function memberNote(
	id: number,
	fields: Partial<MemberNote> = {},
): MemberNote {
	return {
		id,
		text: "Can rent Alien free, delete when taken. JT",
		writtenDate: "2025-03-12",
		editedDate: null,
		...fields,
	};
}

/**
 * Ends a Copy Out's Rental as Never returned: its Copy Retired, with nothing charged, unless given
 * otherwise.
 */
export function endedAsNeverReturned(
	copy: CopyOut,
	ending: Partial<NeverReturnedEnding> = {},
): VisitEvent {
	return {
		type: "endedAsNeverReturned",
		copy,
		ending: { chargePence: 0, note: "", copyState: "retired", ...ending },
	};
}

/** Staff move a Copy Out's Due date to a day. */
export function movedDueDate(copy: CopyOut, dueDate: string): VisitEvent {
	return { type: "dueDateMoved", copy, dueDate };
}
