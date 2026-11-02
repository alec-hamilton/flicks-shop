import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Stars } from "#/admin/components/stars";
import { TitleFindRow } from "#/admin/components/titleFindRow";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import {
	catalogueSearchFrom,
	catalogueSearchParams,
} from "#/admin/lib/catalogueSearch";
import {
	choiceName,
	formatRowCount,
	formatShortDay,
	formatStars,
} from "#/admin/lib/format";
import { searchTitles } from "#/admin/server/staff/catalogueSearch";
import type {
	RowCopy,
	TitleRow,
	TitlesFound,
} from "#/admin/server/staff/catalogueSearch.server";

/**
 * The catalogue search: the Titles a Title number or words of their names or keywords find, a row
 * for each of their Releases with its Copies, so Staff can answer a customer without opening a
 * Title. The search is in the address, as the find row opens it, so a reload, a bookmark and Back
 * from a Title's page bring back its results. Words that find one Title open it. Or open a Copy by
 * its Copy label, or add a Title.
 */
export const Route = createFileRoute("/_admin/_staff/titles/")({
	validateSearch: (search: Record<string, unknown>) =>
		catalogueSearchParams(catalogueSearchFrom(search)),
	loaderDeps: ({ search }) => catalogueSearchFrom(search),
	loader: async ({ deps }) => {
		if (deps.words === "") {
			return { results: null };
		}
		const found = await searchTitles({ data: deps });
		if (found.found === "one") {
			throw redirect({
				to: "/titles/$titleNumber",
				params: { titleNumber: String(found.titleNumber) },
			});
		}
		return { results: { words: deps.words, found } };
	},
	component: Titles,
});

/** What a search that didn't open a Title shows, and the words typed for it. */
type Results = {
	words: string;
	found: Exclude<TitlesFound, { found: "one" }>;
};

function Titles() {
	const { words } = Route.useLoaderDeps();
	const { results } = Route.useLoaderData();

	return (
		<div className="space-y-6">
			<h1 className="sr-only">Titles</h1>
			{/* Keyed by the search, so the box shows the one whose results are under it. */}
			<TitleFindRow key={words} words={words} autoFocus="title" />
			{results ? <Results {...results} /> : null}
		</div>
	);
}

function Results({ words, found }: Results) {
	switch (found.found) {
		case "none":
			return (
				<output className="block text-sm">No Title matches “{words}”.</output>
			);
		case "rows":
			return <Rows words={words} rows={found.rows} rowCount={found.rowCount} />;
	}
}

/** The rows a search found, a Release or a Title with none each, under headers that stick. */
function Rows({
	words,
	rows,
	rowCount,
}: {
	words: string;
	rows: TitleRow[];
	rowCount: number;
}) {
	return (
		<section aria-labelledby="results" className="space-y-2">
			<h2 id="results" className="text-sm text-muted-foreground">
				{formatRowCount(rowCount)} match “{words}”
				{rowCount > rows.length
					? `: these are the first ${rows.length}. Add words to narrow the search.`
					: null}
			</h2>
			{/* Up to 500 rows, so their column headers stick to the top of the window as it scrolls
			    them, over the 1rem it pads its content by. */}
			<Table containerClassName="overflow-visible">
				<TableHeader className="sticky -top-4 z-10">
					<TableRow>
						<TableHead>Title no.</TableHead>
						<TableHead>Title</TableHead>
						<TableHead>Format</TableHead>
						<TableHead>Year</TableHead>
						<TableHead>Certificate</TableHead>
						<TableHead>Stars</TableHead>
						<TableHead className="text-right">Rentals</TableHead>
						<TableHead>Copies</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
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
										<span className="sr-only">
											{formatStars(row.starRating)}
										</span>
									</>
								)}
							</TableCell>
							<TableCell className="text-right tabular-nums">
								{row.allTimeRentalCount.toLocaleString("en-GB")}
							</TableCell>
							<TableCell>
								<Copies release={row.release} />
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</section>
	);
}

/**
 * A row's Copies, one a line: each in stock On the shelf or Out with its Due date, and the rest
 * greyed out with their Copy states. A Release with none in stock says so, and a Title with no
 * Release has a dash, which screen readers read as no Releases.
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
				<ul>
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

/** A Copy as a row lists it: its Copy label, then On the shelf, Out and when due, or its Copy state. */
function CopyLine({ copy }: { copy: RowCopy }) {
	switch (copy.is) {
		case "onTheShelf":
			return (
				<>
					{copy.copyLabel} <span className="text-success">On the shelf</span>
				</>
			);
		case "out":
			return (
				<>
					{copy.copyLabel}{" "}
					<span className="text-info">
						Out,{" "}
						{copy.dueDate
							? `due ${formatShortDay(copy.dueDate)}`
							: "no due date"}
					</span>
				</>
			);
		case "notInStock":
			return (
				<span className="text-bevel-dark">
					{copy.copyLabel} {copy.copyState}
				</span>
			);
	}
}
