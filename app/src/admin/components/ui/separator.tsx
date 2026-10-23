"use client";

import { cn } from "cn";
import { Separator as SeparatorPrimitive } from "radix-ui";
import type * as React from "react";

function Separator({
	className,
	orientation = "horizontal",
	decorative = true,
	...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
	return (
		<SeparatorPrimitive.Root
			data-slot="separator"
			decorative={decorative}
			orientation={orientation}
			className={cn(
				// A line cut into the window: dark, with light below or beside it.
				"shrink-0 bg-[var(--w95-lightest)] data-[orientation=horizontal]:h-1 data-[orientation=horizontal]:w-full data-[orientation=horizontal]:shadow-[inset_0_2px_var(--w95-dark)] data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1 data-[orientation=vertical]:shadow-[inset_2px_0_var(--w95-dark)]",
				className,
			)}
			{...props}
		/>
	);
}

export { Separator };
