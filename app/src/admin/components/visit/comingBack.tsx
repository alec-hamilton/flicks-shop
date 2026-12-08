import { useState } from "react";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import { Checkbox } from "#/admin/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import {
	formatDay,
	formatPence,
	formatShortDay,
	memberName,
} from "#/admin/lib/format";
import { cn } from "#/admin/lib/utils";
import {
	type DueDateMove,
	type DueDateProblem,
	type NeverReturned,
	type NeverReturnedEnding,
	type OtherMember,
	type Return,
	type ReturnChange,
	type ReturnedDateProblem,
	returnFee,
} from "#/admin/lib/visit";
import type {
	DueDateMoveRefusal,
	NeverReturnedRefusal,
	ReturnRefusal,
} from "#/admin/server/staff/counter.server";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import { mostOverdueFeePence } from "#/admin/server/staff/rentalTerms";
import { NeverReturnedForm, neverReturnedCopyStates } from "../neverReturned";
import { ChangeRentalForm } from "./changeRental";
import { dueDateProblemText } from "./goingOut";

/**
 * A Copy the Member has Out, with when it's due and how Overdue it is today, a tick box to book it
 * back in, and Change Rental, a dialog to move its Due date while it stays Out or end it as Never
 * returned instead, since few Rentals need either. A moved one says when it was due, with an
 * Undo. One Out to another Member, booked in from them, says whose it is, and can only be
 * unticked.
 */
export function OutNowRow({
	copy,
	ret,
	ended,
	moved,
	moveStart,
	moveProblemOf,
	confirming,
	onTick,
	onEnd,
	onMove,
	onUndoMove,
}: {
	copy: CopyOut;
	/** Its return, if it's ticked back in. */
	ret: Return | undefined;
	/** Whether Staff ended its Rental as Never returned. */
	ended: boolean;
	/** Its due date move, if Staff moved it. */
	moved: DueDateMove | undefined;
	/** The day Change Rental's Due date tab starts on (`dueDateMoveDraftOf`). */
	moveStart: string;
	/** What's wrong with a day typed to move it to (`dueDateMoveProblem`). */
	moveProblemOf: (dueDate: string) => DueDateProblem | null;
	/** Whether a confirm is under way, which sends its ending and move as they are. */
	confirming: boolean;
	onTick: (tick: boolean) => void;
	/** Ends its Rental as Never returned. */
	onEnd: (ending: NeverReturnedEnding) => void;
	/** Moves its Due date to a day, as YYYY-MM-DD. */
	onMove: (dueDate: string) => void;
	onUndoMove: () => void;
}) {
	const [open, setOpen] = useState(false);
	const id = `return-${copy.copyLabel}`;
	// Once moved, it's due on a day no earlier than today, so isn't Overdue.
	const overdue = moved ? null : copy.overdue;
	// Not once it's coming back: its Due date no longer matters.
	const canMove = ret === undefined;
	return (
		<li
			className={cn(
				"flex items-start gap-3 px-6 py-3",
				overdue && "bg-overdue-surface",
			)}
		>
			<Checkbox
				id={id}
				checked={ret !== undefined}
				onCheckedChange={(checked) => onTick(checked === true)}
				className="mt-0.5 bg-background"
			/>
			<label htmlFor={id} className="min-w-0 flex-1 cursor-pointer space-y-1">
				<span className="block">
					<span className="font-semibold">{copy.titleName}</span>{" "}
					<span className="text-sm whitespace-nowrap text-muted-foreground">
						{copy.copyLabel}
					</span>
				</span>
				<span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
					{moved ? (
						<span>
							<span className="font-semibold">
								Due {formatDay(moved.dueDate)}
							</span>{" "}
							<span className="text-muted-foreground">
								(was {copy.dueDate ? formatDay(copy.dueDate) : "no due date"})
							</span>
						</span>
					) : copy.dueDate ? (
						`Due ${formatDay(copy.dueDate)}`
					) : (
						"No due date"
					)}
					{overdue ? (
						<Badge variant="overdue">
							{daysOverdue(overdue.days)} ·{" "}
							{overdue.feePence === 0
								? "no fee yet"
								: formatPence(overdue.feePence)}
						</Badge>
					) : null}
				</span>
				{ret?.otherMember ? (
					<OutToOtherMember member={ret.otherMember} />
				) : null}
				{moved?.refusal ? (
					<span className="block text-sm text-destructive">
						{dueDateMoveRefusalText(moved.refusal)}
					</span>
				) : null}
			</label>
			{ended ? (
				<Badge variant="destructive">Never returned</Badge>
			) : ret?.otherMember ? null : (
				<div className="flex flex-col items-end gap-1">
					<Dialog open={open} onOpenChange={setOpen}>
						<DialogTrigger asChild>
							<Button
								type="button"
								variant="link"
								size="sm"
								disabled={confirming}
								className="h-auto px-0 py-0.5 text-xs"
							>
								Change Rental…
							</Button>
						</DialogTrigger>
						<DialogContent>
							<ChangeRentalForm
								copy={copy}
								dueDate={moved?.dueDate ?? copy.dueDate}
								canMove={canMove}
								moveStart={moveStart}
								moveProblemOf={moveProblemOf}
								onMove={(dueDate) => {
									onMove(dueDate);
									setOpen(false);
								}}
								onEnd={(ending) => {
									onEnd(ending);
									setOpen(false);
								}}
							/>
						</DialogContent>
					</Dialog>
					{moved ? (
						<Button
							type="button"
							variant="link"
							size="sm"
							disabled={confirming}
							onClick={onUndoMove}
							className="h-auto px-0 py-0.5 text-xs"
						>
							Undo move
						</Button>
					) : null}
				</div>
			)}
		</li>
	);
}

/** Why a Copy Out's Due date can't be moved, as Staff read it. */
function dueDateMoveRefusalText(refusal: DueDateMoveRefusal): string {
	switch (refusal.refused) {
		case "notOut":
			return "Not Out to this Member any more: it was booked in or ended since. Undo the move.";
		default:
			return `${dueDateProblemText(refusal.refused)} Change the due date.`;
	}
}

/** Whose a Copy booked in from another Member is. */
function OutToOtherMember({ member }: { member: OtherMember }) {
	const name = memberName(member);
	return (
		<span className="block text-sm text-muted-foreground">
			Out to{" "}
			{name
				? `${name} (Member ${member.memberNumber})`
				: `Member ${member.memberNumber}`}
		</span>
	);
}

/** How many days Overdue, as Staff read it: 1 day Overdue, 3 days Overdue. */
function daysOverdue(days: number): string {
	return `${days} ${days === 1 ? "day" : "days"} Overdue`;
}

/** The Overdue fee's rule for a Rental that went out at this overdue rate, as Staff read it. */
function feeRule(overdueRatePence: number): string {
	// As `overdueOn` charges it.
	return overdueRatePence === 0
		? "It went out with no overdue rate."
		: `${formatPence(overdueRatePence)} a day after 1 free day. Capped at ${formatPence(mostOverdueFeePence)}.`;
}

/**
 * A Copy ticked back in: the day it came back, its Overdue fee on that day, and a note on its
 * Rental, which Staff open when they need one. One booked in from another Member says whose it is,
 * and that their Overdue fee goes on their Balance.
 */
export function ReturnRow({
	ret,
	dateProblem,
	today,
	onChange,
}: {
	ret: Return;
	/** What's wrong with the day it came back, if anything (`returnedDateProblem`). */
	dateProblem: ReturnedDateProblem | null;
	today: string;
	onChange: (change: ReturnChange) => void;
}) {
	const { overdue, fee, feePence } = returnFee(ret);
	const { copy } = ret;
	const id = `return-${copy.copyLabel}`;
	const [writingNote, setWritingNote] = useState(false);
	return (
		<li
			className={cn("space-y-3 px-6 py-4", ret.refusal && "bg-destructive/10")}
		>
			<div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_10.5rem_minmax(0,1.6fr)]">
				<div className="space-y-1">
					<p className="font-semibold">{copy.titleName}</p>
					<p className="text-sm text-muted-foreground">
						<span className="whitespace-nowrap">{copy.copyLabel}</span> ·{" "}
						{copy.dueDate ? `due ${formatDay(copy.dueDate)}` : "no due date"}
					</p>
					{ret.otherMember ? (
						<OutToOtherMember member={ret.otherMember} />
					) : null}
					{overdue ? (
						<Badge variant="overdue">{daysOverdue(overdue.days)}</Badge>
					) : (
						<p className="text-sm text-muted-foreground">
							On time: no Overdue fee.
						</p>
					)}
				</div>
				<Field data-invalid={dateProblem !== null} className="gap-2">
					<FieldLabel htmlFor={`${id}-day`}>Returned on</FieldLabel>
					<Input
						id={`${id}-day`}
						type="date"
						required
						min={copy.outDate}
						max={today}
						value={ret.returnedDate}
						aria-invalid={dateProblem !== null}
						aria-describedby={dateProblem ? `${id}-day-problem` : undefined}
						onChange={(event) => onChange({ returnedDate: event.target.value })}
					/>
					{dateProblem ? (
						<FieldError id={`${id}-day-problem`}>
							{returnedDateProblemText(dateProblem, copy)}
						</FieldError>
					) : null}
				</Field>
				{overdue || ret.fee !== null ? (
					<Field className="gap-2">
						<FieldLabel htmlFor={`${id}-fee`}>Overdue fee</FieldLabel>
						<div className="flex items-center gap-2">
							<Input
								id={`${id}-fee`}
								autoComplete="off"
								inputMode="decimal"
								aria-describedby={`${id}-fee-rule`}
								value={fee}
								aria-invalid={feePence === null}
								onChange={(event) => onChange({ fee: event.target.value })}
								className="w-24 tabular-nums"
							/>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={feePence === 0}
								onClick={() => onChange({ fee: "0.00" })}
							>
								Waive
							</Button>
						</div>
						<FieldDescription id={`${id}-fee-rule`}>
							{feeRule(copy.overdueRatePence)}
						</FieldDescription>
					</Field>
				) : null}
			</div>
			{writingNote || ret.note !== "" ? (
				<Field className="max-w-xl gap-2">
					<FieldLabel htmlFor={`${id}-note`}>Note on this Rental</FieldLabel>
					<Input
						id={`${id}-note`}
						autoComplete="off"
						// Only ever opened by Staff asking to write one.
						autoFocus={ret.note === ""}
						placeholder="Such as “Scratched on return”, with your initials"
						value={ret.note}
						onChange={(event) => onChange({ note: event.target.value })}
					/>
				</Field>
			) : (
				<Button
					type="button"
					variant="link"
					size="sm"
					className="h-auto px-0"
					onClick={() => setWritingNote(true)}
				>
					+ Note on this Rental
				</Button>
			)}
			{ret.refusal ? (
				<p className="text-sm text-destructive">
					{returnRefusalText(ret.refusal, ret)}
				</p>
			) : feePence === null ? (
				<p className="text-sm text-destructive">
					Type a fee in pounds, such as 2.00, or waive it.
				</p>
			) : ret.otherMember && feePence > 0 ? (
				<p className="text-sm text-muted-foreground">
					Their Overdue fee goes on their Balance, not this Member's.
				</p>
			) : null}
		</li>
	);
}

/** Why a Copy can't be booked in, as Staff read it. */
function returnRefusalText(
	refusal: ReturnRefusal,
	{ copy, otherMember }: Return,
): string {
	switch (refusal.refused) {
		case "notOut":
			return `Not Out to ${otherMember ? `Member ${otherMember.memberNumber}` : "this Member"} any more: it was booked in or ended since. Untick it.`;
		case "returnBeforeOut":
		case "returnAfterToday":
			return returnedDateProblemText(refusal.refused, copy);
	}
}

/** What's wrong with the day a Copy came back, as Staff read it. */
function returnedDateProblemText(
	problem: ReturnedDateProblem,
	copy: CopyOut,
): string {
	switch (problem) {
		case "noReturnedDate":
			return "Pick the day it came back.";
		case "returnBeforeOut":
			return `Before it went out on ${formatShortDay(copy.outDate)}: pick that day or later.`;
		case "returnAfterToday":
			return "After today: pick today or an earlier day.";
	}
}

/**
 * A Copy Out whose Rental is ended as Never returned: what Staff charge and what the Copy becomes,
 * with ways to change or undo that, and why confirming refused it, if it did.
 */
export function NeverReturnedRow({
	neverReturned,
	confirming,
	onEnd,
	onUndo,
}: {
	neverReturned: NeverReturned;
	confirming: boolean;
	/** Changes how its Rental ends as Never returned. */
	onEnd: (ending: NeverReturnedEnding) => void;
	onUndo: () => void;
}) {
	const [open, setOpen] = useState(false);
	const { copy } = neverReturned;
	const copyState = neverReturnedCopyStates.find(
		({ copyState }) => copyState === neverReturned.copyState,
	);
	return (
		<li
			className={cn(
				"space-y-2 px-6 py-4",
				neverReturned.refusal && "bg-destructive/10",
			)}
		>
			<div className="space-y-1">
				<p className="font-semibold">{copy.titleName}</p>
				<p className="text-sm text-muted-foreground">
					<span className="whitespace-nowrap">{copy.copyLabel}</span> ·{" "}
					{copy.dueDate ? `due ${formatDay(copy.dueDate)}` : "no due date"}
				</p>
				<Badge variant="destructive">Never returned</Badge>
			</div>
			<Dialog open={open} onOpenChange={setOpen}>
				<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<p>
						{neverReturned.chargePence === 0 ? (
							"Nothing charged"
						) : (
							<>
								Charging{" "}
								<span className="font-semibold tabular-nums">
									{formatPence(neverReturned.chargePence)}
								</span>
								{neverReturned.note.trim() !== "" ? (
									<span className="text-muted-foreground">
										{" "}
										({neverReturned.note})
									</span>
								) : null}
							</>
						)}
						. Its Copy becomes {copyState?.name}.
					</p>
					<DialogTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={confirming}
						>
							Change
						</Button>
					</DialogTrigger>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={confirming}
						onClick={onUndo}
					>
						Undo
					</Button>
				</div>
				<DialogContent>
					<NeverReturnedForm
						copy={copy}
						dueDate={copy.dueDate}
						overdue={copy.overdue}
						ending={neverReturned}
						onEnd={(changed) => {
							onEnd(changed);
							setOpen(false);
						}}
					/>
				</DialogContent>
			</Dialog>
			{neverReturned.refusal ? (
				<p className="text-sm text-destructive">
					{neverReturnedRefusalText(neverReturned.refusal)}
				</p>
			) : null}
		</li>
	);
}

/** Why a Rental can't be ended as Never returned, as Staff read it. */
function neverReturnedRefusalText(refusal: NeverReturnedRefusal): string {
	switch (refusal.refused) {
		case "notOut":
			return "Not Out to this Member any more: it was booked in or ended since. Undo it.";
	}
}
