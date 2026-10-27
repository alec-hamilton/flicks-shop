import { useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

/** Calls `close` each time another page opens, by a link or by Back. */
export function useClosesOnNavigation(close: () => void) {
	const href = useRouterState({ select: (state) => state.location.href });

	// biome-ignore lint/correctness/useExhaustiveDependencies: closes on each page opened
	useEffect(() => {
		close();
	}, [href]);
}
