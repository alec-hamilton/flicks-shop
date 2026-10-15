import { z } from "zod";

/**
 * The checks the Member form makes as Staff type, and the server makes again when it saves. A
 * new Member needs forenames, a surname, an address and an email that looks like one, so a
 * mistake is caught while they're at the counter; their mobile is optional. Editing a Member
 * checks only that they have forenames or a surname, since some imported Members have only one,
 * and thousands no address or email, or an email these checks refuse.
 */

/** Whether details name the Member: by forenames, surname or both. Enough when editing. */
export function named(details: {
	forenames: string;
	surname: string;
}): boolean {
	return details.forenames.trim() !== "" || details.surname.trim() !== "";
}

/** Why details that don't name the Member are refused. */
export const needsName = "Type the Member's forenames or surname.";

/** A new Member's forenames. */
export const newMemberForenames = z
	.string()
	.trim()
	.min(1, "Type the Member's forenames.");

/** A new Member's surname. */
export const newMemberSurname = z
	.string()
	.trim()
	.min(1, "Type the Member's surname.");

/** A new Member's address. */
export const newMemberAddress = z
	.string()
	.trim()
	.min(1, "Type the Member's address.");

/** A new Member's email. */
export const newMemberEmail = z
	.string()
	.trim()
	.min(1, "Type the Member's email.")
	.pipe(
		z.email("That isn't an email address, such as name@example.com. Check it."),
	);
