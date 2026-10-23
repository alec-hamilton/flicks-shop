import { cn } from "cn";
import type * as React from "react";

/** Somewhere to type: a white field sunk into the window, showing only its caret when focused. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
	return (
		<input
			type={type}
			data-slot="input"
			className={cn(
				"h-9 w-full min-w-0 bg-canvas px-2.5 py-1 text-foreground bevel-field outline-none focus-visible:outline-none disabled:pointer-events-none disabled:bg-material disabled:etched-text file:mr-2 file:border-0 file:bg-transparent file:text-foreground",
				className,
			)}
			{...props}
		/>
	);
}

export { Input };
