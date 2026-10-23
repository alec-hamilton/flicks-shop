import { z } from "zod";
import {
	titleDetails,
	titleName,
	titleNumber,
	tmdbMatch,
	yearMade,
} from "#/admin/lib/titleDetails";
import * as catalogue from "./catalogue.server";
import { staffFn } from "./staffFn";
import * as tmdbLookup from "./tmdbLookup.server";

/** Finds the Titles typed, by Title number or words of their name. */
export const findTitle = staffFn({ method: "GET" })
	.validator(z.object({ query: z.string() }))
	.handler(({ data, context }) => catalogue.findTitle(context.db, data.query));

/** The page of the Title with this Title number, or null if no Title has it. */
export const titlePage = staffFn({ method: "GET" })
	.validator(z.object({ titleNumber: z.int32() }))
	.handler(({ data, context }) =>
		catalogue.titlePage(context.db, data.titleNumber, context.now()),
	);

/**
 * The Title numbers to suggest for a Title being added: the next in the new-Title run for a New
 * Title, and the lowest free one below it for an older Title, if any is.
 */
export const suggestedTitleNumbers = staffFn({ method: "GET" }).handler(
	({ context }) => catalogue.suggestedTitleNumbers(context.db),
);

/** What Staff pick from on the Title form. */
export const titleFormChoices = staffFn({ method: "GET" }).handler(
	({ context }) => catalogue.titleFormChoices(context.db),
);

/**
 * Looks a Title up on TMDB by its name and, if it has one, the year it was made, listing the films
 * and TV series TMDB has that it could be.
 */
export const searchTmdb = staffFn({ method: "GET" })
	.validator(z.object({ name: titleName, yearMade: yearMade.nullable() }))
	.handler(({ data, context }) =>
		tmdbLookup.searchTmdb(context.db, context.tmdb, data),
	);

/**
 * What picking a TMDB match fills in beyond what its search result has: the Certificate of its UK
 * release and the Countries it was made in, as far as the shop has them.
 */
export const tmdbPickDetails = staffFn({ method: "GET" })
	.validator(z.object({ tmdbMatch }))
	.handler(({ data, context }) =>
		tmdbLookup.tmdbPickDetails(context.db, context.tmdb, data.tmdbMatch),
	);

/**
 * Adds a Title, added now, with the Title number Staff gave it, unless the number is in use. It
 * needs every detail on the Title form but a TMDB match (`titleDetails`).
 */
export const addTitle = staffFn({ method: "POST" })
	.validator(titleDetails.extend({ titleNumber }))
	.handler(({ data, context }) =>
		catalogue.addTitle(context.db, context.tmdb, data, context.now()),
	);

/**
 * Changes everything on the Title form about the Title with this Title number, which needs every
 * detail but a TMDB match, as a Title being added does, though it was imported without some. Its
 * Title number itself never changes, so Copy labels and web addresses never break.
 */
export const updateTitle = staffFn({ method: "POST" })
	.validator(titleDetails.extend({ titleNumber: z.int32() }))
	.handler(({ data, context }) =>
		catalogue.updateTitle(context.db, context.tmdb, data),
	);
