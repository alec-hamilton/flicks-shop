import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import type { Balance } from "#/admin/lib/balance";
import {
	formatBalance,
	formatPence,
	formatPenceChange,
} from "#/admin/lib/format";
import {
	type Adjustment,
	amountToPay,
	balanceAfter,
	confirmationOf,
	holdsAnything,
	type LineChange,
	type MembersVisit,
	type NeverReturnedEnding,
	type PaymentChange,
	type ReturnChange,
	type Sent,
	summaryOf,
	toSettle,
	type VisitEvent,
} from "#/admin/lib/visit";
import { changeCopyState } from "#/admin/server/staff/copies";
import { confirmVisit, findCopies } from "#/admin/server/staff/counter";
import type { Visit as VisitToConfirm } from "#/admin/server/staff/counter.server";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import { useOpenVisit } from "./openVisit";
import { useStaffFn } from "./useStaffFn";

/**
 * The visit a Member's page has (`visitOnMembersPage`), held in the window until Staff confirm or
 * discard it: the Copies Out ticked back in or whose Rentals are ended as Never returned, its
 * lines, the labels typed that no Copy has, its payment, adjustment, note about the Member and
 * changes to their notes, where it stands, what it comes to, the amount for a Member with
 * `balance` to pay, and what Staff can do to it. Confirming records all of it or, if anything is
 * refused, none of it. The visit is on the day it started: returns are on it unless Staff set an
 * earlier day. Any call that fails for a reason nobody planned for shows the error toast.
 */
export function useVisit(visit: MembersVisit, balance: Balance) {
	const router = useRouter();
	const openVisit = useOpenVisit();
	const find = useStaffFn(findCopies, "Couldn't look up the Copy labels");
	const record = useStaffFn(confirmVisit, "Couldn't confirm the visit");
	const changeState = useStaffFn(
		changeCopyState,
		"Couldn't put the Copy back in stock",
	);
	const { member, today } = visit;
	const { memberNumber } = member;
	// To the Member's visit wherever Staff are when it happens, as a lookup may finish after they
	// leave the page. Hands back the window's open visit after it.
	const dispatch = (event: VisitEvent) =>
		openVisit.dispatch({ member, today, event });

	return {
		...visit,
		...summaryOf(visit),
		/** What the Member has to pay, in pence (`amountToPay`). */
		amountToPayPence: amountToPay(visit, balance),
		/** The Balance the visit leaves the Member with, if it's confirmed as it is (`balanceAfter`). */
		balanceAfter: balanceAfter(visit, balance),
		/** What Staff settle with the Member before confirming (`toSettle`). */
		toSettle: toSettle(visit, balance),

		/** Ticks a Copy Out back in, returned on the visit's day unless Staff set an earlier day. */
		tickReturn(copy: CopyOut) {
			dispatch({ type: "returnTicked", copy, returnedDate: today });
		},

		untickReturn(copyLabel: string) {
			dispatch({ type: "returnUnticked", copyLabel });
		},

		changeReturn(copyLabel: string, change: ReturnChange) {
			dispatch({ type: "returnChanged", copyLabel, change });
		},

		/**
		 * Books a line's Copy, Out to another Member, in from them, returned on the visit's day unless
		 * Staff set an earlier day, so it can go out to this one.
		 */
		bookInFromOtherMember(copyLabel: string) {
			dispatch({
				type: "bookedInFromOtherMember",
				copyLabel,
				returnedDate: today,
			});
		},

		/**
		 * Puts a line's Copy, refused as not in stock, back in stock with the Copy state change, so it
		 * can go out: straight away, apart from the visit, as the disc is in Staff's hand.
		 */
		async putInStock(copyLabel: string) {
			const changed = await changeState({
				data: { copyLabel, copyState: "in_stock" },
			});
			if (changed?.changed) {
				dispatch({ type: "putInStock", copyLabel });
			} else if (changed) {
				dispatch({
					type: "failed",
					problem: `No Copy has label ${copyLabel} any more.`,
				});
			}
		},

		/**
		 * Ends a Copy Out's Rental as Never returned, as Staff chose, in place of its return if it was
		 * ticked back in, or changes how.
		 */
		endAsNeverReturned(copy: CopyOut, ending: NeverReturnedEnding) {
			dispatch({ type: "endedAsNeverReturned", copy, ending });
		},

		undoNeverReturned(copyLabel: string) {
			dispatch({ type: "neverReturnedUndone", copyLabel });
		},

		/**
		 * Moves a Copy Out's Due date to a day, as YYYY-MM-DD, or changes the day: its own Due date
		 * undoes the move.
		 */
		moveDueDate(copy: CopyOut, dueDate: string) {
			dispatch({ type: "dueDateMoved", copy, dueDate });
		},

		undoDueDateMove(copyLabel: string) {
			dispatch({ type: "dueDateMoveUndone", copyLabel });
		},

		/** Adds the Copies with the labels typed as lines, each once, and lists the labels no Copy has. */
		async addCopies(labels: string) {
			const found = await find({ data: { labels } });
			if (found) {
				dispatch({ type: "found", labels: found });
			}
		},

		changeLine(copyLabel: string, change: LineChange) {
			dispatch({ type: "lineChanged", copyLabel, change });
		},

		removeLine(copyLabel: string) {
			dispatch({ type: "lineRemoved", copyLabel });
		},

		dismiss(copyLabel: string) {
			dispatch({ type: "labelDismissed", copyLabel });
		},

		changePayment(change: PaymentChange) {
			dispatch({ type: "paymentChanged", change });
		},

		/** Says a large payment is right, so it can be sent, or takes that back. */
		checkPayment(checked: boolean) {
			dispatch({ type: "paymentChecked", checked });
		},

		/** Says a large adjustment is right, so it can be sent, or takes that back. */
		checkAdjustment(checked: boolean) {
			dispatch({ type: "adjustmentChecked", checked });
		},

		/** Adds the adjustment, or puts it in place of the one added, or removes it, as null. */
		adjust(adjustment: Adjustment | null) {
			dispatch({ type: "adjusted", adjustment });
		},

		/** Adds a note about the Member, puts one in place of the note added, or removes it, as "". */
		changeMemberNote(note: string) {
			dispatch({ type: "memberNoteChanged", note });
		},

		/** Gives one of the Member's notes, as their page has it, the text typed in its place. */
		editNote(note: MemberNote, text: string) {
			dispatch({ type: "noteEdited", note, text });
		},

		/** Marks one of the Member's notes, as their page has it, to be deleted, in place of any edit. */
		deleteNote(note: MemberNote) {
			dispatch({ type: "noteDeleted", note });
		},

		undoNoteChange(noteId: number) {
			dispatch({ type: "noteChangeUndone", noteId });
		},

		/** Discards the visit, so nothing in it is recorded and it's no longer open. */
		discard() {
			dispatch({ type: "discarded" });
		},

		/**
		 * Records the visit, then tells Staff what it recorded and the Member's Balance after it, has
		 * the page show their Copies Out, Balance and notes as they now are, and takes Staff to the
		 * home screen for the next customer: unless anything was added to it while it was under way,
		 * for another confirm, or they've left the Member's page since. If a change to a note is
		 * refused, has the page show their notes as they now are. Nothing, if it can't be confirmed
		 * yet.
		 */
		async confirm() {
			const confirmation = confirmationOf(visit);
			if (!confirmation) {
				return;
			}
			const sent: Sent = {
				returns: confirmation.returns.map((ret) => ret.copyLabel),
				neverReturned: confirmation.neverReturned.map(
					(ending) => ending.copyLabel,
				),
				rentals: confirmation.rentals.map((rental) => rental.copyLabel),
			};
			dispatch({ type: "confirming" });
			const recorded = await record({
				data: { memberNumber, ...confirmation },
			});
			if (recorded === undefined) {
				// It failed, as the error toast says, or Staff are signing in again: nothing was
				// recorded, so it can be confirmed again.
				dispatch({ type: "confirmFailed" });
				return;
			}
			if (recorded === null) {
				dispatch({
					type: "failed",
					problem: `No Member has number ${memberNumber} any more, so nothing was recorded.`,
				});
			} else if (!recorded.confirmed) {
				dispatch({ type: "refused", sent, refusals: recorded.refusals });
				if (recorded.refusals.noteChanges.length > 0) {
					await router.invalidate();
				}
			} else {
				const open = dispatch({ type: "confirmed", sent });
				toast.success("Visit recorded", {
					description: `${whatWasRecorded(confirmation)} ${formatBalance(recorded.balance)}.`,
				});
				// Before leaving, so the page Staff come back to, and the menu's counts, are as they now
				// are.
				await router.invalidate();
				// Where Staff are, or are going if they clicked away while it was under way and the page
				// they chose is still loading.
				const onTheirPage =
					router.latestLocation.pathname ===
					router.buildLocation({
						to: "/members/$memberNumber",
						params: { memberNumber: String(memberNumber) },
					}).pathname;
				if (onTheirPage && !(open && holdsAnything(open))) {
					await router.navigate({ to: "/" });
				}
			}
		},
	};
}

/** The visit as `useVisit` holds it, with what it comes to and what Staff can do to it. */
export type VisitHere = ReturnType<typeof useVisit>;

/**
 * What a confirm recorded, as Staff read it: 1 return, 1 ended as Never returned, 1 due date
 * moved, 2 Rentals, a payment of £5.00, an adjustment of +£1.00, a new note, 1 note changed and 2
 * notes deleted.
 */
function whatWasRecorded({
	returns,
	neverReturned,
	dueDateMoves,
	rentals,
	payment,
	adjustment,
	memberNote,
	noteChanges,
}: Omit<VisitToConfirm, "memberNumber">): string {
	const deleted = noteChanges.filter(
		(change) => change.newText === null,
	).length;
	const changed = noteChanges.length - deleted;
	const parts = [
		returns.length > 0
			? `${returns.length} ${returns.length === 1 ? "return" : "returns"}`
			: null,
		neverReturned.length > 0
			? `${neverReturned.length} ended as Never returned`
			: null,
		dueDateMoves.length > 0
			? `${dueDateMoves.length} ${dueDateMoves.length === 1 ? "due date" : "due dates"} moved`
			: null,
		rentals.length > 0
			? `${rentals.length} ${rentals.length === 1 ? "Rental" : "Rentals"}`
			: null,
		payment
			? `a ${payment.amountPence < 0 ? "refund" : "payment"} of ${formatPence(Math.abs(payment.amountPence))}`
			: null,
		adjustment
			? `an adjustment of ${formatPenceChange(adjustment.amountPence)}`
			: null,
		memberNote ? "a new note" : null,
		changed > 0
			? `${changed} ${changed === 1 ? "note" : "notes"} changed`
			: null,
		deleted > 0
			? `${deleted} ${deleted === 1 ? "note" : "notes"} deleted`
			: null,
	].filter((part) => part !== null);
	const last = parts.pop();
	const sentence =
		parts.length === 0 ? `${last}` : `${parts.join(", ")} and ${last}`;
	return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}
