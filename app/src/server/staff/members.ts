import { z } from "zod";
import * as memberDirectory from "./memberDirectory.server";
import { staffFn } from "./staffFn";

/** Finds the Member typed on the home screen. */
export const findMember = staffFn({ method: "GET" })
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
