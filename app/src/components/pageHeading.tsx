import type { ReactNode } from "react";

/**
 * A page's h1, with what's worth knowing about the whole page on the right, such as today's date or
 * how a list is ordered.
 */
export function PageHeading({
	children,
	aside,
}: {
	children: ReactNode;
	aside?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
			<h1 className="text-2xl font-bold">{children}</h1>
			{aside ? (
				<div className="text-sm text-muted-foreground">{aside}</div>
			) : null}
		</div>
	);
}
