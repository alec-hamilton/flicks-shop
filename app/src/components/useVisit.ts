import { useRouter } from "@tanstack/react-router";
import { useReducer } from "react";
import { toast } from "sonner";
import { formatBalance } from "#/lib/format";
import {
	confirmationOf,
	type LineChange,
	newVisit,
	type ReturnChange,
	type Sent,
	summaryOf,
	visitAfter,
} from "#/lib/visit";
import { confirmVisit, findCopies } from "#/server/staff/counter";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import { useStaffFn } from "./useStaffFn";

/**
 * A Member's visit to the counter, held in the browser until Staff confirm it: the Copies Out
 * ticked back in, its lines, the labels typed that no Copy has, where it stands, what it comes to,
 * and what Staff can do to it. Confirming records all of it or, if anything is refused, none of
 * it. Returns are on `today` unless Staff set an earlier day, and it starts with `returning`
 * ticked back in, if given.
 */
export function useVisit(
	memberNumber: number,
	today: string,
	returning: CopyOut | undefined,
) {
	const router = useRouter();
	const find = useStaffFn(findCopies);
	const record = useStaffFn(confirmVisit);
	const [visit, dispatch] = useReducer(visitAfter, returning, (copy) =>
		copy
			? visitAfter(newVisit, {
					type: "returnTicked",
					copy,
					returnedDate: today,
				})
			: newVisit,
	);

	/**
	 * What a Staff function call gives, or undefined if it failed, when Staff are told what
	 * failed, or if it sent them to sign in again.
	 */
	async function telling<T>(
		failed: string,
		call: () => Promise<T | undefined>,
	): Promise<T | undefined> {
		try {
			return await call();
		} catch (error) {
			console.error(error);
			dispatch({ type: "failed", problem: failed });
			return undefined;
		}
	}

	return {
		...visit,
		...summaryOf(visit),

		/** Ticks a Copy Out back in, returned today unless Staff set an earlier day. */
		tickReturn(copy: CopyOut) {
			dispatch({ type: "returnTicked", copy, returnedDate: today });
		},

		untickReturn(copyLabel: string) {
			dispatch({ type: "returnUnticked", copyLabel });
		},

		changeReturn(copyLabel: string, change: ReturnChange) {
			dispatch({ type: "returnChanged", copyLabel, change });
		},

		/** Adds the Copies with the labels typed as lines, each once, and lists the labels no Copy has. */
		async addCopies(labels: string) {
			const found = await telling(
				`Couldn't look up ${labels.trim()}. Type it again.`,
				() => find({ data: { labels } }),
			);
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

		/**
		 * Records the visit, then tells Staff what it recorded and the Member's Balance after it, and
		 * has the page show their Copies Out and Balance as they are. Nothing, if it can't be
		 * confirmed yet.
		 */
		async confirm() {
			const confirmation = confirmationOf(visit);
			if (!confirmation) {
				return;
			}
			const sent: Sent = {
				returns: confirmation.returns.map((ret) => ret.copyLabel),
				rentals: confirmation.rentals.map((rental) => rental.copyLabel),
			};
			dispatch({ type: "confirming" });
			const recorded = await telling(
				"Couldn't confirm the visit, so nothing was recorded. Try again.",
				() => record({ data: { memberNumber, ...confirmation } }),
			);
			if (recorded === undefined) {
				return;
			}
			if (recorded === null) {
				dispatch({
					type: "failed",
					problem: `No Member has number ${memberNumber} any more, so nothing was recorded.`,
				});
			} else if (!recorded.confirmed) {
				dispatch({ type: "refused", sent, refusals: recorded.refusals });
			} else {
				dispatch({ type: "confirmed", sent });
				toast.success("Visit recorded", {
					description: `${whatWasRecorded(sent)} ${formatBalance(recorded.balance)}.`,
				});
				await router.invalidate();
			}
		},
	};
}

/** What a confirm recorded, as Staff read it: 1 return and 2 Rentals. */
function whatWasRecorded(sent: Sent): string {
	const returns = sent.returns.length;
	const rentals = sent.rentals.length;
	const counts = [
		returns > 0 ? `${returns} ${returns === 1 ? "return" : "returns"}` : null,
		rentals > 0 ? `${rentals} ${rentals === 1 ? "Rental" : "Rentals"}` : null,
	].filter((count) => count !== null);
	return `${counts.join(" and ")}.`;
}
