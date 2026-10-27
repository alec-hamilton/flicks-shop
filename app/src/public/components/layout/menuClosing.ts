import { useRouterState } from "@tanstack/react-router";
import { type RefObject, useEffect } from "react";

/** Calls `close` each time another page opens, by a link or by Back. */
export function useClosesOnNavigation(close: () => void) {
	const href = useRouterState({ select: (state) => state.location.href });

	// biome-ignore lint/correctness/useExhaustiveDependencies: closes on each page opened
	useEffect(() => {
		close();
	}, [href]);
}

/**
 * While a menu is open, closes it on Escape and hands the focus back to `button`, the one that
 * opens and closes it, so a keyboard user carries on from there.
 */
export function useClosesOnEscape(
	open: boolean,
	setOpen: (open: boolean) => void,
	button: RefObject<HTMLButtonElement | null>,
) {
	useEffect(() => {
		if (!open) {
			return;
		}
		function closeOnEscape(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setOpen(false);
				button.current?.focus();
			}
		}
		document.addEventListener("keydown", closeOnEscape);
		return () => document.removeEventListener("keydown", closeOnEscape);
	}, [open, setOpen, button]);
}
