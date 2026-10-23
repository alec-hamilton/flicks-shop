import { sql } from "kysely";
import {
	firstDayOf,
	kindOf,
	lastDayOf,
	type Period,
	periodAfter,
	periodBefore,
	periodsIn,
} from "#/admin/lib/period";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, dayInBristolOf, timeInBristolOf } from "./days";

/** A payment, or a refund, as the day's Takings list it. */
export type TakenPayment = {
	/** The time it was taken in Bristol, as HH:MM. */
	time: string;
	/** Whose Balance it went to. */
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
	};
	/** In pence: negative for a refund. */
	amountPence: number;
	note: string | null;
};

/** The Takings over one of the periods a year or a month breaks down into. */
export type PeriodTakings = {
	period: Period;
	/** In pence: what Members paid, less what they were refunded. */
	totalPence: number;
};

/** What was taken over a period, and what that breaks down into. */
type Taken = {
	/** In pence: what Members paid, less what they were refunded. */
	totalPence: number;
} & (
	| {
			kind: "year" | "month";
			/** Its months, or its days, in order, up to today. */
			periods: PeriodTakings[];
	  }
	| {
			kind: "day";
			/** Newest first. */
			payments: TakenPayment[];
	  }
);

/** The Takings over a period, as Staff look them up, with the periods either side to move to. */
export type Takings = {
	period: Period;
	/**
	 * The period of its kind before it, or null if that ends before the year holding the first
	 * payment, or this year until there is one.
	 */
	previous: Period | null;
	/** The period of its kind after it, or null if that starts after today. */
	next: Period | null;
} & Taken;

/**
 * The Takings over a period of days in Bristol, or today's without one, as they stand at `now`:
 * none yet after today, and null for a period that starts after it.
 */
export async function takings(
	db: ShopStaffDatabase,
	periodGiven: Period | null,
	now: Date,
): Promise<Takings | null> {
	const today = dayInBristol(now);
	const period = periodGiven ?? today;
	if (firstDayOf(period) > today) {
		return null;
	}
	const [firstPaymentDay, taken] = await Promise.all([
		firstPaymentDayOf(db),
		takenOver(db, period, today),
	]);
	// Takings start with the first payment, so going back stops at the start of its year, whose
	// months and days before it show £0, as the year lists them.
	const earliest = firstDayOf(
		(firstPaymentDay !== null && firstPaymentDay < today
			? firstPaymentDay
			: today
		).slice(0, 4),
	);
	const before = periodBefore(period);
	const after = periodAfter(period);
	return {
		period,
		previous: lastDayOf(before) >= earliest ? before : null,
		next: firstDayOf(after) <= today ? after : null,
		...taken,
	};
}

/** Every payment, refunds included, to narrow down by the day each was taken on. */
function allPayments(db: ShopStaffDatabase) {
	return db
		.selectFrom("shop.balance_entry")
		.where("shop.balance_entry.kind", "=", "payment");
}

/** The day in Bristol a payment was taken on. */
const dayTaken = dayInBristolOf("shop.balance_entry.occurred_at");

/** The day in Bristol the first payment was taken, as YYYY-MM-DD, or null before there is one. */
async function firstPaymentDayOf(
	db: ShopStaffDatabase,
): Promise<string | null> {
	const { day } = await allPayments(db)
		.select(sql<string | null>`min(${dayTaken})`.as("day"))
		.executeTakeFirstOrThrow();
	return day;
}

/** What was taken over a period that starts by today, none of it after today. */
async function takenOver(
	db: ShopStaffDatabase,
	period: Period,
	today: string,
): Promise<Taken> {
	const kind = kindOf(period);
	if (kind === "day") {
		const payments = await paymentsOn(db, period);
		return {
			kind,
			totalPence: sumOf(payments.map((payment) => payment.amountPence)),
			payments,
		};
	}
	// The month or the day each payment was taken on, as the period they break down into.
	const periodTaken = sql<string>`to_char(${dayTaken}, ${sql.lit(kind === "year" ? "YYYY-MM" : "YYYY-MM-DD")})`;
	const totals = await allPayments(db)
		.select([
			periodTaken.as("period"),
			sql<number>`sum(shop.balance_entry.amount_pence)::integer`.as(
				"total_pence",
			),
		])
		.where(dayTaken, ">=", firstDayOf(period))
		.where(
			dayTaken,
			"<=",
			lastDayOf(period) < today ? lastDayOf(period) : today,
		)
		.groupBy(periodTaken)
		.execute();
	const totalOf = new Map(totals.map((total) => [total.period, total]));
	const periods = periodsIn(period)
		.filter((within) => firstDayOf(within) <= today)
		.map((within) => ({
			period: within,
			totalPence: totalOf.get(within)?.total_pence ?? 0,
		}));
	return {
		kind,
		totalPence: sumOf(periods.map((within) => within.totalPence)),
		periods,
	};
}

/** Each payment taken on a day in Bristol, given as YYYY-MM-DD, newest first. */
async function paymentsOn(
	db: ShopStaffDatabase,
	day: string,
): Promise<TakenPayment[]> {
	const payments = await allPayments(db)
		.innerJoin("shop.member", "shop.member.id", "shop.balance_entry.member_id")
		.select([
			timeInBristolOf("shop.balance_entry.occurred_at").as("time"),
			"shop.member.member_number",
			"shop.member.forenames",
			"shop.member.surname",
			"shop.balance_entry.amount_pence",
			"shop.balance_entry.note",
		])
		.where(dayTaken, "=", day)
		.orderBy("shop.balance_entry.occurred_at", "desc")
		.orderBy("shop.balance_entry.id", "desc")
		.execute();
	return payments.map((payment) => ({
		time: payment.time,
		member: {
			memberNumber: payment.member_number,
			forenames: payment.forenames,
			surname: payment.surname,
		},
		amountPence: payment.amount_pence,
		note: payment.note,
	}));
}

const sumOf = (pence: number[]) => pence.reduce((sum, each) => sum + each, 0);
