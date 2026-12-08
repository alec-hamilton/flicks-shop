import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import { FieldError } from "#/admin/components/ui/field";
import { CloseGlyph } from "#/admin/components/ui/glyphs";
import { Input } from "#/admin/components/ui/input";
import { Label } from "#/admin/components/ui/label";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import { formatShortDay, memberName } from "#/admin/lib/format";
import { parsePounds } from "#/admin/lib/pounds";
import { cn } from "#/admin/lib/utils";
import {
	type DueDateProblem,
	dueDateProblem,
	type LabelNotFound,
	type Line,
	type LineChange,
	lineRefusal,
	type Visit,
} from "#/admin/lib/visit";
import type { Refusal } from "#/admin/server/staff/counter.server";
import type { VisitHere } from "../useVisit";
import { Count } from "./count";

/** The visit, and what Going out does to its lines and the labels typed that no Copy has. */
type GoingOutVisit = Visit &
	Pick<
		VisitHere,
		"changeLine" | "removeLine" | "bookInFromOtherMember" | "dismiss"
	>;

/**
 * The visit's lines and the labels typed that no Copy has, with how many need sorting: those
 * refused, each with what would settle it, and the labels, each with its Title's Copies to pick
 * from.
 */
export function GoingOut({
	visit,
	memberNumber,
	onPutInStock,
	onPick,
}: {
	visit: GoingOutVisit;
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
						Nothing yet: type Copy labels or search by Title under Rent out.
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
			to="/members/$memberNumber"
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
export function dueDateProblemText(problem: DueDateProblem): string {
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
