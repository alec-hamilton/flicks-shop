import type { Balance } from "#/admin/lib/balance";
import { kindOf, type Period } from "#/admin/lib/period";
import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import { daysAfter } from "#/admin/server/staff/days";
import {
	formatDay,
	formatDays,
	formatPence,
	formatShortDay,
} from "#/shared/format";

export {
	formatDay,
	formatDays,
	formatPence,
	formatShortDay,
} from "#/shared/format";

/**
 * A time on a day, both in Bristol, as the status bar shows it: 02:19 today, 02:19 yesterday, or
 * 02:19 on 13 Oct 2026, by `today`, the shop's day, as YYYY-MM-DD.
 */
export function formatTimeOnDay(
	at: { date: string; time: string },
	today: string,
): string {
	if (at.date === today) {
		return `${at.time} today`;
	}
	if (at.date === daysAfter(today, -1)) {
		return `${at.time} yesterday`;
	}
	return `${at.time} on ${formatShortDay(at.date)}`;
}

/** A Release's terms as Staff read them: £3.00 for 7 days, then £1.00 a day overdue. */
export function formatTerms(terms: ReleaseTerms): string {
	return `${formatPence(terms.rentalPricePence)} for ${formatDays(terms.loanPeriodDays)}, then ${formatPence(terms.overdueRatePence)} a day overdue`;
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

/**
 * A Member's name and Member number on one line, or the number alone for a Member with no name:
 * Alex Madeupson (4411), or Member 4411.
 */
export function memberNameAndNumber(member: {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
}): string {
	const name = memberName(member);
	return name
		? `${name} (${member.memberNumber})`
		: `Member ${member.memberNumber}`;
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

/** How many People there are, as Staff read it: 1 Person, 110 People. */
export function formatPeopleCount(people: number): string {
	return people === 1 ? "1 Person" : `${people.toLocaleString("en-GB")} People`;
}

/** A Role as Staff read it: its name, or Other for a Role with no name, as some placeholder Roles have. */
export function roleName(role: string | null): string {
	return role ?? "Other";
}

/** How many rows a list has, as Staff read it: 1 row, 1,204 rows. */
export function formatRowCount(rows: number): string {
	return rows === 1 ? "1 row" : `${rows.toLocaleString("en-GB")} rows`;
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
