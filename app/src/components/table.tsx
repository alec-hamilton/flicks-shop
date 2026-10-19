import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

/**
 * A table of rows, such as a list or a Rental history, scrolling sideways on a narrow screen rather
 * than squashing its columns. Framed by its own border, unless it sits inside a Card.
 */
export function Table({
	framed = true,
	className,
	...props
}: ComponentProps<"table"> & { framed?: boolean }) {
	return (
		<div
			className={cn(
				// Relative, so a heading hidden but for screen readers stays inside the scroll.
				"relative overflow-x-auto",
				framed && "rounded-lg border bg-card text-card-foreground",
			)}
		>
			<table
				className={cn(
					"w-full text-left text-sm",
					"[&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted-foreground",
					"[&_td]:px-3 [&_td]:py-2",
					"[&_thead_tr]:border-b [&_tbody_tr]:border-t [&_tbody_tr:first-child]:border-t-0",
					className,
				)}
				{...props}
			/>
		</div>
	);
}
