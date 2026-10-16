import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { NeverReturnedForm } from "#/components/neverReturned";
import { OverdueSoFar } from "#/components/overdueSoFar";
import { Button } from "#/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "#/components/ui/dialog";
import { useStaffFn } from "#/components/useStaffFn";
import {
	formatAddressOnOneLine,
	formatBalance,
	formatPence,
	formatShortDay,
	memberNameOrNumber,
	phonesOf,
} from "#/lib/format";
import type { NeverReturnedEnding } from "#/lib/visit";
import { confirmVisit } from "#/server/staff/counter";
import type { NeverReturnedRefusal } from "#/server/staff/counter.server";
import { overdueRentals } from "#/server/staff/lists";
import type { OverdueRental } from "#/server/staff/lists.server";

/**
 * Every Overdue Rental, longest Overdue first, with what to reach its Member by, for Staff to
 * chase. From each, Staff open the Member, or end the Rental as Never returned, recorded straight
 * away, so chasing and ending Rentals as Never returned happen in one place.
 */
export const Route = createFileRoute("/admin/_staff/overdue")({
	loader: () => overdueRentals(),
	component: OverdueRentals,
});

function OverdueRentals() {
	const rentals = Route.useLoaderData();

	return (
		<div className="space-y-6">
			<h1 className="text-3xl font-bold">
				Overdue Rentals{" "}
				<span className="text-xl font-normal text-muted-foreground">
					({rentals.length})
				</span>
			</h1>
			{rentals.length === 0 ? (
				<p className="text-muted-foreground">No Rentals are Overdue.</p>
			) : (
				<table className="w-full text-left text-sm">
					<thead className="text-muted-foreground">
						<tr>
							<th className="py-1 font-medium">Member</th>
							<th className="py-1 font-medium">Contact</th>
							<th className="py-1 font-medium">Copy</th>
							<th className="py-1 font-medium">Due</th>
							<th className="py-1 font-medium">Overdue</th>
							<th className="py-1">
								<span className="sr-only">Actions</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{rentals.map((rental) => (
							<Row key={rental.copyLabel} rental={rental} />
						))}
					</tbody>
				</table>
			)}
		</div>
	);
}

function Row({ rental }: { rental: OverdueRental }) {
	const { member } = rental;

	return (
		<tr className="border-t align-top">
			<td className="py-2 pr-4">
				<Link
					to="/admin/members/$memberNumber"
					params={{ memberNumber: String(member.memberNumber) }}
					className="font-medium underline underline-offset-4"
				>
					{memberNameOrNumber(member)}
				</Link>
				<div className="text-muted-foreground">
					Member {member.memberNumber}
				</div>
			</td>
			<td className="py-2 pr-4">
				{member.address ? (
					<div>{formatAddressOnOneLine(member.address)}</div>
				) : null}
				{phonesOf(member).map(({ kind, number }) => (
					<div key={kind} className="whitespace-nowrap">
						{number} <span className="text-muted-foreground">({kind})</span>
					</div>
				))}
				{member.email ? <div className="break-all">{member.email}</div> : null}
			</td>
			<td className="py-2 pr-4">
				{rental.titleName}
				<div className="font-mono">{rental.copyLabel}</div>
			</td>
			<td className="py-2 pr-4 whitespace-nowrap">
				{formatShortDay(rental.dueDate)}
			</td>
			<td className="py-2 pr-4 whitespace-nowrap">
				<OverdueSoFar overdue={rental.overdue} />
			</td>
			<td className="py-2 text-right">
				<EndAsNeverReturned rental={rental} />
			</td>
		</tr>
	);
}

/**
 * Ends an Overdue Rental as Never returned, as its Member's visit would, but recorded straight
 * away, charging what Staff chose to the Member's Balance, then has the list show what's Overdue
 * now.
 */
function EndAsNeverReturned({ rental }: { rental: OverdueRental }) {
	const router = useRouter();
	const record = useStaffFn(confirmVisit);
	const [open, setOpen] = useState(false);
	const [recording, setRecording] = useState(false);
	const { member, copyLabel } = rental;

	async function end(ending: NeverReturnedEnding) {
		setOpen(false);
		setRecording(true);
		try {
			const recorded = await record({
				data: {
					memberNumber: member.memberNumber,
					neverReturned: [{ copyLabel, ...ending }],
				},
			});
			if (recorded === undefined) {
				return;
			}
			if (recorded === null) {
				toast.error(
					`No Member has number ${member.memberNumber} any more, so nothing was recorded.`,
				);
			} else if (!recorded.confirmed) {
				for (const { refusal } of recorded.refusals.neverReturned) {
					toast.error(refusalText(refusal, rental));
				}
			} else {
				toast.success("Ended as Never returned", {
					description: `${rental.titleName}, ${copyLabel}: ${ending.chargePence === 0 ? "nothing charged" : `${formatPence(ending.chargePence)} charged`}. ${memberNameOrNumber(member)}: ${formatBalance(recorded.balance)}.`,
				});
			}
			await router.invalidate();
		} catch (error) {
			console.error(error);
			toast.error(
				"Couldn't end it as Never returned, so nothing was recorded. Try again.",
			);
		} finally {
			setRecording(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="ghost" size="sm" disabled={recording}>
					Never returned…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<NeverReturnedForm
					copy={rental}
					ending={null}
					recordedFor={member}
					onEnd={(ending) => void end(ending)}
				/>
			</DialogContent>
		</Dialog>
	);
}

/** Why an Overdue Rental can't be ended as Never returned, so nothing was recorded, as Staff read it. */
function refusalText(
	refusal: NeverReturnedRefusal,
	{ member, copyLabel }: OverdueRental,
): string {
	switch (refusal.refused) {
		case "notOut":
			return `${copyLabel} isn't Out to ${memberNameOrNumber(member)} any more: it was booked in or ended since, so nothing was recorded.`;
	}
}
