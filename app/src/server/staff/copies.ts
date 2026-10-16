import { z } from "zod";
import { boughtDate, copyCount, screenRatio } from "#/lib/copyDetails";
import * as copies from "./copies.server";
import { staffFn } from "./staffFn";

/**
 * Adds Copies to the Title's Release in the Format, all or none, in stock and not Hidden, each with
 * the next Copy label in its Format's sequence. Refused if the sequence hasn't enough left.
 */
export const addCopies = staffFn({ method: "POST" })
	.validator(
		z.object({
			titleNumber: z.int32(),
			formatCode: z.string(),
			count: copyCount,
			boughtDate,
			screenRatio: screenRatio.nullable(),
		}),
	)
	.handler(({ data, context }) => copies.addCopies(context.db, data));
