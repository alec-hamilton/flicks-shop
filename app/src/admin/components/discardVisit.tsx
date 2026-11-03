import type { ComponentProps } from "react";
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
import { memberNameOrNumber } from "#/admin/lib/format";
import { holdsAnything, type Visit } from "#/admin/lib/visit";

/**
 * Discard visit, which asks first, as nothing in the visit is recorded. A visit holding nothing
 * isn't open, so there's nothing to discard, nor while a confirm is under way, which sends it.
 */
export function DiscardVisit({
	visit,
	onDiscard,
	variant = "outline",
	className,
}: {
	visit: Visit;
	onDiscard: () => void;
	variant?: ComponentProps<typeof Button>["variant"];
	className?: string;
}) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button
					type="button"
					variant={variant}
					className={className}
					disabled={!holdsAnything(visit) || visit.status.is === "confirming"}
				>
					Discard visit…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Discard the visit?</DialogTitle>
					<DialogDescription>
						Nothing in{" "}
						{visit.member
							? `${memberNameOrNumber(visit.member)}'s visit`
							: "the visit"}{" "}
						is recorded, and it can't be got back.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<DialogClose asChild>
						<Button type="button" variant="destructive" onClick={onDiscard}>
							Discard visit
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
