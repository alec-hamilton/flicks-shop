import { formatPence } from "#/admin/lib/format";
import type { Overdue } from "#/admin/server/staff/rentalTerms";

/** How Overdue a Copy Out is today, and its Overdue fee so far. */
export function OverdueSoFar({ overdue }: { overdue: Overdue }) {
	return (
		<span className="font-semibold text-overdue">
			{overdue.days} {overdue.days === 1 ? "day" : "days"},{" "}
			{overdue.feePence === 0
				? "no fee yet"
				: `${formatPence(overdue.feePence)} so far`}
		</span>
	);
}
