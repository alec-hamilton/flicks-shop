import {
	type NeverReturnedEnding,
	type Visit,
	type VisitEvent,
	visitAfter,
	visitOn,
} from "#/admin/lib/visit";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/admin/server/staff/counter.server";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";

/** The visit after each of these happens to a new one today, in turn. */
export function visitAfterAll(...events: VisitEvent[]): Visit {
	return events.reduce(visitAfter, visitOn(today));
}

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

export const damaged: Refusal = { refused: "notInStock", copyState: "Damaged" };

/**
 * A Copy the Member has Out, as their page lists it: out on 5 October, due back on the 12th, at
 * £2 a day overdue, unless given otherwise. Today, the 15th, it's three days Overdue.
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
