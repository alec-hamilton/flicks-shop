import { cn } from "cn";
import type * as React from "react";
import { ArrowDownGlyph } from "#/components/ui/glyphs";

/** The browser's own select, drawn as a Windows 95 drop-down list: a white field and its arrow button. */
function NativeSelect({
	className,
	size = "default",
	...props
}: Omit<React.ComponentProps<"select">, "size"> & { size?: "sm" | "default" }) {
	return (
		<div
			className="group/native-select relative w-fit"
			data-slot="native-select-wrapper"
		>
			<select
				data-slot="native-select"
				data-size={size}
				className={cn(
					"h-9 w-full min-w-0 appearance-none bg-canvas py-1 pr-10 pl-2.5 text-foreground bevel-field outline-none focus-visible:focus-dotted focus-visible:outline-offset-[-6px] disabled:pointer-events-none disabled:bg-material disabled:etched-text data-[size=sm]:h-8",
					className,
				)}
				{...props}
			/>
			<span
				className="pointer-events-none absolute inset-y-1 right-1 flex w-7 items-center justify-center bg-material text-foreground bevel-raised select-none group-has-[select:disabled]/native-select:text-bevel-dark"
				aria-hidden="true"
				data-slot="native-select-icon"
			>
				<ArrowDownGlyph />
			</span>
		</div>
	);
}

function NativeSelectOption({
	className,
	...props
}: React.ComponentProps<"option">) {
	return (
		<option
			data-slot="native-select-option"
			className={cn("bg-canvas text-foreground", className)}
			{...props}
		/>
	);
}

function NativeSelectOptGroup({
	className,
	...props
}: React.ComponentProps<"optgroup">) {
	return (
		<optgroup
			data-slot="native-select-optgroup"
			className={cn("bg-canvas text-foreground", className)}
			{...props}
		/>
	);
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
