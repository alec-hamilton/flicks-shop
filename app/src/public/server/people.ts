import { z } from "zod";
import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/** The page of the Person with this id, or null if they're credited on no publicly visible Title. */
export const personPage = publicFn({ method: "GET" })
	.validator(z.object({ personId: z.int32() }))
	.handler(({ data, context }) =>
		catalogue.personPage(context.db, data.personId),
	);
