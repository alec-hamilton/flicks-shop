import { useState } from "react";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import type { Balance } from "#/admin/lib/balance";
import { cn } from "#/admin/lib/utils";
import {
	copiesListed,
	isGoingOut,
	returnedDateProblem,
} from "#/admin/lib/visit";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import { useVisit } from "./useVisit";
import { NeverReturnedRow, OutNowRow, ReturnRow } from "./visit/comingBack";
import { Count } from "./visit/count";
import { GoingOut } from "./visit/goingOut";
import { Money } from "./visit/money";
import { Notes } from "./visit/notes";
import { RentOut } from "./visit/rentOut";
import { ThisVisit } from "./visit/thisVisit";

/**
 * A Member's visit to the counter: Staff type the labels of the Copies they're renting, tick the
 * Copies Out they brought back, end the Rentals of any the shop has stopped expecting back as
 * Never returned, check each return's day and Overdue fee and each line's price and Due date with
 * them, take a payment, add an adjustment or a note about the Member, edit or delete their notes,
 * and confirm once (`useVisit`). In two columns from wide screens up: what the visit does on the
 * left, and on the right the Copies Out to tick, the Member's notes and what the visit comes to.
 */
export function Visit({
	memberNumber,
	copiesOut,
	today,
	returning,
	balance,
	notes,
}: {
	memberNumber: number;
	/** The Copies the Member has Out, as their page lists them. */
	copiesOut: CopyOut[];
	/** The day it is in Bristol, as YYYY-MM-DD, as their page has it. */
	today: string;
	/** A Copy Out to tick back in from the start, as when its label was typed on the home screen. */
	returning: CopyOut | undefined;
	/** The Member's Balance, as their page has it. */
	balance: Balance;
	/** The Member's notes, as their page has them. */
	notes: MemberNote[];
}) {
	const visit = useVisit(memberNumber, today, returning, balance);
	// A confirm under way sends these as they are, so they hold still until it's done.
	const confirming = visit.status.is === "confirming";
	const ticked = new Map(visit.returns.map((ret) => [ret.copy.copyLabel, ret]));
	const ended = new Map(
		visit.neverReturned.map((ending) => [ending.copy.copyLabel, ending]),
	);
	const listed = copiesListed(copiesOut, visit);
	const comingBack = visit.returns.length + visit.neverReturned.length;
	// Which refusal Staff are told of where: putting a Copy back in stock, by the label box, or
	// confirming, by Confirm. The error toast tells them of failures nobody planned for.
	const [failedAt, setFailedAt] = useState<"lines" | "confirm">("lines");
	const problem = visit.status.is === "failed" ? visit.status.problem : null;

	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
			<div className="min-w-0 space-y-5">
				<RentOut
					problem={failedAt === "lines" ? problem : null}
					isGoingOut={(copyLabel) => isGoingOut(visit, copyLabel)}
					onAdd={(labels) => {
						setFailedAt("lines");
						void visit.addCopies(labels);
					}}
				/>

				<Card className="gap-0 py-0">
					<CardHeader className={cn("py-4", comingBack > 0 && "border-b")}>
						<CardTitle className="text-lg">
							<h2>
								Coming back <Count>{comingBack}</Count>
							</h2>
						</CardTitle>
						{comingBack === 0 ? (
							<CardDescription>
								Tick Copies in “Out now” to add them.
							</CardDescription>
						) : null}
					</CardHeader>
					{comingBack > 0 ? (
						<ul className="divide-y">
							{visit.returns.map((ret) => (
								<ReturnRow
									key={ret.copy.copyLabel}
									ret={ret}
									dateProblem={returnedDateProblem(visit, ret)}
									today={today}
									onChange={(change) =>
										visit.changeReturn(ret.copy.copyLabel, change)
									}
								/>
							))}
							{visit.neverReturned.map((ending) => (
								<NeverReturnedRow
									key={ending.copy.copyLabel}
									neverReturned={ending}
									confirming={confirming}
									onEnd={(changed) =>
										visit.endAsNeverReturned(ending.copy, changed)
									}
									onUndo={() => visit.undoNeverReturned(ending.copy.copyLabel)}
								/>
							))}
						</ul>
					) : null}
				</Card>

				<GoingOut
					visit={visit}
					memberNumber={memberNumber}
					onPutInStock={(copyLabel) => {
						setFailedAt("lines");
						return visit.putInStock(copyLabel);
					}}
					onPick={(label, copyLabel) => {
						visit.dismiss(label);
						setFailedAt("lines");
						void visit.addCopies(copyLabel);
					}}
				/>

				<Money visit={visit} confirming={confirming} />
			</div>

			<div className="min-w-0 space-y-5">
				<Card className="gap-0 py-0">
					<CardHeader className={cn("py-4", listed.length > 0 && "border-b")}>
						<CardTitle className="text-lg">
							<h2>
								Out now <Count>{listed.length}</Count>
							</h2>
						</CardTitle>
						{listed.length === 0 ? (
							<CardDescription>Nothing Out.</CardDescription>
						) : null}
					</CardHeader>
					{listed.length > 0 ? (
						<ul className="divide-y">
							{listed.map((copy) => (
								<OutNowRow
									key={copy.copyLabel}
									copy={copy}
									ret={ticked.get(copy.copyLabel)}
									ended={ended.has(copy.copyLabel)}
									confirming={confirming}
									onTick={(tick) =>
										tick
											? visit.tickReturn(copy)
											: visit.untickReturn(copy.copyLabel)
									}
									onEnd={(ending) => visit.endAsNeverReturned(copy, ending)}
								/>
							))}
						</ul>
					) : null}
				</Card>

				<Notes notes={notes} visit={visit} confirming={confirming} />

				<ThisVisit
					visit={visit}
					balance={balance}
					problem={failedAt === "confirm" ? problem : null}
					onConfirm={() => {
						setFailedAt("confirm");
						void visit.confirm();
					}}
				/>
			</div>
		</div>
	);
}
