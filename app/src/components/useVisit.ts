import { useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useReducer } from "react";
import { parsePounds, penceAsPounds } from "#/lib/pounds";
import { confirmVisit, findCopies } from "#/server/staff/counter";
import type {
	LabelFound,
	LineRefused,
	Refusal,
	RentalLine,
} from "#/server/staff/counter.server";
import type { Balance } from "#/server/staff/money.server";
import { isStaffRefusal } from "#/server/staff/refusal";

/** A line of the visit as Staff have it: the Copy found, and the price and Due date agreed. */
export type Line = {
	copy: RentalLine;
	/** The price as typed, in pounds. */
	price: string;
	/** As YYYY-MM-DD. */
	dueDate: string;
	/** Why it can't go out, from finding it or from confirming the visit. */
	refusal: Refusal | null;
};

/** What Staff can change on a line. */
export type LineChange = Partial<Pick<Line, "price" | "dueDate">>;

/** A label typed that no Copy has. */
export type LabelNotFound = Extract<LabelFound, { found: "none" }>;

/** Where the visit stands. */
export type VisitStatus =
	| { is: "open" }
	| { is: "confirming" }
	/** Recorded: how many Rentals, and the Member's Balance after them. */
	| { is: "confirmed"; rentals: number; balance: Balance }
	/** Looking labels up or confirming failed, and why, as Staff read it. */
	| { is: "failed"; problem: string };

type Visit = {
	lines: Line[];
	/** The labels typed that no Copy has, each with its Title's Copies to pick from. */
	notFound: LabelNotFound[];
	status: VisitStatus;
};

/** What happens to a visit. */
type VisitEvent =
	| { type: "found"; labels: LabelFound[] }
	| { type: "lineChanged"; copyLabel: string; change: LineChange }
	| { type: "lineRemoved"; copyLabel: string }
	| { type: "labelDismissed"; copyLabel: string }
	| { type: "confirming" }
	/** Confirming recorded nothing, since some of the lines sent, by Copy label, were refused. */
	| { type: "refused"; sent: string[]; refusals: LineRefused[] }
	/** Confirming recorded the lines sent, by Copy label. */
	| { type: "confirmed"; sent: string[]; balance: Balance }
	| { type: "failed"; problem: string };

const newVisit: Visit = { lines: [], notFound: [], status: { is: "open" } };

/** The visit after something happens to it. */
function visitAfter(visit: Visit, event: VisitEvent): Visit {
	switch (event.type) {
		case "found": {
			const added = new Set(visit.lines.map((line) => line.copy.copyLabel));
			const typedAgain = new Set(
				event.labels.map((label) =>
					label.found === "copy" ? label.line.copyLabel : label.copyLabel,
				),
			);
			return {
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
		case "confirming":
			return { ...visit, status: { is: "confirming" } };
		case "refused": {
			const sent = new Set(event.sent);
			return {
				...visit,
				// Lines added while it was confirmed weren't sent, so keep what was found of them.
				lines: visit.lines.map((line) =>
					sent.has(line.copy.copyLabel)
						? {
								...line,
								refusal:
									event.refusals.find(
										(refused) => refused.copyLabel === line.copy.copyLabel,
									)?.refusal ?? null,
							}
						: line,
				),
				status: { is: "open" },
			};
		}
		case "confirmed": {
			const sent = new Set(event.sent);
			return {
				// Lines added while it was confirmed stay, for the next confirm.
				lines: visit.lines.filter((line) => !sent.has(line.copy.copyLabel)),
				notFound: [],
				status: {
					is: "confirmed",
					rentals: event.sent.length,
					balance: event.balance,
				},
			};
		}
		case "failed":
			return { ...visit, status: { is: "failed", problem: event.problem } };
	}
}

/** A line for a Copy found, at the price and Due date it starts with. */
function lineFound(copy: RentalLine): Line {
	return {
		copy,
		price: penceAsPounds(copy.rentalPricePence),
		dueDate: copy.dueDate,
		refusal: copy.refusal,
	};
}

/**
 * A Member's visit to the counter, held in the browser until Staff confirm it: its lines, the
 * labels typed that no Copy has, where it stands, what its lines come to, and what Staff can do
 * to it. Confirming records all of it or, if any line is refused, none of it.
 */
export function useVisit(memberNumber: number) {
	const router = useRouter();
	const navigate = useNavigate();
	const find = useServerFn(findCopies);
	const record = useServerFn(confirmVisit);
	const [visit, dispatch] = useReducer(visitAfter, newVisit);

	/**
	 * What a Staff function returns, or undefined if it failed: then Staff are sent to sign in
	 * again if it was refused for who they are, and otherwise told what failed.
	 */
	async function asStaff<T>(
		call: () => Promise<T>,
		failed: string,
	): Promise<T | undefined> {
		try {
			return await call();
		} catch (error) {
			if (isStaffRefusal(error)) {
				await navigate({ to: "/admin/signed-out" });
			} else {
				console.error(error);
				dispatch({ type: "failed", problem: failed });
			}
			return undefined;
		}
	}

	const canGoOut = visit.lines.filter((line) => line.refusal === null);

	return {
		...visit,
		/** What the lines that can go out come to, in pence. */
		totalPence: canGoOut.reduce(
			(total, line) => total + (parsePounds(line.price) ?? 0),
			0,
		),
		/** Whether any line was refused. */
		anyRefused: canGoOut.length < visit.lines.length,
		/** Whether it can be confirmed: it has lines, and each can go out at a price on a day. */
		ready:
			visit.lines.length > 0 &&
			visit.lines.every(
				(line) =>
					line.refusal === null &&
					parsePounds(line.price) !== null &&
					line.dueDate !== "",
			),

		/** Adds the Copies with the labels typed as lines, each once, and lists the labels no Copy has. */
		async addCopies(labels: string) {
			const found = await asStaff(
				() => find({ data: { labels } }),
				`Couldn't look up ${labels.trim()}. Type it again.`,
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
			const recorded = await asStaff(
				() => record({ data: { memberNumber, rentals } }),
				"Couldn't confirm the visit, so nothing was recorded. Try again.",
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
