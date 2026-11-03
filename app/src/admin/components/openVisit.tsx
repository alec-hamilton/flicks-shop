import { createContext, type ReactNode, useContext, useReducer } from "react";
import {
	openVisitAfter,
	type PageEvent,
	type Visit,
	type VisitEvent,
	type VisitMember,
} from "#/admin/lib/visit";

/** The window's open visit, and what a Staff page can have happen to it. */
type OpenVisitHere = {
	/** The open visit, or null for none yet: one holding nothing isn't open (`holdsAnything`). */
	open: Visit | null;
	/** Has something happen to the visit a page has (`openVisitAfter`). */
	dispatch: (event: PageEvent) => void;
	/** Discards the open visit, from wherever the window shows it. */
	discard: () => void;
	/** Moves the open visit to another Member, from their page (`moved`). */
	moveTo: (member: VisitMember) => void;
};

const OpenVisitContext = createContext<OpenVisitHere | null>(null);

/**
 * The window's one open visit, which every Staff page under it is handed while Staff move around
 * the admin (ADR-0014). It's held in memory only, so nothing about it reaches the browser's
 * storage, and reloading or closing the tab loses it.
 */
export function OpenVisitProvider({ children }: { children: ReactNode }) {
	const [open, dispatch] = useReducer(openVisitAfter, null);
	// To the open visit itself, as its own Member's page has it, whichever page Staff are on.
	const dispatchToOpen = (event: VisitEvent) => {
		if (open) {
			dispatch({ member: open.member, today: open.today, event });
		}
	};
	const discard = () => dispatchToOpen({ type: "discarded" });
	const moveTo = (member: VisitMember) =>
		dispatchToOpen({ type: "moved", member });
	return (
		<OpenVisitContext value={{ open, dispatch, discard, moveTo }}>
			{children}
		</OpenVisitContext>
	);
}

/** The window's open visit, from a Staff page. */
export function useOpenVisit(): OpenVisitHere {
	const openVisit = useContext(OpenVisitContext);
	if (!openVisit) {
		throw new Error("Only a Staff page, inside the window, has an open visit.");
	}
	return openVisit;
}
