import { cn } from "cn";
import type { ComponentProps } from "react";

/**
 * How far in from a section panel's edge its text starts: its border and its padding. Text outside
 * a panel, such as a page's opening, is set in by as much, so it lines up with the text inside one.
 */
export const sectionInset =
	"pl-[calc(--spacing(4)+1px)] md:pl-[calc(--spacing(6)+1px)] py-[calc(--spacing(4)+1px)] md:py-[calc(--spacing(6)+1px)]";

/**
 * A section of a page, in a lighter bordered panel inside the page's own. Its heading is among its
 * children; how far apart sections sit is the page's.
 */
export function SectionPanel({
	className,
	...props
}: ComponentProps<"section">) {
	return (
		<section
			// Its padding, with its border, is the `sectionInset`.
			className={cn("border bg-layer2 p-4 md:p-6", className)}
			{...props}
		/>
	);
}
