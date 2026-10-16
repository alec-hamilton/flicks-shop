import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, dayInBristolOf } from "./days";
import { type Overdue, overdueOn } from "./rentalTerms";

/** An Overdue Rental, as Staff chase it. */
export type OverdueRental = {
	/** Who has it Out, with what to reach them by. */
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
		/** One free-text block, its lines as written. */
		address: string | null;
		mobilePhone: string | null;
		homePhone: string | null;
		workPhone: string | null;
		email: string | null;
	};
	titleName: string;
	copyLabel: string;
	/** The day it went out in Bristol, as YYYY-MM-DD. */
	outDate: string;
	/** The day it was due back in Bristol, as YYYY-MM-DD. */
	dueDate: string;
	/** How Overdue it is today. */
	overdue: Overdue;
};

/**
 * Every Overdue Rental at `now`, longest Overdue first, then by Member number, so a Member's
 * Copies due the same day are together, then by Copy label.
 */
export async function overdueRentals(
	db: ShopStaffDatabase,
	now: Date,
): Promise<OverdueRental[]> {
	const today = dayInBristol(now);
	const rentals = await db
		.selectFrom("shop.rental")
		.innerJoin("shop.member", "shop.member.id", "shop.rental.member_id")
		.innerJoin("copy", "copy.id", "shop.rental.copy_id")
		.innerJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"shop.member.member_number",
			"shop.member.forenames",
			"shop.member.surname",
			"shop.member.address",
			"shop.member.mobile_phone",
			"shop.member.home_phone",
			"shop.member.work_phone",
			"shop.member.email",
			"title.name as title_name",
			"copy.label",
			dayInBristolOf("shop.rental.out_at").$castTo<string>().as("out_date"),
			dayInBristolOf("shop.rental.due_at").as("due_date"),
			"shop.rental.overdue_rate_pence",
		])
		.where("shop.rental.ending", "is", null)
		// Due before today, so Overdue: Due dates are days in Bristol, whatever time of day the
		// Rental is due. Those with none, as some imported ones have, are never Overdue.
		.where(dayInBristolOf("shop.rental.due_at"), "<", today)
		// Longest Overdue first: the earliest due.
		.orderBy("due_date")
		.orderBy("shop.member.member_number")
		.orderBy("copy.label")
		.execute();
	return rentals.flatMap((rental) => {
		const overdue = overdueOn(today, {
			dueDate: rental.due_date,
			// Only pre-2001 Rentals have none, and they have no Copy, so are never Out.
			overdueRatePence: rental.overdue_rate_pence ?? 0,
		});
		// By the rule the Member page uses, so never null, as each was due before today.
		if (!overdue || rental.due_date === null) {
			return [];
		}
		return [
			{
				member: {
					memberNumber: rental.member_number,
					forenames: rental.forenames,
					surname: rental.surname,
					address: rental.address,
					mobilePhone: rental.mobile_phone,
					homePhone: rental.home_phone,
					workPhone: rental.work_phone,
					email: rental.email,
				},
				titleName: rental.title_name,
				copyLabel: rental.label,
				outDate: rental.out_date,
				dueDate: rental.due_date,
				overdue,
			},
		];
	});
}
