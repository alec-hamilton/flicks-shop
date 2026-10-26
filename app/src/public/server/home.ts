import * as catalogue from "./catalogue";
import { publicFn } from "./publicFn";

/**
 * What the home page shows: the shop's news, its Featured item and Titles, and the Titles new to
 * rent.
 */
export const homePage = publicFn({ method: "GET" }).handler(({ context }) =>
	catalogue.homePage(context.db),
);
