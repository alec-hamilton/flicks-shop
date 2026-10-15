import { z } from "zod";
import * as memberDirectory from "./memberDirectory.server";
import { staffFn } from "./staffFn";

/**
 * Finds the Members typed on the home screen. A POST, so the names, phone numbers and emails
 * typed stay out of request URLs and the logs that record them.
 */
export const findMember = staffFn({ method: "POST" })
	.validator(z.object({ query: z.string() }))
	.handler(({ data, context }) =>
		memberDirectory.findMember(context.db, data.query),
	);

/** The page of the Member with this Member number, or null if nobody has it. */
export const memberPage = staffFn({ method: "GET" })
	.validator(z.object({ memberNumber: z.int32() }))
	.handler(({ data, context }) =>
		memberDirectory.memberPage(context.db, data.memberNumber),
	);
