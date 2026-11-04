import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AddToVisit } from "#/admin/components/addToVisit";
import { SearchFilterBar } from "#/admin/components/searchFilterBar";
import { Stars } from "#/admin/components/stars";
import { TitleFindRow } from "#/admin/components/titleFindRow";
import { Button } from "#/admin/components/ui/button";
import { ArrowDownGlyph, ArrowUpGlyph } from "#/admin/components/ui/glyphs";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import {
	type CatalogueQuery,
	type CatalogueSearch,
	catalogueQuery,
	catalogueSearchFrom,
	catalogueSearchParams,
	hasFilters,
	personTitlesSearch,
	type SearchSort,
	type SortColumn,
	sortAfterClicking,
} from "#/admin/lib/catalogueSearch";
import {
	choiceName,
	formatPeopleCount,
	formatRowCount,
	formatShortDay,
	formatStars,
	roleName,
} from "#/admin/lib/format";
import {
	searchFilterChoices,
	searchPeople,
	searchTitles,
} from "#/admin/server/staff/catalogueSearch";
import type {
	PeopleFound,
	PersonFound,
	PersonTitleRow,
	RowCopy,
	TitleRow,
	TitlesFound,
} from "#/admin/server/staff/catalogueSearch.server";

/**
 * The catalogue search: the Titles a Title number or words of their names, alternative titles or
 * alternative spellings find, or that a Person is credited on, or with nothing typed the filters
 * keep, a row for each of their Releases the filters keep, with its Copies, so Staff can answer a
 * customer and add the Copies they pick to the visit without opening a Title, sorted by clicking a
 * column header. Or the People words of their names find, to pick the one whose Titles to list.
 * The search is in the address, as the find row, the filters and the headers open it, so a reload,
 * a bookmark and Back from a Title's page bring back its results in their order. Words that find
 * one Title open it, and words that find one Person list their Titles. Or open a Copy by its Copy
 * label, or add a Title.
 */
export const Route = createFileRoute("/_admin/_staff/titles/")({
	validateSearch: (search: Record<string, unknown>) =>
		catalogueSearchParams(catalogueSearchFrom(search)),
	loaderDeps: ({ search }) => catalogueSearchFrom(search),
	loader: async ({ deps }) => {
		const [results, choices] = await Promise.all([
			searchResults(deps),
			searchFilterChoices(),
		]);
		return { results, choices };
	},
	component: Titles,
});

/**
 * What the search finds, or null for no search, opening the one Title words find, or the Titles
 * of the one Person they find, narrowed by the filters and sorted.
 */
async function searchResults(search: CatalogueSearch): Promise<Results | null> {
	const query = catalogueQuery(search);
	if (!query) {
		return null;
	}
	if (query.searching === "people") {
		const found = await searchPeople({ data: { words: query.words } });
		if (found.found === "one") {
			throw redirect({
				to: "/titles",
				search: catalogueSearchParams(
					personTitlesSearch(found.personId, search),
				),
			});
		}
		return { query, found };
	}
	const found = await searchTitles({
		data:
			query.searching === "titles"
				? { words: query.words, filters: query.filters, sort: query.sort }
				: {
						personId: query.personId,
						filters: query.filters,
						sort: query.sort,
					},
	});
	if (found.found === "one") {
		throw redirect({
			to: "/titles/$titleNumber",
			params: { titleNumber: String(found.titleNumber) },
		});
	}
	return { query, found };
}

/** What a search that didn't open a Title or a Person's Titles shows, and what it asked for. */
type Results = {
	query: CatalogueQuery;
	found:
		| Exclude<TitlesFound, { found: "one" }>
		| Exclude<PeopleFound, { found: "one" }>;
};

function Titles() {
	const search = Route.useLoaderDeps();
	const { results, choices } = Route.useLoaderData();
	const navigate = useNavigate();
	// A Person's Titles show the Person's name in the box, as a search by it would find them.
	const words =
		results?.found.found === "personTitles"
			? results.found.person.name
			: search.words;

	return (
		<div className="space-y-6">
			<h1 className="sr-only">Titles</h1>
			<div className="space-y-3">
				{/* Keyed by the search, so the box shows the one whose results are under it. */}
				<TitleFindRow
					key={`${search.by} ${search.personId} ${words}`}
					by={search.by}
					words={words}
					filters={search.filters}
					sort={search.sort}
					autoFocus="title"
				/>
				<SearchFilterBar
					filters={search.filters}
					choices={choices}
					onChange={(filters) =>
						navigate({
							to: "/titles",
							search: catalogueSearchParams({ ...search, filters }),
						})
					}
				/>
			</div>
			{results ? (
				<Results
					{...results}
					search={search}
					onSort={(sort) =>
						navigate({
							to: "/titles",
							search: catalogueSearchParams({ ...search, sort }),
						})
					}
				/>
			) : null}
		</div>
	);
}

function Results({
	query,
	found,
	search,
	onSort,
}: Results & {
	/** The search, whose filters and sort a Person's Titles linked to keep. */
	search: CatalogueSearch;
	/** Sorts the rows this way, as a column header clicked does. */
	onSort: (sort: SearchSort) => void;
}) {
	const { filters } = search;
	switch (found.found) {
		case "none":
			return <output className="block text-sm">{nothingFound(query)}</output>;
		case "people":
			return (
				<ResultsTable
					heading={`${formatPeopleCount(found.peopleCount)} match ${searchedFor(query)}${moreThanListed(found.people.length, found.peopleCount, "words")}`}
					head={
						<>
							<TableHead>Person</TableHead>
							<TableHead>Roles</TableHead>
							<TableHead className="text-right">Titles</TableHead>
						</>
					}
				>
					{found.people.map((person) => (
						<PersonLine key={person.personId} person={person} search={search} />
					))}
				</ResultsTable>
			);
		case "rows":
			return (
				<Rows
					heading={`${formatRowCount(found.rowCount)} match ${searchedFor(query)}${moreThanListed(found.rows.length, found.rowCount, "words or filters")}`}
					rows={found.rows}
					sort={search.sort}
					onSort={onSort}
				/>
			);
		case "personTitles": {
			const filtered = hasFilters(filters);
			return found.rows.length === 0 ? (
				<output className="block text-sm">
					{filtered
						? `None of the Titles ${found.person.name} is credited on match the filters.`
						: `${found.person.name} is credited on no Title.`}
				</output>
			) : (
				<Rows
					heading={`${formatRowCount(found.rowCount)} for the Titles ${found.person.name} is credited on${filtered ? " that match the filters" : ""}${moreThanListed(found.rows.length, found.rowCount, "filters")}`}
					rows={found.rows}
					sort={search.sort}
					onSort={onSort}
					withRoles
				/>
			);
		}
	}
}

/**
 * What a search matched, as the page says it: the words typed, the filters, or both. A Person's
 * Titles are found by neither, so have nothing to say.
 */
function searchedFor(query: CatalogueQuery): string {
	switch (query.searching) {
		case "titles":
			if (query.words === "") {
				return "the filters";
			}
			return hasFilters(query.filters)
				? `“${query.words}” and the filters`
				: `“${query.words}”`;
		case "people":
			return `“${query.words}”`;
		case "personTitles":
			return "";
	}
}

/** What the Titles page says when a search finds nothing. */
function nothingFound(query: CatalogueQuery): string {
	switch (query.searching) {
		case "titles":
			return `No Title matches ${searchedFor(query)}.`;
		case "people":
			return `No Person matches ${searchedFor(query)}.`;
		case "personTitles":
			return "No Person in the catalogue has the id searched for.";
	}
}

/**
 * What a results heading adds when the search matched more than it lists, saying what to add to
 * narrow it, or nothing when it lists every match.
 */
function moreThanListed(
	listed: number,
	matched: number,
	toAdd: "words" | "filters" | "words or filters",
): string {
	return matched > listed
		? `: these are the first ${listed}. Add ${toAdd} to narrow the search.`
		: "";
}

/**
 * Results under their heading, in a table of up to 500 rows, so its column headers stick to the
 * top of the window as it scrolls them, over the 1rem it pads its content by.
 */
function ResultsTable({
	heading,
	head,
	children,
}: {
	heading: string;
	/** The column headers. */
	head: ReactNode;
	/** The rows. */
	children: ReactNode;
}) {
	return (
		<section aria-labelledby="results" className="space-y-2">
			<h2 id="results" className="text-sm text-muted-foreground">
				{heading}
			</h2>
			<Table containerClassName="overflow-visible">
				<TableHeader className="sticky -top-4 z-10">
					<TableRow>{head}</TableRow>
				</TableHeader>
				<TableBody>{children}</TableBody>
			</Table>
		</section>
	);
}

/**
 * A Person a search found, linking to their Titles narrowed by the search's filters and sorted by
 * its sort, with their Roles and how many Titles.
 */
function PersonLine({
	person,
	search,
}: {
	person: PersonFound;
	search: CatalogueSearch;
}) {
	return (
		<TableRow>
			<TableCell className="whitespace-normal">
				<Link
					to="/titles"
					search={catalogueSearchParams(
						personTitlesSearch(person.personId, search),
					)}
					className="font-medium underline underline-offset-4"
				>
					{person.name}
				</Link>
			</TableCell>
			<TableCell className="whitespace-normal">
				{person.roles.map(roleName).join(", ")}
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{person.titleCount.toLocaleString("en-GB")}
			</TableCell>
		</TableRow>
	);
}

/**
 * The rows a search found, a Release or a Title with none each, as sorted, with the Person's Roles
 * on each Title for a Person's Titles. Each column they sort by has a header to click.
 */
function Rows({
	heading,
	rows,
	sort,
	onSort,
	withRoles = false,
}: {
	heading: string;
	rows: (TitleRow & Partial<Pick<PersonTitleRow, "roles">>)[];
	sort: SearchSort;
	onSort: (sort: SearchSort) => void;
	withRoles?: boolean;
}) {
	const sortable = { sort, onSort };
	return (
		<ResultsTable
			heading={heading}
			head={
				<>
					<SortingHead column="titleNumber" {...sortable}>
						Title no.
					</SortingHead>
					<SortingHead column="title" {...sortable}>
						Title
					</SortingHead>
					<SortingHead column="format" {...sortable}>
						Format
					</SortingHead>
					<SortingHead column="year" {...sortable}>
						Year
					</SortingHead>
					<SortingHead column="certificate" {...sortable}>
						Certificate
					</SortingHead>
					<SortingHead column="stars" {...sortable}>
						Stars
					</SortingHead>
					<SortingHead column="rentals" alignRight {...sortable}>
						Rentals
					</SortingHead>
					{withRoles ? <TableHead>Role</TableHead> : null}
					<TableHead>Copies</TableHead>
				</>
			}
		>
			{rows.map((row) => (
				<TableRow
					key={`${row.titleNumber} ${row.release?.format.code}`}
					className="[&>td]:align-top"
				>
					<TableCell className="tabular-nums">{row.titleNumber}</TableCell>
					<TableCell className="whitespace-normal">
						<Link
							to="/titles/$titleNumber"
							params={{ titleNumber: String(row.titleNumber) }}
							className="font-medium underline underline-offset-4"
						>
							{row.name}
						</Link>
					</TableCell>
					<TableCell>
						{row.release ? choiceName(row.release.format) : null}
					</TableCell>
					<TableCell className="tabular-nums">{row.yearMade}</TableCell>
					<TableCell>
						{row.certificate ? choiceName(row.certificate) : null}
					</TableCell>
					<TableCell>
						{row.starRating === null ? null : (
							<>
								<Stars stars={row.starRating} outOf={5} />
								<span className="sr-only">{formatStars(row.starRating)}</span>
							</>
						)}
					</TableCell>
					<TableCell className="text-right tabular-nums">
						{row.allTimeRentalCount.toLocaleString("en-GB")}
					</TableCell>
					{withRoles ? (
						<TableCell className="whitespace-normal">
							{row.roles?.map(roleName).join(", ")}
						</TableCell>
					) : null}
					<TableCell>
						<Copies release={row.release} />
					</TableCell>
				</TableRow>
			))}
		</ResultsTable>
	);
}

/**
 * A column header that is a button, as in Windows 95's Explorer, sorting the rows by its column, or
 * the other way when they already are, with an arrow on the column they're sorted by that points
 * up for A to Z or lowest first and down for Z to A or highest first.
 */
function SortingHead({
	column,
	sort,
	onSort,
	alignRight = false,
	children,
}: {
	column: SortColumn;
	sort: SearchSort;
	onSort: (sort: SearchSort) => void;
	/** Whether its column is right-aligned, as numbers that add up are. */
	alignRight?: boolean;
	/** Its name. */
	children: ReactNode;
}) {
	const sorted = sort.column === column ? sort.order : null;
	return (
		<TableHead
			className="p-0"
			aria-sort={
				sorted === null
					? undefined
					: sorted === "asc"
						? "ascending"
						: "descending"
			}
		>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => onSort(sortAfterClicking(sort, column))}
				className={`w-full gap-1.5 px-2.5 ${alignRight ? "justify-end" : "justify-start"}`}
			>
				{children}
				{sorted === "asc" ? <ArrowUpGlyph /> : null}
				{sorted === "desc" ? <ArrowDownGlyph /> : null}
			</Button>
		</TableHead>
	);
}

/**
 * A row's Copies, one a line: each in stock a button adding it to the visit, On the shelf or Out
 * with its Due date, and the rest greyed out with their Copy states. A Release with none in stock
 * says so, and a Title with no Release has a dash, which screen readers read as no Releases.
 */
function Copies({ release }: { release: TitleRow["release"] }) {
	if (!release) {
		return (
			<>
				<span aria-hidden="true" className="text-muted-foreground">
					-
				</span>
				<span className="sr-only">no Releases</span>
			</>
		);
	}
	const inStock = release.copies.some((copy) => copy.is !== "notInStock");
	return (
		<div>
			{inStock ? null : <p className="text-muted-foreground">none in stock</p>}
			{release.copies.length > 0 ? (
				<ul className="space-y-1">
					{release.copies.map((copy) => (
						<li key={copy.copyLabel}>
							<CopyLine copy={copy} />
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

/**
 * A Copy as a row lists it: its Copy label, then On the shelf, Out and when due, or its Copy state,
 * a button adding it to the visit while it's in stock.
 */
function CopyLine({ copy }: { copy: RowCopy }) {
	switch (copy.is) {
		case "onTheShelf":
			return (
				<AddToVisit
					copyLabel={copy.copyLabel}
					size="xs"
					where={<span className="text-success">On the shelf</span>}
				/>
			);
		case "out":
			return (
				<AddToVisit
					copyLabel={copy.copyLabel}
					size="xs"
					where={
						<span className="text-info">
							Out,{" "}
							{copy.dueDate
								? `due ${formatShortDay(copy.dueDate)}`
								: "no due date"}
						</span>
					}
				/>
			);
		case "notInStock":
			return (
				<span className="text-bevel-dark">
					{copy.copyLabel} {copy.copyState}
				</span>
			);
	}
}
