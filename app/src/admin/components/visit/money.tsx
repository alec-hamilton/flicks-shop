import { useState } from "react";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import { Checkbox } from "#/admin/components/ui/checkbox";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { Label } from "#/admin/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/admin/components/ui/radio-group";
import { Textarea } from "#/admin/components/ui/textarea";
import { formatPence, formatPenceChange } from "#/admin/lib/format";
import { penceAsPounds } from "#/admin/lib/pounds";
import {
	type Adjustment,
	type AdjustmentDraft,
	type AdjustmentProblem,
	adjustmentFrom,
	draftOf,
	largeAmountPence,
	type Payment,
	type PaymentChange,
	type PaymentProblem,
} from "#/admin/lib/visit";
import type { VisitHere } from "../useVisit";

/**
 * What the Money box reads of the visit, and what it does to its payment, adjustment and note
 * about the Member.
 */
type MoneyVisit = Pick<
	VisitHere,
	| "amountToPayPence"
	| "payment"
	| "paymentPence"
	| "paymentProblem"
	| "largePayment"
	| "largePaymentChecked"
	| "changePayment"
	| "checkPayment"
	| "adjustment"
	| "adjustmentPence"
	| "largeAdjustment"
	| "largeAdjustmentChecked"
	| "adjust"
	| "checkAdjustment"
	| "memberNote"
	| "changeMemberNote"
>;

/**
 * The money side of the visit, a line each: what the Member has to pay, the payment and its note,
 * an adjustment, and a note about the Member.
 */
export function Money({
	visit,
	confirming,
}: {
	visit: MoneyVisit;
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
