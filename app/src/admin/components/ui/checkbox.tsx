import { cn } from "cn";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";
import { CheckGlyph } from "#/admin/components/ui/glyphs";

/** A white box sunk into the window, with Windows 95's tick in it when ticked. */
function Checkbox({
	className,
	...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
	return (
		<CheckboxPrimitive.Root
			data-slot="checkbox"
			className={cn(
				"peer size-6 shrink-0 bg-canvas text-foreground bevel-field outline-none disabled:bg-material disabled:text-bevel-dark",
				className,
			)}
			{...props}
		>
			<CheckboxPrimitive.Indicator
				data-slot="checkbox-indicator"
				className="grid place-content-center"
			>
				<CheckGlyph />
			</CheckboxPrimitive.Indicator>
		</CheckboxPrimitive.Root>
	);
}

export { Checkbox };
