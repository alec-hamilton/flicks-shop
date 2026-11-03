import { cn } from "cn";
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import type * as React from "react";
import { CheckGlyph } from "#/admin/components/ui/glyphs";
import { Icon } from "#/admin/components/ui/icon";

/**
 * A Windows 95 menu, drawn as React95's MenuList is: a raised silver box under the button that
 * opens it, its items in a column, the one the keyboard or mouse is on highlighted in the title
 * bar's colour, and a gutter on the left for a ticked item's tick, so every item's text lines up.
 */
function DropdownMenu({
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
	return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

/** The button that opens the menu, which stays down while it's open. */
function DropdownMenuTrigger({
	className,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
	return (
		<DropdownMenuPrimitive.Trigger
			data-slot="dropdown-menu-trigger"
			className={cn("data-[state=open]:bevel-pressed", className)}
			{...props}
		/>
	);
}

function DropdownMenuContent({
	className,
	sideOffset = 0,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
	return (
		<DropdownMenuPrimitive.Portal>
			<DropdownMenuPrimitive.Content
				data-slot="dropdown-menu-content"
				sideOffset={sideOffset}
				className={cn(
					"z-50 min-w-32 bg-material p-1.5 text-foreground bevel-raised outline-hidden",
					className,
				)}
				{...props}
			/>
		</DropdownMenuPrimitive.Portal>
	);
}

// A disabled item isn't highlighted, though Radix leaves it marked so while it has focus, as the
// one Staff just chose does when choosing it disables it. Its icon, if it has one, greys with its
// text, as Windows greys a disabled item's.
const itemClassName =
	"relative flex h-9 cursor-default items-center pr-2 pl-7 whitespace-nowrap outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:etched-text data-[disabled]:[&_img]:opacity-50 data-[disabled]:[&_img]:grayscale not-data-[disabled]:data-[highlighted]:bg-title-bar not-data-[disabled]:data-[highlighted]:text-title-bar-foreground";

function DropdownMenuItem({
	className,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item>) {
	return (
		<DropdownMenuPrimitive.Item
			data-slot="dropdown-menu-item"
			className={cn(itemClassName, className)}
			{...props}
		/>
	);
}

/**
 * An item that's on or off, with a tick in the gutter while it's on, or, given an icon, the icon
 * in the tick's place, sunk into a checkered square while it's on, as Office 97 showed one on
 * Windows 98.
 */
function DropdownMenuCheckboxItem({
	className,
	icon,
	children,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem> & {
	/** The item's icon, a 16-pixel image, which takes the gutter as a nav menu's page's does. */
	icon?: string;
}) {
	return (
		<DropdownMenuPrimitive.CheckboxItem
			data-slot="dropdown-menu-checkbox-item"
			className={cn(itemClassName, icon && "gap-2 pl-2", className)}
			{...props}
		>
			{icon ? (
				// The square sits around the icon without moving it, so the item's text lines up with
				// the text of items whose icons have none.
				<span className="-m-0.5 p-0.5 in-data-[state=checked]:dither in-data-[state=checked]:bevel-status">
					<Icon src={icon} />
				</span>
			) : (
				<span className="pointer-events-none absolute left-2 flex items-center">
					<DropdownMenuPrimitive.ItemIndicator>
						<CheckGlyph />
					</DropdownMenuPrimitive.ItemIndicator>
				</span>
			)}
			{children}
		</DropdownMenuPrimitive.CheckboxItem>
	);
}

/** A line cut into the menu between groups of items, as `Separator` draws one in a window. */
function DropdownMenuSeparator({
	className,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
	return (
		<DropdownMenuPrimitive.Separator
			data-slot="dropdown-menu-separator"
			className={cn(
				"h-1 bg-[var(--w95-lightest)] shadow-[inset_0_2px_var(--w95-dark)]",
				className,
			)}
			{...props}
		/>
	);
}

export {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
};
