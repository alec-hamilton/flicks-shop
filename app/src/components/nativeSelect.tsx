import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

/**
 * The browser's own drop-down, styled as forms' text boxes are. Not Radix's, so Staff can type to
 * jump through a long list, such as hundreds of Categories or every Format.
 */
export function NativeSelect({
	className,
	...props
}: ComponentProps<"select">) {
	return (
		<select
			className={cn(
				"block h-9 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none md:text-sm dark:bg-input/30",
				"focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
				className,
			)}
			{...props}
		/>
	);
}
