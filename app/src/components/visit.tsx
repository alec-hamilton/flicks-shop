import { useForm } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/components/ui/field";
import { CloseGlyph } from "#/components/ui/glyphs";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group";
import { Separator } from "#/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Textarea } from "#/components/ui/textarea";
import type { Balance } from "#/lib/balance";
import {
	formatBalance,
	formatDay,
	formatPence,
	formatPenceChange,
	formatShortDay,
	memberName,
} from "#/lib/format";
import { parsePounds, penceAsPounds } from "#/lib/pounds";
import { cn } from "#/lib/utils";
import {
	type Adjustment,
	type AdjustmentDraft,
	type AdjustmentProblem,
	adjustmentFrom,
	copiesListed,
	type DueDateProblem,
	draftOf,
	dueDateProblem,
	type LabelNotFound,
	type Line,
	type LineChange,
	largeAmountPence,
	lineRefusal,
	type NeverReturned,
	type NeverReturnedEnding,
	type OtherMember,
	type Payment,
	type PaymentChange,
	type PaymentProblem,
	type Return,
	type ReturnChange,
	type ReturnedDateProblem,
	returnedDateProblem,
	returnFee,
} from "#/lib/visit";
import type {
	NeverReturnedRefusal,
	Refusal,
	ReturnRefusal,
} from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import { mostOverdueFeePence } from "#/server/staff/rentalTerms";
import { NeverReturnedForm, neverReturnedCopyStates } from "./neverReturned";
import { useVisit } from "./useVisit";

/** The visit as `useVisit` holds it, with what it comes to and what Staff can do to it. */
type VisitHere = ReturnType<typeof useVisit>;

/**
 * A Member's visit to the counter: Staff type the labels of the Copies they're renting, tick the
 * Copies Out they brought back, end the Rentals of any the shop has stopped expecting back as
 * Never returned, check each return's day and Overdue fee and each line's price and Due date with
 * them, take a payment, add an adjustment or a note about the Member, and confirm once
 * (`useVisit`). In two columns from wide screens up: what the visit does on the left, and on the
 * right the Copies Out to tick, the Member's notes and what the visit comes to.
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
	/** The Member's notes, as a Card, shown between the Copies Out and what the visit comes to. */
	notes: ReactNode;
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

				{notes}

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

/** How many a Card's heading counts, after it: (3), or (4 lines, 1 needs sorting). */
function Count({ children }: { children: ReactNode }) {
	return (
		<span className="font-normal text-muted-foreground">({children})</span>
	);
}

/** The label box: one Copy label or several, typed or scanned, for the visit to look up. */
function RentOut({
	problem,
	onAdd,
}: {
	/** Why putting a Copy back in stock was refused, if it just was. */
	problem: string | null;
	onAdd: (labels: string) => void;
}) {
	const form = useForm({
		defaultValues: { copyLabels: "" },
		onSubmit: ({ value, formApi }) => {
			if (value.copyLabels.trim() !== "") {
				onAdd(value.copyLabels);
				// Straight away, so the next labels can be typed or scanned while these are looked up.
				formApi.reset();
			}
		},
	});

	return (
		<Card>
			<CardContent>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
					className="space-y-3"
				>
					<form.Field name="copyLabels">
						{(field) => (
							<Field>
								<FieldLabel htmlFor={field.name} className="text-base">
									Rent out: type or scan Copy labels
								</FieldLabel>
								<div className="flex gap-2">
									<Input
										id={field.name}
										name={field.name}
										autoComplete="off"
										autoFocus
										placeholder="25012-XA 1532-B …"
										aria-describedby={`${field.name}-hint`}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(event) => field.handleChange(event.target.value)}
										className="h-14 text-xl md:text-xl"
									/>
									<Button type="submit" className="h-14 px-6">
										Add
									</Button>
								</div>
								<FieldDescription id={`${field.name}-hint`}>
									Several at once, separated by spaces. Case and the hyphen
									don't matter: 1532b finds 1532-B.
								</FieldDescription>
							</Field>
						)}
					</form.Field>
					{problem ? (
						<Alert variant="destructive">
							<AlertDescription>{problem}</AlertDescription>
						</Alert>
					) : null}
				</form>
			</CardContent>
		</Card>
	);
}

/**
 * A Copy the Member has Out, with when it's due and how Overdue it is today, a tick box to book it
 * back in, and a way to end its Rental as Never returned instead: a dialog, since few Rentals end
 * so. One Out to another Member, booked in from them, says whose it is, and can only be unticked.
 */
function OutNowRow({
	copy,
	ret,
	ended,
	confirming,
	onTick,
	onEnd,
}: {
	copy: CopyOut;
	/** Its return, if it's ticked back in. */
	ret: Return | undefined;
	/** Whether Staff ended its Rental as Never returned. */
	ended: boolean;
	/** Whether a confirm is under way, which sends its ending as it is. */
	confirming: boolean;
	onTick: (tick: boolean) => void;
	/** Ends its Rental as Never returned. */
	onEnd: (ending: NeverReturnedEnding) => void;
}) {
	const [open, setOpen] = useState(false);
	const id = `return-${copy.copyLabel}`;
	const { overdue } = copy;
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
					{copy.dueDate ? `Due ${formatDay(copy.dueDate)}` : "No due date"}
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
			</label>
			{ended ? (
				<Badge variant="destructive">Never returned</Badge>
			) : ret?.otherMember ? null : (
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger asChild>
						<Button
							type="button"
							variant="link"
							size="sm"
							disabled={confirming}
							className="h-auto px-0 py-0.5 text-xs"
						>
							Never returned…
						</Button>
					</DialogTrigger>
					<DialogContent>
						<NeverReturnedForm
							copy={copy}
							dueDate={copy.dueDate}
							overdue={copy.overdue}
							ending={null}
							onEnd={(ending) => {
								onEnd(ending);
								setOpen(false);
							}}
						/>
					</DialogContent>
				</Dialog>
			)}
		</li>
	);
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
function ReturnRow({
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
function NeverReturnedRow({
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

/**
 * The visit's lines and the labels typed that no Copy has, with how many need sorting: those
 * refused, each with what would settle it, and the labels, each with its Title's Copies to pick
 * from.
 */
function GoingOut({
	visit,
	memberNumber,
	onPutInStock,
	onPick,
}: {
	visit: VisitHere;
	/** The Member visiting. */
	memberNumber: number;
	/** Puts a line's Copy back in stock, straight away. */
	onPutInStock: (copyLabel: string) => Promise<void>;
	/** Puts the Copy picked in place of a label typed that no Copy has. */
	onPick: (label: string, copyLabel: string) => void;
}) {
	const lines = visit.lines.length + visit.notFound.length;
	const toSort =
		visit.lines.filter((line) => lineRefusal(visit, line) !== null).length +
		visit.notFound.length;

	return (
		<Card className="gap-0 py-0">
			<CardHeader className={cn("py-4", lines > 0 && "border-b")}>
				<CardTitle className="text-lg">
					<h2>
						Going out{" "}
						<Count>
							{lines} {lines === 1 ? "line" : "lines"}
							{toSort > 0
								? `, ${toSort} ${toSort === 1 ? "needs" : "need"} sorting`
								: null}
						</Count>
					</h2>
				</CardTitle>
				{lines === 0 ? (
					<CardDescription>
						Nothing yet: type or scan Copy labels under Rent out.
					</CardDescription>
				) : null}
			</CardHeader>
			{lines > 0 ? (
				// Not a form, so Enter in a price, Due date or note box doesn't confirm the visit.
				<Table className="[&_td]:align-top [&_td:first-child]:pl-6 [&_th:first-child]:pl-6">
					<TableHeader>
						<TableRow>
							<TableHead>Title and Copy</TableHead>
							<TableHead>Format</TableHead>
							<TableHead>Price</TableHead>
							<TableHead>Due</TableHead>
							<TableHead>Note</TableHead>
							<TableHead>
								<span className="sr-only">Remove</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{visit.lines.map((line) => (
							<VisitLine
								key={line.copy.copyLabel}
								line={line}
								refusal={lineRefusal(visit, line)}
								dueProblem={dueDateProblem(visit, line)}
								memberNumber={memberNumber}
								onChange={(change) =>
									visit.changeLine(line.copy.copyLabel, change)
								}
								onRemove={() => visit.removeLine(line.copy.copyLabel)}
								onBookIn={() =>
									visit.bookInFromOtherMember(line.copy.copyLabel)
								}
								onPutInStock={() => onPutInStock(line.copy.copyLabel)}
							/>
						))}
						{visit.notFound.map((label) => (
							<UnknownLabel
								key={label.copyLabel}
								label={label}
								onPick={(copyLabel) => onPick(label.copyLabel, copyLabel)}
								onDismiss={() => visit.dismiss(label.copyLabel)}
							/>
						))}
					</TableBody>
				</Table>
			) : null}
		</Card>
	);
}

/** The × that takes a line, or a label no Copy has, out of the visit. */
function RemoveButton({
	copyLabel,
	onRemove,
}: {
	copyLabel: string;
	onRemove: () => void;
}) {
	return (
		<Button
			type="button"
			variant="outline"
			size="icon-sm"
			aria-label={`Remove ${copyLabel}`}
			onClick={onRemove}
		>
			<CloseGlyph scale={1.5} />
		</Button>
	);
}

/**
 * One line of the visit: its Copy, with its price, Due date and note for Staff to change. Refused
 * as Out or not in stock, it's a block saying so instead, with a way to settle it: to book it in
 * from the other Member it's Out to, or to put it back in stock.
 */
function VisitLine({
	line,
	refusal,
	dueProblem,
	memberNumber,
	onChange,
	onRemove,
	onBookIn,
	onPutInStock,
}: {
	line: Line;
	/** Why it can't go out, or null if it can (`lineRefusal`). */
	refusal: Refusal | null;
	/** What's wrong with its Due date, if anything (`dueDateProblem`). */
	dueProblem: DueDateProblem | null;
	/** The Member visiting. */
	memberNumber: number;
	onChange: (change: LineChange) => void;
	onRemove: () => void;
	/** Books its Copy in from the other Member it's Out to. */
	onBookIn: () => void;
	/** Puts its Copy back in stock, straight away. */
	onPutInStock: () => Promise<void>;
}) {
	const { copy } = line;
	const priceValid = parsePounds(line.price) !== null;
	const id = `line-${copy.copyLabel}`;

	if (refusal?.refused === "out" || refusal?.refused === "notInStock") {
		return (
			// A problem line stands out from the white list in the window's own colour.
			<TableRow className="bg-material">
				<TableCell colSpan={6} className="py-3 whitespace-normal">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0 space-y-2">
							<p>
								<span className="font-semibold">{copy.titleName}</span>{" "}
								<span className="text-muted-foreground">{copy.format}</span>{" "}
								<span className="whitespace-nowrap text-muted-foreground">
									{copy.copyLabel}
								</span>
							</p>
							{refusal.refused === "out" ? (
								<AlreadyOut
									refusal={refusal}
									memberNumber={memberNumber}
									onBookIn={onBookIn}
								/>
							) : (
								<NotInStock
									copyState={refusal.copyState}
									onPutInStock={onPutInStock}
								/>
							)}
						</div>
						<RemoveButton copyLabel={copy.copyLabel} onRemove={onRemove} />
					</div>
				</TableCell>
			</TableRow>
		);
	}

	return (
		<>
			<TableRow
				className={cn(
					refusal && "bg-destructive/10 hover:bg-destructive/10",
					(refusal || !priceValid) && "border-b-0",
				)}
			>
				<TableCell className="min-w-40 whitespace-normal">
					<span className="font-semibold">{copy.titleName}</span>
					<span className="block text-muted-foreground">{copy.copyLabel}</span>
				</TableCell>
				<TableCell>{copy.format}</TableCell>
				<TableCell>
					<Label htmlFor={`${id}-price`} className="sr-only">
						Price of {copy.copyLabel} in pounds
					</Label>
					<Input
						id={`${id}-price`}
						autoComplete="off"
						inputMode="decimal"
						value={line.price}
						aria-invalid={!priceValid}
						onChange={(event) => onChange({ price: event.target.value })}
						// Room for 100.00, so the line fits without scrolling.
						className="w-16 tabular-nums"
					/>
				</TableCell>
				<TableCell>
					<Label htmlFor={`${id}-due`} className="sr-only">
						Due date of {copy.copyLabel}
					</Label>
					<Input
						id={`${id}-due`}
						type="date"
						required
						value={line.dueDate}
						aria-invalid={dueProblem !== null}
						aria-describedby={dueProblem ? `${id}-due-problem` : undefined}
						onChange={(event) => onChange({ dueDate: event.target.value })}
						className="w-40"
					/>
					{dueProblem ? (
						<FieldError
							id={`${id}-due-problem`}
							className="mt-1 w-40 whitespace-normal"
						>
							{dueDateProblemText(dueProblem)}
						</FieldError>
					) : null}
				</TableCell>
				<TableCell className="min-w-40">
					<Label htmlFor={`${id}-note`} className="sr-only">
						Note about {copy.copyLabel}
					</Label>
					<Input
						id={`${id}-note`}
						autoComplete="off"
						value={line.note}
						onChange={(event) => onChange({ note: event.target.value })}
					/>
				</TableCell>
				<TableCell className="text-right">
					<RemoveButton copyLabel={copy.copyLabel} onRemove={onRemove} />
				</TableCell>
			</TableRow>
			{refusal || !priceValid ? (
				<TableRow
					className={cn(
						"hover:bg-transparent",
						refusal && "bg-destructive/10 hover:bg-destructive/10",
					)}
				>
					<TableCell
						colSpan={6}
						className="pt-0 whitespace-normal text-destructive"
					>
						{refusal
							? refusalText(refusal)
							: "Type a price in pounds, such as 3.00, or 0 for free."}
					</TableCell>
				</TableRow>
			) : null}
		</>
	);
}

/**
 * A line refused as Out already: to whom and since when, and, if it's another Member, a way to
 * book it in from them so it can go out.
 */
function AlreadyOut({
	refusal,
	memberNumber,
	onBookIn,
}: {
	refusal: Extract<Refusal, { refused: "out" }>;
	/** The Member visiting. */
	memberNumber: number;
	onBookIn: () => void;
}) {
	const since = formatShortDay(refusal.outDate);
	const { member } = refusal;
	if (member.memberNumber === memberNumber) {
		return (
			<p>
				<Badge variant="info">Already Out</Badge> to this Member, since {since}:
				tick it in Out now to rent it again.
			</p>
		);
	}
	const name = memberName(member);
	const link = (
		<Link
			to="/admin/members/$memberNumber"
			params={{ memberNumber: String(member.memberNumber) }}
			// In a tab of its own, so the visit in progress here isn't lost.
			target="_blank"
			rel="noopener"
			className="underline underline-offset-4"
		>
			Member {member.memberNumber}
		</Link>
	);
	return (
		<>
			<p>
				<Badge variant="info">Already Out</Badge> to{" "}
				{name ? (
					<>
						{name} ({link})
					</>
				) : (
					link
				)}{" "}
				since {since}. If it's in your hand, book it in from them, then it can
				go out.
			</p>
			<Button type="button" variant="outline" size="sm" onClick={onBookIn}>
				Book it back in from Member {member.memberNumber}, then rent
			</Button>
		</>
	);
}

/** A line refused as not in stock: its Copy state, and a way to put it back in stock. */
function NotInStock({
	copyState,
	onPutInStock,
}: {
	/** Its Copy state, as Staff read it. */
	copyState: string;
	onPutInStock: () => Promise<void>;
}) {
	const [puttingInStock, setPuttingInStock] = useState(false);
	return (
		<>
			<p>
				<Badge variant="destructive">Not in stock: {copyState}</Badge> If it's
				fit to rent, put it back in stock.
			</p>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={puttingInStock}
				onClick={async () => {
					setPuttingInStock(true);
					try {
						await onPutInStock();
					} finally {
						setPuttingInStock(false);
					}
				}}
			>
				Put back in stock and rent
			</Button>
		</>
	);
}

/** Why a line can't go out, as Staff read it, when its boxes are the way to settle it, or none is. */
function refusalText(
	refusal: Extract<
		Refusal,
		{ refused: "dueBeforeToday" | "dueOverAYearAhead" | "noSuchCopy" }
	>,
): string {
	switch (refusal.refused) {
		case "dueBeforeToday":
		case "dueOverAYearAhead":
			return dueDateProblemText(refusal.refused);
		case "noSuchCopy":
			return "No Copy has this label any more.";
	}
}

/** What's wrong with a line's Due date, as Staff read it. */
function dueDateProblemText(problem: DueDateProblem): string {
	switch (problem) {
		case "noDueDate":
			return "Pick the day it's due back.";
		case "dueBeforeToday":
			return "Due before today: pick today or a later day.";
		case "dueOverAYearAhead":
			return "Due more than a year ahead: pick an earlier day.";
	}
}

/** A label typed that no Copy has, with its Title's Copies to pick the right one from. */
function UnknownLabel({
	label,
	onPick,
	onDismiss,
}: {
	label: LabelNotFound;
	onPick: (copyLabel: string) => void;
	onDismiss: () => void;
}) {
	const { title } = label;
	return (
		<TableRow className="bg-material">
			<TableCell colSpan={6} className="py-3 whitespace-normal">
				<div role="alert" className="flex items-start justify-between gap-3">
					<div className="min-w-0 space-y-2">
						<p>
							<Badge variant="secondary">No such Copy</Badge>{" "}
							<span className="font-semibold whitespace-nowrap">
								{label.copyLabel}
							</span>
							{title === null
								? ", and no Title matches it."
								: title.copies.length === 0
									? `, and ${title.titleName} has no Copies to rent.`
									: `. Copies of ${title.titleName}:`}
						</p>
						{title && title.copies.length > 0 ? (
							<ul className="flex flex-wrap gap-2">
								{title.copies.map((copy) => (
									<li key={copy.copyLabel}>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => onPick(copy.copyLabel)}
										>
											{copy.copyLabel}
											<span className="text-muted-foreground">
												{copy.format}, {copy.copyState}
											</span>
										</Button>
									</li>
								))}
							</ul>
						) : null}
					</div>
					<RemoveButton copyLabel={label.copyLabel} onRemove={onDismiss} />
				</div>
			</TableCell>
		</TableRow>
	);
}

/**
 * The money side of the visit, a line each: what the Member has to pay, the payment and its note,
 * an adjustment, and a note about the Member.
 */
function Money({
	visit,
	confirming,
}: {
	visit: VisitHere;
	confirming: boolean;
}) {
	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2>Money</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="flex flex-wrap items-baseline gap-3">
					<p>
						{visit.amountToPayPence === 0 ? (
							"Nothing to pay."
						) : (
							<>
								To pay{" "}
								<span className="font-semibold">
									{formatPence(visit.amountToPayPence)}
								</span>
								.
							</>
						)}
					</p>
					{visit.amountToPayPence > 0 ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={confirming}
							onClick={() =>
								visit.changePayment({
									amount: penceAsPounds(visit.amountToPayPence),
								})
							}
						>
							Pay {formatPence(visit.amountToPayPence)}
						</Button>
					) : null}
				</div>
				<PaymentFields
					payment={visit.payment}
					problem={visit.paymentProblem}
					disabled={confirming}
					onChange={visit.changePayment}
				/>
				{visit.largePayment && visit.paymentPence !== null ? (
					<LargeAmountCheck
						id="payment-checked"
						amount={`${visit.paymentPence < 0 ? "a refund of" : "a payment of"} ${formatPence(Math.abs(visit.paymentPence))}`}
						checked={visit.largePaymentChecked}
						disabled={confirming}
						onCheck={visit.checkPayment}
					/>
				) : null}
				<div className="space-y-2">
					<h3 className="text-sm leading-snug font-medium">Adjustment</h3>
					<AdjustmentLine
						adjustment={visit.adjustment}
						disabled={confirming}
						onAdjust={visit.adjust}
					/>
				</div>
				{visit.largeAdjustment ? (
					<LargeAmountCheck
						id="adjustment-checked"
						amount={`${visit.adjustmentPence < 0 ? "a charge of" : "a credit of"} ${formatPence(Math.abs(visit.adjustmentPence))}`}
						checked={visit.largeAdjustmentChecked}
						disabled={confirming}
						onCheck={visit.checkAdjustment}
					/>
				) : null}
				<Field>
					<FieldLabel htmlFor="member-note">Note about this Member</FieldLabel>
					<Textarea
						id="member-note"
						rows={2}
						placeholder="Such as a preference or a warning, with your initials"
						value={visit.memberNote}
						disabled={confirming}
						onChange={(event) => visit.changeMemberNote(event.target.value)}
					/>
				</Field>
			</CardContent>
		</Card>
	);
}

/** The payment: its amount, negative for a refund, and a note, on one line. */
function PaymentFields({
	payment,
	problem,
	disabled,
	onChange,
}: {
	payment: Payment;
	problem: PaymentProblem | null;
	disabled: boolean;
	onChange: (change: PaymentChange) => void;
}) {
	return (
		<Field>
			<FieldLabel htmlFor="payment-amount">Payment</FieldLabel>
			{/* The amount and its note on one line, as they're one payment. */}
			<div className="flex gap-2">
				<Input
					id="payment-amount"
					autoComplete="off"
					inputMode="decimal"
					aria-describedby="payment-hint"
					value={payment.amount}
					aria-invalid={problem === "notAnAmount" || problem === "noAmount"}
					disabled={disabled}
					onChange={(event) => onChange({ amount: event.target.value })}
					className="w-28 shrink-0 tabular-nums"
				/>
				<Label htmlFor="payment-note" className="sr-only">
					Note on the payment
				</Label>
				<Input
					id="payment-note"
					autoComplete="off"
					placeholder="Note, such as “Online top-up, 14 Oct”, with your initials"
					value={payment.note}
					disabled={disabled}
					onChange={(event) => onChange({ note: event.target.value })}
					className="min-w-0 flex-1"
				/>
			</div>
			{problem === "notAnAmount" ? (
				<FieldError>
					Type an amount in pounds, such as 5.00, or -5.00 for a refund.
				</FieldError>
			) : problem === "noAmount" ? (
				<FieldError>Type the amount paid, or clear the note.</FieldError>
			) : (
				<FieldDescription id="payment-hint">
					Any amount: part of what's owed, or more to pay ahead. Negative for a
					refund.
				</FieldDescription>
			)}
		</Field>
	);
}

/** A large payment, refund or adjustment, which Staff must say is right before it can be sent. */
function LargeAmountCheck({
	id,
	amount,
	checked,
	disabled,
	onCheck,
}: {
	/** The tick box's. */
	id: string;
	/** What it is, as Staff read it: a payment of £400.00, or a charge of £90.01. */
	amount: string;
	/** Whether Staff said it's right. */
	checked: boolean;
	disabled: boolean;
	onCheck: (checked: boolean) => void;
}) {
	return (
		<Alert variant="destructive" className="border-destructive/50">
			<AlertDescription className="flex items-center gap-3">
				<Checkbox
					id={id}
					checked={checked}
					disabled={disabled}
					onCheckedChange={(ticked) => onCheck(ticked === true)}
				/>
				<Label htmlFor={id} className="leading-snug">
					That's more than {formatPence(largeAmountPence)}. Tick to say {amount}{" "}
					is right.
				</Label>
			</AlertDescription>
		</Alert>
	);
}

/**
 * The adjustment added, with ways to change or remove it, or that there's none and a way to add
 * one: a dialog, since most visits have none.
 */
function AdjustmentLine({
	adjustment,
	disabled,
	onAdjust,
}: {
	adjustment: Adjustment | null;
	disabled: boolean;
	/** Adds the adjustment, puts it in place of the one added, or removes it, as null. */
	onAdjust: (adjustment: Adjustment | null) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			{adjustment ? (
				<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<p>
						<span className="font-semibold tabular-nums">
							{formatPenceChange(adjustment.amountPence)}
						</span>{" "}
						<span className="text-muted-foreground">
							({adjustment.amountPence < 0 ? "a charge" : "a credit"}):{" "}
							{adjustment.note}
						</span>
					</p>
					<DialogTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={disabled}
						>
							Change
						</Button>
					</DialogTrigger>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() => onAdjust(null)}
					>
						Remove
					</Button>
				</div>
			) : (
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
					<p className="text-muted-foreground">None.</p>
					<DialogTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={disabled}
						>
							Adjust Balance…
						</Button>
					</DialogTrigger>
				</div>
			)}
			<DialogContent>
				<AdjustmentForm
					adjustment={adjustment}
					onAdd={(added) => {
						onAdjust(added);
						setOpen(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}

/** An adjustment's two kinds, as Staff read them, with what each does to the Balance. */
const adjustmentKinds = [
	{
		kind: "credit",
		name: "Credit",
		effect: "They owe less, or have more in credit.",
	},
	{
		kind: "charge",
		name: "Charge",
		effect: "They owe more, or have less in credit.",
	},
] as const satisfies {
	kind: AdjustmentDraft["kind"];
	name: string;
	effect: string;
}[];

/**
 * The adjustment dialog's form: a credit or a charge, its amount, and why. It starts with the
 * adjustment it changes, if any, and adds it to the visit only once it's whole.
 */
function AdjustmentForm({
	adjustment,
	onAdd,
}: {
	adjustment: Adjustment | null;
	onAdd: (adjustment: Adjustment) => void;
}) {
	// The dialog's content goes when it closes, so each opening starts afresh, and says what it's
	// for as it opened, not as the adjustment it added changes it while it fades out.
	const [draft, setDraft] = useState(() => draftOf(adjustment));
	const [changing] = useState(adjustment !== null);
	const [tried, setTried] = useState(false);
	const made = adjustmentFrom(draft);
	const change = (typed: Partial<AdjustmentDraft>) =>
		setDraft((before) => ({ ...before, ...typed }));

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (made.adjustment) {
					onAdd(made.adjustment);
				} else {
					setTried(true);
				}
			}}
			className="space-y-4"
		>
			<DialogHeader>
				<DialogTitle>Adjust the Balance</DialogTitle>
				<DialogDescription>
					A goodwill credit or a correction, saying why.
				</DialogDescription>
			</DialogHeader>
			<RadioGroup
				aria-label="Credit or charge"
				value={draft.kind}
				onValueChange={(value) => {
					const picked = adjustmentKinds.find(({ kind }) => kind === value);
					if (picked) {
						change({ kind: picked.kind });
					}
				}}
				className="gap-2"
			>
				{adjustmentKinds.map(({ kind, name, effect }) => (
					<Field key={kind} orientation="horizontal" className="gap-2">
						<RadioGroupItem id={`adjustment-${kind}`} value={kind} />
						<FieldLabel htmlFor={`adjustment-${kind}`}>
							{name}
							<span className="font-normal text-muted-foreground">
								{effect}
							</span>
						</FieldLabel>
					</Field>
				))}
			</RadioGroup>
			<Field className="gap-2">
				<FieldLabel htmlFor="adjustment-amount">Amount (£)</FieldLabel>
				<div>
					<Input
						id="adjustment-amount"
						autoComplete="off"
						autoFocus
						inputMode="decimal"
						value={draft.amount}
						aria-invalid={
							tried &&
							(made.problem === "notAnAmount" || made.problem === "noAmount")
						}
						onChange={(event) => change({ amount: event.target.value })}
						className="w-28 tabular-nums"
					/>
				</div>
			</Field>
			<Field className="gap-2">
				<FieldLabel htmlFor="adjustment-note">Why</FieldLabel>
				<Input
					id="adjustment-note"
					autoComplete="off"
					placeholder="Such as “Goodwill for a scratched disc”, with your initials"
					value={draft.note}
					aria-invalid={tried && made.problem === "noNote"}
					onChange={(event) => change({ note: event.target.value })}
				/>
			</Field>
			{tried && made.problem ? (
				<FieldError>{adjustmentProblemText(made.problem)}</FieldError>
			) : null}
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" variant="outline">
						Cancel
					</Button>
				</DialogClose>
				<Button type="submit">
					{changing ? "Change adjustment" : "Add adjustment"}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Why the adjustment as typed can't be added, as Staff read it. */
function adjustmentProblemText(problem: AdjustmentProblem): string {
	switch (problem) {
		case "notAnAmount":
			return "Type an amount in pounds, such as 2.00: Credit or Charge says which way.";
		case "noAmount":
			return "Type the amount.";
		case "noNote":
			return "Say why, with your initials: every adjustment needs it.";
	}
}

/**
 * What the visit comes to: the Member's Balance before it, what each kind of thing in it adds to
 * what they owe or takes off, and their Balance after it, then Confirm, which opens what to settle
 * with the Member first, with why it can't be confirmed yet or why confirming was refused.
 */
function ThisVisit({
	visit,
	balance,
	problem,
	onConfirm,
}: {
	visit: VisitHere;
	/** The Member's Balance before the visit. */
	balance: Balance;
	/** Why confirming was refused, if it just was. */
	problem: string | null;
	onConfirm: () => void;
}) {
	const confirming = visit.status.is === "confirming";
	const [settling, setSettling] = useState(false);
	const { lines, otherMembers } = whatTheVisitComesTo(visit);
	const empty =
		visit.returns.length === 0 &&
		visit.neverReturned.length === 0 &&
		visit.lines.length === 0 &&
		visit.paymentPence === 0 &&
		visit.adjustment === null &&
		visit.memberNote.trim() === "";

	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2>This visit</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-2 text-sm tabular-nums">
					<dl className="space-y-1.5">
						<div className="flex justify-between gap-4">
							<dt>Balance before</dt>
							<dd className="text-right">{formatBalance(balance)}</dd>
						</div>
						{lines.map(([what, pence]) => (
							<div key={what} className="flex justify-between gap-4">
								<dt>{what}</dt>
								<dd className="text-right">{formatPence(pence)}</dd>
							</div>
						))}
					</dl>
					<Separator />
					<dl>
						<div className="flex justify-between gap-4 font-semibold">
							<dt>Balance after</dt>
							<dd className="text-right">
								{formatBalance(visit.balanceAfter)}
							</dd>
						</div>
					</dl>
				</div>
				{otherMembers ? (
					<p className="text-sm text-muted-foreground">{otherMembers}</p>
				) : null}
				{empty ? (
					<p className="text-sm text-muted-foreground">
						Nothing to confirm yet.
					</p>
				) : null}
				{visit.anyRefused ? (
					<p className="text-sm text-muted-foreground">
						Settle or remove what was refused to confirm.
					</p>
				) : null}
				{problem ? (
					<Alert variant="destructive">
						<AlertDescription>{problem}</AlertDescription>
					</Alert>
				) : null}
				<Dialog open={settling} onOpenChange={setSettling}>
					<DialogTrigger asChild>
						<Button
							type="button"
							className="h-11 w-full"
							disabled={!visit.ready || confirming}
						>
							Confirm visit…
						</Button>
					</DialogTrigger>
					<SettleDialog
						visit={visit}
						onConfirm={() => {
							setSettling(false);
							onConfirm();
						}}
					/>
				</Dialog>
			</CardContent>
		</Card>
	);
}

/**
 * What Staff settle with the Member before the visit's confirmed, so no payment is forgotten: the
 * Copies to hand over and take back, the money, and the Balance it leaves them with. A payment
 * forgotten, leaving them owing, is said first, beside Windows 95's warning, with Back ready for
 * Enter; otherwise Confirm is.
 */
function SettleDialog({
	visit,
	onConfirm,
}: {
	visit: VisitHere;
	onConfirm: () => void;
}) {
	const { handOver, takeBack, paymentPence, owedAfterPence } = visit.toSettle;
	const forgotten = paymentPence === 0 && owedAfterPence > 0;
	const backRef = useRef<HTMLButtonElement>(null);
	const confirmRef = useRef<HTMLButtonElement>(null);

	return (
		<DialogContent
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				(forgotten ? backRef : confirmRef).current?.focus();
			}}
		>
			<DialogHeader destructive={forgotten}>
				<DialogTitle>Confirm this visit</DialogTitle>
				<DialogDescription>
					{forgotten ? (
						<>
							No payment taken. They'll owe{" "}
							<span className="font-semibold tabular-nums">
								{formatPence(owedAfterPence)}
							</span>{" "}
							after this visit.
						</>
					) : (
						"Go through it with the Member, then confirm."
					)}
				</DialogDescription>
			</DialogHeader>
			{handOver.length > 0 ? (
				<SettleList heading={`Hand over (${handOver.length})`}>
					{handOver.map((copy) => (
						<li key={copy.copyLabel}>
							<span className="font-semibold">{copy.titleName}</span>{" "}
							<span className="whitespace-nowrap">{copy.copyLabel}</span>, due{" "}
							<span className="whitespace-nowrap">
								{formatDay(copy.dueDate)}
							</span>
						</li>
					))}
				</SettleList>
			) : null}
			{takeBack.length > 0 ? (
				<SettleList heading={`Take back (${takeBack.length})`}>
					{takeBack.map((copy) => (
						<li key={copy.copyLabel}>
							<span className="font-semibold">{copy.titleName}</span>{" "}
							<span className="whitespace-nowrap">{copy.copyLabel}</span>
						</li>
					))}
				</SettleList>
			) : null}
			<SettleList heading="Money">
				<li>
					{paymentPence > 0 ? (
						<>
							Take{" "}
							<span className="font-semibold tabular-nums">
								{formatPence(paymentPence)}
							</span>
							.
						</>
					) : paymentPence < 0 ? (
						<>
							Give back{" "}
							<span className="font-semibold tabular-nums">
								{formatPence(-paymentPence)}
							</span>
							.
						</>
					) : (
						"No payment."
					)}
					{paymentPence > 0 && owedAfterPence > 0 ? (
						<> They'll still owe {formatPence(owedAfterPence)}.</>
					) : null}
				</li>
				{visit.adjustment ? (
					<li>
						Adjustment{" "}
						<span className="tabular-nums">
							{formatPenceChange(visit.adjustment.amountPence)}
						</span>
						: {visit.adjustment.note}
					</li>
				) : null}
				<li className="flex justify-between gap-4 font-semibold">
					<span>Balance after</span>
					<span className="tabular-nums">
						{formatBalance(visit.balanceAfter)}
					</span>
				</li>
			</SettleList>
			<DialogFooter>
				<DialogClose asChild>
					{/* Ringed as Enter's when it's Back that has the focus. */}
					<Button
						ref={backRef}
						type="button"
						variant={forgotten ? "default" : "outline"}
					>
						{forgotten ? "Back to take payment" : "Back"}
					</Button>
				</DialogClose>
				<Button
					ref={confirmRef}
					type="button"
					variant={forgotten ? "outline" : "default"}
					onClick={onConfirm}
				>
					{forgotten ? "Confirm without payment" : "Confirm visit"}
				</Button>
			</DialogFooter>
		</DialogContent>
	);
}

/** One part of what Staff settle, under its heading: a white list sunk into the dialog. */
function SettleList({
	heading,
	children,
}: {
	heading: string;
	children: ReactNode;
}) {
	return (
		<section className="space-y-1.5">
			<h3 className="text-sm leading-snug font-medium">{heading}</h3>
			<ul className="space-y-1 bg-canvas px-3 py-2 bevel-field">{children}</ul>
		</section>
	);
}

/**
 * What each kind of thing in the visit that changes the Member's Balance comes to, as Staff read
 * it, in pence, positive for what it adds to what they owe and negative for what it takes off:
 * 2 Rentals £7.00, 1 Overdue fee £4.00, 1 Never returned charge £15.00, Adjustment (credit)
 * -£1.00, Payment -£13.00. Only what can be confirmed counts, as in the visit's total. Overdue
 * fees of Copies booked in from other Members go on their Balances, so are said apart.
 */
function whatTheVisitComesTo(visit: VisitHere): {
	lines: [what: string, pence: number][];
	/** What goes on other Members' Balances, if anything does. */
	otherMembers: string | null;
} {
	const count = (n: number, one: string, many: string) =>
		`${n} ${n === 1 ? one : many}`;
	const charged = (ret: Return) =>
		ret.refusal === null && (returnFee(ret).feePence ?? 0) > 0;
	const rentals = visit.lines.filter(
		(line) => lineRefusal(visit, line) === null,
	).length;
	const fees = visit.returns.filter(
		(ret) => ret.otherMember === null && charged(ret),
	).length;
	const othersFees = visit.returns.filter(
		(ret) => ret.otherMember !== null && charged(ret),
	).length;
	const neverReturned = visit.neverReturned.filter(
		(ending) => ending.refusal === null && ending.chargePence > 0,
	).length;
	const lines: [string, number][] = [];
	if (rentals > 0) {
		lines.push([count(rentals, "Rental", "Rentals"), visit.pricesPence]);
	}
	if (fees > 0) {
		lines.push([count(fees, "Overdue fee", "Overdue fees"), visit.feesPence]);
	}
	if (neverReturned > 0) {
		lines.push([
			count(neverReturned, "Never returned charge", "Never returned charges"),
			visit.neverReturnedPence,
		]);
	}
	if (visit.adjustmentPence !== 0) {
		lines.push([
			visit.adjustmentPence < 0 ? "Adjustment (charge)" : "Adjustment (credit)",
			-visit.adjustmentPence,
		]);
	}
	if (visit.paymentPence) {
		lines.push([
			visit.paymentPence < 0 ? "Refund" : "Payment",
			-visit.paymentPence,
		]);
	}
	return {
		lines,
		otherMembers:
			othersFees > 0
				? `Also ${count(othersFees, "Overdue fee", "Overdue fees")} of ${formatPence(visit.otherMembersFeesPence)} on ${othersFees === 1 ? "another Member's Balance" : "other Members' Balances"}.`
				: null,
	};
}
