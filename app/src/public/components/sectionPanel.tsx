import { cn } from "cn";
import type { ComponentProps } from "react";

/**
 * A section of a page, in a lighter bordered panel inside the page's own, as the old site laid
 * out its sections. Its heading is among its children; how far apart sections sit is the page's.
 */
export function SectionPanel({
	className,
	...props
}: ComponentProps<"section">) {
	return (
		<section
			className={cn("border bg-layer2 p-4 md:p-6", className)}
			{...props}
		/>
	);
}
