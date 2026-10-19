import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { NeverReturnedForm } from "#/components/neverReturned";
import { PageHeading } from "#/components/pageHeading";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "#/components/ui/dialog";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { useStaffFn } from "#/components/useStaffFn";
import {
	formatAddressOnOneLine,
	formatBalance,
	formatPence,
	formatShortDay,
	memberName,
	memberNameOrNumber,
	phonesOf,
} from "#/lib/format";
import type { NeverReturnedEnding } from "#/lib/visit";
import { confirmVisit } from "#/server/staff/counter";
import type { NeverReturnedRefusal } from "#/server/staff/counter.server";
import { overdueRentals } from "#/server/staff/lists";
import type { OverdueRental } from "#/server/staff/lists.server";
import { mostOverdueFeePence } from "#/server/staff/rentalTerms";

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
		<div className="space-y-4">
			<PageHeading
				aside={
					rentals.length === 0
						? undefined
						: `Longest Overdue first. Fee so far: 1 free day, then the Rental's overdue rate a day, up to £${mostOverdueFeePence / 100}.`
				}
			>
				{rentals.length === 1
					? "1 Overdue Rental"
					: `${rentals.length} Overdue Rentals`}
			</PageHeading>
			{rentals.length === 0 ? (
				<p className="text-muted-foreground">No Rentals are Overdue.</p>
			) : (
				<div className="rounded-md border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="text-right">Days Overdue</TableHead>
								<TableHead>Due</TableHead>
								<TableHead>Title</TableHead>
								<TableHead>Copy label</TableHead>
								<TableHead>Member</TableHead>
								<TableHead>Contact</TableHead>
								<TableHead className="text-right">Fee so far</TableHead>
								<TableHead>
									<span className="sr-only">Actions</span>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rentals.map((rental) => (
								<Row key={rental.copyLabel} rental={rental} />
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</div>
	);
}

function Row({ rental }: { rental: OverdueRental }) {
	const { member, overdue } = rental;
	const name = memberName(member);
	const feeNote =
		overdue.feePence >= mostOverdueFeePence
			? "cap"
			: overdue.days === 1
				? "free day"
				: null;

	return (
		<TableRow className="[&>td]:align-top">
			<TableCell className="text-right">
				<Badge variant="overdue" className="tabular-nums">
					{overdue.days}
				</Badge>
			</TableCell>
			<TableCell>{formatShortDay(rental.dueDate)}</TableCell>
			<TableCell className="min-w-32 whitespace-normal">
				{rental.titleName}
			</TableCell>
			<TableCell className="font-mono">{rental.copyLabel}</TableCell>
			<TableCell className="min-w-32 whitespace-normal">
				<Link
					to="/admin/members/$memberNumber"
					params={{ memberNumber: String(member.memberNumber) }}
					className="font-medium underline underline-offset-4"
				>
					{name || `Member ${member.memberNumber}`}
				</Link>
				{name ? (
					<div className="font-mono text-muted-foreground">
						{member.memberNumber}
					</div>
				) : null}
			</TableCell>
			<TableCell className="min-w-48 whitespace-normal">
				<Contact member={member} />
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{formatPence(overdue.feePence)}
				{feeNote ? (
					<span className="ml-1 text-xs text-muted-foreground">{feeNote}</span>
				) : null}
			</TableCell>
			<TableCell>
				<div className="flex justify-end gap-2">
					<Button asChild variant="outline" size="sm">
						<Link
							to="/admin/members/$memberNumber"
							params={{ memberNumber: String(member.memberNumber) }}
						>
							Open Member
						</Link>
					</Button>
					<EndAsNeverReturned rental={rental} />
				</div>
			</TableCell>
		</TableRow>
	);
}

/** What to reach a Member by: their address, each phone with which it is, and their email. */
function Contact({ member }: { member: OverdueRental["member"] }) {
	const phones = phonesOf(member);

	return (
		<>
			{member.address ? (
				<div>{formatAddressOnOneLine(member.address)}</div>
			) : null}
			{phones.length === 0 ? (
				<div className="text-muted-foreground">no phone</div>
			) : (
				phones.map(({ kind, number }) => (
					<div key={kind}>
						<span className="font-mono whitespace-nowrap">{number}</span>{" "}
						<span className="text-muted-foreground">({kind})</span>
					</div>
				))
			)}
			{member.email ? (
				<div className="break-all">{member.email}</div>
			) : (
				<div className="text-muted-foreground">no email</div>
			)}
		</>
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
				<Button type="button" variant="outline" size="sm" disabled={recording}>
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
