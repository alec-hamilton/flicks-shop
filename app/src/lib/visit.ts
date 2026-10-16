// A Member's visit to the counter as the browser holds it until Staff confirm it, and what
// happens to it: pure, so useVisit holds it and its tests run it without a page.

import { parsePounds, parseSignedPounds, penceAsPounds } from "#/lib/pounds";
import type {
	LabelFound,
	Refusal,
	RentalLine,
	ReturnRefusal,
	VisitRefusals,
	Visit as VisitToConfirm,
} from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import type { Balance } from "#/server/staff/money.server";
import { type Overdue, overdueOn } from "#/server/staff/rentalTerms";

/** A line of the visit as Staff have it: the Copy found, and the price and Due date agreed. */
export type Line = {
	copy: RentalLine;
	/** The price as typed, in pounds. */
	price: string;
	/** As YYYY-MM-DD. */
	dueDate: string;
	/** What Staff wrote about how it went out. */
	note: string;
	/** Why it can't go out, from finding it or from confirming the visit. */
	refusal: Refusal | null;
};

/** What Staff can change on a line. */
export type LineChange = Partial<Pick<Line, "price" | "dueDate" | "note">>;

/** A Copy the Member has Out, ticked back in, with the day it came back and its Overdue fee. */
export type Return = {
	copy: CopyOut;
	/** As YYYY-MM-DD: today, unless Staff set an earlier day. */
	returnedDate: string;
	/** The Overdue fee as typed, in pounds, or null while it's the one the rule gives. */
	fee: string | null;
	/** What Staff wrote about how it came back. */
	note: string;
	/** Why it can't be booked in, from confirming the visit. */
	refusal: ReturnRefusal | null;
};

/** What Staff can change on a return. */
export type ReturnChange = Partial<
	Pick<Return, "returnedDate" | "fee" | "note">
>;

/**
 * A payment or refund of more than this, in pence, isn't sent until Staff say it's right, so a
 * slip like £400 for £4.00 is caught: £90, as in the old system.
 */
export const largePaymentPence = 9000;

/** What the Member pays, as Staff have it. */
export type Payment = {
	/** The amount as typed, in pounds: negative for a refund, or blank for none. */
	amount: string;
	/** What Staff wrote about it, such as that it was an online top-up. */
	note: string;
	/** The large amount Staff said is right, in pence, or null if they haven't. */
	checkedPence: number | null;
};

/** What Staff can change on the payment. */
export type PaymentChange = Partial<Pick<Payment, "amount" | "note">>;

/** A credit or a charge Staff add to the Member's Balance by hand, as Staff have it. */
export type Adjustment = {
	/** A credit raises the Member's Balance, and a charge lowers it. */
	kind: "credit" | "charge";
	/** The amount as typed, in pounds, or blank for none. */
	amount: string;
	/** Why, which every adjustment needs. */
	note: string;
};

/** What Staff can change on the adjustment. */
export type AdjustmentChange = Partial<Adjustment>;

/** Why a payment or adjustment as typed can't be sent. */
export type MoneyProblem =
	/** What's typed isn't an amount. */
	| "notAnAmount"
	/** It has a note but no amount, so the note would be lost. */
	| "noAmount"
	/** It's an adjustment with an amount but no note saying why. */
	| "noNote";

/** A label typed that no Copy has. */
export type LabelNotFound = Extract<LabelFound, { found: "none" }>;

/** Where the visit stands. */
export type VisitStatus =
	| { is: "open" }
	| { is: "confirming" }
	/** Looking labels up or confirming failed, and why, as Staff read it. */
	| { is: "failed"; problem: string };

export type Visit = {
	/** The Copies Out the Member brought back, in the order ticked. */
	returns: Return[];
	lines: Line[];
	/** The labels typed that no Copy has, each with its Title's Copies to pick from. */
	notFound: LabelNotFound[];
	payment: Payment;
	adjustment: Adjustment;
	/** What Staff wrote about the Member, with their initials. */
	memberNote: string;
	status: VisitStatus;
};

/** The returns and lines a confirm sent, by Copy label. */
export type Sent = { returns: string[]; rentals: string[] };

/** What happens to a visit. */
export type VisitEvent =
	/** A Copy Out ticked back in, on a day: today. */
	| { type: "returnTicked"; copy: CopyOut; returnedDate: string }
	| { type: "returnUnticked"; copyLabel: string }
	| { type: "returnChanged"; copyLabel: string; change: ReturnChange }
	| { type: "found"; labels: LabelFound[] }
	| { type: "lineChanged"; copyLabel: string; change: LineChange }
	| { type: "lineRemoved"; copyLabel: string }
	| { type: "labelDismissed"; copyLabel: string }
	| { type: "paymentChanged"; change: PaymentChange }
	/** Staff said a large payment is right, or took that back. */
	| { type: "paymentChecked"; checked: boolean }
	| { type: "adjustmentChanged"; change: AdjustmentChange }
	| { type: "memberNoteChanged"; note: string }
	| { type: "confirming" }
	/** Confirming recorded nothing, since some of what it sent was refused. */
	| { type: "refused"; sent: Sent; refusals: VisitRefusals }
	/**
	 * Confirming recorded what it sent, the payment, adjustment and note about the Member among it:
	 * the page tells Staff so, apart from the visit.
	 */
	| { type: "confirmed"; sent: Sent }
	| { type: "failed"; problem: string };

/** A visit before anything is typed. */
export const newVisit: Visit = {
	returns: [],
	lines: [],
	notFound: [],
	payment: { amount: "", note: "", checkedPence: null },
	adjustment: { kind: "credit", amount: "", note: "" },
	memberNote: "",
	status: { is: "open" },
};

/**
 * What changes the payment, adjustment or note about the Member, none of which change while a
 * confirm is under way, so a confirm recorded clears just what it sent.
 */
const heldWhileConfirming = new Set<VisitEvent["type"]>([
	"paymentChanged",
	"paymentChecked",
	"adjustmentChanged",
	"memberNoteChanged",
]);

/** The visit after something happens to it. */
export function visitAfter(visit: Visit, event: VisitEvent): Visit {
	if (visit.status.is === "confirming" && heldWhileConfirming.has(event.type)) {
		return visit;
	}
	switch (event.type) {
		case "returnTicked":
			return visit.returns.some(
				(ret) => ret.copy.copyLabel === event.copy.copyLabel,
			)
				? visit
				: {
						...visit,
						returns: [
							...visit.returns,
							{
								copy: event.copy,
								returnedDate: event.returnedDate,
								fee: null,
								note: "",
								refusal: null,
							},
						],
					};
		case "returnUnticked":
			return {
				...visit,
				returns: visit.returns.filter(
					(ret) => ret.copy.copyLabel !== event.copyLabel,
				),
			};
		case "returnChanged":
			return {
				...visit,
				returns: visit.returns.map((ret) =>
					ret.copy.copyLabel === event.copyLabel
						? {
								...ret,
								...event.change,
								// Confirming checks a new return day again.
								refusal:
									event.change.returnedDate !== undefined &&
									ret.refusal?.refused !== "notOut"
										? null
										: ret.refusal,
							}
						: ret,
				),
			};
		case "found": {
			const added = new Set(visit.lines.map((line) => line.copy.copyLabel));
			const typedAgain = new Set(
				event.labels.map((label) =>
					label.found === "copy" ? label.line.copyLabel : label.copyLabel,
				),
			);
			return {
				...visit,
				lines: [
					...visit.lines,
					...event.labels.flatMap((label) =>
						label.found === "copy" && !added.has(label.line.copyLabel)
							? [lineFound(label.line)]
							: [],
					),
				],
				notFound: [
					...visit.notFound.filter((label) => !typedAgain.has(label.copyLabel)),
					...event.labels.filter((label) => label.found === "none"),
				],
				// What was said about the last lookup or confirm is past, unless one is still going.
				status:
					visit.status.is === "confirming" ? visit.status : { is: "open" },
			};
		}
		case "lineChanged":
			return {
				...visit,
				lines: visit.lines.map((line) =>
					line.copy.copyLabel === event.copyLabel
						? {
								...line,
								...event.change,
								// Confirming checks a new Due date again.
								refusal:
									event.change.dueDate !== undefined &&
									line.refusal?.refused === "dueBeforeToday"
										? null
										: line.refusal,
							}
						: line,
				),
			};
		case "lineRemoved":
			return {
				...visit,
				lines: visit.lines.filter(
					(line) => line.copy.copyLabel !== event.copyLabel,
				),
			};
		case "labelDismissed":
			return {
				...visit,
				notFound: visit.notFound.filter(
					(label) => label.copyLabel !== event.copyLabel,
				),
			};
		case "paymentChanged":
			return { ...visit, payment: { ...visit.payment, ...event.change } };
		case "paymentChecked":
			return {
				...visit,
				payment: {
					...visit.payment,
					checkedPence: event.checked
						? amountPence(visit.payment.amount, parseSignedPounds)
						: null,
				},
			};
		case "adjustmentChanged":
			return {
				...visit,
				adjustment: { ...visit.adjustment, ...event.change },
			};
		case "memberNoteChanged":
			return { ...visit, memberNote: event.note };
		case "confirming":
			return { ...visit, status: { is: "confirming" } };
		case "refused": {
			const returnsSent = new Set(event.sent.returns);
			const rentalsSent = new Set(event.sent.rentals);
			return {
				...visit,
				// Returns ticked and lines added while it was confirmed weren't sent, so keep them as
				// they were.
				returns: visit.returns.map((ret) =>
					returnsSent.has(ret.copy.copyLabel)
						? {
								...ret,
								refusal: refusalFor(ret.copy.copyLabel, event.refusals.returns),
							}
						: ret,
				),
				lines: visit.lines.map((line) =>
					rentalsSent.has(line.copy.copyLabel)
						? {
								...line,
								refusal: refusalFor(
									line.copy.copyLabel,
									event.refusals.rentals,
								),
							}
						: line,
				),
				status: { is: "open" },
			};
		}
		case "confirmed": {
			const returnsSent = new Set(event.sent.returns);
			const rentalsSent = new Set(event.sent.rentals);
			return {
				...visit,
				// Returns ticked and lines added while it was confirmed stay, for the next confirm.
				returns: visit.returns.filter(
					(ret) => !returnsSent.has(ret.copy.copyLabel),
				),
				lines: visit.lines.filter(
					(line) => !rentalsSent.has(line.copy.copyLabel),
				),
				notFound: [],
				// These held still while it was under way, so it sent them as they are.
				payment: newVisit.payment,
				adjustment: newVisit.adjustment,
				memberNote: newVisit.memberNote,
				status: { is: "open" },
			};
		}
		case "failed":
			return { ...visit, status: { is: "failed", problem: event.problem } };
	}
}

/** Why confirming refused the return or line for a Copy, by its label, or null if it didn't. */
function refusalFor<R>(
	copyLabel: string,
	refused: { copyLabel: string; refusal: R }[],
): R | null {
	return refused.find((line) => line.copyLabel === copyLabel)?.refusal ?? null;
}

/** A line for a Copy found, at the price and Due date it starts with. */
function lineFound(copy: RentalLine): Line {
	return {
		copy,
		price: penceAsPounds(copy.rentalPricePence),
		dueDate: copy.dueDate,
		note: "",
		refusal: copy.refusal,
	};
}

/**
 * How Overdue a return is on its return day, and its Overdue fee: as Staff typed it, or the one
 * the rule gives on that day.
 */
export function returnFee(ret: Return): {
	/** How Overdue it is on its return day, or null if it isn't or it has none. */
	overdue: Overdue | null;
	/** The fee as its box shows it, in pounds. */
	fee: string;
	/** The fee in pence, or null if what's typed isn't an amount. */
	feePence: number | null;
} {
	const overdue =
		ret.returnedDate === "" ? null : overdueOn(ret.returnedDate, ret.copy);
	const fee = ret.fee ?? penceAsPounds(overdue?.feePence ?? 0);
	return { overdue, fee, feePence: parsePounds(fee) };
}

/**
 * Why a line can't go out: what finding it or confirming the visit said, unless that's that it's
 * Out to the Member and this visit books it back in, which settles it, as returns are booked in
 * before Rentals go out.
 */
export function lineRefusal(visit: Visit, line: Line): Refusal | null {
	return line.refusal?.refused === "out" &&
		visit.returns.some((ret) => ret.copy.copyLabel === line.copy.copyLabel)
		? null
		: line.refusal;
}

/** What a visit's returns and lines come to, and whether it can be confirmed. */
export function summaryOf(visit: Visit) {
	const canBookIn = visit.returns.filter((ret) => ret.refusal === null);
	const canGoOut = visit.lines.filter(
		(line) => lineRefusal(visit, line) === null,
	);
	const feesPence = canBookIn.reduce(
		(total, ret) => total + (returnFee(ret).feePence ?? 0),
		0,
	);
	const pricesPence = canGoOut.reduce(
		(total, line) => total + (parsePounds(line.price) ?? 0),
		0,
	);
	const paymentPence = amountPence(visit.payment.amount, parseSignedPounds);
	const largePayment =
		paymentPence !== null && Math.abs(paymentPence) > largePaymentPence;
	const paymentProblem = moneyProblem(paymentPence, visit.payment.note);
	// An amount changed since Staff said it was right needs saying again.
	const largePaymentChecked =
		largePayment && visit.payment.checkedPence === paymentPence;
	// Its credit or charge gives its sign, so what's typed is never negative.
	const adjustedPence = amountPence(visit.adjustment.amount, parsePounds);
	const adjustmentPence =
		adjustedPence !== null && visit.adjustment.kind === "charge"
			? -adjustedPence
			: adjustedPence;
	const adjustmentProblem =
		moneyProblem(adjustmentPence, visit.adjustment.note) ??
		(adjustmentPence !== 0 && visit.adjustment.note.trim() === ""
			? "noNote"
			: null);
	return {
		/** What the Overdue fees of the returns that can be booked in come to, in pence. */
		feesPence,
		/** What the prices typed of the lines that can go out come to, in pence. */
		pricesPence,
		/** What the visit comes to, in pence: those fees and prices. */
		totalPence: feesPence + pricesPence,
		/**
		 * The payment typed, in pence: negative for a refund, 0 for none, or null if what's typed
		 * isn't an amount.
		 */
		paymentPence,
		/** Why the payment as typed can't be sent, or null if it can. */
		paymentProblem,
		/** Whether the payment is large enough that Staff must say it's right before it's sent. */
		largePayment,
		/** Whether Staff said the large payment, as it's typed now, is right. */
		largePaymentChecked,
		/**
		 * The adjustment typed, in pence: negative for a charge, 0 for none, or null if what's typed
		 * isn't an amount.
		 */
		adjustmentPence,
		/** Why the adjustment as typed can't be sent, or null if it can. */
		adjustmentProblem,
		/** Whether any return or line was refused. */
		anyRefused:
			canBookIn.length < visit.returns.length ||
			canGoOut.length < visit.lines.length,
		/**
		 * Whether it can be confirmed: it has returns, lines, a payment, an adjustment or a note about
		 * the Member, each return can be booked in on a day for a fee, each line can go out at a
		 * price on a day, and the payment and adjustment can be sent, the payment once Staff say
		 * it's right if it's large.
		 */
		ready:
			(canBookIn.length + canGoOut.length > 0 ||
				paymentPence !== 0 ||
				adjustmentPence !== 0 ||
				visit.memberNote.trim() !== "") &&
			canBookIn.length === visit.returns.length &&
			canGoOut.length === visit.lines.length &&
			canBookIn.every(
				(ret) => ret.returnedDate !== "" && returnFee(ret).feePence !== null,
			) &&
			canGoOut.every(
				(line) => parsePounds(line.price) !== null && line.dueDate !== "",
			) &&
			paymentProblem === null &&
			(!largePayment || largePaymentChecked) &&
			adjustmentProblem === null,
	};
}

/**
 * What a Member with this Balance has to pay for the visit, in pence: enough to bring their
 * Balance back to zero after its charges and adjustment, or nothing if they're in credit.
 */
export function amountToPay(visit: Visit, balance: Balance): number {
	const { totalPence, adjustmentPence } = summaryOf(visit);
	const balancePence =
		balance.state === "owing" ? -balance.pence : balance.pence;
	return Math.max(0, totalPence - (adjustmentPence ?? 0) - balancePence);
}

/** Why a payment or adjustment can't be sent, from its amount in pence and its note, or null. */
function moneyProblem(pence: number | null, note: string): MoneyProblem | null {
	if (pence === null) {
		return "notAnAmount";
	}
	if (pence === 0 && note.trim() !== "") {
		return "noAmount";
	}
	return null;
}

/**
 * An amount typed in pounds, as pence, read by `parse`: 0 if nothing's typed, or null if it isn't
 * an amount.
 */
function amountPence(
	typed: string,
	parse: (typed: string) => number | null,
): number | null {
	return typed.trim() === "" ? 0 : parse(typed);
}

/**
 * The Copies to list as Out: those the Member has Out, as their page lists them, then any ticked
 * back in that have left that list since, so what confirming says of them shows.
 */
export function copiesListed(copiesOut: CopyOut[], visit: Visit): CopyOut[] {
	const listed = new Set(copiesOut.map((copy) => copy.copyLabel));
	return [
		...copiesOut,
		...visit.returns
			.map((ret) => ret.copy)
			.filter((copy) => !listed.has(copy.copyLabel)),
	];
}

/**
 * What confirming a visit sends: each return and line as Staff agreed it, or null if it can't be
 * confirmed yet (`summaryOf`). A return's Overdue fee is sent only if Staff typed one, so the rule
 * gives it otherwise.
 */
export function confirmationOf(
	visit: Visit,
): Omit<VisitToConfirm, "memberNumber"> | null {
	const { ready, paymentPence, adjustmentPence } = summaryOf(visit);
	if (!ready || paymentPence === null || adjustmentPence === null) {
		return null;
	}
	// Ready, so every fee and price typed is an amount.
	return {
		returns: visit.returns.map((ret) => ({
			copyLabel: ret.copy.copyLabel,
			returnedDate: ret.returnedDate,
			...(ret.fee === null
				? {}
				: { overdueFeePence: parsePounds(ret.fee) ?? 0 }),
			note: ret.note,
		})),
		rentals: visit.lines.map((line) => ({
			copyLabel: line.copy.copyLabel,
			rentalPricePence: parsePounds(line.price) ?? 0,
			dueDate: line.dueDate,
			note: line.note,
		})),
		...(paymentPence === 0
			? {}
			: { payment: { amountPence: paymentPence, note: visit.payment.note } }),
		...(adjustmentPence === 0
			? {}
			: {
					adjustment: {
						amountPence: adjustmentPence,
						note: visit.adjustment.note,
					},
				}),
		...(visit.memberNote.trim() === "" ? {} : { memberNote: visit.memberNote }),
	};
}
