import type { ComponentProps } from "react";
import type { CopyStateCode } from "#/lib/copyDetails";
import { cn } from "#/lib/utils";

/**
 * What a Tag's colour says: plain for the usual, muted for what's set aside, info for Out,
 * overdue for Overdue and nothing else, bad for what's wrong or refused.
 */
export type TagTone = "plain" | "muted" | "info" | "overdue" | "bad";

const tones: Record<TagTone, string> = {
	plain: "border-foreground/30 text-foreground",
	muted: "border-border bg-muted text-muted-foreground",
	info: "border-info-line/60 bg-info-surface text-info",
	overdue: "border-overdue-line/70 bg-overdue-surface text-overdue",
	bad: "border-destructive/50 bg-destructive/10 text-destructive",
};

/** A small bordered word or two naming a state, such as a Copy state or "3 days Overdue". */
export function Tag({
	tone = "plain",
	className,
	...props
}: ComponentProps<"span"> & { tone?: TagTone }) {
	return (
		<span
			className={cn(
				"inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
				tones[tone],
				className,
			)}
			{...props}
		/>
	);
}

/** The tone of a Copy state's Tag: in stock as usual, retired set aside, the rest wrong. */
export function copyStateTone(state: CopyStateCode): TagTone {
	switch (state) {
		case "in_stock":
			return "plain";
		case "retired":
			return "muted";
		case "damaged":
		case "missing":
		case "stolen":
			return "bad";
	}
}
