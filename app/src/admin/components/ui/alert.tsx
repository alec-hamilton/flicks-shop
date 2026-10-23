import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";
import { Icon } from "#/admin/components/ui/icon";
import errorIcon from "#/admin/icons/msg_error.png";
import informationIcon from "#/admin/icons/msg_information.png";
import smallWarningIcon from "#/admin/icons/msg_warning_small.png";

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
	default: <Icon src={informationIcon} large className="row-span-2" />,
	destructive: <Icon src={errorIcon} large className="row-span-2" />,
	overdue: <Icon src={smallWarningIcon} className="self-center" />,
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
