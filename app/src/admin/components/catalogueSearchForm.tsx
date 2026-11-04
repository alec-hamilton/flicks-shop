import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useId } from "react";
import { Label } from "#/admin/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/admin/components/ui/radio-group";
import {
	type CatalogueSearch,
	catalogueSearchParams,
	defaultCatalogueSearch,
	hasFilters,
	parseSearchMode,
	type SearchFilters,
	type SearchMode,
	searchModes,
} from "#/admin/lib/catalogueSearch";

/** Each way of searching, as its radio button names it, and what to type for it. */
const modeWording: Record<SearchMode, { name: string; nothingTyped: string }> =
	{
		title: {
			name: "Title",
			nothingTyped: "Type a Title number or words of its name to search for.",
		},
		person: {
			name: "Person",
			nothingTyped: "Type words of a Person's name to search for.",
		},
	};

/**
 * The form of a box searching the catalogue for a Title number or words of a Title's name,
 * alternative title or alternative spellings, or words of a Person's names, as the catalogue's
 * pages and the counter have, its fields `by` and `words`. Searching goes to the Titles page with
 * the search, which opens the Title, or the Person's Titles, if only one matches, keeping the
 * filters and the sort of the search given, the one the Titles page shows, if any.
 */
export function useCatalogueSearchForm({
	by,
	words,
	filters,
	sort,
}: Omit<CatalogueSearch, "personId">) {
	const navigate = useNavigate();
	return useForm({
		defaultValues: { by, words },
		onSubmit: async ({ value }) => {
			await navigate({
				to: "/titles",
				search: catalogueSearchParams({
					...defaultCatalogueSearch,
					by: value.by,
					words: value.words.trim(),
					filters,
					sort,
				}),
			});
		},
	});
}

/**
 * What's wrong with the words typed to search this way, or undefined if nothing is: nothing's
 * typed and no filter is chosen, as with a filter chosen, nothing typed lists the Titles the
 * filters keep.
 */
export function searchWordsProblem(
	by: SearchMode,
	words: string,
	filters: SearchFilters,
): string | undefined {
	return words.trim() === "" && !hasFilters(filters)
		? modeWording[by].nothingTyped
		: undefined;
}

/** The two radio buttons choosing whether a catalogue search is by Title or by Person. */
export function SearchByRadios({
	value,
	onChange,
}: {
	value: SearchMode;
	onChange: (by: SearchMode) => void;
}) {
	const id = useId();
	return (
		<RadioGroup
			aria-label="Search by"
			value={value}
			onValueChange={(value) => {
				const picked = parseSearchMode(value);
				if (picked) {
					onChange(picked);
				}
			}}
			className="flex items-center gap-3"
		>
			{searchModes.map((mode) => (
				<Label key={mode} htmlFor={`${id}-${mode}`} className="gap-1">
					<RadioGroupItem id={`${id}-${mode}`} value={mode} />
					{modeWording[mode].name}
				</Label>
			))}
		</RadioGroup>
	);
}
