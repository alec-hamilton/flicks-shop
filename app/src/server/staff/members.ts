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

/** The Member number to suggest for a new Member, so Staff can write it on their card. */
export const suggestedMemberNumber = staffFn({ method: "GET" }).handler(
	({ context }) => memberDirectory.suggestedMemberNumber(context.db),
);

/** A Member's details, as the Member form has Staff type them. */
const memberDetails = {
	forenames: z.string(),
	surname: z.string(),
	address: z.string(),
	mobilePhone: z.string(),
	email: z.string(),
};

/** Whether details name the Member: by forenames, surname or both. */
function named(details: { forenames: string; surname: string }): boolean {
	return details.forenames.trim() !== "" || details.surname.trim() !== "";
}

const needsName = { message: "Type the Member's forenames or surname." };

/**
 * Adds a Member, joined today, with the Member number Staff gave them, unless another Member has
 * it. Imported Members' numbers include 0 and below, but a new Member's starts at 1.
 */
export const addMember = staffFn({ method: "POST" })
	.validator(
		z
			.object({ memberNumber: z.int32().min(1), ...memberDetails })
			.refine(named, needsName),
	)
	.handler(({ data, context }) =>
		memberDirectory.addMember(context.db, data, context.now()),
	);

/**
 * Changes the details of the Member with this Member number. Their Member number itself never
 * changes, so the number on their card always finds them.
 */
export const updateMember = staffFn({ method: "POST" })
	.validator(
		z
			.object({ memberNumber: z.int32(), ...memberDetails })
			.refine(named, needsName),
	)
	.handler(({ data, context }) =>
		memberDirectory.updateMember(context.db, data),
	);
