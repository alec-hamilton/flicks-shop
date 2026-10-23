import { z } from "zod";
import { categoryName } from "#/admin/lib/categoryDetails";
import * as categoriesServer from "./categories.server";
import { staffFn } from "./staffFn";

/** Every Category, by name, each with how many Titles are in it. */
export const categories = staffFn({ method: "GET" }).handler(({ context }) =>
	categoriesServer.categories(context.db),
);

/** Adds a Category with the name Staff typed, cleaned up (`categoryName`), in no Titles. */
export const addCategory = staffFn({ method: "POST" })
	.validator(z.object({ name: categoryName }))
	.handler(({ data, context }) =>
		categoriesServer.addCategory(context.db, data.name),
	);

/**
 * Renames the Category with this number, on every Title in it, to the name Staff typed, cleaned up
 * (`categoryName`). A Category is identified by its number, so renaming it changes no Title's
 * links.
 */
export const renameCategory = staffFn({ method: "POST" })
	.validator(z.object({ id: z.int32(), name: categoryName }))
	.handler(({ data, context }) =>
		categoriesServer.renameCategory(context.db, data),
	);

/** Deletes the Category with this number, taking it off every Title in it. */
export const deleteCategory = staffFn({ method: "POST" })
	.validator(z.object({ id: z.int32() }))
	.handler(({ data, context }) =>
		categoriesServer.deleteCategory(context.db, data.id),
	);
