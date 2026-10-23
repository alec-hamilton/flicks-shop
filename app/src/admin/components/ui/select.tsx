import { cn } from "cn";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import { ArrowDownGlyph } from "#/admin/components/ui/glyphs";

/**
 * A Windows 95 drop-down list: a white field with its arrow button, opening a white list in a thin
 * black frame under it, the row the keyboard or mouse is on highlighted in the title bar's colour.
 * Radix draws the list, where a browser's own select would open the system's menu. Radix takes ""
 * for nothing picked, so no item's value can be "".
 */
function Select({
	...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
	return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectValue({
	...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
	return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
	className,
	children,
	...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
	return (
		<SelectPrimitive.Trigger
			data-slot="select-trigger"
			className={cn(
				"group/select flex h-9 w-full min-w-0 items-center justify-between gap-2 bg-canvas py-1 pr-1 pl-1.5 text-left whitespace-nowrap text-foreground bevel-field outline-none disabled:pointer-events-none disabled:bg-material disabled:etched-text data-[placeholder]:text-bevel-dark",
				// Focused, the picked choice is highlighted, as Windows 95 shows a focused list.
				"*:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate *:data-[slot=select-value]:px-1 focus-visible:*:data-[slot=select-value]:bg-title-bar focus-visible:*:data-[slot=select-value]:text-title-bar-foreground",
				className,
			)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon asChild>
				<span className="flex h-7 w-7 shrink-0 items-center justify-center bg-material text-foreground bevel-raised group-disabled/select:text-bevel-dark group-data-[state=open]/select:bevel-pressed">
					<ArrowDownGlyph />
				</span>
			</SelectPrimitive.Icon>
		</SelectPrimitive.Trigger>
	);
}

function SelectContent({
	className,
	children,
	...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
	return (
		<SelectPrimitive.Portal>
			<SelectPrimitive.Content
				data-slot="select-content"
				position="popper"
				sideOffset={0}
				className={cn(
					"relative z-50 min-w-(--radix-select-trigger-width) border-2 border-[var(--w95-darkest)] bg-popover text-popover-foreground",
					className,
				)}
				{...props}
			>
				{/* About fifteen rows, then a scrollbar, as a Windows 95 list has. */}
				<SelectPrimitive.Viewport className="max-h-[min(var(--radix-select-content-available-height),304px)] overflow-y-auto">
					{children}
				</SelectPrimitive.Viewport>
			</SelectPrimitive.Content>
		</SelectPrimitive.Portal>
	);
}

function SelectItem({
	className,
	children,
	...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
	return (
		<SelectPrimitive.Item
			data-slot="select-item"
			className={cn(
				"flex w-full cursor-default items-center px-2 py-0.5 whitespace-nowrap outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:etched-text data-[highlighted]:bg-title-bar data-[highlighted]:text-title-bar-foreground",
				className,
			)}
			{...props}
		>
			<SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
		</SelectPrimitive.Item>
	);
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
