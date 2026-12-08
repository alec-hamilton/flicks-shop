// A visit to the counter as the window holds it until Staff confirm or discard it, a Member's or
// one with no Member yet, and what happens to it: pure, so OpenVisitProvider holds it and its
// tests run it without a page.

import { type Balance, balanceOf, penceOf } from "#/admin/lib/balance";
import {
	parsePounds,
	parseSignedPounds,
	penceAsPounds,
} from "#/admin/lib/pounds";
import {
	type DueDateRefusal,
	dueDateRefusal,
	noteHasAmount,
	noteHasText,
	type ReturnedDateRefusal,
	returnedDateRefusal,
} from "#/admin/lib/visitRules";
import type {
	DueDateMoveRefusal,
	LabelFound,
	NeverReturnedCopyState,
	NeverReturnedRefusal,
	NoteChangeRefusal,
	Refusal,
	RentalLine,
	ReturnRefusal,
	VisitRefusals,
	Visit as VisitToConfirm,
} from "#/admin/server/staff/counter.server";
import { daysAfter } from "#/admin/server/staff/days";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import { type Overdue, overdueOn } from "#/admin/server/staff/rentalTerms";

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

/**
 * A Copy the Member has Out, ticked back in, or one Out to another Member, booked in from them,
 * with the day it came back and its Overdue fee.
 */
export type Return = {
	copy: CopyOut;
	/**
	 * The other Member it's Out to, if it isn't Out to the Member visiting: its Overdue fee goes on
	 * their Balance.
	 */
	otherMember: OtherMember | null;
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

/** Another Member a Copy typed in is Out to, as refusing it says. */
export type OtherMember = Extract<Refusal, { refused: "out" }>["member"];

/**
 * How Staff end a Copy Out's Rental as Never returned: what they charge for it, and what the Copy
 * becomes.
 */
export type NeverReturnedEnding = {
	/** In pence: 0 for nothing. */
	chargePence: number;
	/** What Staff wrote about the charge. */
	note: string;
	/** Its Copy state from then on. */
	copyState: NeverReturnedCopyState;
};

/** A Never returned ending as Staff type it in its dialog, before they add it to the visit. */
export type NeverReturnedDraft = {
	/** The charge as typed, in pounds: blank for nothing. */
	charge: string;
	/** What Staff wrote about the charge. */
	note: string;
	copyState: NeverReturnedCopyState;
};

/** Why a Never returned ending as typed can't be added. */
export type NeverReturnedProblem =
	/** The charge typed isn't an amount. */
	| "notAnAmount"
	/** It has a note but nothing to charge, so the note would be lost. */
	| "noAmount";

/**
 * A Copy Out the shop has stopped expecting back, its Rental ended as Never returned as Staff
 * chose.
 */
export type NeverReturned = NeverReturnedEnding & {
	copy: CopyOut;
	/** Why it can't be ended, from confirming the visit. */
	refusal: NeverReturnedRefusal | null;
};

/**
 * A Copy Out whose Due date Staff move, as when the Member keeps it longer, which confirming the
 * visit records.
 */
export type DueDateMove = {
	copy: CopyOut;
	/** The day it's moved to, as YYYY-MM-DD. */
	dueDate: string;
	/** Why it can't be moved, from confirming the visit. */
	refusal: DueDateMoveRefusal | null;
};

/** A change Staff made to one of the Member's notes, which confirming the visit records. */
export type NoteChange = {
	/** The note as the Member's page had it when Staff changed it. */
	note: MemberNote;
	/** The text Staff typed in its place, or null to delete it. */
	newText: string | null;
	/** Why it can't be recorded, from confirming the visit. */
	refusal: NoteChangeRefusal | null;
};

/**
 * A payment, refund or adjustment of more than this, in pence, isn't sent until Staff say it's
 * right, so a slip like £400 for £4.00 is caught: £90, as in the old system.
 */
export const largeAmountPence = 9000;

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

/** Why the payment as typed can't be sent. */
export type PaymentProblem =
	/** What's typed isn't an amount. */
	| "notAnAmount"
	/** It has a note but no amount, so the note would be lost. */
	| "noAmount";

/** A credit or a charge Staff add to the Member's Balance by hand, with why. */
export type Adjustment = {
	/** In pence: positive for a credit, which raises their Balance, negative for a charge. */
	amountPence: number;
	/** Why, which every adjustment needs. */
	note: string;
};

/** An adjustment as Staff type it in its dialog, before they add it to the visit. */
export type AdjustmentDraft = {
	/** A credit raises the Member's Balance, and a charge lowers it. */
	kind: "credit" | "charge";
	/** The amount as typed, in pounds. */
	amount: string;
	/** Why. */
	note: string;
};

/** What's wrong with a return's day, which Staff change before the visit can be confirmed. */
export type ReturnedDateProblem =
	/** It's blank, as when its box is cleared. */
	"noReturnedDate" | ReturnedDateRefusal;

/** What's wrong with a line's Due date, which Staff change before the visit can be confirmed. */
export type DueDateProblem =
	/** It's blank, as when its box is cleared. */
	"noDueDate" | DueDateRefusal;

/** What's wrong with a change to a note, which Staff change before the visit can be confirmed. */
export type NoteChangeProblem =
	/** Its new text is blank, or only spaces: a note with none is deleted instead. */
	"noText";

/** Why an adjustment as typed can't be added. */
export type AdjustmentProblem =
	/** What's typed isn't an amount. */
	| "notAnAmount"
	/** Nothing, or £0, is typed. */
	| "noAmount"
	/** It has no note saying why. */
	| "noNote";

/** A label typed that no Copy has. */
export type LabelNotFound = Extract<LabelFound, { found: "none" }>;

/** Where the visit stands. */
export type VisitStatus =
	| { is: "open" }
	| { is: "confirming" }
	/**
	 * Putting a Copy back in stock or confirming was refused, and why, as Staff read it. Failures
	 * nobody planned for are the error toast's to tell.
	 */
	| { is: "failed"; problem: string };

/** Whose a visit is: the Member at the counter, as their page has them. */
export type VisitMember = {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
};

export type Visit = {
	/**
	 * Whose it is: the Member at the counter, or null for no Member yet, as when Staff add Copies
	 * a customer picks before they find their card.
	 */
	member: VisitMember | null;
	/**
	 * The day the visit started on, in Bristol as YYYY-MM-DD, as the Member's page had it: it keeps
	 * it while it's open.
	 */
	today: string;
	/** The Copies Out the Member brought back, in the order ticked. */
	returns: Return[];
	/** The Copies Out the shop has stopped expecting back, in the order ended. */
	neverReturned: NeverReturned[];
	/** The Copies Out whose Due dates Staff move, in the order first moved. */
	dueDateMoves: DueDateMove[];
	lines: Line[];
	/** The labels typed that no Copy has, each with its Title's Copies to pick from. */
	notFound: LabelNotFound[];
	payment: Payment;
	/** The adjustment Staff added, if any. */
	adjustment: Adjustment | null;
	/** The large adjustment Staff said is right, in pence, or null if they haven't. */
	adjustmentCheckedPence: number | null;
	/** What Staff wrote about the Member, with their initials. */
	memberNote: string;
	/** The changes Staff made to the Member's notes, at most one to each, in the order made. */
	noteChanges: NoteChange[];
	status: VisitStatus;
};

/** The returns, Never returned endings and lines a confirm sent, by Copy label. */
export type Sent = {
	returns: string[];
	neverReturned: string[];
	rentals: string[];
};

/** What happens to a visit. */
export type VisitEvent =
	/** A Copy Out ticked back in, on a day: today. */
	| { type: "returnTicked"; copy: CopyOut; returnedDate: string }
	| { type: "returnUnticked"; copyLabel: string }
	| { type: "returnChanged"; copyLabel: string; change: ReturnChange }
	/**
	 * Staff booked a line's Copy, refused as Out to another Member, in from them on a day, today, so
	 * it can go out to this one.
	 */
	| { type: "bookedInFromOtherMember"; copyLabel: string; returnedDate: string }
	/** Staff ended a Copy Out's Rental as Never returned, or changed how. */
	| { type: "endedAsNeverReturned"; copy: CopyOut; ending: NeverReturnedEnding }
	| { type: "neverReturnedUndone"; copyLabel: string }
	/**
	 * Staff moved a Copy Out's Due date to a day, or changed the day: its own Due date, as their
	 * page has it, undoes the move.
	 */
	| { type: "dueDateMoved"; copy: CopyOut; dueDate: string }
	| { type: "dueDateMoveUndone"; copyLabel: string }
	| { type: "found"; labels: LabelFound[] }
	/**
	 * The next Member's page opened took over a visit with no Member yet, which becomes theirs,
	 * keeping everything in it and the day it started on. A Member's visit stays theirs.
	 */
	| { type: "takenOver"; member: VisitMember }
	| { type: "lineChanged"; copyLabel: string; change: LineChange }
	| { type: "lineRemoved"; copyLabel: string }
	/** Staff put a line's Copy back in stock with the Copy state change, so it can go out. */
	| { type: "putInStock"; copyLabel: string }
	| { type: "labelDismissed"; copyLabel: string }
	| { type: "paymentChanged"; change: PaymentChange }
	/** Staff said a large payment is right, or took that back. */
	| { type: "paymentChecked"; checked: boolean }
	/** Staff added an adjustment, changed it, or removed it, as null. */
	| { type: "adjusted"; adjustment: Adjustment | null }
	/** Staff said a large adjustment is right, or took that back. */
	| { type: "adjustmentChecked"; checked: boolean }
	| { type: "memberNoteChanged"; note: string }
	/** Staff typed a note's new text, as the Member's page has the note. */
	| { type: "noteEdited"; note: MemberNote; text: string }
	/** Staff marked a note to be deleted, as the Member's page has it, in place of any edit. */
	| { type: "noteDeleted"; note: MemberNote }
	| { type: "noteChangeUndone"; noteId: number }
	| { type: "confirming" }
	/** Confirming recorded nothing, since some of what it sent was refused. */
	| { type: "refused"; sent: Sent; refusals: VisitRefusals }
	/**
	 * Confirming recorded what it sent, the payment, adjustment and note about the Member among it:
	 * the page tells Staff so, apart from the visit.
	 */
	| { type: "confirmed"; sent: Sent }
	/**
	 * Confirming failed for a reason nobody planned for, which the error toast tells Staff, so
	 * nothing was recorded.
	 */
	| { type: "confirmFailed" }
	| { type: "failed"; problem: string }
	/** Staff discarded the visit, so it holds nothing and isn't open. */
	| { type: "discarded" };

/**
 * What a visit's due date moves, payment, adjustment, note about the Member and changes to their
 * notes are before anything is typed.
 */
const noMoneyOrNotes = {
	dueDateMoves: [],
	payment: { amount: "", note: "", checkedPence: null },
	adjustment: null,
	adjustmentCheckedPence: null,
	memberNote: "",
	noteChanges: [],
} as const satisfies Partial<Visit>;

/** A Member's visit, as their page has it. */
export type MembersVisit = Visit & { member: VisitMember };

/** A Member's visit on a day, in Bristol as YYYY-MM-DD, before anything is typed. */
export function visitOn(member: VisitMember, today: string): MembersVisit {
	return { member: whoseOf(member), ...nothingYetOn(today) };
}

/** Just whose a visit is, though their page has more. */
function whoseOf(member: VisitMember): VisitMember {
	return {
		memberNumber: member.memberNumber,
		forenames: member.forenames,
		surname: member.surname,
	};
}

/** A visit with no Member yet as a Member's, keeping everything in it. */
function takenOverBy(visit: Visit, member: VisitMember): MembersVisit {
	return { ...visit, member: whoseOf(member) };
}

/** A visit with no Member yet on a day, in Bristol as YYYY-MM-DD, before anything is added. */
function visitWithNoMemberOn(today: string): Visit {
	return { member: null, ...nothingYetOn(today) };
}

/** What a visit on a day, in Bristol as YYYY-MM-DD, holds before anything is typed. */
function nothingYetOn(today: string): Omit<Visit, "member"> {
	return {
		today,
		returns: [],
		neverReturned: [],
		lines: [],
		notFound: [],
		...noMoneyOrNotes,
		status: { is: "open" },
	};
}

/**
 * Whether a visit holds anything, so is open: lines, returns, Never returned endings, due date
 * moves, a payment or its note, an adjustment, a note about the Member or changes to their notes.
 * Labels no Copy has and spaces typed don't count.
 */
export function holdsAnything(visit: Visit): boolean {
	return (
		visit.lines.length > 0 ||
		visit.returns.length > 0 ||
		visit.neverReturned.length > 0 ||
		visit.dueDateMoves.length > 0 ||
		visit.payment.amount.trim() !== "" ||
		visit.payment.note.trim() !== "" ||
		visit.adjustment !== null ||
		visit.memberNote.trim() !== "" ||
		visit.noteChanges.length > 0
	);
}

/**
 * The visit a Member's page has, from the window's open visit, or null for none: theirs, if it's
 * open, as Staff left it; one with no Member yet, taken over as theirs (`takenOver`); or none
 * while someone else's is, as the page shows that it's open instead. With none open, it's the
 * window's visit if that's theirs from the page's day, so labels no Copy has still show, and
 * otherwise a new one for them on the page's day.
 */
export function visitOnMembersPage(
	open: Visit | null,
	member: VisitMember,
	today: string,
): MembersVisit | null {
	if (open && isOpenWithNoMember(open)) {
		return takenOverBy(open, member);
	}
	if (open && holdsAnything(open)) {
		return isTheirs(open, member) ? open : null;
	}
	return open && isTheirs(open, member) && open.today === today
		? open
		: visitOn(member, today);
}

/**
 * Whether the window's open visit has no Member yet, so the next Member's page opened takes it
 * over: one holding anything, as one holding nothing isn't open.
 */
export function isOpenWithNoMember(open: Visit | null): boolean {
	return open !== null && open.member === null && holdsAnything(open);
}

/** Whether a visit is this Member's. */
function isTheirs(visit: Visit, member: VisitMember): visit is MembersVisit {
	return visit.member?.memberNumber === member.memberNumber;
}

/**
 * The visit a page other than a Member's has, from the window's open visit: the open one, whoever's
 * it is, as Add to visit adds Copies to it and the status bar discards it, or with none open, a new
 * one with no Member yet on the day it is.
 */
function visitElsewhere(open: Visit | null, today: string): Visit {
	return open && holdsAnything(open) ? open : visitWithNoMemberOn(today);
}

/**
 * Something that happens to the visit a page has, on the day it is: on a Member's page, which has
 * them (`visitOnMembersPage`), or, with null for the Member, on any other page, as Add to visit
 * and the status bar have it (`visitElsewhere`).
 */
export type PageEvent = {
	member: VisitMember | null;
	today: string;
	event: VisitEvent;
};

/**
 * The window's one open visit, or null for none yet, after something happens on a page to the
 * visit it has: nothing, if it has none.
 */
export function openVisitAfter(
	open: Visit | null,
	{ member, today, event }: PageEvent,
): Visit | null {
	const visit = member
		? visitOnMembersPage(open, member, today)
		: visitElsewhere(open, today);
	return visit ? visitAfter(visit, event) : open;
}

/**
 * What changes the due date moves, payment, adjustment, note about the Member or changes to their
 * notes, none of which change while a confirm is under way, so a confirm recorded clears just what
 * it sent.
 */
const heldWhileConfirming = new Set<VisitEvent["type"]>([
	"dueDateMoved",
	"dueDateMoveUndone",
	"paymentChanged",
	"paymentChecked",
	"adjusted",
	"adjustmentChecked",
	"memberNoteChanged",
	"noteEdited",
	"noteDeleted",
	"noteChangeUndone",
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
						// It came back after all.
						neverReturned: visit.neverReturned.filter(
							(ending) => ending.copy.copyLabel !== event.copy.copyLabel,
						),
						// It's due back no longer.
						dueDateMoves: withoutMove(visit, event.copy.copyLabel),
						returns: [
							...visit.returns,
							{
								copy: event.copy,
								otherMember: null,
								returnedDate: event.returnedDate,
								fee: null,
								note: "",
								refusal: null,
							},
						],
					};
		case "bookedInFromOtherMember": {
			const line = visit.lines.find(
				(line) => line.copy.copyLabel === event.copyLabel,
			);
			const refusal = line?.refusal;
			if (
				!line ||
				refusal?.refused !== "out" ||
				visit.returns.some((ret) => ret.copy.copyLabel === event.copyLabel)
			) {
				return visit;
			}
			return {
				...visit,
				returns: [
					...visit.returns,
					{
						// Their Rental, as their page lists it.
						copy: {
							titleNumber: line.copy.titleNumber,
							titleName: line.copy.titleName,
							copyLabel: line.copy.copyLabel,
							outDate: refusal.outDate,
							dueDate: refusal.dueDate,
							overdueRatePence: refusal.overdueRatePence,
							overdue: overdueOn(event.returnedDate, refusal),
							loanPeriodDays: refusal.loanPeriodDays,
						},
						otherMember: refusal.member,
						returnedDate: event.returnedDate,
						fee: null,
						note: "",
						refusal: null,
					},
				],
			};
		}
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
		case "endedAsNeverReturned": {
			const { copyLabel } = event.copy;
			const ended = visit.neverReturned.some(
				(ending) => ending.copy.copyLabel === copyLabel,
			);
			return {
				...visit,
				// It isn't coming back after all.
				returns: visit.returns.filter(
					(ret) => ret.copy.copyLabel !== copyLabel,
				),
				dueDateMoves: withoutMove(visit, copyLabel),
				neverReturned: ended
					? // Changing how leaves why confirming refused it, which only ever says it's not Out.
						visit.neverReturned.map((ending) =>
							ending.copy.copyLabel === copyLabel
								? { ...ending, ...event.ending }
								: ending,
						)
					: [
							...visit.neverReturned,
							{ copy: event.copy, ...event.ending, refusal: null },
						],
			};
		}
		case "neverReturnedUndone":
			return {
				...visit,
				neverReturned: visit.neverReturned.filter(
					(ending) => ending.copy.copyLabel !== event.copyLabel,
				),
			};
		case "dueDateMoved": {
			const { copyLabel } = event.copy;
			if (isEnded(visit, copyLabel)) {
				return visit;
			}
			if (event.dueDate === event.copy.dueDate) {
				return { ...visit, dueDateMoves: withoutMove(visit, copyLabel) };
			}
			// Moved again, confirming checks it again.
			const move: DueDateMove = {
				copy: event.copy,
				dueDate: event.dueDate,
				refusal: null,
			};
			return {
				...visit,
				dueDateMoves: visit.dueDateMoves.some(
					(other) => other.copy.copyLabel === copyLabel,
				)
					? visit.dueDateMoves.map((other) =>
							other.copy.copyLabel === copyLabel ? move : other,
						)
					: [...visit.dueDateMoves, move],
			};
		}
		case "dueDateMoveUndone":
			return { ...visit, dueDateMoves: withoutMove(visit, event.copyLabel) };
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
		case "takenOver":
			return visit.member === null ? takenOverBy(visit, event.member) : visit;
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
									(line.refusal?.refused === "dueBeforeToday" ||
										line.refusal?.refused === "dueOverAYearAhead")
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
		case "putInStock":
			return {
				...visit,
				lines: visit.lines.map((line) =>
					line.copy.copyLabel === event.copyLabel &&
					line.refusal?.refused === "notInStock"
						? { ...line, refusal: null }
						: line,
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
		case "adjusted":
			return { ...visit, adjustment: event.adjustment };
		case "adjustmentChecked":
			return {
				...visit,
				adjustmentCheckedPence: event.checked
					? (visit.adjustment?.amountPence ?? null)
					: null,
			};
		case "memberNoteChanged":
			return { ...visit, memberNote: event.note };
		case "noteEdited": {
			const note = noteAsSeen(visit, event.note);
			// It's saved trimmed, so text that is the note's own, as typed or trimmed, changes nothing.
			return event.text === note.text || event.text.trim() === note.text
				? withoutNoteChange(visit, note.id)
				: withNoteChange(visit, note, event.text);
		}
		case "noteDeleted":
			return withNoteChange(visit, noteAsSeen(visit, event.note), null);
		case "noteChangeUndone":
			return withoutNoteChange(visit, event.noteId);
		case "confirming":
			return { ...visit, status: { is: "confirming" } };
		case "refused": {
			const returnsSent = new Set(event.sent.returns);
			const endingsSent = new Set(event.sent.neverReturned);
			const rentalsSent = new Set(event.sent.rentals);
			return {
				...visit,
				// Returns ticked, Copies ended and lines added while it was confirmed weren't sent, so
				// keep them as they were.
				returns: visit.returns.map((ret) =>
					returnsSent.has(ret.copy.copyLabel)
						? {
								...ret,
								refusal: refusalFor(ret.copy.copyLabel, event.refusals.returns),
							}
						: ret,
				),
				neverReturned: visit.neverReturned.map((ending) =>
					endingsSent.has(ending.copy.copyLabel)
						? {
								...ending,
								refusal: refusalFor(
									ending.copy.copyLabel,
									event.refusals.neverReturned,
								),
							}
						: ending,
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
				// These held still while it was under way, so it sent them all.
				dueDateMoves: visit.dueDateMoves.map((move) => ({
					...move,
					refusal: refusalFor(move.copy.copyLabel, event.refusals.dueDateMoves),
				})),
				noteChanges: visit.noteChanges.map((change) => ({
					...change,
					refusal:
						event.refusals.noteChanges.find(
							(refused) => refused.noteId === change.note.id,
						)?.refusal ?? null,
				})),
				status: { is: "open" },
			};
		}
		case "confirmed": {
			const returnsSent = new Set(event.sent.returns);
			const endingsSent = new Set(event.sent.neverReturned);
			const rentalsSent = new Set(event.sent.rentals);
			return {
				...visit,
				// Returns ticked, Copies ended and lines added while it was confirmed stay, for the next
				// confirm.
				returns: visit.returns.filter(
					(ret) => !returnsSent.has(ret.copy.copyLabel),
				),
				neverReturned: visit.neverReturned.filter(
					(ending) => !endingsSent.has(ending.copy.copyLabel),
				),
				lines: visit.lines.filter(
					(line) => !rentalsSent.has(line.copy.copyLabel),
				),
				notFound: [],
				// These held still while it was under way, so it sent them as they are.
				...noMoneyOrNotes,
				status: { is: "open" },
			};
		}
		case "confirmFailed":
			return { ...visit, status: { is: "open" } };
		case "failed":
			return { ...visit, status: { is: "failed", problem: event.problem } };
		case "discarded":
			return { member: visit.member, ...nothingYetOn(visit.today) };
	}
}

/** The visit's due date moves without any of the Copy with this label. */
function withoutMove(visit: Visit, copyLabel: string): DueDateMove[] {
	return visit.dueDateMoves.filter((move) => move.copy.copyLabel !== copyLabel);
}

/** Whether the Copy Out with this label is ticked back in or ended as Never returned. */
function isEnded(visit: Visit, copyLabel: string): boolean {
	return [...visit.returns, ...visit.neverReturned].some(
		(ended) => ended.copy.copyLabel === copyLabel,
	);
}

/**
 * A note as Staff saw it when they first changed it in the visit, or as the Member's page has it
 * if they haven't, so a change never takes in an edit made on another till since.
 */
function noteAsSeen(visit: Visit, note: MemberNote): MemberNote {
	return (
		visit.noteChanges.find((change) => change.note.id === note.id)?.note ?? note
	);
}

/**
 * The visit with a note, as Staff saw it, given the text they typed in its place, or null to
 * delete it, in place of any change it had.
 */
function withNoteChange(
	visit: Visit,
	note: MemberNote,
	newText: string | null,
): Visit {
	const hadChange = visit.noteChanges.some(
		(change) => change.note.id === note.id,
	);
	const change: NoteChange = { note, newText, refusal: null };
	return {
		...visit,
		noteChanges: hadChange
			? visit.noteChanges.map((other) =>
					other.note.id === note.id ? change : other,
				)
			: [...visit.noteChanges, change],
	};
}

/** The visit without any change to the note with this identity. */
function withoutNoteChange(visit: Visit, noteId: number): Visit {
	return {
		...visit,
		noteChanges: visit.noteChanges.filter(
			(change) => change.note.id !== noteId,
		),
	};
}

/**
 * Why confirming refused the return, line or due date move for a Copy, by its label, or null if it
 * didn't.
 */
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
 * What's wrong with a return's day, or null if nothing is: it's blank, or before the day its
 * Copy went out, or after the visit's day (`returnedDateRefusal`).
 */
export function returnedDateProblem(
	visit: Visit,
	ret: Return,
): ReturnedDateProblem | null {
	if (ret.returnedDate === "") {
		return "noReturnedDate";
	}
	return returnedDateRefusal(ret.returnedDate, {
		outDate: ret.copy.outDate,
		today: visit.today,
	});
}

/**
 * What's wrong with a line's Due date, or null if nothing is: it's blank, or before the visit's
 * day, or more than a year after it (`dueDateRefusal`).
 */
export function dueDateProblem(
	visit: Visit,
	line: Line,
): DueDateProblem | null {
	if (line.dueDate === "") {
		return "noDueDate";
	}
	return dueDateRefusal(line.dueDate, visit.today);
}

/**
 * What's wrong with a Due date typed to move a Copy Out's to, or null if nothing is: it's blank, or
 * before the visit's day, or more than a year after it, as for a line (`dueDateRefusal`).
 */
export function dueDateMoveProblem(
	visit: Visit,
	dueDate: string,
): DueDateProblem | null {
	if (dueDate === "") {
		return "noDueDate";
	}
	return dueDateRefusal(dueDate, visit.today);
}

/**
 * What the Move due date dialog starts with: the day the Copy Out's moved to, if it is, or else one
 * loan period of its Release after its Due date, or after the visit's day if it's Overdue or has
 * none, so keeping it for another loan takes just Move.
 */
export function dueDateMoveDraftOf(visit: Visit, copy: CopyOut): string {
	const move = visit.dueDateMoves.find(
		(move) => move.copy.copyLabel === copy.copyLabel,
	);
	if (move) {
		return move.dueDate;
	}
	// Days as YYYY-MM-DD are in order as text.
	const from =
		copy.dueDate !== null && copy.dueDate >= visit.today
			? copy.dueDate
			: visit.today;
	return daysAfter(from, copy.loanPeriodDays);
}

/**
 * What's wrong with a change to a note, or null if nothing is: it's an edit to nothing but spaces
 * (`noteHasText`).
 */
export function noteChangeProblem(
	change: NoteChange,
): NoteChangeProblem | null {
	return change.newText !== null && !noteHasText(change.newText)
		? "noText"
		: null;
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

/**
 * What a visit's returns, Never returned endings and lines come to, and whether it can be
 * confirmed.
 */
export function summaryOf(visit: Visit) {
	const canBookIn = visit.returns.filter((ret) => ret.refusal === null);
	const canEnd = visit.neverReturned.filter(
		(ending) => ending.refusal === null,
	);
	const canGoOut = visit.lines.filter(
		(line) => lineRefusal(visit, line) === null,
	);
	const canChangeNotes = visit.noteChanges.filter(
		(change) => change.refusal === null,
	);
	const canMove = visit.dueDateMoves.filter((move) => move.refusal === null);
	const feesOf = (returns: Return[]) =>
		returns.reduce((total, ret) => total + (returnFee(ret).feePence ?? 0), 0);
	const feesPence = feesOf(canBookIn.filter((ret) => ret.otherMember === null));
	const otherMembersFeesPence = feesOf(
		canBookIn.filter((ret) => ret.otherMember !== null),
	);
	const neverReturnedPence = canEnd.reduce(
		(total, ending) => total + ending.chargePence,
		0,
	);
	const pricesPence = canGoOut.reduce(
		(total, line) => total + (parsePounds(line.price) ?? 0),
		0,
	);
	const paymentPence = amountPence(visit.payment.amount, parseSignedPounds);
	const largePayment =
		paymentPence !== null && Math.abs(paymentPence) > largeAmountPence;
	const paymentProblem = paymentProblemOf(paymentPence, visit.payment.note);
	// An amount changed since Staff said it was right needs saying again.
	const largePaymentChecked =
		largePayment && visit.payment.checkedPence === paymentPence;
	const adjustmentPence = visit.adjustment?.amountPence ?? 0;
	const largeAdjustment = Math.abs(adjustmentPence) > largeAmountPence;
	const largeAdjustmentChecked =
		largeAdjustment && visit.adjustmentCheckedPence === adjustmentPence;
	return {
		/**
		 * What the Overdue fees of the returns that can be booked in from the Member visiting come
		 * to, in pence.
		 */
		feesPence,
		/**
		 * What the Overdue fees of the returns that can be booked in from other Members come to, in
		 * pence: on their Balances, so not part of the visit's total.
		 */
		otherMembersFeesPence,
		/** What the prices typed of the lines that can go out come to, in pence. */
		pricesPence,
		/**
		 * What the charges for the Rentals ended as Never returned that can be ended come to, in
		 * pence.
		 */
		neverReturnedPence,
		/** What the visit comes to, in pence: those fees, prices and charges. */
		totalPence: feesPence + pricesPence + neverReturnedPence,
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
		/** The adjustment, in pence: negative for a charge, or 0 for none. */
		adjustmentPence,
		/** Whether the adjustment is large enough that Staff must say it's right before it's sent. */
		largeAdjustment,
		/** Whether Staff said the large adjustment, as it is now, is right. */
		largeAdjustmentChecked,
		/**
		 * The changes to the Member's notes, as This visit lists them: in the order made, by the day
		 * each note was written, or null if that isn't known, but not its text, as the note itself is
		 * beside it.
		 */
		notesToChange: visit.noteChanges.map((change) => ({
			noteId: change.note.id,
			deleting: change.newText === null,
			writtenDate: change.note.writtenDate,
		})),
		/**
		 * Whether any return, Never returned ending, line, due date move or note change was refused.
		 */
		anyRefused:
			canBookIn.length < visit.returns.length ||
			canEnd.length < visit.neverReturned.length ||
			canGoOut.length < visit.lines.length ||
			canMove.length < visit.dueDateMoves.length ||
			canChangeNotes.length < visit.noteChanges.length,
		/**
		 * Whether it can be confirmed: it has returns, Never returned endings, lines, due date moves, a
		 * payment, an adjustment, a note about the Member or changes to their notes, each return can
		 * be booked in on its day for a fee, each Never returned ending can be ended, each line can go
		 * out at a price on its Due date, each due date move can be made, each note change can be
		 * made, with text if it's an edit, and the payment and adjustment can be sent, once Staff say
		 * each is right if it's large.
		 */
		ready:
			(canBookIn.length + canEnd.length + canGoOut.length + canMove.length >
				0 ||
				paymentPence !== 0 ||
				visit.adjustment !== null ||
				visit.memberNote.trim() !== "" ||
				visit.noteChanges.length > 0) &&
			canBookIn.length === visit.returns.length &&
			canEnd.length === visit.neverReturned.length &&
			canGoOut.length === visit.lines.length &&
			canMove.length === visit.dueDateMoves.length &&
			canChangeNotes.length === visit.noteChanges.length &&
			canBookIn.every(
				(ret) =>
					returnedDateProblem(visit, ret) === null &&
					returnFee(ret).feePence !== null,
			) &&
			canGoOut.every(
				(line) =>
					parsePounds(line.price) !== null &&
					dueDateProblem(visit, line) === null,
			) &&
			visit.dueDateMoves.every(
				(move) => dueDateMoveProblem(visit, move.dueDate) === null,
			) &&
			visit.noteChanges.every((change) => noteChangeProblem(change) === null) &&
			paymentProblem === null &&
			(!largePayment || largePaymentChecked) &&
			(!largeAdjustment || largeAdjustmentChecked),
	};
}

/**
 * What a Member with this Balance has to pay for the visit, in pence: enough to bring their
 * Balance back to zero after its charges and adjustment, or nothing if they're in credit.
 */
export function amountToPay(visit: Visit, balance: Balance): number {
	const { totalPence, adjustmentPence } = summaryOf(visit);
	return Math.max(0, totalPence - adjustmentPence - penceOf(balance));
}

/**
 * The Balance a visit leaves a Member with this Balance with, if it's confirmed as it is: after
 * its charges, its adjustment and its payment, if that's an amount.
 */
export function balanceAfter(visit: Visit, balance: Balance): Balance {
	const { totalPence, adjustmentPence, paymentPence } = summaryOf(visit);
	return balanceOf(
		penceOf(balance) - totalPence + adjustmentPence + (paymentPence ?? 0),
	);
}

/**
 * What Staff settle with the Member before confirming a visit, as its confirmation dialog lists
 * it: the Copies to hand over and to take back, the Due dates moved, the payment to take or give
 * back, and what the Member is left owing, which, with no payment typed, is the payment forgotten.
 */
export function toSettle(
	visit: Visit,
	balance: Balance,
): {
	/** The Copies going out, each with its Due date, as YYYY-MM-DD, in the order added. */
	handOver: { titleName: string; copyLabel: string; dueDate: string }[];
	/** The Copies brought back, in the order ticked: not those ended as Never returned. */
	takeBack: { titleName: string; copyLabel: string }[];
	/**
	 * The Copies Out whose Due dates move, in the order first moved, each with the Due date it had,
	 * if any, and the one it moves to, as YYYY-MM-DD.
	 */
	moveDueDates: {
		titleName: string;
		copyLabel: string;
		dueDate: string | null;
		newDueDate: string;
	}[];
	/** The payment typed, in pence: negative for a refund, 0 for none. */
	paymentPence: number;
	/** What the Member owes once it's confirmed, in pence: 0 if nothing. */
	owedAfterPence: number;
} {
	const after = balanceAfter(visit, balance);
	return {
		handOver: visit.lines.map(({ copy, dueDate }) => ({
			titleName: copy.titleName,
			copyLabel: copy.copyLabel,
			dueDate,
		})),
		takeBack: visit.returns.map(({ copy }) => ({
			titleName: copy.titleName,
			copyLabel: copy.copyLabel,
		})),
		moveDueDates: visit.dueDateMoves.map(({ copy, dueDate }) => ({
			titleName: copy.titleName,
			copyLabel: copy.copyLabel,
			dueDate: copy.dueDate,
			newDueDate: dueDate,
		})),
		paymentPence: summaryOf(visit).paymentPence ?? 0,
		owedAfterPence: after.state === "owing" ? after.pence : 0,
	};
}

/** The adjustment an adjustment typed in its dialog makes, or why it can't be added. */
export function adjustmentFrom(
	draft: AdjustmentDraft,
):
	| { adjustment: Adjustment; problem: null }
	| { adjustment: null; problem: AdjustmentProblem } {
	// Its credit or charge gives its sign, so what's typed is never negative.
	const pence = amountPence(draft.amount, parsePounds);
	if (pence === null) {
		return { adjustment: null, problem: "notAnAmount" };
	}
	if (pence === 0) {
		return { adjustment: null, problem: "noAmount" };
	}
	if (draft.note.trim() === "") {
		return { adjustment: null, problem: "noNote" };
	}
	return {
		adjustment: {
			amountPence: draft.kind === "charge" ? -pence : pence,
			note: draft.note,
		},
		problem: null,
	};
}

/**
 * What the adjustment dialog starts with: the adjustment it changes, or a credit with nothing
 * typed.
 */
export function draftOf(adjustment: Adjustment | null): AdjustmentDraft {
	if (!adjustment) {
		return { kind: "credit", amount: "", note: "" };
	}
	return {
		kind: adjustment.amountPence < 0 ? "charge" : "credit",
		amount: penceAsPounds(Math.abs(adjustment.amountPence)),
		note: adjustment.note,
	};
}

/** The Never returned ending typed in its dialog, or why it can't be added. */
export function neverReturnedFrom(
	draft: NeverReturnedDraft,
):
	| { ending: NeverReturnedEnding; problem: null }
	| { ending: null; problem: NeverReturnedProblem } {
	// It only ever adds to what the Member owes, so what's typed is never negative.
	const chargePence = amountPence(draft.charge, parsePounds);
	if (chargePence === null) {
		return { ending: null, problem: "notAnAmount" };
	}
	if (!noteHasAmount(chargePence, draft.note)) {
		return { ending: null, problem: "noAmount" };
	}
	return {
		ending: { chargePence, note: draft.note, copyState: draft.copyState },
		problem: null,
	};
}

/**
 * What the Never returned dialog starts with: the ending it changes, or nothing charged for a Copy
 * that's to be Retired.
 */
export function neverReturnedDraftOf(
	ending: NeverReturnedEnding | null,
): NeverReturnedDraft {
	if (!ending) {
		return { charge: "", note: "", copyState: "retired" };
	}
	return {
		charge: ending.chargePence === 0 ? "" : penceAsPounds(ending.chargePence),
		note: ending.note,
		copyState: ending.copyState,
	};
}

/** Why a payment can't be sent, from its amount in pence and its note, or null. */
function paymentProblemOf(
	pence: number | null,
	note: string,
): PaymentProblem | null {
	if (pence === null) {
		return "notAnAmount";
	}
	if (!noteHasAmount(pence, note)) {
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

/** Whether the Copy with this label is going out on the visit, as a line, so can't be added again. */
export function isGoingOut(visit: Visit, copyLabel: string): boolean {
	return visit.lines.some((line) => line.copy.copyLabel === copyLabel);
}

/**
 * The Copies to list as Out: those the Member has Out, as their page lists them, then any ticked
 * back in, then any whose Rentals are ended as Never returned, then any whose Due dates are moved,
 * that have left that list since, so what confirming says of them shows.
 */
export function copiesListed(copiesOut: CopyOut[], visit: Visit): CopyOut[] {
	const listed = new Set(copiesOut.map((copy) => copy.copyLabel));
	return [
		...copiesOut,
		...[...visit.returns, ...visit.neverReturned, ...visit.dueDateMoves]
			.map((ended) => ended.copy)
			.filter((copy) => !listed.has(copy.copyLabel)),
	];
}

/**
 * The notes to list: the Member's, as their page lists them, then any the visit changes that have
 * left that list since, deleted on another till, so what confirming says of them shows.
 */
export function notesListed(
	notes: MemberNote[],
	visit: Pick<Visit, "noteChanges">,
): MemberNote[] {
	const listed = new Set(notes.map((note) => note.id));
	return [
		...notes,
		...visit.noteChanges
			.map((change) => change.note)
			.filter((note) => !listed.has(note.id)),
	];
}

/**
 * What confirming a visit sends: each return and line as Staff agreed it, or null if it can't be
 * confirmed yet (`summaryOf`). A return's Overdue fee is sent only if Staff typed one, so the rule
 * gives it otherwise, and one booked in from another Member names them by Member number.
 */
export function confirmationOf(
	visit: Visit,
): Omit<VisitToConfirm, "memberNumber"> | null {
	const { ready, paymentPence } = summaryOf(visit);
	if (!ready || paymentPence === null) {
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
			...(ret.otherMember === null
				? {}
				: { otherMemberNumber: ret.otherMember.memberNumber }),
		})),
		neverReturned: visit.neverReturned.map((ending) => ({
			copyLabel: ending.copy.copyLabel,
			chargePence: ending.chargePence,
			note: ending.note,
			copyState: ending.copyState,
		})),
		rentals: visit.lines.map((line) => ({
			copyLabel: line.copy.copyLabel,
			rentalPricePence: parsePounds(line.price) ?? 0,
			dueDate: line.dueDate,
			note: line.note,
		})),
		dueDateMoves: visit.dueDateMoves.map((move) => ({
			copyLabel: move.copy.copyLabel,
			dueDate: move.dueDate,
		})),
		...(paymentPence === 0
			? {}
			: { payment: { amountPence: paymentPence, note: visit.payment.note } }),
		...(visit.adjustment ? { adjustment: visit.adjustment } : {}),
		...(visit.memberNote.trim() === "" ? {} : { memberNote: visit.memberNote }),
		noteChanges: visit.noteChanges.map((change) => ({
			noteId: change.note.id,
			seenText: change.note.text,
			newText: change.newText,
		})),
	};
}
