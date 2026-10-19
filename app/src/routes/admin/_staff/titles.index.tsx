import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { TitleFindRow } from "#/components/titleFindRow";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import type { TitleMatch, TitleSearch } from "#/server/staff/catalogue.server";
import { findTitle } from "#/server/staff/titles";

/**
 * Finding a Title by Title number or words of its name, to open it. With `?q=<search>`, as the
 * find row opens it, one match opens that Title; several are listed to pick from. Or open a Copy
 * by its Copy label, or add a new Title.
 */
export const Route = createFileRoute("/admin/_staff/titles/")({
	validateSearch: z.object({ q: z.string().optional() }),
	loaderDeps: ({ search }) => ({ q: search.q }),
	loader: async ({ deps }) => {
		const query = deps.q?.trim() ?? "";
		if (query === "") {
			return { results: null };
		}
		const search = await findTitle({ data: { query } });
		if (search.found === "one") {
			throw redirect({
				to: "/admin/titles/$titleNumber",
				params: { titleNumber: String(search.titleNumber) },
			});
		}
		return { results: { query, search } };
	},
	component: Titles,
});

/** What a search that didn't open a Title shows, and what was typed for it. */
type Results = {
	query: string;
	search: Exclude<TitleSearch, { found: "one" }>;
};

function Titles() {
	const { q } = Route.useSearch();
	const { results } = Route.useLoaderData();

	return (
		<div className="space-y-6">
			<h1 className="sr-only">Titles</h1>
			{/* Keyed by the search, so the box shows the one whose results are under it. */}
			<TitleFindRow key={q ?? ""} query={q ?? ""} autoFocus="title" />
			{results ? <Results {...results} /> : null}
		</div>
	);
}

function Results({ query, search }: Results) {
	switch (search.found) {
		case "none":
			return (
				<output className="block text-sm">No Title matches “{query}”.</output>
			);
		case "tooMany":
			return (
				<output className="block text-sm">
					Too many Titles match “{query}” to list. Add more of its name to
					narrow the search.
				</output>
			);
		case "several":
			return <Matches query={query} titles={search.titles} />;
	}
}

function Matches({ query, titles }: { query: string; titles: TitleMatch[] }) {
	return (
		<section className="space-y-2">
			<h2 className="text-sm text-muted-foreground">
				{titles.length} Titles match “{query}”
			</h2>
			<div className="rounded-md border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title</TableHead>
							<TableHead>Name</TableHead>
							<TableHead className="text-right">Year made</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{titles.map((title) => (
							<TableRow key={title.titleNumber}>
								<TableCell className="tabular-nums">
									<Link
										to="/admin/titles/$titleNumber"
										params={{ titleNumber: String(title.titleNumber) }}
										className="font-medium underline underline-offset-4"
									>
										{title.titleNumber}
									</Link>
								</TableCell>
								<TableCell className="whitespace-normal">
									{title.name}
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{title.yearMade}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</section>
	);
}
