import { useState } from "react";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/admin/components/ui/dialog";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldError,
	FieldLabel,
	FieldLegend,
	FieldSet,
	FieldTitle,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { RadioGroup, RadioGroupItem } from "#/admin/components/ui/radio-group";
import {
	formatPence,
	formatShortDay,
	memberNameOrNumber,
} from "#/admin/lib/format";
import {
	type NeverReturnedDraft,
	type NeverReturnedEnding,
	type NeverReturnedProblem,
	neverReturnedDraftOf,
	neverReturnedFrom,
} from "#/admin/lib/visit";
import type { NeverReturnedCopyState } from "#/admin/server/staff/counter.server";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import type { Overdue } from "#/admin/server/staff/rentalTerms";

/**
 * The Copy states the Copy of a Rental ended as Never returned can take, as Staff read them, with
 * what each means.
 */
export const neverReturnedCopyStates: {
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
 * The Rental a dialog changes, as it opens with it: its Title and Copy label, when it went out,
 * and, if given, when it's due and how Overdue it is.
 */
export function RentalSummary({
	copy,
	dueDate,
	overdue,
}: {
	copy: Pick<CopyOut, "titleName" | "copyLabel" | "outDate">;
	/** The Rental's Due date, as YYYY-MM-DD, or null if it has none: shown if given. */
	dueDate?: string | null;
	/** How Overdue the Rental is today, or null if it isn't: shown if it is. */
	overdue?: Overdue | null;
}) {
	return (
		<dl className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 bg-canvas px-4 py-3 bevel-status">
			<dt className="text-muted-foreground">Rental</dt>
			<dd>
				<span className="font-semibold">{copy.titleName}</span> ·{" "}
				{copy.copyLabel}
			</dd>
			<dt className="text-muted-foreground">Out since</dt>
			<dd>{formatShortDay(copy.outDate)}</dd>
			{dueDate !== undefined ? (
				<>
					<dt className="text-muted-foreground">Due</dt>
					<dd>{dueDate ? formatShortDay(dueDate) : "No due date"}</dd>
				</>
			) : null}
			{overdue ? (
				<>
					<dt className="text-muted-foreground">Overdue</dt>
					<dd>
						<Badge variant="overdue">
							{overdue.days} {overdue.days === 1 ? "day" : "days"}
						</Badge>{" "}
						{overdue.feePence === 0
							? "no fee yet"
							: `fee so far ${formatPence(overdue.feePence)}`}
					</dd>
				</>
			) : null}
		</dl>
	);
}

/**
 * The Never returned dialog's form: the Rental it ends, what to charge, with a note, and what the
 * Copy becomes. It starts with the ending it changes, if any, and ends the Copy only once what's
 * typed is whole. On a tab of a dialog that has its own heading and the Rental, as Change Rental
 * has, it says what ending one does in place of both.
 */
export function NeverReturnedForm({
	copy,
	dueDate,
	overdue,
	ending,
	recordedFor,
	onTab = false,
	onEnd,
}: {
	copy: Pick<CopyOut, "titleName" | "copyLabel" | "outDate">;
	/** The Rental's Due date, as YYYY-MM-DD, or null if it has none: shown if given. */
	dueDate?: string | null;
	/** How Overdue the Rental is today, or null if it isn't: shown if it is. */
	overdue?: Overdue | null;
	ending: NeverReturnedEnding | null;
	/**
	 * The Member it's Out to, if ending it records it straight away, as on the Overdue Rentals list,
	 * rather than adding it to their visit to confirm.
	 */
	recordedFor?: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
	};
	/** Whether it's on a tab of a dialog with its own heading and the Rental. */
	onTab?: boolean;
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
			{onTab ? (
				<p className="text-sm text-muted-foreground">{whatEndingDoes}</p>
			) : (
				<>
					<DialogHeader destructive>
						<DialogTitle>End as Never returned</DialogTitle>
						<DialogDescription>
							{whatEndingDoes}
							{recordedFor ? (
								<>
									{" "}
									It's recorded straight away, and any charge goes on{" "}
									{memberNameOrNumber(recordedFor)}'s Balance.
								</>
							) : null}
						</DialogDescription>
					</DialogHeader>
					<RentalSummary copy={copy} dueDate={dueDate} overdue={overdue} />
				</>
			)}
			<div className="space-y-2">
				<div className="flex flex-wrap gap-3">
					<Field className="w-28 gap-2">
						<FieldLabel htmlFor={`${id}-charge`}>Charge</FieldLabel>
						<Input
							id={`${id}-charge`}
							autoComplete="off"
							autoFocus
							inputMode="decimal"
							aria-describedby={`${id}-charge-hint`}
							value={draft.charge}
							aria-invalid={tried && made.problem !== null}
							onChange={(event) => change({ charge: event.target.value })}
							className="tabular-nums"
						/>
					</Field>
					<Field className="w-auto min-w-48 flex-1 gap-2">
						<FieldLabel htmlFor={`${id}-note`}>Note</FieldLabel>
						<Input
							id={`${id}-note`}
							autoComplete="off"
							placeholder="Such as “Replacement copy”, with your initials"
							value={draft.note}
							onChange={(event) => change({ note: event.target.value })}
						/>
					</Field>
				</div>
				<FieldDescription id={`${id}-charge-hint`}>
					Such as the cost of a replacement, or blank to charge nothing.
				</FieldDescription>
			</div>
			<FieldSet className="gap-3">
				<FieldLegend variant="label" className="mb-0">
					The Copy becomes
				</FieldLegend>
				<RadioGroup
					value={draft.copyState}
					onValueChange={(value) => {
						const picked = neverReturnedCopyStates.find(
							({ copyState }) => copyState === value,
						);
						if (picked) {
							change({ copyState: picked.copyState });
						}
					}}
					className="gap-2"
				>
					{neverReturnedCopyStates.map(({ copyState, name, meaning }) => (
						<FieldLabel key={copyState} htmlFor={`${id}-${copyState}`}>
							<Field orientation="horizontal" className="py-3!">
								<RadioGroupItem id={`${id}-${copyState}`} value={copyState} />
								<FieldContent className="flex-row flex-wrap items-baseline gap-x-2">
									<FieldTitle>{name}</FieldTitle>
									<FieldDescription>{meaning}</FieldDescription>
								</FieldContent>
							</Field>
						</FieldLabel>
					))}
				</RadioGroup>
			</FieldSet>
			{tried && made.problem ? (
				<FieldError>{neverReturnedProblemText(made.problem)}</FieldError>
			) : null}
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" variant="outline">
						Cancel
					</Button>
				</DialogClose>
				<Button type="submit" variant="destructive">
					{changing ? "Change" : "End as Never returned"}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** What ending a Rental as Never returned does, as Staff read it. */
const whatEndingDoes =
	"The shop stops expecting it back: it's no longer Out, and its Copy leaves the shelf and the website.";

/** Why a Never returned ending as typed can't be added, as Staff read it. */
function neverReturnedProblemText(problem: NeverReturnedProblem): string {
	switch (problem) {
		case "notAnAmount":
			return "Type a charge in pounds, such as 15.00, or leave it blank to charge nothing.";
		case "noAmount":
			return "Type the amount to charge, or clear the note: the note goes with the charge.";
	}
}
