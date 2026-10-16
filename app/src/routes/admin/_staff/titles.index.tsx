import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DownloadCatalogueSpreadsheet } from "#/components/catalogueSpreadsheet";
import { OpenCopy } from "#/components/openCopy";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import type { TitleMatch, TitleSearch } from "#/server/staff/catalogue.server";
import { findTitle } from "#/server/staff/titles";

/**
 * Finding a Title by Title number or words of its name, to open it. One match opens that Title;
 * several are listed to pick from. Or add a new one, download the catalogue spreadsheet, or open a
 * Copy by its Copy label.
 */
export const Route = createFileRoute("/admin/_staff/titles/")({
	component: Titles,
});

/** What a search that didn't open a Title shows, and what was typed for it. */
type Results = {
	query: string;
	search: Exclude<TitleSearch, { found: "one" }>;
};

function Titles() {
	const navigate = useNavigate();
	const find = useStaffFn(findTitle);
	const [results, setResults] = useState<Results | null>(null);
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			setResults(null);
			const search = await find({ data: { query: value.query } });
			if (search === undefined) {
				return;
			}
			if (search.found === "one") {
				await navigate({
					to: "/admin/titles/$titleNumber",
					params: { titleNumber: String(search.titleNumber) },
				});
			} else {
				setResults({ query: value.query.trim(), search });
			}
		},
	});

	return (
		<div className="space-y-6">
			<h1 className="text-3xl font-bold">Titles</h1>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void form.handleSubmit();
				}}
				className="max-w-md space-y-3"
			>
				<form.Field
					name="query"
					validators={{
						onSubmit: ({ value }) =>
							value.trim() === ""
								? "Type a Title number or words of its name to find a Title by."
								: undefined,
					}}
				>
					{(field) => (
						<>
							<Label htmlFor={field.name}>Find a Title</Label>
							<div className="flex gap-2">
								<Input
									id={field.name}
									name={field.name}
									autoComplete="off"
									autoFocus
									aria-describedby={`${field.name}-hint`}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => field.handleChange(event.target.value)}
									aria-invalid={field.state.meta.errors.length > 0}
								/>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button type="submit" disabled={isSubmitting}>
											Find
										</Button>
									)}
								</form.Subscribe>
							</div>
							<p
								id={`${field.name}-hint`}
								className="text-sm text-muted-foreground"
							>
								Title number, or any words of its name.
							</p>
							{field.state.meta.errors.map((error) => (
								<p key={error} className="text-sm text-destructive">
									{error}
								</p>
							))}
						</>
					)}
				</form.Field>
			</form>
			{results ? <Results {...results} /> : null}
			<p>
				<Link
					to="/admin/titles/new"
					className="text-sm underline underline-offset-4"
				>
					Add a Title
				</Link>
			</p>
			<div className="border-t pt-6">
				<DownloadCatalogueSpreadsheet />
			</div>
			<div className="border-t pt-6">
				<OpenCopy />
			</div>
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
		<section>
			<h2 className="mb-2 text-sm text-muted-foreground">
				{titles.length} Titles match “{query}”
			</h2>
			<table className="w-full text-left">
				<thead className="text-sm text-muted-foreground">
					<tr>
						<th className="py-1 font-medium">Title</th>
						<th className="py-1 font-medium">Name</th>
						<th className="py-1 font-medium">Year made</th>
					</tr>
				</thead>
				<tbody>
					{titles.map((title) => (
						<tr key={title.titleNumber} className="border-t align-top">
							<td className="py-2 pr-4">
								<Link
									to="/admin/titles/$titleNumber"
									params={{ titleNumber: String(title.titleNumber) }}
									className="font-medium underline underline-offset-4"
								>
									{title.titleNumber}
								</Link>
							</td>
							<td className="py-2 pr-4">{title.name}</td>
							<td className="py-2 tabular-nums">{title.yearMade}</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}
