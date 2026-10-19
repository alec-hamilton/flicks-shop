import { Forbidden } from "@react95/icons/Forbidden";
import { InfoBubble } from "@react95/icons/InfoBubble";
import { Warning } from "@react95/icons/Warning";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

/**
 * Something Staff should read, as a Windows 95 message box says it: black text beside the box's
 * icon, which carries what kind of message it is.
 */
const alertVariants = cva(
	"relative grid w-full grid-cols-[48px_1fr] items-start gap-x-3 gap-y-1 bg-material px-4 py-3 text-foreground bevel-etched",
	{
		variants: {
			variant: {
				default: "",
				// Refused, or wrong.
				destructive: "",
				// Overdue, and nothing else.
				overdue: "",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

const alertIcons = {
	default: InfoBubble,
	destructive: Forbidden,
	overdue: Warning,
};

function Alert({
	className,
	variant,
	children,
	...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
	const Icon = alertIcons[variant ?? "default"];
	return (
		<div
			data-slot="alert"
			role="alert"
			className={cn(alertVariants({ variant }), className)}
			{...props}
		>
			<Icon
				variant="32x32_4"
				width={48}
				height={48}
				aria-hidden="true"
				className="row-span-2"
			/>
			{children}
		</div>
	);
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="alert-title"
			className={cn("col-start-2 self-center font-bold", className)}
			{...props}
		/>
	);
}

function AlertDescription({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="alert-description"
			className={cn(
				"col-start-2 grid justify-items-start gap-1 self-center",
				className,
			)}
			{...props}
		/>
	);
}

export { Alert, AlertTitle, AlertDescription };
