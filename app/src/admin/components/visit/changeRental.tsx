import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/admin/components/ui/dialog";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "#/admin/components/ui/tabs";
import type { DueDateProblem, NeverReturnedEnding } from "#/admin/lib/visit";
import type { CopyOut } from "#/admin/server/staff/memberDirectory.server";
import { NeverReturnedForm, RentalSummary } from "../neverReturned";
import { MoveDueDateForm } from "./moveDueDate";

/**
 * Change Rental: the Copy Out's Rental, then a tab to move its Due date and one to end it as
 * Never returned instead, each with its own Cancel and button. It opens on its Due date, unless
 * that can't be moved, as once it's ticked back in, when that tab is greyed out.
 */
export function ChangeRentalForm({
	copy,
	dueDate,
	canMove,
	moveStart,
	moveProblemOf,
	onMove,
	onEnd,
}: {
	copy: CopyOut;
	/** Its Due date as the visit has it, moved or not, as YYYY-MM-DD, or null if it has none. */
	dueDate: string | null;
	/** Whether its Due date can be moved: not once it's ticked back in. */
	canMove: boolean;
	/** The day the Due date tab starts on (`dueDateMoveDraftOf`). */
	moveStart: string;
	/** What's wrong with a day typed to move it to (`dueDateMoveProblem`). */
	moveProblemOf: (dueDate: string) => DueDateProblem | null;
	/** Moves its Due date to a day, as YYYY-MM-DD. */
	onMove: (dueDate: string) => void;
	/** Ends its Rental as Never returned. */
	onEnd: (ending: NeverReturnedEnding) => void;
}) {
	return (
		<div className="space-y-4">
			<DialogHeader>
				<DialogTitle>Change Rental</DialogTitle>
				<DialogDescription>
					Move its due date, or end it as Never returned.
				</DialogDescription>
			</DialogHeader>
			<RentalSummary
				copy={copy}
				dueDate={dueDate}
				overdue={dueDate === copy.dueDate ? copy.overdue : null}
			/>
			<Tabs defaultValue={canMove ? "dueDate" : "neverReturned"}>
				<TabsList>
					<TabsTrigger value="dueDate" disabled={!canMove}>
						Due date
					</TabsTrigger>
					<TabsTrigger value="neverReturned">Never returned</TabsTrigger>
				</TabsList>
				<TabsContent value="dueDate">
					<MoveDueDateForm
						copy={copy}
						start={moveStart}
						problemOf={moveProblemOf}
						onMove={onMove}
					/>
				</TabsContent>
				<TabsContent value="neverReturned">
					<NeverReturnedForm copy={copy} ending={null} onTab onEnd={onEnd} />
				</TabsContent>
			</Tabs>
		</div>
	);
}
