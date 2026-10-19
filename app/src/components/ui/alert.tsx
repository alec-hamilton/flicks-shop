import { Forbidden } from "@react95/icons/Forbidden";
import { InfoBubble } from "@react95/icons/InfoBubble";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";
import { Icon } from "#/components/ui/icon";
import warningIcon from "#/icons/warning.png";

/**
 * Something Staff should read, as a Windows 95 message box says it: black text beside the box's
 * icon, which carries what kind of message it is.
 */
const alertVariants = cva(
	"relative grid w-full grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 bg-material px-4 py-3 text-foreground bevel-etched",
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

/**
 * Each kind's icon: a message box's, but for Overdue, which is a line beside each Overdue Copy,
 * Windows 98's small warning.
 */
const alertIcons = {
	default: (
		<InfoBubble
			variant="32x32_4"
			width={48}
			height={48}
			aria-hidden="true"
			className="row-span-2"
		/>
	),
	destructive: (
		<Forbidden
			variant="32x32_4"
			width={48}
			height={48}
			aria-hidden="true"
			className="row-span-2"
		/>
	),
	overdue: <Icon src={warningIcon} className="self-center" />,
};

function Alert({
	className,
	variant,
	children,
	...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
	return (
		<div
			data-slot="alert"
			role="alert"
			className={cn(alertVariants({ variant }), className)}
			{...props}
		>
			{alertIcons[variant ?? "default"]}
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
