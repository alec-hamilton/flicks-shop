import type { ReactNode } from "react";

/**
 * A page's heading, the text under it and the links it leads with, as the old site's pages
 * began.
 */
export function PageHeader({
	heading,
	text,
	children,
}: {
	heading: string;
	text: string;
	children: ReactNode;
}) {
	return (
		<header>
			<h1 className="text-3xl font-bold">{heading}</h1>
			<p className="mt-4">{text}</p>
			<p className="mt-4 flex flex-wrap gap-4">{children}</p>
		</header>
	);
}
