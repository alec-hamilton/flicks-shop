import type { ReactNode } from "react";

/**
 * What's worth knowing about the whole page, such as today's date or how a list is ordered, on a
 * line at the top of the window. The page's heading is its window's title (routes/admin/_staff.tsx).
 */
export function PageNote({ children }: { children: ReactNode }) {
	return <p>{children}</p>;
}
