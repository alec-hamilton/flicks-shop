import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import { Button } from "#/components/ui/button";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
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
	draftOf,
	type LabelNotFound,
	type Line,
	type LineChange,
	largePaymentPence,
	lineRefusal,
	type NeverReturned,
	type NeverReturnedDraft,
	type NeverReturnedEnding,
	type NeverReturnedProblem,
	neverReturnedDraftOf,
	neverReturnedFrom,
	type Payment,
	type PaymentChange,
	type PaymentProblem,
	type Return,
	type ReturnChange,
	returnFee,
} from "#/lib/visit";
import type {
	NeverReturnedCopyState,
	NeverReturnedRefusal,
	Refusal,
	ReturnRefusal,
} from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import type { Overdue } from "#/server/staff/rentalTerms";
import { useVisit } from "./useVisit";

/**
 * A Member's visit to the counter: Staff tick the Copies they brought back, end the Rentals of any
 * the shop has stopped expecting back as Never returned, type the labels of those they're renting,
 * check each return's day and Overdue fee and each line's price and Due date with them, take a
 * payment, add an adjustment or a note about the Member, and confirm once (`useVisit`).
 */
export function Visit({
	memberNumber,
	copiesOut,
	today,
	returning,
	balance,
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
}) {
	const visit = useVisit(memberNumber, today, returning, balance);
	// A confirm under way sends these as they are, so they hold still until it's done.
	const confirming = visit.status.is === "confirming";
	const ticked = new Map(visit.returns.map((ret) => [ret.copy.copyLabel, ret]));
	const ended = new Map(
		visit.neverReturned.map((ending) => [ending.copy.copyLabel, ending]),
	);
	const listed = copiesListed(copiesOut, visit);

	return (
		<div className="space-y-8">
			<section>
				<h2 className="text-xl font-semibold">Coming back</h2>
				{listed.length === 0 ? (
					<p className="mt-2 text-muted-foreground">Nothing Out.</p>
				) : (
					<>
						<p className="mb-2 text-sm text-muted-foreground">
							Tick each Copy they've brought back. End the Rental of one the
							shop has stopped expecting back as Never returned.
						</p>
						<table className="w-full text-left">
							<thead className="text-sm text-muted-foreground">
								<tr>
									<th className="py-1 font-medium">Back</th>
									<th className="py-1 font-medium">Title</th>
									<th className="py-1 font-medium">Copy label</th>
									<th className="py-1 font-medium">Due</th>
									<th className="py-1 font-medium">Overdue today</th>
									<th className="py-1">
										<span className="sr-only">Never returned</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{listed.map((copy) => (
									<CopyOutRow
										key={copy.copyLabel}
										copy={copy}
										ret={ticked.get(copy.copyLabel)}
										neverReturned={ended.get(copy.copyLabel)}
										today={today}
										confirming={confirming}
										onTick={(tick) =>
											tick
												? visit.tickReturn(copy)
												: visit.untickReturn(copy.copyLabel)
										}
										onChange={(change) =>
											visit.changeReturn(copy.copyLabel, change)
										}
										onEnd={(ending) => visit.endAsNeverReturned(copy, ending)}
										onUndo={() => visit.undoNeverReturned(copy.copyLabel)}
									/>
								))}
							</tbody>
						</table>
					</>
				)}
			</section>

			<section className="space-y-4">
				<h2 className="text-xl font-semibold">Going out</h2>
				<LabelBox onAdd={(labels) => void visit.addCopies(labels)} />

				{visit.status.is === "failed" ? (
					<p role="alert" className="text-sm text-destructive">
						{visit.status.problem}
					</p>
				) : null}

				{visit.notFound.map((label) => (
					<UnknownLabel
						key={label.copyLabel}
						label={label}
						onPick={(copyLabel) => {
							visit.dismiss(label.copyLabel);
							void visit.addCopies(copyLabel);
						}}
						onDismiss={() => visit.dismiss(label.copyLabel)}
					/>
				))}

				{visit.lines.length > 0 ? (
					// Not a form, so Enter in a price, Due date or note box doesn't confirm the visit.
					<table className="w-full text-left">
						<thead className="text-sm text-muted-foreground">
							<tr>
								<th className="py-1 font-medium">Title</th>
								<th className="py-1 font-medium">Format</th>
								<th className="py-1 font-medium">Price (£)</th>
								<th className="py-1 font-medium">Due</th>
								<th className="py-1 font-medium">Note</th>
								<th className="py-1">
									<span className="sr-only">Remove</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{visit.lines.map((line) => (
								<VisitLine
									key={line.copy.copyLabel}
									line={line}
									refusal={lineRefusal(visit, line)}
									memberNumber={memberNumber}
									onChange={(change) =>
										visit.changeLine(line.copy.copyLabel, change)
									}
									onRemove={() => visit.removeLine(line.copy.copyLabel)}
									onBookIn={() =>
										visit.bookInFromOtherMember(line.copy.copyLabel)
									}
									onPutInStock={() => visit.putInStock(line.copy.copyLabel)}
								/>
							))}
						</tbody>
					</table>
				) : null}
			</section>

			<section className="space-y-4">
				<h2 className="text-xl font-semibold">Money</h2>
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
					paymentPence={visit.paymentPence}
					problem={visit.paymentProblem}
					large={visit.largePayment}
					checked={visit.largePaymentChecked}
					disabled={confirming}
					onChange={visit.changePayment}
					onCheck={visit.checkPayment}
				/>
				<AdjustmentLine
					adjustment={visit.adjustment}
					disabled={confirming}
					onAdjust={visit.adjust}
				/>
				<p>
					Balance after this visit:{" "}
					<span
						className={cn(
							"font-semibold",
							visit.balanceAfter.state === "owing" && "text-destructive",
						)}
					>
						{formatBalance(visit.balanceAfter)}
					</span>
				</p>
			</section>

			<section className="max-w-2xl space-y-2">
				<Label htmlFor="member-note" className="text-xl font-semibold">
					Note about the Member
				</Label>
				<Textarea
					id="member-note"
					placeholder="Such as a preference or a warning, with your initials"
					value={visit.memberNote}
					disabled={confirming}
					onChange={(event) => visit.changeMemberNote(event.target.value)}
				/>
			</section>

			<div className="flex items-center justify-between gap-4 border-t pt-4">
				<p>
					{toDo(visit)}
					{visit.returns.length > 0 ||
					visit.neverReturned.length > 0 ||
					visit.lines.length > 0 ? (
						<span className="font-semibold">
							{" "}
							Total {formatPence(visit.totalPence)}
						</span>
					) : null}
				</p>
				<div className="flex items-center gap-3">
					{visit.anyRefused ? (
						<p className="text-sm text-muted-foreground">
							Settle or remove what was refused to confirm.
						</p>
					) : null}
					<Button
						type="button"
						disabled={!visit.ready || confirming}
						onClick={() => void visit.confirm()}
					>
						Confirm visit
					</Button>
				</div>
			</div>
		</div>
	);
}

/**
 * What confirming the visit will do, as Staff read it: Booking in 1 (£2.00 Overdue fee), booking
 * in 1 from another Member (£4.00 Overdue fee, on their Balance), ending 1 as Never returned
 * (£15.00 charged), renting 2 (£6.00), taking £7.00, adjusting the Balance by +£1.00, adding a
 * note.
 */
function toDo({
	returns,
	neverReturned,
	lines,
	feesPence,
	otherMembersFeesPence,
	neverReturnedPence,
	pricesPence,
	paymentPence,
	adjustmentPence,
	memberNote,
}: {
	returns: Return[];
	neverReturned: unknown[];
	lines: unknown[];
	feesPence: number;
	otherMembersFeesPence: number;
	neverReturnedPence: number;
	pricesPence: number;
	paymentPence: number | null;
	adjustmentPence: number;
	memberNote: string;
}): string {
	const own = returns.filter((ret) => ret.otherMember === null).length;
	const others = returns.length - own;
	const fees = (count: number, pence: number) => {
		const name = count === 1 ? "Overdue fee" : "Overdue fees";
		return pence === 0 ? `no ${name}` : `${formatPence(pence)} ${name}`;
	};
	const parts = [
		own > 0 ? `booking in ${own} (${fees(own, feesPence)})` : null,
		others > 0
			? `booking in ${others} from ${others === 1 ? "another Member" : "other Members"} (${fees(others, otherMembersFeesPence)}${otherMembersFeesPence === 0 ? "" : `, on ${others === 1 ? "their Balance" : "their Balances"}`})`
			: null,
		neverReturned.length > 0
			? `ending ${neverReturned.length} as Never returned (${neverReturnedPence === 0 ? "nothing charged" : `${formatPence(neverReturnedPence)} charged`})`
			: null,
		lines.length > 0
			? `renting ${lines.length} (${formatPence(pricesPence)})`
			: null,
		paymentPence
			? `${paymentPence < 0 ? "refunding" : "taking"} ${formatPence(Math.abs(paymentPence))}`
			: null,
		adjustmentPence
			? `adjusting the Balance by ${formatPenceChange(adjustmentPence)}`
			: null,
		memberNote.trim() !== "" ? "adding a note" : null,
	].filter((part) => part !== null);
	if (parts.length === 0) {
		return "Nothing to confirm yet.";
	}
	const sentence = parts.join(", ");
	return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

/**
 * The payment: its amount, negative for a refund, and a note. A large one has Staff say it's
 * right before it can be sent.
 */
function PaymentFields({
	payment,
	paymentPence,
	problem,
	large,
	checked,
	disabled,
	onChange,
	onCheck,
}: {
	payment: Payment;
	/** Its amount in pence, or null if what's typed isn't one. */
	paymentPence: number | null;
	problem: PaymentProblem | null;
	/** Whether it's large enough that Staff must say it's right. */
	large: boolean;
	/** Whether Staff said it's right. */
	checked: boolean;
	disabled: boolean;
	onChange: (change: PaymentChange) => void;
	onCheck: (checked: boolean) => void;
}) {
	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-end gap-4">
				<div className="space-y-1">
					<Label htmlFor="payment-amount">Payment (£)</Label>
					<Input
						id="payment-amount"
						autoComplete="off"
						inputMode="decimal"
						aria-describedby="payment-hint"
						value={payment.amount}
						aria-invalid={problem === "notAnAmount" || problem === "noAmount"}
						disabled={disabled}
						onChange={(event) => onChange({ amount: event.target.value })}
						className="w-28 tabular-nums"
					/>
				</div>
				<div className="min-w-48 max-w-xl flex-1 space-y-1">
					<Label htmlFor="payment-note">Note</Label>
					<Input
						id="payment-note"
						autoComplete="off"
						placeholder="Such as “Online top-up, 14 Oct”, with your initials"
						value={payment.note}
						disabled={disabled}
						onChange={(event) => onChange({ note: event.target.value })}
					/>
				</div>
			</div>
			{problem === "notAnAmount" ? (
				<p className="text-sm text-destructive">
					Type an amount in pounds, such as 5.00, or -5.00 for a refund.
				</p>
			) : problem === "noAmount" ? (
				<p className="text-sm text-destructive">
					Type the amount paid, or clear the note.
				</p>
			) : (
				<p id="payment-hint" className="text-sm text-muted-foreground">
					Any amount: part of what's owed, or more to pay ahead. Negative for a
					refund.
				</p>
			)}
			{large && paymentPence !== null ? (
				<div
					role="alert"
					className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3"
				>
					<input
						id="payment-checked"
						type="checkbox"
						checked={checked}
						disabled={disabled}
						onChange={(event) => onCheck(event.target.checked)}
						className="size-4 accent-primary"
					/>
					<Label htmlFor="payment-checked">
						That's more than {formatPence(largePaymentPence)}. Tick to say{" "}
						{paymentPence < 0 ? "a refund of" : "a payment of"}{" "}
						{formatPence(Math.abs(paymentPence))} is right.
					</Label>
				</div>
			) : null}
		</div>
	);
}

/**
 * The adjustment added, with ways to change or remove it, or a way to add one: a dialog, since
 * most visits have none.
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
						Adjustment{" "}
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
						variant="ghost"
						size="sm"
						disabled={disabled}
						onClick={() => onAdjust(null)}
					>
						Remove
					</Button>
				</div>
			) : (
				<DialogTrigger asChild>
					<Button type="button" variant="outline" size="sm" disabled={disabled}>
						Adjust Balance…
					</Button>
				</DialogTrigger>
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
			<fieldset className="space-y-2">
				<legend className="sr-only">Credit or charge</legend>
				{(
					[
						["credit", "Credit", "They owe less, or have more in credit."],
						["charge", "Charge", "They owe more, or have less in credit."],
					] as const
				).map(([kind, name, effect]) => (
					<div key={kind} className="flex items-baseline gap-2">
						<input
							id={`adjustment-${kind}`}
							type="radio"
							name="adjustment-kind"
							checked={draft.kind === kind}
							onChange={() => change({ kind })}
							className="size-4 self-center accent-primary"
						/>
						<Label htmlFor={`adjustment-${kind}`}>
							{name}
							<span className="font-normal text-muted-foreground">
								{effect}
							</span>
						</Label>
					</div>
				))}
			</fieldset>
			<div className="space-y-1">
				<Label htmlFor="adjustment-amount">Amount (£)</Label>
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
			<div className="space-y-1">
				<Label htmlFor="adjustment-note">Why</Label>
				<Input
					id="adjustment-note"
					autoComplete="off"
					placeholder="Such as “Goodwill for a scratched disc”, with your initials"
					value={draft.note}
					aria-invalid={tried && made.problem === "noNote"}
					onChange={(event) => change({ note: event.target.value })}
				/>
			</div>
			{tried && made.problem ? (
				<p role="alert" className="text-sm text-destructive">
					{adjustmentProblemText(made.problem)}
				</p>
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
 * A Copy the Member has Out, with how Overdue it is today, a tick box to book it back in, and a way
 * to end its Rental as Never returned instead: a dialog, since few Rentals end so. Ticked, it has
 * its return day, Overdue fee and note for Staff to change; ended, what Staff chose. One Out to
 * another Member, booked in from them, says whose it is, and can only be unticked.
 */
function CopyOutRow({
	copy,
	ret,
	neverReturned,
	today,
	confirming,
	onTick,
	onChange,
	onEnd,
	onUndo,
}: {
	copy: CopyOut;
	/** Its return, if it's ticked back in. */
	ret: Return | undefined;
	/** How its Rental ends as Never returned, if Staff ended it so. */
	neverReturned: NeverReturned | undefined;
	today: string;
	/** Whether a confirm is under way, which sends its ending as it is. */
	confirming: boolean;
	onTick: (tick: boolean) => void;
	onChange: (change: ReturnChange) => void;
	/** Ends its Rental as Never returned, or changes how. */
	onEnd: (ending: NeverReturnedEnding) => void;
	onUndo: () => void;
}) {
	const [open, setOpen] = useState(false);
	const id = `return-${copy.copyLabel}`;
	return (
		// Renders no element of its own, so its rows stay the table's.
		<Dialog open={open} onOpenChange={setOpen}>
			<tr
				className={cn(
					"border-t",
					copy.overdue && "bg-destructive/10",
					(ret?.refusal || neverReturned?.refusal) && "bg-destructive/10",
				)}
			>
				<td className="py-2 pl-1">
					<input
						id={id}
						type="checkbox"
						checked={ret !== undefined}
						onChange={(event) => onTick(event.target.checked)}
						className="size-4 accent-primary"
					/>
					<Label htmlFor={id} className="sr-only">
						Book {copy.copyLabel} back in
					</Label>
				</td>
				<td className="py-2">
					{copy.titleName}
					{ret?.otherMember ? (
						<span className="block text-sm text-muted-foreground">
							Out to {memberName(ret.otherMember)} (Member{" "}
							{ret.otherMember.memberNumber})
						</span>
					) : null}
				</td>
				<td className="py-2 font-mono">{copy.copyLabel}</td>
				<td className="py-2">
					{copy.dueDate ? formatDay(copy.dueDate) : "No due date"}
				</td>
				<td className="py-2">
					{copy.overdue && <OverdueSoFar overdue={copy.overdue} />}
				</td>
				<td className="py-2 pr-1 text-right">
					{neverReturned || ret?.otherMember ? null : (
						<DialogTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={confirming}
							>
								Never returned…
							</Button>
						</DialogTrigger>
					)}
				</td>
			</tr>
			{ret ? (
				<tr className={cn(ret.refusal && "bg-destructive/10")}>
					<td />
					<td colSpan={5} className="pb-3">
						<ReturnDetails
							id={id}
							ret={ret}
							today={today}
							onChange={onChange}
						/>
					</td>
				</tr>
			) : null}
			{neverReturned ? (
				<tr className={cn(neverReturned.refusal && "bg-destructive/10")}>
					<td />
					<td colSpan={5} className="pb-3">
						<NeverReturnedDetails
							neverReturned={neverReturned}
							confirming={confirming}
							onUndo={onUndo}
						/>
					</td>
				</tr>
			) : null}
			<DialogContent>
				<NeverReturnedForm
					copy={copy}
					ending={neverReturned ?? null}
					onEnd={(ended) => {
						onEnd(ended);
						setOpen(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}

/**
 * The Copy states the Copy of a Rental ended as Never returned can take, as Staff read them, with
 * what each means.
 */
const neverReturnedCopyStates: {
	copyState: NeverReturnedCopyState;
	name: string;
	meaning: string;
}[] = [
	{
		copyState: "retired",
		name: "Retired",
		meaning: "The shop won't rent it again.",
	},
	{ copyState: "missing", name: "Missing", meaning: "It may yet turn up." },
	{ copyState: "stolen", name: "Stolen", meaning: "Someone took it." },
];

/**
 * A Copy Out whose Rental is ended as Never returned: what Staff charge and what the Copy becomes,
 * with ways to change or undo that, and why confirming refused it, if it did.
 */
function NeverReturnedDetails({
	neverReturned,
	confirming,
	onUndo,
}: {
	neverReturned: NeverReturned;
	confirming: boolean;
	onUndo: () => void;
}) {
	const copyState = neverReturnedCopyStates.find(
		({ copyState }) => copyState === neverReturned.copyState,
	);
	return (
		<div className="space-y-1">
			<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
				<p>
					<span className="font-semibold text-destructive">Never returned</span>
					:{" "}
					{neverReturned.chargePence === 0 ? (
						"nothing charged"
					) : (
						<>
							charging{" "}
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
			{neverReturned.refusal ? (
				<p className="text-sm text-destructive">
					{neverReturnedRefusalText(neverReturned.refusal)}
				</p>
			) : null}
		</div>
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
 * The Never returned dialog's form: what to charge, with a note, and what the Copy becomes. It
 * starts with the ending it changes, if any, and ends the Copy only once what's typed is whole.
 */
function NeverReturnedForm({
	copy,
	ending,
	onEnd,
}: {
	copy: CopyOut;
	ending: NeverReturnedEnding | null;
	onEnd: (ending: NeverReturnedEnding) => void;
}) {
	// The dialog's content goes when it closes, so each opening starts afresh, and says what it's
	// for as it opened, not as the ending it added changes it while it fades out.
	const [draft, setDraft] = useState(() => neverReturnedDraftOf(ending));
	const [changing] = useState(ending !== null);
	const [tried, setTried] = useState(false);
	const made = neverReturnedFrom(draft);
	const change = (typed: Partial<NeverReturnedDraft>) =>
		setDraft((before) => ({ ...before, ...typed }));
	const id = `never-returned-${copy.copyLabel}`;

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (made.ending) {
					onEnd(made.ending);
				} else {
					setTried(true);
				}
			}}
			className="space-y-4"
		>
			<DialogHeader>
				<DialogTitle>End as Never returned</DialogTitle>
				<DialogDescription>
					{copy.titleName}, <span className="font-mono">{copy.copyLabel}</span>,
					Out since {formatShortDay(copy.outDate)}. The shop stops expecting it
					back: it's no longer Out, and its Copy leaves the shelf and the
					website.
				</DialogDescription>
			</DialogHeader>
			<div className="space-y-1">
				<Label htmlFor={`${id}-charge`}>Charge (£)</Label>
				<Input
					id={`${id}-charge`}
					autoComplete="off"
					autoFocus
					inputMode="decimal"
					aria-describedby={`${id}-charge-hint`}
					value={draft.charge}
					aria-invalid={tried && made.problem !== null}
					onChange={(event) => change({ charge: event.target.value })}
					className="w-28 tabular-nums"
				/>
				<p id={`${id}-charge-hint`} className="text-sm text-muted-foreground">
					Such as the cost of a replacement, or blank to charge nothing.
				</p>
			</div>
			<div className="space-y-1">
				<Label htmlFor={`${id}-note`}>Note</Label>
				<Input
					id={`${id}-note`}
					autoComplete="off"
					placeholder="Such as “Replacement copy”, with your initials"
					value={draft.note}
					onChange={(event) => change({ note: event.target.value })}
				/>
			</div>
			<fieldset className="space-y-2">
				<legend className="mb-2 text-sm font-medium">The Copy becomes</legend>
				{neverReturnedCopyStates.map(({ copyState, name, meaning }) => (
					<div key={copyState} className="flex items-baseline gap-2">
						<input
							id={`${id}-${copyState}`}
							type="radio"
							name={`${id}-copy-state`}
							checked={draft.copyState === copyState}
							onChange={() => change({ copyState })}
							className="size-4 self-center accent-primary"
						/>
						<Label htmlFor={`${id}-${copyState}`}>
							{name}
							<span className="font-normal text-muted-foreground">
								{meaning}
							</span>
						</Label>
					</div>
				))}
			</fieldset>
			{tried && made.problem ? (
				<p role="alert" className="text-sm text-destructive">
					{neverReturnedProblemText(made.problem)}
				</p>
			) : null}
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" variant="outline">
						Cancel
					</Button>
				</DialogClose>
				<Button type="submit">
					{changing ? "Change" : "End as Never returned"}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Why a Never returned ending as typed can't be added, as Staff read it. */
function neverReturnedProblemText(problem: NeverReturnedProblem): string {
	switch (problem) {
		case "notAnAmount":
			return "Type a charge in pounds, such as 15.00, or leave it blank to charge nothing.";
		case "noAmount":
			return "Type the amount to charge, or clear the note: the note goes with the charge.";
	}
}

/**
 * A Copy ticked back in: the day it came back, its Overdue fee on that day, and a note. One booked
 * in from another Member says their Overdue fee goes on their Balance.
 */
function ReturnDetails({
	id,
	ret,
	today,
	onChange,
}: {
	id: string;
	ret: Return;
	today: string;
	onChange: (change: ReturnChange) => void;
}) {
	const { overdue, fee, feePence } = returnFee(ret);
	const { copy } = ret;
	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-end gap-4">
				<div className="space-y-1">
					<Label htmlFor={`${id}-day`}>Came back</Label>
					<Input
						id={`${id}-day`}
						type="date"
						required
						min={copy.outDate}
						max={today}
						value={ret.returnedDate}
						aria-invalid={ret.returnedDate === ""}
						onChange={(event) => onChange({ returnedDate: event.target.value })}
						className="w-40"
					/>
				</div>
				{overdue || ret.fee !== null ? (
					<div className="space-y-1">
						<Label htmlFor={`${id}-fee`}>
							Overdue fee (£)
							{overdue ? (
								<span className="font-normal text-muted-foreground">
									{" "}
									{overdue.days} {overdue.days === 1 ? "day" : "days"} Overdue
								</span>
							) : null}
						</Label>
						<div className="flex gap-2">
							<Input
								id={`${id}-fee`}
								autoComplete="off"
								inputMode="decimal"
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
					</div>
				) : (
					<p className="pb-2 text-sm text-muted-foreground">
						On time: no Overdue fee.
					</p>
				)}
				<div className="min-w-48 flex-1 space-y-1">
					<Label htmlFor={`${id}-note`}>Note</Label>
					<Input
						id={`${id}-note`}
						autoComplete="off"
						placeholder="Such as “Scratched on return”, with your initials"
						value={ret.note}
						onChange={(event) => onChange({ note: event.target.value })}
					/>
				</div>
			</div>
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
		</div>
	);
}

/** How Overdue a Copy Out is today, and its Overdue fee so far. */
function OverdueSoFar({ overdue }: { overdue: Overdue }) {
	return (
		<span className="font-semibold text-destructive">
			{overdue.days} {overdue.days === 1 ? "day" : "days"},{" "}
			{overdue.feePence === 0
				? "no fee yet"
				: `${formatPence(overdue.feePence)} so far`}
		</span>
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
			return `Before it went out on ${formatShortDay(copy.outDate)}: pick that day or later.`;
		case "returnAfterToday":
			return "After today: pick today or an earlier day.";
	}
}

/** The label box: one Copy label or several, for the visit to look up. */
function LabelBox({ onAdd }: { onAdd: (labels: string) => void }) {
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
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-md space-y-2"
		>
			<form.Field name="copyLabels">
				{(field) => (
					<>
						<Label htmlFor={field.name}>Copy labels</Label>
						<div className="flex gap-2">
							<Input
								id={field.name}
								name={field.name}
								autoComplete="off"
								autoFocus
								aria-describedby={`${field.name}-hint`}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => field.handleChange(event.target.value)}
								className="font-mono"
							/>
							<Button type="submit" variant="outline">
								Add
							</Button>
						</div>
						<p
							id={`${field.name}-hint`}
							className="text-sm text-muted-foreground"
						>
							One label or several, separated by spaces.
						</p>
					</>
				)}
			</form.Field>
		</form>
	);
}

/**
 * One line of the visit: its Copy, with its price and Due date for Staff to change. Refused as Out
 * to another Member, it has a way to book it in from them; refused as not in stock, a way to put it
 * back in stock.
 */
function VisitLine({
	line,
	refusal,
	memberNumber,
	onChange,
	onRemove,
	onBookIn,
	onPutInStock,
}: {
	line: Line;
	/** Why it can't go out, or null if it can (`lineRefusal`). */
	refusal: Refusal | null;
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
	const [puttingInStock, setPuttingInStock] = useState(false);
	return (
		<>
			<tr className={cn("border-t", refusal && "bg-destructive/10")}>
				<td className="py-2 pl-1">
					{copy.titleName}
					<span className="block font-mono text-sm text-muted-foreground">
						{copy.copyLabel}
					</span>
				</td>
				<td className="py-2">{copy.format}</td>
				<td className="py-2">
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
						className="w-24 tabular-nums"
					/>
				</td>
				<td className="py-2">
					<Label htmlFor={`${id}-due`} className="sr-only">
						Due date of {copy.copyLabel}
					</Label>
					<Input
						id={`${id}-due`}
						type="date"
						required
						value={line.dueDate}
						aria-invalid={line.dueDate === ""}
						onChange={(event) => onChange({ dueDate: event.target.value })}
						className="w-40"
					/>
				</td>
				<td className="py-2">
					<Label htmlFor={`${id}-note`} className="sr-only">
						Note about {copy.copyLabel}
					</Label>
					<Input
						id={`${id}-note`}
						autoComplete="off"
						value={line.note}
						onChange={(event) => onChange({ note: event.target.value })}
					/>
				</td>
				<td className="py-2 pr-1 text-right">
					<Button type="button" variant="ghost" size="sm" onClick={onRemove}>
						Remove
					</Button>
				</td>
			</tr>
			{refusal || !priceValid ? (
				<tr className={cn(refusal && "bg-destructive/10")}>
					<td colSpan={6} className="pb-2 pl-1 text-sm">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
							<span className="text-destructive">
								{refusal
									? refusalText(refusal, memberNumber)
									: "Type a price in pounds, such as 3.00, or 0 for free."}
							</span>
							{refusal?.refused === "out" &&
							refusal.member.memberNumber !== memberNumber ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={onBookIn}
								>
									Book in from them
								</Button>
							) : refusal?.refused === "notInStock" ? (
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
									Put back in stock
								</Button>
							) : null}
						</div>
					</td>
				</tr>
			) : null}
		</>
	);
}

/** Why a line can't go out, as Staff read it. */
function refusalText(refusal: Refusal, memberNumber: number): string {
	switch (refusal.refused) {
		case "out": {
			const since = formatShortDay(refusal.outDate);
			return refusal.member.memberNumber === memberNumber
				? `Already Out to this Member, since ${since}: tick it under Coming back to rent it again.`
				: `Out to ${memberName(refusal.member)} (Member ${refusal.member.memberNumber}) since ${since}. If it's in your hand, book it in from them, then it can go out.`;
		}
		case "notInStock":
			return `Not in stock: ${refusal.copyState}. If it's fit to rent, put it back in stock.`;
		case "dueBeforeToday":
			return "Due before today: pick today or a later day.";
		case "noSuchCopy":
			return "No Copy has this label any more.";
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
		<div role="alert" className="space-y-2 rounded-md border p-3">
			<div className="flex items-baseline justify-between gap-4">
				<p>
					No Copy has label{" "}
					<span className="font-mono font-semibold">{label.copyLabel}</span>
					{title === null
						? ", and no Title matches it."
						: title.copies.length === 0
							? `, and ${title.titleName} has no Copies to rent.`
							: `. Copies of ${title.titleName}:`}
				</p>
				<Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
					Dismiss
				</Button>
			</div>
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
								<span className="font-mono">{copy.copyLabel}</span>
								<span className="text-muted-foreground">
									{copy.format}, {copy.copyState}
								</span>
							</Button>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
