import { useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	formatBalance,
	formatPence,
	formatShortDay,
	memberName,
} from "#/lib/format";
import { parsePounds, penceAsPounds } from "#/lib/pounds";
import { cn } from "#/lib/utils";
import { confirmVisit, findCopies } from "#/server/staff/counter";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/server/staff/counter.server";
import type { Balance } from "#/server/staff/money.server";
import { isStaffRefusal } from "#/server/staff/refusal";

/** A line of the visit as Staff have it: the Copy found, and the price and Due date agreed. */
type Line = {
	copy: RentalLine;
	/** The price as typed, in pounds. */
	price: string;
	/** As YYYY-MM-DD. */
	dueDate: string;
	/** Why it can't go out, from finding it or from confirming the visit. */
	refusal: Refusal | null;
};

/** A label typed that no Copy has. */
type LabelNotFound = Extract<LabelFound, { found: "none" }>;

/**
 * A Member's visit to the counter: Staff type Copy labels, check each line's price and Due date
 * with the Member, and confirm once. The visit is held here, in the browser, until then, and
 * confirming records all of it or, if any line is refused, none of it.
 */
export function Visit({ memberNumber }: { memberNumber: number }) {
	const router = useRouter();
	const navigate = useNavigate();
	const find = useServerFn(findCopies);
	const confirm = useServerFn(confirmVisit);
	const [typed, setTyped] = useState("");
	const [lines, setLines] = useState<Line[]>([]);
	const [notFound, setNotFound] = useState<LabelNotFound[]>([]);
	const [problem, setProblem] = useState<string | null>(null);
	const [confirming, setConfirming] = useState(false);
	const [confirmed, setConfirmed] = useState<{
		rentals: number;
		balance: Balance;
	} | null>(null);

	/**
	 * What a Staff function returns, or undefined if it failed: then Staff are sent to sign in
	 * again if it was refused for who they are, and otherwise told what failed.
	 */
	async function asStaff<T>(
		call: () => Promise<T>,
		failed: string,
	): Promise<T | undefined> {
		setProblem(null);
		try {
			return await call();
		} catch (error) {
			if (isStaffRefusal(error)) {
				await navigate({ to: "/admin/signed-out" });
			} else {
				console.error(error);
				setProblem(failed);
			}
			return undefined;
		}
	}

	/** Adds the Copies with the labels typed as lines, each once, and lists the labels no Copy has. */
	async function addCopies(labels: string) {
		const labelsFound = await asStaff(
			() => find({ data: { labels } }),
			`Couldn't look up ${labels.trim()}. Type it again.`,
		);
		if (!labelsFound) {
			return;
		}
		setConfirmed(null);
		setLines((current) => {
			const added = new Set(current.map((line) => line.copy.copyLabel));
			return [
				...current,
				...labelsFound.flatMap((label) =>
					label.found === "copy" && !added.has(label.line.copyLabel)
						? [
								{
									copy: label.line,
									price: penceAsPounds(label.line.rentalPricePence),
									dueDate: label.line.dueDate,
									refusal: label.line.refusal,
								},
							]
						: [],
				),
			];
		});
		const typedAgain = new Set(
			labelsFound.map((label) =>
				label.found === "copy" ? label.line.copyLabel : label.copyLabel,
			),
		);
		setNotFound((current) => [
			...current.filter((label) => !typedAgain.has(label.copyLabel)),
			...labelsFound.filter((label) => label.found === "none"),
		]);
	}

	function dismiss(label: LabelNotFound) {
		setNotFound((current) => current.filter((other) => other !== label));
	}

	function changeLine(
		copyLabel: string,
		change: Partial<Pick<Line, "price" | "dueDate">>,
	) {
		setLines((current) =>
			current.map((line) =>
				line.copy.copyLabel === copyLabel
					? {
							...line,
							...change,
							// Confirming checks a new Due date again.
							refusal:
								change.dueDate !== undefined &&
								line.refusal?.refused === "dueBeforeToday"
									? null
									: line.refusal,
						}
					: line,
			),
		);
	}

	async function confirmLines() {
		const rentals = lines.flatMap((line) => {
			const rentalPricePence = parsePounds(line.price);
			return rentalPricePence === null
				? []
				: [
						{
							copyLabel: line.copy.copyLabel,
							rentalPricePence,
							dueDate: line.dueDate,
						},
					];
		});
		setConfirming(true);
		try {
			const visit = await asStaff(
				() => confirm({ data: { memberNumber, rentals } }),
				"Couldn't confirm the visit, so nothing was recorded. Try again.",
			);
			if (visit === undefined) {
				return;
			}
			if (visit === null) {
				setProblem(
					`No Member has number ${memberNumber} any more, so nothing was recorded.`,
				);
				return;
			}
			if (!visit.confirmed) {
				setLines((current) =>
					current.map((line) => ({
						...line,
						refusal:
							visit.refusals.find(
								(refused) => refused.copyLabel === line.copy.copyLabel,
							)?.refusal ?? null,
					})),
				);
				return;
			}
			setLines([]);
			setNotFound([]);
			setConfirmed({ rentals: rentals.length, balance: visit.balance });
			// So the page shows the Copies Out and the Balance as they are now.
			await router.invalidate();
		} finally {
			setConfirming(false);
		}
	}

	const prices = lines.map((line) => parsePounds(line.price));
	const ready =
		lines.length > 0 &&
		lines.every(
			(line, index) =>
				line.refusal === null && prices[index] !== null && line.dueDate !== "",
		);
	// What the lines that can go out come to.
	const totalPence = lines.reduce(
		(total, line, index) =>
			total + (line.refusal === null ? (prices[index] ?? 0) : 0),
		0,
	);

	return (
		<section className="space-y-4">
			<h2 className="text-xl font-semibold">Rent out</h2>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					if (typed.trim() !== "") {
						void addCopies(typed);
						setTyped("");
					}
				}}
				className="max-w-md space-y-2"
			>
				<Label htmlFor="copy-labels">Copy labels</Label>
				<div className="flex gap-2">
					<Input
						id="copy-labels"
						autoComplete="off"
						autoFocus
						aria-describedby="copy-labels-hint"
						value={typed}
						onChange={(event) => setTyped(event.target.value)}
						className="font-mono"
					/>
					<Button type="submit" variant="outline">
						Add
					</Button>
				</div>
				<p id="copy-labels-hint" className="text-sm text-muted-foreground">
					One label or several, separated by spaces.
				</p>
			</form>

			{problem ? (
				<p role="alert" className="text-sm text-destructive">
					{problem}
				</p>
			) : null}

			{notFound.map((label) => (
				<UnknownLabel
					key={label.copyLabel}
					label={label}
					onPick={(copyLabel) => {
						dismiss(label);
						void addCopies(copyLabel);
					}}
					onDismiss={() => dismiss(label)}
				/>
			))}

			{lines.length > 0 ? (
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
							{lines.map((line, index) => (
								<VisitLine
									key={line.copy.copyLabel}
									line={line}
									priceValid={prices[index] !== null}
									memberNumber={memberNumber}
									onChange={(change) => changeLine(line.copy.copyLabel, change)}
									onRemove={() =>
										setLines((current) =>
											current.filter((other) => other !== line),
										)
									}
								/>
							))}
						</tbody>
					</table>
					<div className="flex items-center justify-between gap-4">
						<p className="font-semibold">Total {formatPence(totalPence)}</p>
						<div className="flex items-center gap-3">
							{lines.some((line) => line.refusal !== null) ? (
								<p className="text-sm text-muted-foreground">
									Remove the refused lines to confirm.
								</p>
							) : null}
							<Button
								type="button"
								disabled={!ready || confirming}
								onClick={() => void confirmLines()}
							>
								Confirm visit
							</Button>
						</div>
					</div>
				</div>
			) : null}

			{confirmed ? (
				<output className="block font-semibold">
					{confirmed.rentals} {confirmed.rentals === 1 ? "Rental" : "Rentals"}{" "}
					recorded. {formatBalance(confirmed.balance)}.
				</output>
			) : null}
		</section>
	);
}

/** One line of the visit: its Copy, with its price and Due date for Staff to change. */
function VisitLine({
	line,
	priceValid,
	memberNumber,
	onChange,
	onRemove,
}: {
	line: Line;
	priceValid: boolean;
	/** The Member visiting. */
	memberNumber: number;
	onChange: (change: Partial<Pick<Line, "price" | "dueDate">>) => void;
	onRemove: () => void;
}) {
	const { copy, refusal } = line;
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
