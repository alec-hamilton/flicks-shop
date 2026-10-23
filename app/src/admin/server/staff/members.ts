import { z } from "zod";
import {
	memberEmail,
	mobilePhone,
	named,
	needsName,
	newMemberAddress,
	newMemberEmail,
	newMemberForenames,
	newMemberNumber,
	newMemberSurname,
} from "#/admin/lib/memberDetails";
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

/** The page of the Member with this Member number, as it is now, or null if nobody has it. */
export const memberPage = staffFn({ method: "GET" })
	.validator(z.object({ memberNumber: z.int32() }))
	.handler(({ data, context }) =>
		memberDirectory.memberPage(context.db, data.memberNumber, context.now()),
	);

/** The Member number to suggest for a new Member, so Staff can write it on their card. */
export const suggestedMemberNumber = staffFn({ method: "GET" }).handler(
	({ context }) => memberDirectory.suggestedMemberNumber(context.db),
);

/**
 * A Member's details, as the Member form has Staff type them: blank for none, but an email or a
 * mobile must look like one (`#/admin/lib/memberDetails`).
 */
const memberDetails = {
	forenames: z.string(),
	surname: z.string(),
	address: z.string(),
	mobilePhone,
	email: memberEmail,
};

/**
 * Adds a Member, joined today, with the Member number Staff gave them, unless another Member has
 * it. Imported Members' numbers include 0 and below, but a new Member's starts at 1. A new Member
 * needs forenames, a surname, an address and an email too.
 */
export const addMember = staffFn({ method: "POST" })
	.validator(
		z.object({
			memberNumber: newMemberNumber,
			...memberDetails,
			forenames: newMemberForenames,
			surname: newMemberSurname,
			address: newMemberAddress,
			email: newMemberEmail,
		}),
	)
	.handler(({ data, context }) =>
		memberDirectory.addMember(context.db, data, context.now()),
	);

/**
 * Changes the details of the Member with this Member number, home and work phones included. Their
 * Member number itself never changes, so the number on their card always finds them.
 */
export const updateMember = staffFn({ method: "POST" })
	.validator(
		z
			.object({
				memberNumber: z.int32(),
				...memberDetails,
				// Unchecked: `#/admin/lib/memberDetails` says why.
				homePhone: z.string(),
				workPhone: z.string(),
			})
			.refine(named, { message: needsName }),
	)
	.handler(({ data, context }) =>
		memberDirectory.updateMember(context.db, data),
	);
