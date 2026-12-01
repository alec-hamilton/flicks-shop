import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useRef,
	useState,
} from "react";
import { openVisitAfter, type PageEvent, type Visit } from "#/admin/lib/visit";

/** The window's open visit, and what a Staff page can have happen to it. */
type OpenVisitHere = {
	/** The open visit, or null for none yet: one holding nothing isn't open (`holdsAnything`). */
	open: Visit | null;
	/**
	 * Has something happen to the visit a page has (`openVisitAfter`), and hands back the window's
	 * open visit after it, ahead of the render that shows it.
	 */
	dispatch: (event: PageEvent) => Visit | null;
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
	// The open visit after everything that's happened to it, which dispatch hands back before React
	// renders it, as a confirm decides from it where Staff go next.
	const latest = useRef<Visit | null>(null);
	const [open, setOpen] = useState<Visit | null>(null);
	// The same function every render, as pages' effects depend on it.
	const dispatch = useCallback((event: PageEvent) => {
		latest.current = openVisitAfter(latest.current, event);
		setOpen(latest.current);
		return latest.current;
	}, []);
	const discard = () => {
		const visit = latest.current;
		if (visit) {
			dispatch({
				member: visit.member,
				today: visit.today,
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
