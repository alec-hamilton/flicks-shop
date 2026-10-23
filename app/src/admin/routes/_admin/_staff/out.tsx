import { createFileRoute, Link } from "@tanstack/react-router";
import { MemberNameAndNumber } from "#/admin/components/memberNameAndNumber";
import { PageHeading } from "#/admin/components/pageHeading";
import { Badge } from "#/admin/components/ui/badge";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import { choiceName, formatShortDay } from "#/admin/lib/format";
import { outCopies } from "#/admin/server/staff/lists";
import type { OutCopy } from "#/admin/server/staff/lists.server";

/**
 * Every Out Copy, soonest due first, for Staff to see what's Out. Those whose Rentals are Overdue
 * come first and are on the Overdue Rentals list too, where Staff chase them, so this list only
 * links onwards.
 */
export const Route = createFileRoute("/_admin/_staff/out")({
	loader: () => outCopies(),
	component: OutCopies,
});

function OutCopies() {
	const copies = Route.useLoaderData();
	const overdueCount = copies.filter((copy) => copy.overdue).length;

	return (
		<div className="space-y-4">
			<PageHeading
				aside={
					overdueCount === 0 ? undefined : (
						<Link to="/overdue" className="underline underline-offset-4">
							{overdueCount} of them Overdue
						</Link>
					)
				}
			>
				{copies.length === 1 ? "1 Copy Out" : `${copies.length} Copies Out`}
			</PageHeading>
			{copies.length === 0 ? (
				<p className="text-muted-foreground">No Copies are Out.</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Due</TableHead>
							<TableHead>Went out</TableHead>
							<TableHead>Title</TableHead>
							<TableHead>Copy label</TableHead>
							<TableHead>Format</TableHead>
							<TableHead>Member</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{copies.map((copy) => (
							<Row key={copy.copyLabel} copy={copy} />
						))}
					</TableBody>
				</Table>
			)}
		</div>
	);
}

function Row({ copy }: { copy: OutCopy }) {
	const { overdue } = copy;

	return (
		<TableRow className="[&>td]:align-top">
			<TableCell>
				{copy.dueDate ? (
					formatShortDay(copy.dueDate)
				) : (
					<span className="text-muted-foreground">no due date</span>
				)}
				{overdue ? (
					<Badge variant="overdue" className="ml-2 tabular-nums">
						{overdue.days} {overdue.days === 1 ? "day" : "days"} Overdue
					</Badge>
				) : null}
			</TableCell>
			<TableCell>{formatShortDay(copy.outDate)}</TableCell>
			<TableCell className="min-w-32 whitespace-normal">
				<Link
					to="/titles/$titleNumber"
					params={{ titleNumber: String(copy.titleNumber) }}
					className="underline underline-offset-4"
				>
					{copy.titleName}
				</Link>
			</TableCell>
			<TableCell>
				<Link
					to="/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					{copy.copyLabel}
				</Link>
			</TableCell>
			<TableCell>{choiceName(copy.format)}</TableCell>
			<TableCell className="min-w-32 whitespace-normal">
				<MemberNameAndNumber member={copy.member} />
			</TableCell>
		</TableRow>
	);
}
