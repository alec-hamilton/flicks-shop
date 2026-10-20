import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

/**
 * A small read-only box sunk into the window, filled with the colour of what it says, white on it
 * as on a row Windows highlights. One with nothing to colour, such as a Category, stays white.
 */
const badgeVariants = cva(
	"inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden bg-canvas px-1.5 py-0.5 whitespace-nowrap bevel-status [&>svg]:pointer-events-none",
	{
		variants: {
			variant: {
				default: "text-foreground",
				secondary: "text-foreground",
				// Set aside, such as a Retired Copy: grey, as the rest of its row is greyed.
				muted: "bg-bevel-dark text-canvas",
				// Wrong: missing, stolen or damaged, or refused.
				destructive: "bg-destructive text-canvas",
				outline: "text-foreground",
				ghost: "bg-transparent shadow-none",
				// Overdue, and nothing else.
				overdue: "bg-overdue text-canvas",
				// Out, or something else worth knowing that isn't wrong.
				info: "bg-info text-canvas",
				// A Copy in stock, ready to rent.
				success: "bg-success text-canvas",
				link: "bg-transparent text-[var(--w95-link)] underline shadow-none",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

function Badge({
	className,
	variant = "default",
	asChild = false,
	...props
}: React.ComponentProps<"span"> &
	VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
	const Comp = asChild ? Slot.Root : "span";

	return (
		<Comp
			data-slot="badge"
			data-variant={variant}
			className={cn(badgeVariants({ variant }), className)}
			{...props}
		/>
	);
}

export { Badge, badgeVariants };
