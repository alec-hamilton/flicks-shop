import { z } from "zod";
import { noteHasAmount, noteHasText } from "#/admin/lib/visitRules";
import * as counter from "./counter.server";
import { dayInBristol } from "./days";
import { staffFn } from "./staffFn";

/**
 * The day it is in Bristol, as YYYY-MM-DD, by the shop's clock rather than the browser's, for a
 * page to say what day the counter is on.
 */
export const today = staffFn({ method: "GET" }).handler(({ context }) =>
	dayInBristol(context.now()),
);

/** What each Copy label typed in the label box finds, in the order typed. */
export const findCopies = staffFn({ method: "GET" })
	.validator(z.object({ labels: z.string() }))
	.handler(({ data, context }) =>
		counter.findCopies(context.db, data.labels, context.now()),
	);

/**
 * The Titles a search by Title names, each with its Copies, for Staff to pick the one in their
 * hand from when its label can't be read, or they'd rather search.
 */
export const findTitleCopies = staffFn({ method: "GET" })
	.validator(z.object({ query: z.string() }))
	.handler(({ data, context }) =>
		counter.findTitleCopies(context.db, data.query),
	);

/** Who has the Copy with the label typed Out, for Staff to book it in on their page. */
export const findCopyOut = staffFn({ method: "GET" })
	.validator(z.object({ label: z.string() }))
	.handler(({ data, context }) => counter.findCopyOut(context.db, data.label));

/**
 * Records a visit to the counter in one go: the Copies the Member brought back, and any Out to
 * other Members booked in from them, each ended as returned, the Rentals of those the shop has
 * stopped expecting back, each ended as Never returned, the Due dates Staff moved of those they
 * keep longer, the Rentals Staff checked with them, each Out from now and charged to their
 * Balance, and the changes Staff made to the Member's notes.
 */
export const confirmVisit = staffFn({ method: "POST" })
	.validator(
		z.object({
			memberNumber: z.int32(),
			returns: z
				.array(
					z.object({
						copyLabel: z.string(),
						returnedDate: z.iso.date(),
						// Staff may change the Overdue fee to any amount from £0 up, so a waived fee is £0.
						overdueFeePence: z.int32().min(0).optional(),
						note: z.string().optional(),
						otherMemberNumber: z.int32().optional(),
					}),
				)
				.default([]),
			neverReturned: z
				.array(
					z
						.object({
							copyLabel: z.string(),
							// Staff may charge any amount from £0 up, or nothing.
							chargePence: z.int32().min(0).optional(),
							note: z.string().optional(),
							copyState: z.enum(["retired", "missing", "stolen"]).optional(),
						})
						.refine(
							({ chargePence, note }) => noteHasAmount(chargePence ?? 0, note),
							{ message: "Type the charge, or clear the charge's note." },
						),
				)
				.default([]),
			dueDateMoves: z
				.array(z.object({ copyLabel: z.string(), dueDate: z.iso.date() }))
				.default([]),
			rentals: z
				.array(
					z.object({
						copyLabel: z.string(),
						// Staff may set any price from £0 up, so a free rental is typed as £0.
						rentalPricePence: z.int32().min(0),
						dueDate: z.iso.date(),
						note: z.string().optional(),
					}),
				)
				.default([]),
			payment: z
				.object({
					// Any amount, so part payments and paying ahead into credit both work, and a
					// negative one is a refund. £0 records nothing.
					amountPence: z.int32(),
					note: z.string().optional(),
				})
				.refine(({ amountPence, note }) => noteHasAmount(amountPence, note), {
					message: "Type the amount paid, or clear the payment's note.",
				})
				.optional(),
			adjustment: z
				.object({
					// Negative for a charge. £0 would change nothing.
					amountPence: z.int32().refine((pence) => pence !== 0, {
						message: "Type the adjustment's amount, or remove it.",
					}),
					note: z.string().refine((note) => note.trim() !== "", {
						message: "Say why in the adjustment's note.",
					}),
				})
				.optional(),
			memberNote: z.string().optional(),
			noteChanges: z
				.array(
					z.object({
						noteId: z.int32(),
						seenText: z.string(),
						// Null deletes it.
						newText: z
							.string()
							.refine(noteHasText, {
								message: "Type the note's new text, or delete the note.",
							})
							.nullable(),
					}),
				)
				.default([]),
		}),
	)
	.handler(({ data, context }) =>
		counter.confirmVisit(context.db, data, context.now()),
	);
