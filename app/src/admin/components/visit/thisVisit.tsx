import { type ReactNode, useRef, useState } from "react";
import { DiscardVisit } from "#/admin/components/discardVisit";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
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
import { Separator } from "#/admin/components/ui/separator";
import type { Balance } from "#/admin/lib/balance";
import {
	formatBalance,
	formatDay,
	formatPence,
	formatPenceChange,
	formatShortDay,
} from "#/admin/lib/format";
import {
	lineRefusal,
	type Return,
	returnFee,
	type Visit,
} from "#/admin/lib/visit";
import { noteHasText } from "#/admin/lib/visitRules";
import type { VisitHere } from "../useVisit";

/**
 * What the visit comes to: the Member's Balance before it, what each kind of thing in it adds to
 * what they owe or takes off, and their Balance after it, then what it does to the Member's notes,
 * then Confirm, which opens what to settle with the Member first, with why it can't be confirmed
 * yet or why confirming was refused, and Discard visit.
 */
export function ThisVisit({
	visit,
	balance,
	problem,
	onConfirm,
	onDiscard,
}: {
	visit: VisitTotalled &
		VisitToSettle &
		Pick<VisitHere, "anyRefused" | "ready">;
	/** The Member's Balance before the visit. */
	balance: Balance;
	/** Why confirming was refused, if it just was. */
	problem: string | null;
	onConfirm: () => void;
	onDiscard: () => void;
}) {
	const confirming = visit.status.is === "confirming";
	const [settling, setSettling] = useState(false);
	const { lines, otherMembers } = whatTheVisitComesTo(visit);
	const notes = noteLines(visit);
	const { moveDueDates } = visit.toSettle;
	const empty =
		visit.returns.length === 0 &&
		visit.neverReturned.length === 0 &&
		moveDueDates.length === 0 &&
		visit.lines.length === 0 &&
		visit.paymentPence === 0 &&
		visit.adjustment === null &&
		notes.length === 0;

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
				{moveDueDates.length > 0 ? (
					<ul className="space-y-1 text-sm">
						{moveDueDates.map((move) => (
							<li key={move.copyLabel}>
								<MovedDueDate move={move} />
							</li>
						))}
					</ul>
				) : null}
				{notes.length > 0 ? (
					<ul className="space-y-1 text-sm">
						{notes.map(({ key, what }) => (
							<li key={key}>{what}</li>
						))}
					</ul>
				) : null}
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
				<DiscardVisit visit={visit} onDiscard={onDiscard} className="w-full" />
			</CardContent>
		</Card>
	);
}

/**
 * What Staff settle with the Member, the visit's adjustment and the Balance it leaves, and what it
 * does to the Member's notes.
 */
type VisitToSettle = VisitNotes &
	Pick<VisitHere, "toSettle" | "adjustment" | "balanceAfter">;

/**
 * What Staff settle with the Member before the visit's confirmed, so no payment is forgotten: the
 * Copies to hand over and take back, the money, and the Balance it leaves them with, then what the
 * visit does to the Member's notes. A payment forgotten, leaving them owing, is said first, beside
 * Windows 95's warning, with Back ready for Enter; otherwise Confirm is.
 */
function SettleDialog({
	visit,
	onConfirm,
}: {
	visit: VisitToSettle;
	onConfirm: () => void;
}) {
	const { handOver, takeBack, moveDueDates, paymentPence, owedAfterPence } =
		visit.toSettle;
	const notes = noteLines(visit);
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
			{moveDueDates.length > 0 ? (
				<SettleList heading={`Due dates moved (${moveDueDates.length})`}>
					{moveDueDates.map((move) => (
						<li key={move.copyLabel}>
							<MovedDueDate move={move} />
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
			{notes.length > 0 ? (
				<SettleList heading={`Notes (${notes.length})`}>
					{notes.map(({ key, what }) => (
						<li key={key}>{what}</li>
					))}
				</SettleList>
			) : null}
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

/**
 * A Copy Out whose Due date the visit moves, as This visit and its confirmation list it: Imaginary
 * Picture 1234-XA, due 29 Oct 2026, was 12 Oct 2026.
 */
function MovedDueDate({
	move,
}: {
	move: VisitHere["toSettle"]["moveDueDates"][number];
}) {
	return (
		<>
			<span className="font-semibold">{move.titleName}</span>{" "}
			<span className="whitespace-nowrap">{move.copyLabel}</span>, due{" "}
			<span className="whitespace-nowrap">{formatDay(move.newDueDate)}</span>,{" "}
			<span className="text-muted-foreground">
				was{" "}
				{move.dueDate ? (
					<span className="whitespace-nowrap">{formatDay(move.dueDate)}</span>
				) : (
					"no due date"
				)}
			</span>
		</>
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

/** The visit, with what its fees, prices, charges, adjustment and payment come to, in pence. */
type VisitTotalled = Visit &
	Pick<
		VisitHere,
		| "feesPence"
		| "otherMembersFeesPence"
		| "pricesPence"
		| "neverReturnedPence"
		| "adjustmentPence"
		| "paymentPence"
	>;

/**
 * What each kind of thing in the visit that changes the Member's Balance comes to, as Staff read
 * it, in pence, positive for what it adds to what they owe and negative for what it takes off:
 * 2 Rentals £7.00, 1 Overdue fee £4.00, 1 Never returned charge £15.00, Adjustment (credit)
 * -£1.00, Payment -£13.00. Only what can be confirmed counts, as in the visit's total. Overdue
 * fees of Copies booked in from other Members go on their Balances, so are said apart.
 */
function whatTheVisitComesTo(visit: VisitTotalled): {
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

/**
 * A change to one of the Member's notes, as This visit lists it: by the day the note was written,
 * not its text, which is beside it. "Delete the note of 12 Mar 2025".
 */
function noteChangeText({
	deleting,
	writtenDate,
}: VisitHere["notesToChange"][number]): string {
	return `${deleting ? "Delete" : "Change"} ${writtenDate ? `the note of ${formatShortDay(writtenDate)}` : "a note of unknown date"}`;
}

/** The visit's new note about the Member and its changes to their notes. */
type VisitNotes = Pick<VisitHere, "memberNote" | "notesToChange">;

/**
 * What the visit does to the Member's notes, as This visit and its confirmation list it, each with
 * a key of its own: the note it adds, then each change, by the day its note was written. No note's
 * text, which is beside This visit, and not for reading out when settling with the Member.
 */
function noteLines(visit: VisitNotes): { key: string; what: string }[] {
	return [
		...(noteHasText(visit.memberNote)
			? [{ key: "new", what: "Add a note" }]
			: []),
		...visit.notesToChange.map((change) => ({
			key: String(change.noteId),
			what: noteChangeText(change),
		})),
	];
}
