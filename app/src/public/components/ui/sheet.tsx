import { cn } from "cn";
import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";

// shadcn's sheet, over Radix's dialog, in the public website's look: a panel on the background that
// covers the whole window, scrolling on its own while the page under it stays put. Radix keeps the
// focus inside it and hides the page from screen readers while it's open, closes it on Escape, and
// hands the focus back to the button that opened it.

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
	return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({
	...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
	return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
	...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
	return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetContent({
	className,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Content>) {
	return (
		<SheetPrimitive.Portal>
			<SheetPrimitive.Content
				data-slot="sheet-content"
				className={cn(
					"fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-background text-foreground outline-hidden",
					className,
				)}
				{...props}
			/>
		</SheetPrimitive.Portal>
	);
}

function SheetTitle({
	...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
	return <SheetPrimitive.Title data-slot="sheet-title" {...props} />;
}

export { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger };
