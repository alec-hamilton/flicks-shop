import type { ReactNode } from "react";

/** How many a Card's heading counts, after it: (3), or (4 lines, 1 needs sorting). */
export function Count({ children }: { children: ReactNode }) {
	return (
		<span className="font-normal text-muted-foreground">({children})</span>
	);
}
