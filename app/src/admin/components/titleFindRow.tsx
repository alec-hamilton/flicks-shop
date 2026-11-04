import { Link } from "@tanstack/react-router";
import {
	SearchByRadios,
	searchWordsProblem,
	useCatalogueSearchForm,
} from "#/admin/components/catalogueSearchForm";
import { OpenCopy } from "#/admin/components/openCopy";
import { Button } from "#/admin/components/ui/button";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Icon } from "#/admin/components/ui/icon";
import { Input } from "#/admin/components/ui/input";
import cameraIcon from "#/admin/icons/camera.png";
import {
	defaultCatalogueSearch,
	type SearchFilters,
	type SearchMode,
	type SearchSort,
} from "#/admin/lib/catalogueSearch";

/** What the box says to type for each way of searching. */
const placeholders: Record<SearchMode, string> = {
	title: "Search Titles by name or Title number",
	person: "Search People by name",
};

/**
 * The row at the top of the catalogue's pages: search the catalogue by Title or by Person, open a
 * Copy by its Copy label, or add a Title. Searching goes to the Titles page with the search, which
 * opens the Title, or the Person's Titles, if only one matches, keeping the filters and the sort of
 * the search the Titles page shows.
 */
export function TitleFindRow({
	by = defaultCatalogueSearch.by,
	words = defaultCatalogueSearch.words,
	filters = defaultCatalogueSearch.filters,
	sort = defaultCatalogueSearch.sort,
	autoFocus,
}: {
	/** How the search the Titles page shows the results of searches, if any. */
	by?: SearchMode;
	/** The words of that search, or the name of the Person whose Titles it lists. */
	words?: string;
	/** The filters of that search, which a search from the row keeps. */
	filters?: SearchFilters;
	/** How that search's rows are sorted, which a search from the row keeps. */
	sort?: SearchSort;
	/** Which box the page puts the cursor in, if either. */
	autoFocus?: "title" | "copy";
}) {
	return (
		<div className="flex flex-wrap items-start gap-2">
			<SearchTitles
				by={by}
				words={words}
				filters={filters}
				sort={sort}
				autoFocus={autoFocus === "title"}
			/>
			<OpenCopy autoFocus={autoFocus === "copy"} />
			<Button asChild>
				<Link to="/titles/new">
					<Icon src={cameraIcon} />
					Add a Title
				</Link>
			</Button>
		</div>
	);
}

/**
 * A Title number or words of a Title's name, alternative title or alternative spellings, or words
 * of a Person's names, typed to search the catalogue for, with two radio buttons beside them
 * choosing which. With a filter chosen, nothing typed lists the Titles the filters keep.
 */
function SearchTitles({
	by,
	words,
	filters,
	sort,
	autoFocus,
}: {
	by: SearchMode;
	words: string;
	filters: SearchFilters;
	sort: SearchSort;
	autoFocus: boolean;
}) {
	const form = useCatalogueSearchForm({ by, words, filters, sort });

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="min-w-0 flex-[1_1_320px]"
		>
			<form.Field
				name="words"
				validators={{
					onSubmit: ({ value, fieldApi }) =>
						searchWordsProblem(
							fieldApi.form.getFieldValue("by"),
							value,
							filters,
						),
				}}
			>
				{(field) => {
					const errors = field.state.meta.errors;
					return (
						<Field className="gap-1">
							<FieldLabel htmlFor="search-titles" className="sr-only">
								Search the catalogue
							</FieldLabel>
							<div className="flex flex-wrap gap-x-3 gap-y-2">
								<form.Subscribe selector={(state) => state.values.by}>
									{(by) => (
										<Input
											id="search-titles"
											name={field.name}
											autoComplete="off"
											autoFocus={autoFocus}
											placeholder={placeholders[by]}
											aria-describedby={
												errors.length > 0 ? "search-titles-errors" : undefined
											}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(event) =>
												field.handleChange(event.target.value)
											}
											aria-invalid={errors.length > 0}
											className="min-w-0 flex-[1_1_200px]"
										/>
									)}
								</form.Subscribe>
								<form.Field name="by">
									{(byField) => (
										<SearchByRadios
											value={byField.state.value}
											onChange={byField.handleChange}
										/>
									)}
								</form.Field>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button
											type="submit"
											variant="outline"
											disabled={isSubmitting}
										>
											Search
										</Button>
									)}
								</form.Subscribe>
							</div>
							{errors.length > 0 ? (
								<FieldError id="search-titles-errors">
									{errors.map((error) => (
										<p key={error}>{error}</p>
									))}
								</FieldError>
							) : null}
						</Field>
					);
				}}
			</form.Field>
		</form>
	);
}
