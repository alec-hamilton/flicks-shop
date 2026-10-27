import { Command as CommandPrimitive } from "cmdk";
import { cn } from "cn";
import type * as React from "react";
import { SearchIcon } from "../icons";

// cmdk's list in the public website's look, the old site's: its box, bordered on layer2 with the
// search glyph, and the highlighted item on the hover shade, where its text keeps 4.5:1.

function Command({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive>) {
	return (
		<CommandPrimitive
			data-slot="command"
			className={cn(
				// Not clipped, so the box's focus ring shows whole.
				"flex h-full w-full flex-col bg-layer1 text-foreground",
				className,
			)}
			{...props}
		/>
	);
}

/** The box takes the focus ring, as the box is what visitors see as the input. */
function CommandInput({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
	return (
		<div
			data-slot="command-input-wrapper"
			className="flex h-10 shrink-0 items-center gap-2 border bg-layer2 px-3 focus-within:outline-3 focus-within:outline-focus focus-within:outline-solid"
		>
			<SearchIcon className="size-4 shrink-0" />
			<CommandPrimitive.Input
				data-slot="command-input"
				className={cn(
					"flex h-full w-full min-w-0 bg-transparent text-sm outline-hidden",
					className,
				)}
				{...props}
			/>
		</div>
	);
}

function CommandList({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
	return (
		<CommandPrimitive.List
			data-slot="command-list"
			className={cn(
				"max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto",
				className,
			)}
			{...props}
		/>
	);
}

function CommandEmpty({
	...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
	return (
		<CommandPrimitive.Empty
			data-slot="command-empty"
			className="px-2 py-6 text-center text-sm"
			{...props}
		/>
	);
}

/** Its heading, if any, drawn as the old site's search drew its Movies and People. */
function CommandGroup({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
	return (
		<CommandPrimitive.Group
			data-slot="command-group"
			className={cn(
				"overflow-hidden py-1 **:[[cmdk-group-heading]]:my-2 **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:text-lg **:[[cmdk-group-heading]]:font-bold **:[[cmdk-group-heading]]:text-heading",
				className,
			)}
			{...props}
		/>
	);
}

function CommandItem({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
	return (
		<CommandPrimitive.Item
			data-slot="command-item"
			className={cn(
				// Highlighted while the keyboard or mouse is on it, and faded when it can't be chosen.
				"relative flex cursor-default items-center gap-2 px-2 py-1.5 outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-hover",
				className,
			)}
			{...props}
		/>
	);
}

export {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
};
