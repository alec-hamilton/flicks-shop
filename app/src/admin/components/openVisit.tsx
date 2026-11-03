import { createContext, type ReactNode, useContext, useReducer } from "react";
import {
	type MembersPageEvent,
	openVisitAfter,
	type Visit,
} from "#/admin/lib/visit";

/** The window's open visit, and what a Staff page can have happen to it. */
type OpenVisitHere = {
	/** The open visit, or null for none yet: one holding nothing isn't open (`holdsAnything`). */
	open: Visit | null;
	/** Has something happen to the visit a Member's page has (`openVisitAfter`). */
	dispatch: (event: MembersPageEvent) => void;
	/** Discards the open visit, from wherever the window shows it. */
	discard: () => void;
};

const OpenVisitContext = createContext<OpenVisitHere | null>(null);

/**
 * The window's one open visit, which every Staff page under it is handed while Staff move around
 * the admin (ADR-0014). It's held in memory only, so nothing about it reaches the browser's
 * storage, and reloading or closing the tab loses it.
 */
export function OpenVisitProvider({ children }: { children: ReactNode }) {
	const [open, dispatch] = useReducer(openVisitAfter, null);
	const discard = () => {
		if (open) {
			dispatch({
				member: open.member,
				today: open.today,
				event: { type: "discarded" },
			});
		}
	};
	return (
		<OpenVisitContext value={{ open, dispatch, discard }}>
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
