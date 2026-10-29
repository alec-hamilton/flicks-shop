import { cn } from "cn";
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";
import { BiX } from "react-icons/bi";

// Radix's dialog in the public website's look: a tall bordered panel on layer1 over the darkened
// page, with the header's boxed close button at its top right.

function Dialog({
	...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
	return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
	...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
	return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogClose({
	...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
	return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogContent({
	className,
	children,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
	return (
		<DialogPrimitive.Portal>
			<DialogPrimitive.Overlay
				data-slot="dialog-overlay"
				className="fixed inset-0 z-50 bg-black/80"
			/>
			<DialogPrimitive.Content
				data-slot="dialog-content"
				className={cn(
					// Tall even while it has little to show, and the same height whatever it shows, so it never
					// moves as what it shows changes.
					"fixed top-1/2 left-1/2 z-50 flex h-[85dvh] w-[95%] -translate-1/2 flex-col gap-4 border bg-layer1 p-6 outline-hidden sm:max-w-2xl sm:p-8",
					className,
				)}
				{...props}
			>
				{children}
				<DialogPrimitive.Close
					data-slot="dialog-close"
					className="absolute top-6 right-6 border bg-layer1 hover:bg-hover sm:top-8 sm:right-8"
				>
					<BiX aria-hidden className="size-8" />
					<span className="sr-only">Close</span>
				</DialogPrimitive.Close>
			</DialogPrimitive.Content>
		</DialogPrimitive.Portal>
	);
}

/** In heading blue, clear of the close button. */
function DialogTitle({
	className,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
	return (
		<DialogPrimitive.Title
			data-slot="dialog-title"
			className={cn("pr-12 text-lg leading-8", className)}
			{...props}
		/>
	);
}

export { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger };
