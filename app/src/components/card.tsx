import type { ComponentProps, ReactNode } from "react";
import { cn } from "#/lib/utils";

/** A bordered panel holding one part of a page, such as Going out or a Release and its Copies. */
export function Card({ className, ...props }: ComponentProps<"section">) {
	return (
		<section
			className={cn(
				"overflow-hidden rounded-lg border bg-card text-card-foreground",
				className,
			)}
			{...props}
		/>
	);
}

/**
 * A Card's heading band: its heading on the left, with anything more about it under the heading,
 * and on the right what acts on the whole Card.
 */
export function CardHeader({
	heading,
	children,
	actions,
	className,
}: {
	/** The Card's h2, or an h3 when the Card sits inside a section of its own. */
	heading: ReactNode;
	children?: ReactNode;
	actions?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-muted/60 px-4 py-3",
				className,
			)}
		>
			<div className="space-y-1">
				{heading}
				{children}
			</div>
			{actions ? (
				<div className="flex flex-wrap items-center gap-2">{actions}</div>
			) : null}
		</div>
	);
}

/** A Card's contents, padded from its border. */
export function CardContent({ className, ...props }: ComponentProps<"div">) {
	return <div className={cn("space-y-4 p-4", className)} {...props} />;
}
