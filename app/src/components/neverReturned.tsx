import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { formatShortDay, memberNameOrNumber } from "#/lib/format";
import {
	type NeverReturnedDraft,
	type NeverReturnedEnding,
	type NeverReturnedProblem,
	neverReturnedDraftOf,
	neverReturnedFrom,
} from "#/lib/visit";
import type { NeverReturnedCopyState } from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";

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
 * The Never returned dialog's form: what to charge, with a note, and what the Copy becomes. It
 * starts with the ending it changes, if any, and ends the Copy only once what's typed is whole.
 */
export function NeverReturnedForm({
	copy,
	ending,
	recordedFor,
	onEnd,
}: {
	copy: Pick<CopyOut, "titleName" | "copyLabel" | "outDate">;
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
					{recordedFor ? (
						<>
							{" "}
							It's recorded straight away, and any charge goes on{" "}
							{memberNameOrNumber(recordedFor)}'s Balance.
						</>
					) : null}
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
