import { useForm } from "@tanstack/react-form";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	formatBalance,
	formatDay,
	formatPence,
	formatShortDay,
	memberName,
} from "#/lib/format";
import { parsePounds } from "#/lib/pounds";
import { cn } from "#/lib/utils";
import {
	copiesListed,
	type LabelNotFound,
	type Line,
	type LineChange,
	lineRefusal,
	type Return,
	type ReturnChange,
	returnFee,
} from "#/lib/visit";
import type { Refusal, ReturnRefusal } from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import type { Overdue } from "#/server/staff/rentalTerms";
import { useVisit } from "./useVisit";

/**
 * A Member's visit to the counter: Staff tick the Copies they brought back, type the labels of
 * those they're renting, check each return's day and Overdue fee and each line's price and Due
 * date with them, and confirm once (`useVisit`).
 */
export function Visit({
	memberNumber,
	copiesOut,
	today,
	returning,
}: {
	memberNumber: number;
	/** The Copies the Member has Out, as their page lists them. */
	copiesOut: CopyOut[];
	/** The day it is in Bristol, as YYYY-MM-DD, as their page has it. */
	today: string;
	/** A Copy Out to tick back in from the start, as when its label was typed on the home screen. */
	returning: CopyOut | undefined;
}) {
	const visit = useVisit(memberNumber, today, returning);
	const ticked = new Map(visit.returns.map((ret) => [ret.copy.copyLabel, ret]));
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
							Tick each Copy they've brought back.
						</p>
						<table className="w-full text-left">
							<thead className="text-sm text-muted-foreground">
								<tr>
									<th className="py-1 font-medium">Back</th>
									<th className="py-1 font-medium">Title</th>
									<th className="py-1 font-medium">Copy label</th>
									<th className="py-1 font-medium">Due</th>
									<th className="py-1 font-medium">Overdue today</th>
								</tr>
							</thead>
							<tbody>
								{listed.map((copy) => (
									<CopyOutRow
										key={copy.copyLabel}
										copy={copy}
										ret={ticked.get(copy.copyLabel)}
										today={today}
										onTick={(tick) =>
											tick
												? visit.tickReturn(copy)
												: visit.untickReturn(copy.copyLabel)
										}
										onChange={(change) =>
											visit.changeReturn(copy.copyLabel, change)
										}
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
								/>
							))}
						</tbody>
					</table>
				) : null}
			</section>

			{visit.returns.length > 0 || visit.lines.length > 0 ? (
				<div className="flex items-center justify-between gap-4 border-t pt-4">
					<p>
						{toDo(visit)}{" "}
						<span className="font-semibold">
							Total {formatPence(visit.totalPence)}
						</span>
					</p>
					<div className="flex items-center gap-3">
						{visit.anyRefused ? (
							<p className="text-sm text-muted-foreground">
								Settle or remove what was refused to confirm.
							</p>
						) : null}
						<Button
							type="button"
							disabled={!visit.ready || visit.status.is === "confirming"}
							onClick={() => void visit.confirm()}
						>
							Confirm visit
						</Button>
					</div>
				</div>
			) : null}

			{visit.status.is === "confirmed" ? (
				<output className="block font-semibold">
					{recorded(visit.status.returns, visit.status.rentals)}{" "}
					{formatBalance(visit.status.balance)}.
				</output>
			) : null}
		</div>
	);
}

/**
 * What confirming the visit will do, as Staff read it: Booking in 1 (£2.00 Overdue fee), renting
 * 2 (£6.00).
 */
function toDo({
	returns,
	lines,
	feesPence,
	pricesPence,
}: {
	returns: unknown[];
	lines: unknown[];
	feesPence: number;
	pricesPence: number;
}): string {
	const fees = returns.length === 1 ? "Overdue fee" : "Overdue fees";
	const parts = [
		returns.length > 0
			? `booking in ${returns.length} (${feesPence === 0 ? `no ${fees}` : `${formatPence(feesPence)} ${fees}`})`
			: null,
		lines.length > 0
			? `renting ${lines.length} (${formatPence(pricesPence)})`
			: null,
	].filter((part) => part !== null);
	const sentence = parts.join(", ");
	return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

/** What a confirm recorded, as Staff read it: 1 return and 2 Rentals recorded. */
function recorded(returns: number, rentals: number): string {
	const counts = [
		returns > 0 ? `${returns} ${returns === 1 ? "return" : "returns"}` : null,
		rentals > 0 ? `${rentals} ${rentals === 1 ? "Rental" : "Rentals"}` : null,
	].filter((count) => count !== null);
	return `${counts.join(" and ")} recorded.`;
}

/**
 * A Copy the Member has Out, with how Overdue it is today, and a tick box to book it back in.
 * Ticked, it has its return day, Overdue fee and note for Staff to change.
 */
function CopyOutRow({
	copy,
	ret,
	today,
	onTick,
	onChange,
}: {
	copy: CopyOut;
	/** Its return, if it's ticked back in. */
	ret: Return | undefined;
	today: string;
	onTick: (tick: boolean) => void;
	onChange: (change: ReturnChange) => void;
}) {
	const id = `return-${copy.copyLabel}`;
	return (
		<>
			<tr
				className={cn(
					"border-t",
					copy.overdue && "bg-destructive/10",
					ret?.refusal && "bg-destructive/10",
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
				<td className="py-2">{copy.titleName}</td>
				<td className="py-2 font-mono">{copy.copyLabel}</td>
				<td className="py-2">
					{copy.dueDate ? formatDay(copy.dueDate) : "No due date"}
				</td>
				<td className="py-2 pr-1">
					{copy.overdue && <OverdueSoFar overdue={copy.overdue} />}
				</td>
			</tr>
			{ret ? (
				<tr className={cn(ret.refusal && "bg-destructive/10")}>
					<td />
					<td colSpan={4} className="pb-3">
						<ReturnDetails
							id={id}
							ret={ret}
							today={today}
							onChange={onChange}
						/>
					</td>
				</tr>
			) : null}
		</>
	);
}

/** A Copy ticked back in: the day it came back, its Overdue fee on that day, and a note. */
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
					{returnRefusalText(ret.refusal, copy)}
				</p>
			) : feePence === null ? (
				<p className="text-sm text-destructive">
					Type a fee in pounds, such as 2.00, or waive it.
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
function returnRefusalText(refusal: ReturnRefusal, copy: CopyOut): string {
	switch (refusal.refused) {
		case "notOut":
			return "Not Out to this Member any more: it was booked in or ended since. Untick it.";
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

/** One line of the visit: its Copy, with its price and Due date for Staff to change. */
function VisitLine({
	line,
	refusal,
	memberNumber,
	onChange,
	onRemove,
}: {
	line: Line;
	/** Why it can't go out, or null if it can (`lineRefusal`). */
	refusal: Refusal | null;
	/** The Member visiting. */
	memberNumber: number;
	onChange: (change: LineChange) => void;
	onRemove: () => void;
}) {
	const { copy } = line;
	const priceValid = parsePounds(line.price) !== null;
	const id = `line-${copy.copyLabel}`;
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
					<td colSpan={6} className="pb-2 pl-1 text-sm text-destructive">
						{refusal
							? refusalText(refusal, memberNumber)
							: "Type a price in pounds, such as 3.00, or 0 for free."}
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
				: `Out to ${memberName(refusal.member)} (Member ${refusal.member.memberNumber}) since ${since}.`;
		}
		case "notInStock":
			return `Not in stock: ${refusal.copyState}.`;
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
