"use client";

import { cn } from "cn";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type * as React from "react";
import { RadioGlyph } from "#/admin/components/ui/glyphs";

function RadioGroup({
	className,
	...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
	return (
		<RadioGroupPrimitive.Root
			data-slot="radio-group"
			className={cn("grid gap-3", className)}
			{...props}
		/>
	);
}

/** Windows 95's round radio button, its dot showing when it's picked. */
function RadioGroupItem({
	className,
	...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
	return (
		<RadioGroupPrimitive.Item
			data-slot="radio-group-item"
			className={cn(
				"peer size-6 shrink-0 outline-none [&_.radio-dot]:hidden data-[state=checked]:[&_.radio-dot]:block data-[disabled]:[&_.radio-dot]:fill-bevel-dark data-[disabled]:[&_.radio-face]:fill-material",
				className,
			)}
			{...props}
		>
			<RadioGlyph />
		</RadioGroupPrimitive.Item>
	);
}

export { RadioGroup, RadioGroupItem };
