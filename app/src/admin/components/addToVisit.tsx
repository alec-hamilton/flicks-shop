import { type ComponentProps, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/admin/components/ui/button";
import { memberNameAndNumber } from "#/admin/lib/format";
import { isGoingOut } from "#/admin/lib/visit";
import { findCopies, today } from "#/admin/server/staff/counter";
import type { LabelFound, Refusal } from "#/admin/server/staff/counter.server";
import { useOpenVisit } from "./openVisit";
import { useStaffFn } from "./useStaffFn";

/**
 * Add to visit, for a Copy in stock on a page other than a Member's: looks its Copy label up as
 * the visit's label box does and adds what it finds to the window's open visit, refusals and all,
 * or with none open, starts one with no Member yet on the shop's day. Staff stay where they are,
 * told the label added. It's disabled while it looks the label up, and for a Copy already going
 * out on the visit, saying Going out in place of where the Copy is.
 */
export function AddToVisit({
	copyLabel,
	where,
	size,
	className,
}: {
	copyLabel: string;
	/**
	 * Where the Copy is, On the shelf or Out, for a button that is its Copy label, as the search's
	 * are: without it, the button says Add to visit.
	 */
	where?: ReactNode;
} & Pick<ComponentProps<typeof Button>, "size" | "className">) {
	const { open, dispatch } = useOpenVisit();
	const find = useStaffFn(findCopies, "Couldn't add the Copy to the visit");
	const shopsDay = useStaffFn(today, "Couldn't add the Copy to the visit");
	const [adding, setAdding] = useState(false);
	const goingOut = open !== null && isGoingOut(open, copyLabel);

	return (
		<Button
			type="button"
			variant="outline"
			size={size}
			className={className}
			title={where === undefined ? undefined : "Add to visit"}
			disabled={goingOut || adding}
			onClick={async () => {
				setAdding(true);
				try {
					const [found, day] = await Promise.all([
						find({ data: { labels: copyLabel } }),
						// The day a visit it starts is on, if none is open once it's found: an open
						// visit keeps its own.
						shopsDay(),
					]);
					if (found && day) {
						dispatch({
							member: null,
							today: day,
							event: { type: "found", labels: found },
						});
						tellAdded(copyLabel, found);
					}
				} finally {
					setAdding(false);
				}
			}}
		>
			{where === undefined ? (
				goingOut ? (
					"Going out"
				) : (
					"Add to visit"
				)
			) : (
				<>
					{copyLabel}{" "}
					{goingOut ? (
						<span className="text-muted-foreground">Going out</span>
					) : (
						where
					)}
				</>
			)}
		</Button>
	);
}

/**
 * Tells Staff the Copy label Add to visit added, and why its Copy can't go out yet if it can't, or
 * that no Copy has the label any more, so it wasn't added.
 */
function tellAdded(copyLabel: string, found: LabelFound[]) {
	const [label] = found;
	if (label?.found !== "copy") {
		toast.warning(`No Copy has label ${copyLabel} any more`);
		return;
	}
	const why = whyItCantGoOutYet(label.line.refusal);
	if (why) {
		toast.warning(`${label.line.copyLabel} added to the visit`, {
			description: why,
		});
	} else {
		toast.success(`${label.line.copyLabel} added to the visit`);
	}
}

/** Why a Copy added can't go out yet, as the visit offers to settle it, or null if it can. */
function whyItCantGoOutYet(refusal: Refusal | null): string | null {
	if (refusal?.refused === "out") {
		// Said the same whoever's the visit is, as the Member who has it may be the one it's for.
		return `It's Out to ${memberNameAndNumber(refusal.member)}: it can go out once it's booked back in.`;
	}
	if (refusal?.refused === "notInStock") {
		return `It's ${refusal.copyState}: the visit offers to put it back in stock.`;
	}
	return null;
}
