import { useId } from "react";
import { MultiSelect } from "#/admin/components/multiSelect";
import { Button } from "#/admin/components/ui/button";
import { Field, FieldLabel } from "#/admin/components/ui/field";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/admin/components/ui/select";
import {
	hasFilters,
	maxCategories,
	noFilters,
	parseStock,
	type SearchFilters,
	type Stock,
	stocks,
} from "#/admin/lib/catalogueSearch";
import { chosenFrom, heldAs } from "#/admin/lib/filterDropdown";
import { choiceName } from "#/admin/lib/format";
import type { SearchFilterChoices } from "#/admin/server/staff/catalogueSearch.server";

/** Each Stock a search keeps, as its drop-down names it. */
const stockNames: Record<Stock, string> = {
	any: "Any",
	inStock: "In stock",
	onTheShelf: "On the shelf now",
	noneInStock: "None in stock",
};

/**
 * The filters that narrow the catalogue search's Titles, or list Titles with nothing typed: the
 * Categories in a multi-select, the rest in drop-downs, and a button that clears them all at once.
 */
export function SearchFilterBar({
	filters,
	choices,
	onChange,
}: {
	/** The filters of the search the Titles page shows. */
	filters: SearchFilters;
	/** What each filter offers. */
	choices: SearchFilterChoices;
	/** Called with the filters as Staff changed them, or cleared them. */
	onChange: (filters: SearchFilters) => void;
}) {
	const change = (changes: Partial<SearchFilters>) =>
		onChange({ ...filters, ...changes });
	const stockId = useId();

	return (
		// On one line where they fit, the Categories taking what the drop-downs leave and Clear
		// filters at the end. Where they don't, what doesn't fit goes on the next line, Clear filters
		// still at its end.
		<section aria-label="Filters" className="flex flex-wrap items-end gap-3">
			<div className="min-w-52 flex-1">
				<MultiSelect
					label="Categories"
					noun="Category"
					picked={filters.categoryIds}
					choices={choices.categories.map((category) => ({
						key: category.id,
						name: category.name,
					}))}
					max={maxCategories}
					onChange={(categoryIds) => change({ categoryIds })}
				/>
			</div>
			<FilterDropdown
				label="Country"
				anyName="Any Country"
				chosen={filters.countryCode}
				choices={choices.countries.map((country) => ({
					key: country.code,
					name: choiceName(country),
				}))}
				onChange={(countryCode) => change({ countryCode })}
			/>
			<FilterDropdown
				label="Language"
				anyName="Any Language"
				chosen={filters.languageCode}
				choices={choices.languages.map((language) => ({
					key: language.code,
					name: choiceName(language),
				}))}
				onChange={(languageCode) => change({ languageCode })}
			/>
			<FilterDropdown
				label="Format family"
				anyName="Any Format family"
				chosen={filters.formatFamily}
				choices={choices.formatFamilies}
				onChange={(formatFamily) => change({ formatFamily })}
			/>
			<Field className="w-40 shrink-0">
				<FieldLabel htmlFor={stockId}>Stock</FieldLabel>
				<Select
					value={filters.stock}
					onValueChange={(value) => {
						const stock = parseStock(value);
						if (stock) {
							change({ stock });
						}
					}}
				>
					<SelectTrigger id={stockId}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{stocks.map((stock) => (
							<SelectItem key={stock} value={stock}>
								{stockNames[stock]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			<Button
				type="button"
				variant="outline"
				className="ml-auto"
				disabled={!hasFilters(filters)}
				onClick={() => onChange(noFilters)}
			>
				Clear filters
			</Button>
		</section>
	);
}

/** A labelled drop-down of one filter's choices, after Any, holding the one chosen. */
function FilterDropdown({
	label,
	anyName,
	chosen,
	choices,
	onChange,
}: {
	/** What the filter is called, Country, say. */
	label: string;
	/** What Any is called, Any Country, say. */
	anyName: string;
	/** The key of the one chosen, or null for Any. */
	chosen: string | null;
	/** Each by its key, with its name as Staff read it, in the order the list shows them. */
	choices: { key: string; name: string }[];
	/** Called with the key of the one Staff chose, or null for Any. */
	onChange: (chosen: string | null) => void;
}) {
	const id = useId();
	return (
		<Field className="w-40 shrink-0">
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<Select
				value={heldAs(chosen)}
				onValueChange={(value) => onChange(chosenFrom(value))}
			>
				<SelectTrigger id={id}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={heldAs(null)}>{anyName}</SelectItem>
					{choices.map((choice) => (
						<SelectItem key={choice.key} value={heldAs(choice.key)}>
							{choice.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</Field>
	);
}
