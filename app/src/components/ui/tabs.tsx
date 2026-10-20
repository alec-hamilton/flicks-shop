import { cn } from "cn";
import { Tabs as TabsPrimitive } from "radix-ui";
import type * as React from "react";

/** Tabs as a Windows 95 Properties window has them: a row of tabs on a raised panel. */
function Tabs({
	className,
	orientation = "horizontal",
	...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
	return (
		<TabsPrimitive.Root
			data-slot="tabs"
			data-orientation={orientation}
			orientation={orientation}
			className={cn("group/tabs flex flex-col", className)}
			{...props}
		/>
	);
}

function TabsList({
	className,
	...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
	return (
		<TabsPrimitive.List
			data-slot="tabs-list"
			// Over the panel, so the picked tab covers the panel's edge under it.
			className={cn("relative z-10 flex items-end pl-1", className)}
			{...props}
		/>
	);
}

/** One tab: raised on three sides, and taller and joined to the panel while it's picked. */
function TabsTrigger({
	className,
	...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
	return (
		<TabsPrimitive.Trigger
			data-slot="tabs-trigger"
			className={cn(
				"relative -mr-1 inline-flex h-8 items-center justify-center gap-1.5 bg-material px-3 whitespace-nowrap text-foreground bevel-tab outline-none focus-visible:focus-dotted disabled:pointer-events-none disabled:etched-text data-[state=active]:z-10 data-[state=active]:-mx-1 data-[state=active]:-mb-1 data-[state=active]:h-10 data-[state=active]:px-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
				className,
			)}
			{...props}
		/>
	);
}

function TabsContent({
	className,
	...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
	return (
		<TabsPrimitive.Content
			data-slot="tabs-content"
			className={cn("flex-1 p-4 outline-none bevel-raised", className)}
			{...props}
		/>
	);
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
