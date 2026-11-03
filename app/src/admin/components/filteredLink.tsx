import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import {
	catalogueSearchParams,
	filteredSearch,
	type SearchFilters,
} from "#/admin/lib/catalogueSearch";

/**
 * A link to the catalogue search filtered by these filters alone, with nothing typed, such as a
 * Category's, underlined unless given other classes. It takes a link's other props, so a badge can
 * draw it as itself.
 */
export function FilteredLink({
	filters,
	className = "underline underline-offset-4",
	...props
}: {
	filters: Partial<SearchFilters>;
} & Omit<ComponentProps<"a">, "href" | "ref">) {
	return (
		<Link
			to="/titles"
			search={catalogueSearchParams(filteredSearch(filters))}
			className={className}
			{...props}
		/>
	);
}
