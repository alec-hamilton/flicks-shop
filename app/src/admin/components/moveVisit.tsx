import { Button } from "#/admin/components/ui/button";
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
	formatPence,
	formatPenceChange,
	memberNameOrNumber,
} from "#/admin/lib/format";
import {
	type DroppedByMove,
	droppedByMove,
	type Visit,
	type VisitMember,
} from "#/admin/lib/visit";

/**
 * Move it here, which moves someone else's open visit to the Member whose page it is, keeping its
 * Copies going out. It asks first, listing what goes, when the move drops anything
 * (`droppedByMove`), and moves straight away when it doesn't. Not while a confirm is under way,
 * which sends the visit as its own Member's.
 */
export function MoveVisitHere({
	visit,
	from,
	to,
	onMove,
}: {
	visit: Visit;
	/** Whose the visit is. */
	from: VisitMember;
	/** Whose page it is, so whose the visit becomes. */
	to: VisitMember;
	onMove: () => void;
}) {
	const dropped = droppedByMove(visit);
	const disabled = visit.status.is === "confirming";
	if (dropped.length === 0) {
		return (
			<Button
				type="button"
				variant="outline"
				disabled={disabled}
				onClick={onMove}
			>
				Move it here
			</Button>
		);
	}
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" disabled={disabled}>
					Move it here…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Move the visit here?</DialogTitle>
					<DialogDescription>
						It becomes {memberNameOrNumber(to)}'s visit, keeping only the Copies
						going out. The rest of {memberNameOrNumber(from)}'s visit goes, and
						can't be got back.
					</DialogDescription>
				</DialogHeader>
				<section className="space-y-1.5">
					<h3 className="text-sm leading-snug font-medium">What goes</h3>
					<ul className="space-y-1 bg-canvas px-3 py-2 bevel-field">
						{dropped.map((item) => (
							<li
								key={
									"copy" in item
										? `${item.dropped}-${item.copy.copyLabel}`
										: item.dropped
								}
							>
								<DroppedItem item={item} from={from} />
							</li>
						))}
					</ul>
				</section>
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<DialogClose asChild>
						<Button type="button" variant="destructive" onClick={onMove}>
							Move it here
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** Something a move drops from the visit of the Member it's moved from, as Staff read it. */
function DroppedItem({
	item,
	from,
}: {
	item: DroppedByMove;
	from: VisitMember;
}) {
	switch (item.dropped) {
		case "return":
		case "neverReturned":
			return (
				<>
					<span className="font-semibold">{item.copy.titleName}</span>{" "}
					<span className="whitespace-nowrap">{item.copy.copyLabel}</span>,{" "}
					{item.dropped === "neverReturned"
						? "ended as Never returned"
						: item.otherMember
							? `booked in from Member ${item.otherMember.memberNumber}`
							: "ticked back in"}
				</>
			);
		case "payment":
			return item.amountPence ? (
				<>
					The {item.amountPence < 0 ? "refund" : "payment"} of{" "}
					<span className="tabular-nums">
						{formatPence(Math.abs(item.amountPence))}
					</span>
				</>
			) : item.amountPence === 0 ? (
				"The note on the payment"
			) : (
				"The payment typed"
			);
		case "adjustment":
			return (
				<>
					The adjustment of{" "}
					<span className="tabular-nums">
						{formatPenceChange(item.amountPence)}
					</span>
				</>
			);
		case "memberNote":
			return `The new note about ${memberNameOrNumber(from)}`;
		case "noteChanges":
			return `${item.count} ${item.count === 1 ? "change" : "changes"} to ${memberNameOrNumber(from)}'s notes`;
	}
}
