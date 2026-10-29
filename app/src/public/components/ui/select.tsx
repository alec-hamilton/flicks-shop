import { cn } from "cn";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import { LuCheck, LuChevronDown, LuChevronUp } from "react-icons/lu";

// Radix's select in the public website's look: a bordered box on layer2 with its chevron, opening a
// bordered list on layer2 under it, the option the keyboard or mouse is on on the hover shade,
// where its text keeps 4.5:1, and the chosen one ticked. Radix draws the list, where a browser's
// own select would open the system's menu, and gives it a select's keys. Radix takes "" for nothing
// chosen, so no item's value can be "".

function Select({
	...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
	return <SelectPrimitive.Root data-slot="select" {...props} />;
}

/**
 * What the box shows. Given the chosen option's name as its children, the page's first render
 * shows it too, where Radix would otherwise fill it in only once the page runs.
 */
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
				"flex h-10 w-full min-w-0 items-center justify-between gap-2 border bg-layer2 px-3 text-left text-sm whitespace-nowrap disabled:pointer-events-none disabled:opacity-50 *:data-[slot=select-value]:truncate",
				className,
			)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon asChild>
				<LuChevronDown aria-hidden className="size-5 shrink-0" />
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
				align="start"
				sideOffset={4}
				className={cn(
					"relative z-50 max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) overflow-hidden border bg-layer2 text-foreground",
					className,
				)}
				{...props}
			>
				<SelectPrimitive.ScrollUpButton className="flex items-center justify-center py-1">
					<LuChevronUp aria-hidden className="size-4" />
				</SelectPrimitive.ScrollUpButton>
				<SelectPrimitive.Viewport className="p-1">
					{children}
				</SelectPrimitive.Viewport>
				<SelectPrimitive.ScrollDownButton className="flex items-center justify-center py-1">
					<LuChevronDown aria-hidden className="size-4" />
				</SelectPrimitive.ScrollDownButton>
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
				"relative flex w-full cursor-pointer items-center py-1.5 pr-2 pl-8 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-hover",
				className,
			)}
			{...props}
		>
			<span className="absolute left-2 flex size-4 items-center justify-center">
				<SelectPrimitive.ItemIndicator>
					<LuCheck aria-hidden className="size-4" />
				</SelectPrimitive.ItemIndicator>
			</span>
			<SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
		</SelectPrimitive.Item>
	);
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
