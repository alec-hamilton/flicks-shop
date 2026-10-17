import { z } from "zod";
import {
	categoryCodes,
	countryCodes,
	newTitleNumber,
	starRating,
	titleName,
	tmdbMatch,
	yearMade,
} from "#/lib/titleDetails";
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

/** The Title number to suggest for a new Title, so numbers stay consecutive. */
export const suggestedTitleNumber = staffFn({ method: "GET" }).handler(
	({ context }) => catalogue.suggestedTitleNumber(context.db),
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
 * A Title's details, as the Title form has Staff type them. Only its name and the Countries it was
 * made in are needed.
 */
const titleDetails = {
	name: titleName,
	yearMade: yearMade.nullable(),
	certificationCode: z.string().nullable(),
	rating: starRating.nullable(),
	review: z.string(),
	mainLanguageCode: z.string().nullable(),
	categoryCodes,
	countryCodes,
	tmdbMatch: tmdbMatch.nullable(),
};

/** Adds a Title, added now, with the Title number Staff gave it, unless the number is in use. */
export const addTitle = staffFn({ method: "POST" })
	.validator(z.object({ titleNumber: newTitleNumber, ...titleDetails }))
	.handler(({ data, context }) =>
		catalogue.addTitle(context.db, context.tmdb, data, context.now()),
	);

/**
 * Changes everything on the Title form about the Title with this Title number. Its Title number
 * itself never changes, so Copy labels and web addresses never break.
 */
export const updateTitle = staffFn({ method: "POST" })
	.validator(z.object({ titleNumber: z.int32(), ...titleDetails }))
	.handler(({ data, context }) =>
		catalogue.updateTitle(context.db, context.tmdb, data),
	);
