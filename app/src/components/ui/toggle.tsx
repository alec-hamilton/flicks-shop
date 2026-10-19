import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Toggle as TogglePrimitive } from "radix-ui";
import type * as React from "react";

/** A button that stays down while it's on, filled with Windows 95's checkerboard. */
const toggleVariants = cva(
	"inline-flex items-center justify-center gap-2 bg-material whitespace-nowrap text-foreground bevel-raised outline-none select-none focus-visible:focus-dotted active:bevel-pressed disabled:pointer-events-none disabled:etched-text data-[state=on]:dither data-[state=on]:bevel-pressed [&_svg]:pointer-events-none [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				default: "",
				outline: "",
			},
			size: {
				default: "h-9 min-w-9 px-2",
				sm: "h-8 min-w-8 px-1.5",
				lg: "h-10 min-w-10 px-2.5",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Toggle({
	className,
	variant,
	size,
	...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
	VariantProps<typeof toggleVariants>) {
	return (
		<TogglePrimitive.Root
			data-slot="toggle"
			className={cn(toggleVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Toggle, toggleVariants };
