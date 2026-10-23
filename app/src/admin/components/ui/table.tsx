import { cn } from "cn";
import type * as React from "react";

/**
 * A table as Explorer's Details view draws one: a white box sunk into the window, under a row of
 * raised column headers, with no lines, stripes or hover colour between its rows. The box scrolls
 * a table too wide for it sideways, unless given `overflow-visible`, as a header that sticks to the
 * window as it scrolls needs: a box that scrolls catches it instead.
 */
function Table({
	className,
	containerClassName,
	...props
}: React.ComponentProps<"table"> & {
	/** The classes of the box it's sunk into, such as `overflow-visible`. */
	containerClassName?: string;
}) {
	return (
		<div
			data-slot="table-container"
			className={cn(
				"relative w-full overflow-x-auto bg-canvas p-1 bevel-field",
				containerClassName,
			)}
		>
			<table
				data-slot="table"
				className={cn(
					"w-full caption-bottom border-separate border-spacing-0",
					className,
				)}
				{...props}
			/>
		</div>
	);
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
	return (
		<thead data-slot="table-header" className={cn(className)} {...props} />
	);
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
	return <tbody data-slot="table-body" className={cn(className)} {...props} />;
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
	return (
		<tfoot
			data-slot="table-footer"
			className={cn("font-bold", className)}
			{...props}
		/>
	);
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
	return (
		<tr
			data-slot="table-row"
			className={cn(
				"data-[state=selected]:bg-title-bar data-[state=selected]:text-title-bar-foreground",
				className,
			)}
			{...props}
		/>
	);
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
	return (
		<th
			data-slot="table-head"
			className={cn(
				"h-8 bg-material px-2.5 text-left align-middle font-normal whitespace-nowrap text-foreground bevel-raised",
				className,
			)}
			{...props}
		/>
	);
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
	return (
		<td
			data-slot="table-cell"
			className={cn("px-2.5 py-1.5 align-middle whitespace-nowrap", className)}
			{...props}
		/>
	);
}

function TableCaption({
	className,
	...props
}: React.ComponentProps<"caption">) {
	return (
		<caption
			data-slot="table-caption"
			className={cn("mt-4 text-foreground", className)}
			{...props}
		/>
	);
}

export {
	Table,
	TableHeader,
	TableBody,
	TableFooter,
	TableHead,
	TableRow,
	TableCell,
	TableCaption,
};
