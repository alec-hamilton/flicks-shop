import { useState } from "react";
import { Button } from "#/admin/components/ui/button";
import { DialogClose, DialogFooter } from "#/admin/components/ui/dialog";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import type { DueDateProblem } from "#/admin/lib/visit";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import { dueDateProblemText } from "./goingOut";

/**
 * The Due date tab of Change Rental: the day the Rental is to be due back, starting on `start`,
 * which Move adds to the visit only once it's a day it can be moved to.
 */
export function MoveDueDateForm({
	copy,
	start,
	problemOf,
	onMove,
}: {
	copy: Pick<CopyOut, "copyLabel" | "loanPeriodDays">;
	/** As YYYY-MM-DD. */
	start: string;
	/** What's wrong with a day typed (`dueDateMoveProblem`). */
	problemOf: (dueDate: string) => DueDateProblem | null;
	onMove: (dueDate: string) => void;
}) {
	// The dialog's content goes when it closes, so each opening starts afresh.
	const [dueDate, setDueDate] = useState(start);
	const problem = problemOf(dueDate);
	const id = `move-due-date-${copy.copyLabel}`;

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (problem === null) {
					onMove(dueDate);
				}
			}}
			className="space-y-4"
		>
			<p className="text-sm text-muted-foreground">
				It's due back on the day you pick, with any Overdue fee counted from
				then. Nothing is charged for moving it.
			</p>
			<Field className="w-40 gap-2">
				<FieldLabel htmlFor={id}>Due back on</FieldLabel>
				<Input
					id={id}
					type="date"
					required
					autoFocus
					value={dueDate}
					aria-invalid={problem !== null}
					aria-describedby={problem ? `${id}-problem` : `${id}-hint`}
					onChange={(event) => setDueDate(event.target.value)}
				/>
				{problem ? (
					<FieldError id={`${id}-problem`} className="whitespace-normal">
						{dueDateProblemText(problem)}
					</FieldError>
				) : (
					<FieldDescription id={`${id}-hint`}>
						Its loan period is {copy.loanPeriodDays}{" "}
						{copy.loanPeriodDays === 1 ? "day" : "days"}.
					</FieldDescription>
				)}
			</Field>
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" variant="outline">
						Cancel
					</Button>
				</DialogClose>
				<Button type="submit" disabled={problem !== null}>
					Move
				</Button>
			</DialogFooter>
		</form>
	);
}
