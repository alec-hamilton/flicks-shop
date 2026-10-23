import { cn } from "cn";
import type * as React from "react";
import {
	CloseGlyph,
	MaximiseGlyph,
	MinimiseGlyph,
} from "#/admin/components/ui/glyphs";

/** A window: a raised frame round its title bar and what's in it. */
function Window({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="window"
			className={cn(
				"flex flex-col gap-0.5 bg-material p-1.5 text-foreground bevel-raised",
				className,
			)}
			{...props}
		/>
	);
}

/** The bar across a window's top, in the active window's colour. */
function TitleBar({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="title-bar"
			className={cn(
				"flex h-7 shrink-0 items-center gap-1.5 bg-title-bar py-0.5 pr-0.5 pl-1 font-bold text-title-bar-foreground",
				className,
			)}
			{...props}
		/>
	);
}

/** A window's title, cut short with an ellipsis when it won't fit. */
function TitleBarText({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="title-bar-text"
			className={cn("min-w-0 flex-1 truncate", className)}
			{...props}
		/>
	);
}

/** A button on the title bar: raised, with its glyph in the middle. */
function TitleBarButton({
	className,
	...props
}: React.ComponentProps<"button">) {
	return (
		<button
			type="button"
			data-slot="title-bar-button"
			className={cn(
				"inline-flex h-[22px] w-6 shrink-0 items-center justify-center bg-material text-foreground bevel-raised outline-none focus-visible:focus-dotted active:bevel-pressed [&>svg]:active:translate-x-px [&>svg]:active:translate-y-px",
				className,
			)}
			{...props}
		/>
	);
}

/**
 * Minimise, maximise and close, drawn because a window without them doesn't look like one, but
 * doing nothing: the admin is the only window there is. Hidden from screen readers and the keyboard.
 */
function WindowControls({ className }: { className?: string }) {
	return (
		<div aria-hidden="true" className={cn("flex shrink-0", className)}>
			<span className="inline-flex h-[22px] w-6 items-center justify-center bg-material text-foreground bevel-raised">
				<MinimiseGlyph />
			</span>
			<span className="mr-0.5 inline-flex h-[22px] w-6 items-center justify-center bg-material text-foreground bevel-raised">
				<MaximiseGlyph />
			</span>
			<span className="inline-flex h-[22px] w-6 items-center justify-center bg-material text-foreground bevel-raised">
				<CloseGlyph />
			</span>
		</div>
	);
}

/** The row of panels across a window's bottom. */
function StatusBar({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="status-bar"
			className={cn("flex shrink-0 gap-0.5", className)}
			{...props}
		/>
	);
}

/** One of the status bar's sunken panels. */
function StatusBarPanel({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="status-bar-panel"
			className={cn(
				"flex h-7 min-w-0 items-center truncate px-2 bevel-status",
				className,
			)}
			{...props}
		/>
	);
}

export {
	StatusBar,
	StatusBarPanel,
	TitleBar,
	TitleBarButton,
	TitleBarText,
	Window,
	WindowControls,
};
