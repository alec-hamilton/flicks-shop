import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { longestSearch, searchQuery } from "../lib/searchQuery";
import type { FoundPerson, FoundTitle } from "../server/catalogue";
import { searchCatalogue } from "../server/search";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "./ui/command";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

/** How long a visitor pauses typing before what they've typed is searched for, in milliseconds. */
const pause = 200;

/**
 * The header's search: the button it's given opens a dialog, where what the visitor types finds
 * Titles and People as they type, each a link to its page. Enter follows the one highlighted, and
 * the dialog closes once a page opens. Given its button, so the header can draw one for wide
 * windows and another for narrow ones, each taking the focus back when the dialog closes.
 */
export function Search({ children }: { children: ReactElement }) {
	const [open, setOpen] = useState(false);
	const href = useRouterState({ select: (state) => state.location.href });

	// biome-ignore lint/correctness/useExhaustiveDependencies: closes on each page opened
	useEffect(() => {
		setOpen(false);
	}, [href]);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent aria-describedby={undefined}>
				<DialogTitle>Search</DialogTitle>
				<SearchBox />
			</DialogContent>
		</Dialog>
	);
}

/** The search and what it finds, forgotten when the dialog closes. */
function SearchBox() {
	const [typed, setTyped] = useState("");
	const results = useCatalogueSearch(typed);

	return (
		// Found by the server, so cmdk filters none of them out. What it finds scrolls in the dialog.
		<Command shouldFilter={false} label="Search" className="min-h-0 flex-1">
			<CommandInput
				value={typed}
				onValueChange={setTyped}
				maxLength={longestSearch}
				placeholder="Search for a movie or a person"
			/>
			<CommandList className="mt-2 max-h-none min-h-0 flex-1">
				{results.state === "failed" ? (
					<CommandEmpty>
						Search isn't working just now. Try again in a moment.
					</CommandEmpty>
				) : null}
				{results.state === "found" ? (
					<>
						<CommandEmpty>Nothing found for “{results.query}”.</CommandEmpty>
						{results.titles.length > 0 ? (
							<CommandGroup heading="Movies">
								{results.titles.map((title) => (
									<ResultItem
										key={title.titleNumber}
										link={{
											to: "/movie/$titleNumber",
											params: { titleNumber: String(title.titleNumber) },
										}}
									>
										{title.name}
										{title.yearMade ? ` (${title.yearMade})` : null}
										{title.secondTitle ? (
											<span className="block text-sm">{title.secondTitle}</span>
										) : null}
									</ResultItem>
								))}
							</CommandGroup>
						) : null}
						{results.people.length > 0 ? (
							<CommandGroup heading="People">
								{results.people.map((person) => (
									<ResultItem
										key={person.personId}
										link={{
											to: "/person/$personId",
											params: { personId: String(person.personId) },
										}}
									>
										{person.name}
									</ResultItem>
								))}
							</CommandGroup>
						) : null}
					</>
				) : null}
			</CommandList>
		</Command>
	);
}

/** Where a result leads: its Title's page or its Person's. */
type ResultLink =
	| { to: "/movie/$titleNumber"; params: { titleNumber: string } }
	| { to: "/person/$personId"; params: { personId: string } };

/**
 * A result, a link to its page that fills its item. Enter on the item follows it. A click on it is
 * the link's alone, so cmdk doesn't follow it too, and one that opens it in a new tab leaves this
 * tab be. Out of the tab order, as the arrow keys move through the results.
 */
function ResultItem({
	link,
	children,
}: {
	link: ResultLink;
	children: ReactNode;
}) {
	const navigate = useNavigate();

	return (
		<CommandItem
			// Unique among the results, as cmdk keeps track of them by it.
			value={link.to + JSON.stringify(link.params)}
			onSelect={() => navigate(link)}
		>
			<Link
				{...link}
				tabIndex={-1}
				className="block flex-1 underline"
				onClick={(event) => event.stopPropagation()}
			>
				{children}
			</Link>
		</CommandItem>
	);
}

/**
 * What the search shows: nothing while what's typed is too short to search with or hasn't been
 * searched for yet, what it found for what was typed, or that it failed.
 */
type Results =
	| { state: "none" }
	| {
			state: "found";
			query: string;
			titles: FoundTitle[];
			people: FoundPerson[];
	  }
	| { state: "failed" };

/**
 * What the catalogue search finds for what the visitor types, searched once they pause, and kept
 * on show until what they type next is found.
 */
function useCatalogueSearch(typed: string): Results {
	const query = searchQuery(typed);
	const [results, setResults] = useState<Results>({ state: "none" });

	useEffect(() => {
		if (query === null) {
			setResults({ state: "none" });
			return;
		}
		// Only what's still typed when its search answers is shown.
		let stillTyped = true;
		const timer = setTimeout(async () => {
			let searched: Results;
			try {
				const found = await searchCatalogue({ data: { query } });
				searched = { state: "found", query, ...found };
			} catch {
				searched = { state: "failed" };
			}
			if (stillTyped) {
				setResults(searched);
			}
		}, pause);
		return () => {
			stillTyped = false;
			clearTimeout(timer);
		};
	}, [query]);

	return query === null ? { state: "none" } : results;
}
