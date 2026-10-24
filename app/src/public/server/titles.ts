import { z } from "zod";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/**
 * The page of the publicly visible Title with this Title number, the Title number it was merged
 * into if a merged Title had it, or null if neither.
 */
export const titlePage = publicFn({ method: "GET" })
	.validator(z.object({ titleNumber: z.int32() }))
	.handler(({ data, context }) =>
		catalogue.titlePage(context.db, data.titleNumber, context.now()),
	);
