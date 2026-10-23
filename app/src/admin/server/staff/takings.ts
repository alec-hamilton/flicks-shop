import { z } from "zod";
import { isPeriod } from "#/admin/lib/period";
import { staffFn } from "./staffFn";
import * as takingsServer from "./takings.server";

/** The Takings over a period, or today's without one, for Staff to look up what the shop took. */
export const takings = staffFn({ method: "GET" })
	.validator(
		z.object({
			period: z
				.string()
				.refine(isPeriod, "Give a year, a month or a day.")
				.nullable(),
		}),
	)
	.handler(({ data, context }) =>
		takingsServer.takings(context.db, data.period, context.now()),
	);
