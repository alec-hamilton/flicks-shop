import { cn } from "cn";
import type * as React from "react";

/**
 * A Windows 95 group box: an etched frame, its title set into the top edge. Wrapped in the room
 * above the frame that the title hangs into, padding rather than a margin so the page's own
 * spacing can't swallow it.
 */
function Card({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div className="pt-2.5">
			<div
				data-slot="card"
				className={cn(
					"relative flex flex-col gap-4 py-4 text-card-foreground bevel-etched",
					className,
				)}
				{...props}
			/>
		</div>
	);
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-header"
			className={cn(
				// A group box has no line under its header, whatever a page asks for.
				"grid auto-rows-min items-start gap-2 px-4 has-data-[slot=card-action]:grid-cols-[1fr_auto] [&.border-b]:border-b-0",
				className,
			)}
			{...props}
		/>
	);
}

/** The group box's title, on its top edge. */
function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-title"
			className={cn(
				"absolute -top-2.5 left-2 bg-card px-1 leading-5 font-normal",
				className,
			)}
			{...props}
		/>
	);
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-description"
			className={cn("text-foreground", className)}
			{...props}
		/>
	);
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-action"
			className={cn(
				"col-start-2 row-span-2 row-start-1 self-start justify-self-end",
				className,
			)}
			{...props}
		/>
	);
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-content"
			className={cn("px-4", className)}
			{...props}
		/>
	);
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-footer"
			className={cn("flex items-center px-4", className)}
			{...props}
		/>
	);
}

export {
	Card,
	CardHeader,
	CardFooter,
	CardTitle,
	CardAction,
	CardDescription,
	CardContent,
};
