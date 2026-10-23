import { cn } from "cn";
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";

import { Button } from "#/admin/components/ui/button";
import { CloseGlyph } from "#/admin/components/ui/glyphs";
import { Icon } from "#/admin/components/ui/icon";
import { TitleBarButton } from "#/admin/components/ui/window";
import warningIcon from "#/admin/icons/msg_warning.png";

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

function DialogPortal({
	...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
	return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
	...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
	return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
	className,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
	return (
		<DialogPrimitive.Overlay
			data-slot="dialog-overlay"
			className={cn(
				// Windows 95 doesn't dim what's behind a dialog, though the dialog still blocks it.
				"fixed inset-0 z-50 bg-transparent",
				className,
			)}
			{...props}
		/>
	);
}

function DialogContent({
	className,
	children,
	showCloseButton = true,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
	showCloseButton?: boolean;
}) {
	return (
		<DialogPortal data-slot="dialog-portal">
			<DialogOverlay />
			<DialogPrimitive.Content
				data-slot="dialog-content"
				className={cn(
					// A window, its title bar made by the DialogTitle wherever it is inside.
					"fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 bg-material px-4 pt-[46px] pb-4 text-foreground bevel-raised outline-none sm:max-w-lg",
					className,
				)}
				{...props}
			>
				{children}
				{showCloseButton && (
					<DialogPrimitive.Close asChild>
						<TitleBarButton
							data-slot="dialog-close"
							className="absolute top-[9px] right-2"
						>
							<CloseGlyph />
							<span className="sr-only">Close</span>
						</TitleBarButton>
					</DialogPrimitive.Close>
				)}
			</DialogPrimitive.Content>
		</DialogPortal>
	);
}

/**
 * What the dialog says, under its title bar. A dialog whose action can't be undone shows Windows
 * 95's warning icon beside it, as a message box does.
 */
function DialogHeader({
	className,
	destructive = false,
	children,
	...props
}: React.ComponentProps<"div"> & { destructive?: boolean }) {
	return (
		<div
			data-slot="dialog-header"
			className={cn(
				destructive
					? "grid grid-cols-[48px_1fr] items-start gap-x-3 gap-y-2"
					: "flex flex-col gap-2",
				"text-left",
				className,
			)}
			{...props}
		>
			{destructive ? (
				<Icon src={warningIcon} large className="row-span-2" />
			) : null}
			{children}
		</div>
	);
}

function DialogFooter({
	className,
	showCloseButton = false,
	children,
	...props
}: React.ComponentProps<"div"> & {
	showCloseButton?: boolean;
}) {
	return (
		<div
			data-slot="dialog-footer"
			className={cn(
				"flex flex-col-reverse gap-2 sm:flex-row sm:justify-end [&_[data-slot=button]]:min-w-24",
				className,
			)}
			{...props}
		>
			{children}
			{showCloseButton && (
				<DialogPrimitive.Close asChild>
					<Button variant="outline">Close</Button>
				</DialogPrimitive.Close>
			)}
		</div>
	);
}

function DialogTitle({
	className,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
	return (
		<DialogPrimitive.Title
			data-slot="dialog-title"
			className={cn(
				// The window's title bar, across its top.
				"absolute top-1.5 right-1.5 left-1.5 h-7 truncate bg-title-bar pr-9 pl-1.5 leading-7 font-bold text-title-bar-foreground",
				className,
			)}
			{...props}
		/>
	);
}

function DialogDescription({
	className,
	...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
	return (
		<DialogPrimitive.Description
			data-slot="dialog-description"
			className={cn("text-foreground", className)}
			{...props}
		/>
	);
}

export {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogOverlay,
	DialogPortal,
	DialogTitle,
	DialogTrigger,
};
