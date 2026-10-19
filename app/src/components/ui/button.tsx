import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

const buttonVariants = cva(
	"inline-flex shrink-0 cursor-default items-center justify-center gap-2 bg-material font-normal whitespace-nowrap text-foreground outline-none select-none focus-visible:focus-dotted disabled:pointer-events-none disabled:etched-text aria-disabled:pointer-events-none aria-disabled:etched-text [&_svg]:pointer-events-none [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				// The page's main action, which Enter would press: ringed in black.
				default:
					"bevel-default focus-visible:outline-offset-[-8px] active:bevel-default-pressed",
				// Something that can't be undone, in the palette's dark red.
				destructive: "text-destructive bevel-raised active:bevel-pressed",
				outline: "bevel-raised active:bevel-pressed",
				secondary: "bevel-raised active:bevel-pressed",
				// A button that stays down, such as the current page's in the nav.
				pressed: "dither bevel-pressed",
				// No frame of its own, as a small button inside something else.
				ghost: "bg-transparent active:bevel-pressed",
				link: "bg-transparent text-[var(--w95-link)] underline decoration-[1.5px] underline-offset-[3px]",
			},
			size: {
				default: "h-9 px-4",
				xs: "h-7 gap-1 px-2",
				sm: "h-8 px-3",
				lg: "h-10 px-6",
				icon: "size-9",
				"icon-xs": "size-7",
				"icon-sm": "size-8",
				"icon-lg": "size-10",
			},
		},
		compoundVariants: [
			// A link is text in a line, not a box.
			{ variant: "link", className: "h-auto px-0" },
		],
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot.Root : "button";

	return (
		<Comp
			data-slot="button"
			data-variant={variant}
			data-size={size}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
