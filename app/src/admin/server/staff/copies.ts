import { z } from "zod";
import {
	boughtDate,
	boughtDay,
	copyCount,
	copyStateCode,
	screenRatio,
} from "#/admin/lib/copyDetails";
import * as copies from "./copies.server";
import { dayInBristol } from "./days";
import { staffFn } from "./staffFn";

/**
 * The page of the Copy whose label is typed, found as at the counter, whatever its case and
 * with or without its hyphen, or null if no Copy has the label.
 */
export const copyPage = staffFn({ method: "GET" })
	.validator(z.object({ copyLabel: z.string() }))
	.handler(({ data, context }) => copies.copyPage(context.db, data.copyLabel));

/**
 * Changes the Copy state of the Copy with this label, unless it's Out and the state isn't in
 * stock, as every Copy Out must be.
 */
export const changeCopyState = staffFn({ method: "POST" })
	.validator(z.object({ copyLabel: z.string(), copyState: copyStateCode }))
	.handler(({ data, context }) => copies.changeCopyState(context.db, data));

/**
 * Removes the Copy with this label completely, as one added by mistake, unless it has Rentals or
 * notes, which are kept: Staff retire it instead.
 */
export const removeCopy = staffFn({ method: "POST" })
	.validator(z.object({ copyLabel: z.string() }))
	.handler(({ data, context }) =>
		copies.removeCopy(context.db, data.copyLabel),
	);

/**
 * Adds Copies to the Title's Release in the Format, all or none, in stock and not Hidden, each with
 * the next Copy label in its Format's sequence. Refused if the sequence hasn't enough left, and
 * refused as the validator refuses if they were bought after today, by the shop's clock.
 */
export const addCopies = staffFn({ method: "POST" })
	.validator(
		z.object({
			titleNumber: z.int32(),
			formatCode: z.string(),
			count: copyCount,
			boughtDate: boughtDay,
			screenRatio: screenRatio.nullable(),
		}),
	)
	.handler(({ data, context }) =>
		copies.addCopies(context.db, {
			...data,
			// Here, as only the request has today: a ZodError's message is its issues, as the
			// validator's refusal is.
			boughtDate: boughtDate(dayInBristol(context.now())).parse(
				data.boughtDate,
			),
		}),
	);
