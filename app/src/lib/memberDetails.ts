import { z } from "zod";

/**
 * The checks the Member form makes when Staff save, and the server makes again when it saves. A
 * new Member needs forenames, a surname, an address and an email that looks like one, so a
 * mistake is caught while they're at the counter; their mobile is optional, but one typed must
 * look like a phone number. Editing a Member needs only forenames or a surname, since some
 * imported Members have only one, and thousands no address or email, but an email or mobile left
 * filled in must look like one, so imported ones these checks refuse are fixed or cleared. Home
 * and work phones, which only editing shows, aren't checked at all: most imported ones are local
 * numbers without their area code, and Staff only correct or clear them.
 */

/** Why a new Member's Member number is refused. */
export const memberNumberProblem =
	"A Member number is a whole number from 1 up.";

/** A new Member's Member number: imported Members' include 0 and below, but a new one starts at 1. */
export const newMemberNumber = z
	.int32(memberNumberProblem)
	.min(1, memberNumberProblem);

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

/** Why an email is refused. */
const emailProblem =
	"That isn't an email address, such as name@example.com. Check it.";

/** An email address, as typed without spaces at either end. */
const email = z.email(emailProblem);

/** A new Member's email. */
export const newMemberEmail = z
	.string()
	.trim()
	.min(1, "Type the Member's email.")
	.pipe(email);

/** A Member's email as editing them has it: blank for none, or one that looks like one. */
export const memberEmail = z
	.string()
	.trim()
	.refine((typed) => typed === "" || email.safeParse(typed).success, {
		message: emailProblem,
	});

/** The fewest and most digits a phone number has: a UK one, or one from abroad with its country code. */
const fewestPhoneDigits = 10;
const mostPhoneDigits = 15;

/**
 * A Member's mobile, adding or editing them: blank for none, or one that looks like a phone
 * number, which is digits and spaces, with a + at the start if it has one, and 10 to 15 digits.
 */
export const mobilePhone = z
	.string()
	.trim()
	.refine(
		(typed) => {
			const digits = typed.replace(/\D/g, "").length;
			return (
				typed === "" ||
				(/^\+?[\d ]+$/.test(typed) &&
					digits >= fewestPhoneDigits &&
					digits <= mostPhoneDigits)
			);
		},
		{
			message: `That isn't a phone number: ${fewestPhoneDigits} to ${mostPhoneDigits} digits and any spaces, with a + at the start if it has one. Check it.`,
		},
	);
