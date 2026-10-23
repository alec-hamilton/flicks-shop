import type { ComponentProps } from "react";
import { cn } from "#/admin/lib/utils";

/**
 * A small muted line over a heading, saying what it belongs to, such as a Copy's Title and Format
 * over its Copy label.
 */
export function Eyebrow({ className, ...props }: ComponentProps<"p">) {
	return (
		<p className={cn("text-sm text-muted-foreground", className)} {...props} />
	);
}
