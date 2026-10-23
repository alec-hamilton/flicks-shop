import { z } from "zod";
import { releaseTerms } from "#/admin/lib/releaseTerms";
import * as releases from "./releases.server";
import { staffFn } from "./staffFn";

/**
 * What Staff choose from to add a Release to the Title with this Title number, or null if no
 * Title has it: the Formats it has no Release in, and the terms a new one starts on.
 */
export const newReleaseChoices = staffFn({ method: "GET" })
	.validator(z.object({ titleNumber: z.int32() }))
	.handler(({ data, context }) =>
		releases.newReleaseChoices(context.db, data.titleNumber),
	);

/** Adds a Release of the Title in the Format, on the terms a new one starts on. */
export const addRelease = staffFn({ method: "POST" })
	.validator(z.object({ titleNumber: z.int32(), formatCode: z.string() }))
	.handler(({ data, context }) => releases.addRelease(context.db, data));

/**
 * Changes the rental price, loan period and overdue rate of the Title's Release in the Format.
 * Rentals of it already Out keep the terms they went out with.
 */
export const updateReleaseTerms = staffFn({ method: "POST" })
	.validator(
		releaseTerms.extend({ titleNumber: z.int32(), formatCode: z.string() }),
	)
	.handler(({ data, context }) =>
		releases.updateReleaseTerms(context.db, data),
	);

/**
 * Removes the Title's Release in the Format completely, as one added by mistake, unless it has
 * Copies, Retired ones included.
 */
export const removeRelease = staffFn({ method: "POST" })
	.validator(z.object({ titleNumber: z.int32(), formatCode: z.string() }))
	.handler(({ data, context }) => releases.removeRelease(context.db, data));
