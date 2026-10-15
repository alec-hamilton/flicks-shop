import { z } from "zod";
import * as counter from "./counter.server";
import { staffFn } from "./staffFn";

/** What each Copy label typed in the label box finds, in the order typed. */
export const findCopies = staffFn({ method: "GET" })
	.validator(z.object({ labels: z.string() }))
	.handler(({ data, context }) =>
		counter.findCopies(context.db, data.labels, context.now()),
	);

/**
 * Records a visit to the counter in one go: the Rentals Staff checked with the Member, each
 * Out from now and charged to their Balance.
 */
export const confirmVisit = staffFn({ method: "POST" })
	.validator(
		z.object({
			memberNumber: z.int32(),
			rentals: z.array(
				z.object({
					copyLabel: z.string(),
					// Staff may set any price from £0 up, so a free rental is typed as £0.
					rentalPricePence: z.int32().min(0),
					dueDate: z.iso.date(),
				}),
			),
		}),
	)
	.handler(({ data, context }) =>
		counter.confirmVisit(context.db, data, context.now()),
	);
