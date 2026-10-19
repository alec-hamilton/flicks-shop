import { cn } from "cn";
import type * as React from "react";

/** Somewhere to type more than a line, sunk into the window as an Input is. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				"flex field-sizing-content min-h-16 w-full bg-canvas px-2.5 py-2 text-foreground bevel-field outline-none focus-visible:outline-none disabled:bg-material disabled:etched-text",
				className,
			)}
			{...props}
		/>
	);
}

export { Textarea };
