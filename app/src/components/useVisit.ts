import { useRouter } from "@tanstack/react-router";
import { useReducer } from "react";
import { parsePounds } from "#/lib/pounds";
import { type LineChange, newVisit, summaryOf, visitAfter } from "#/lib/visit";
import { confirmVisit, findCopies } from "#/server/staff/counter";
import { useStaffFn } from "./useStaffFn";

/**
 * A Member's visit to the counter, held in the browser until Staff confirm it: its lines, the
 * labels typed that no Copy has, where it stands, what its lines come to, and what Staff can do
 * to it. Confirming records all of it or, if any line is refused, none of it.
 */
export function useVisit(memberNumber: number) {
	const router = useRouter();
	const find = useStaffFn(findCopies);
	const record = useStaffFn(confirmVisit);
	const [visit, dispatch] = useReducer(visitAfter, newVisit);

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
		...summaryOf(visit.lines),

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

		/** Records the visit, then has the page show the Member's Copies Out and Balance as they are. */
		async confirm() {
			const rentals = visit.lines.flatMap((line) => {
				const rentalPricePence = parsePounds(line.price);
				return rentalPricePence === null
					? []
					: [
							{
								copyLabel: line.copy.copyLabel,
								rentalPricePence,
								dueDate: line.dueDate,
							},
						];
			});
			const sent = rentals.map((rental) => rental.copyLabel);
			dispatch({ type: "confirming" });
			const recorded = await telling(
				"Couldn't confirm the visit, so nothing was recorded. Try again.",
				() => record({ data: { memberNumber, rentals } }),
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
				dispatch({ type: "confirmed", sent, balance: recorded.balance });
				await router.invalidate();
			}
		},
	};
}
