import { expressionBuilder } from "kysely";
import type { DB } from "../database.gen";

/** Expressions on a Title's columns, for queries that select from `title`. */
export const titleColumns = expressionBuilder<DB, "title">();

/**
 * How lists order Titles by name: by sort title, or name if it has none, whatever the case, as the
 * admin's lists sort Titles, but not whatever the accents too: unaccent is stable, which Hyperdrive
 * won't cache, though lower() is immutable.
 */
export const bySortTitle = titleColumns.fn("lower", [
	titleColumns.fn.coalesce("title.sort_title", "title.name"),
]);

/**
 * A Person's name: their forenames and surname, whichever they have. Joined here, as Postgres's
 * concat_ws is stable, which Hyperdrive won't cache.
 */
export function personName(
	forenames: string | null,
	surname: string | null,
): string {
	return [forenames, surname].filter((part) => part !== null).join(" ");
}
