import { useForm } from "@tanstack/react-form";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	formatBalance,
	formatPence,
	formatShortDay,
	memberName,
} from "#/lib/format";
import { parsePounds } from "#/lib/pounds";
import { cn } from "#/lib/utils";
import type { LabelNotFound, Line, LineChange } from "#/lib/visit";
import type { Refusal } from "#/server/staff/counter.server";
import { useVisit } from "./useVisit";

/**
 * A Member's visit to the counter: Staff type Copy labels, check each line's price and Due date
 * with the Member, and confirm once (`useVisit`).
 */
export function Visit({ memberNumber }: { memberNumber: number }) {
	const visit = useVisit(memberNumber);

	return (
		<section className="space-y-4">
			<h2 className="text-xl font-semibold">Rent out</h2>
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
				// Not a form, so Enter in a price or Due date box doesn't confirm the visit.
				<div className="space-y-3">
					<table className="w-full text-left">
						<thead className="text-sm text-muted-foreground">
							<tr>
								<th className="py-1 font-medium">Title</th>
								<th className="py-1 font-medium">Format</th>
								<th className="py-1 font-medium">Price (£)</th>
								<th className="py-1 font-medium">Due</th>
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
									memberNumber={memberNumber}
									onChange={(change) =>
										visit.changeLine(line.copy.copyLabel, change)
									}
									onRemove={() => visit.removeLine(line.copy.copyLabel)}
								/>
							))}
						</tbody>
					</table>
					<div className="flex items-center justify-between gap-4">
						<p className="font-semibold">
							Total {formatPence(visit.totalPence)}
						</p>
						<div className="flex items-center gap-3">
							{visit.anyRefused ? (
								<p className="text-sm text-muted-foreground">
									Remove the refused lines to confirm.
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
				</div>
			) : null}

			{visit.status.is === "confirmed" ? (
				<output className="block font-semibold">
					{visit.status.rentals}{" "}
					{visit.status.rentals === 1 ? "Rental" : "Rentals"} recorded.{" "}
					{formatBalance(visit.status.balance)}.
				</output>
			) : null}
		</section>
	);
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
	memberNumber,
	onChange,
	onRemove,
}: {
	line: Line;
	/** The Member visiting. */
	memberNumber: number;
	onChange: (change: LineChange) => void;
	onRemove: () => void;
}) {
	const { copy, refusal } = line;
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
				<td className="py-2 pr-1 text-right">
					<Button type="button" variant="ghost" size="sm" onClick={onRemove}>
						Remove
					</Button>
				</td>
			</tr>
			{refusal || !priceValid ? (
				<tr className={cn(refusal && "bg-destructive/10")}>
					<td colSpan={5} className="pb-2 pl-1 text-sm text-destructive">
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
				? `Already Out to this Member, since ${since}.`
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
