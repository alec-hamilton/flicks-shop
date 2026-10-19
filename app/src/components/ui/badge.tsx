import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

/** A small read-only box sunk into the window, its text coloured by what it says. */
const badgeVariants = cva(
	"inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden bg-canvas px-1.5 py-0.5 whitespace-nowrap bevel-status [&>svg]:pointer-events-none",
	{
		variants: {
			variant: {
				default: "text-foreground",
				secondary: "text-foreground",
				// Set aside, such as a Retired Copy: greyed, as the rest of its row is.
				muted: "text-bevel-dark",
				// Wrong: missing, stolen or damaged, or refused.
				destructive: "text-destructive",
				outline: "text-foreground",
				ghost: "bg-transparent shadow-none",
				// Overdue, and nothing else.
				overdue: "text-overdue",
				// Out, or something else worth knowing that isn't wrong.
				info: "text-info",
				// A Copy in stock, ready to rent.
				success: "text-success",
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
