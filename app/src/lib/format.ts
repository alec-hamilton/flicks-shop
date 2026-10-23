import type { Balance } from "#/lib/balance";
import { kindOf, type Period } from "#/lib/period";
import type { ReleaseTerms } from "#/lib/releaseTerms";

const pounds = new Intl.NumberFormat("en-GB", {
	style: "currency",
	currency: "GBP",
});

/** An amount of money in pence, as Staff read it: £3.50. */
export function formatPence(pence: number): string {
	return pounds.format(pence / 100);
}

/** A Release's terms as Staff read them: £3.00 for 7 days, then £1.00 a day overdue. */
export function formatTerms(terms: ReleaseTerms): string {
	const days =
		terms.loanPeriodDays === 1 ? "1 day" : `${terms.loanPeriodDays} days`;
	return `${formatPence(terms.rentalPricePence)} for ${days}, then ${formatPence(terms.overdueRatePence)} a day overdue`;
}

/** A Balance as Staff read it: Owes £3.50, In credit £2.00 or Nothing owing. */
export function formatBalance(balance: Balance): string {
	switch (balance.state) {
		case "owing":
			return `Owes ${formatPence(balance.pence)}`;
		case "inCredit":
			return `In credit ${formatPence(balance.pence)}`;
		case "clear":
			return "Nothing owing";
	}
}

const signedPounds = new Intl.NumberFormat("en-GB", {
	style: "currency",
	currency: "GBP",
	signDisplay: "exceptZero",
});

/** A change to a Balance in pence, signed as Staff read it: +£20.00 paid in, -£3.00 charged. */
export function formatPenceChange(pence: number): string {
	return signedPounds.format(pence / 100);
}

const day = new Intl.DateTimeFormat("en-GB", {
	weekday: "short",
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

/** A day given as YYYY-MM-DD, as Staff read it: Sat, 17 Oct 2026, whatever the browser's time zone. */
export function formatDay(isoDay: string): string {
	return day.format(new Date(`${isoDay}T00:00:00Z`));
}

const monthOfYear = new Intl.DateTimeFormat("en-GB", {
	month: "long",
	year: "numeric",
	timeZone: "UTC",
});

/** A year, a month or a day, as Staff read it: 2026, October 2026, or Fri, 23 Oct 2026. */
export function formatPeriod(period: Period): string {
	switch (kindOf(period)) {
		case "year":
			return period;
		case "month":
			return monthOfYear.format(new Date(`${period}-01T00:00:00Z`));
		case "day":
			return formatDay(period);
	}
}

const shortDay = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

/** A day given as YYYY-MM-DD, as long lists show it: 17 Oct 2026, whatever the browser's time zone. */
export function formatShortDay(isoDay: string): string {
	return shortDay.format(new Date(`${isoDay}T00:00:00Z`));
}

/** A Member's name as Staff read it: forenames then surname, either left out if missing. */
export function memberName(member: {
	forenames: string | null;
	surname: string | null;
}): string {
	return [member.forenames, member.surname].filter(Boolean).join(" ");
}

/**
 * A Member's name as Staff read it, or their Member number for a Member with no name, as some
 * imported Members have: Alex Madeupson, or Member 4411.
 */
export function memberNameOrNumber(member: {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
}): string {
	return memberName(member) || `Member ${member.memberNumber}`;
}

/** A Member's phone numbers, those they have, each with which phone it is: mobile, home, then work. */
export function phonesOf(member: {
	mobilePhone: string | null;
	homePhone: string | null;
	workPhone: string | null;
}): { kind: "Mobile" | "Home" | "Work"; number: string }[] {
	return (
		[
			["Mobile", member.mobilePhone],
			["Home", member.homePhone],
			["Work", member.workPhone],
		] as const
	).flatMap(([kind, number]) => (number === null ? [] : [{ kind, number }]));
}

/**
 * A Member's address on one line, as lists show it, so they stay easy to scan: its lines as
 * written, joined by commas, without blank ones.
 */
export function formatAddressOnOneLine(address: string): string {
	return address
		.split(/\s*\n\s*/)
		.filter(Boolean)
		.join(", ");
}

/** A Certification, Language, Country or Format as Staff read it: its description, or its code without one. */
export function choiceName(choice: {
	code: string;
	description: string | null;
}): string {
	return choice.description || choice.code;
}

/** A star rating as Staff read it: 1 star, 3 stars. */
export function formatStars(stars: number): string {
	return stars === 1 ? "1 star" : `${stars} stars`;
}

/** How many Members there are, as Staff read it: 1 Member, 5,592 Members. */
export function formatMemberCount(members: number): string {
	return members === 1
		? "1 Member"
		: `${members.toLocaleString("en-GB")} Members`;
}

/** How many Titles there are, as Staff read it: 1 Title, 9,784 Titles. */
export function formatTitleCount(titles: number): string {
	return titles === 1 ? "1 Title" : `${titles.toLocaleString("en-GB")} Titles`;
}

/**
 * How often a Copy has been rented, as Staff read it: Never, Once, on 10 Mar 2006, or 136 times,
 * last on 10 Mar 2006, by the day it last went out, given as YYYY-MM-DD.
 */
export function formatRented({
	rentalCount,
	lastRentedDate,
}: {
	rentalCount: number;
	lastRentedDate: string | null;
}): string {
	if (lastRentedDate === null) {
		return "Never";
	}
	const last = formatShortDay(lastRentedDate);
	return rentalCount === 1
		? `Once, on ${last}`
		: `${rentalCount.toLocaleString("en-GB")} times, last on ${last}`;
}
