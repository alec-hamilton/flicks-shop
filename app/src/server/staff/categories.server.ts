import pg from "pg";
import type { CategoryChoice } from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";

/** A Category as the Categories page lists it: by its name, with how many Titles are in it. */
export type ListedCategory = CategoryChoice & { titleCount: number };

/** Every Category, by name, each with how many Titles are in it. */
export async function categories(
	db: ShopStaffDatabase,
): Promise<ListedCategory[]> {
	const rows = await db
		.selectFrom("category")
		.leftJoin("title_category", "title_category.category_id", "category.id")
		.select((eb) => [
			"category.id",
			"category.description as name",
			eb.fn.count<string>("title_category.title_number").as("title_count"),
		])
		.groupBy("category.id")
		.orderBy("category.description")
		.orderBy("category.id")
		.execute();
	return rows.map(({ id, name, title_count }) => ({
		id,
		name,
		titleCount: Number(title_count),
	}));
}

/** Why a Category's name was refused. */
export type NameRefusal =
	/** It was blank. */
	| "blankName"
	/** Another Category has it, ignoring case and spacing. */
	| "nameTaken";

/** What adding a Category did. */
export type CategoryAdded =
	| { added: true; id: number }
	| { added: false; reason: NameRefusal };

/**
 * Adds a Category with this name, as typed without spaces at either end, in no Titles, and with
 * none of the flags the old system's Categories carry. Refused, adding nothing, if the name is
 * blank or another Category has it, ignoring case and spacing, as the database compares them.
 */
export async function addCategory(
	db: ShopStaffDatabase,
	name: string,
): Promise<CategoryAdded> {
	try {
		const category = await db
			.insertInto("category")
			.values({
				description: name.trim(),
				shown_in_browse: false,
				staff_favourite: false,
				adult: false,
			})
			.returning("id")
			.executeTakeFirstOrThrow();
		return { added: true, id: category.id };
	} catch (error) {
		const reason = nameRefusal(error);
		if (reason) {
			return { added: false, reason };
		}
		throw error;
	}
}

/** What renaming a Category did. */
export type CategoryRenamed =
	| { renamed: true }
	| { renamed: false; reason: NameRefusal }
	/** No Category has the number. */
	| { renamed: false; reason: "noSuchCategory" };

/**
 * Renames the Category with this number, as typed without spaces at either end, on every Title
 * in it. Refused, changing nothing, on the same terms as adding one, but a change of case to its
 * own name is allowed.
 */
export async function renameCategory(
	db: ShopStaffDatabase,
	{ id, name }: { id: number; name: string },
): Promise<CategoryRenamed> {
	try {
		const category = await db
			.updateTable("category")
			.set({ description: name.trim() })
			.where("id", "=", id)
			.returning("id")
			.executeTakeFirst();
		return category
			? { renamed: true }
			: { renamed: false, reason: "noSuchCategory" };
	} catch (error) {
		const reason = nameRefusal(error);
		if (reason) {
			return { renamed: false, reason };
		}
		throw error;
	}
}

/** What deleting a Category did. */
export type CategoryDeleted =
	| { deleted: true }
	/** No Category has the number. */
	| { deleted: false; reason: "noSuchCategory" };

/**
 * Deletes the Category with this number, taking it off every Title in it. Each of those keeps its
 * other Categories in order, the ones after it moving up a place. Only Titles refer to a
 * Category, so nothing else stops a delete.
 */
export async function deleteCategory(
	db: ShopStaffDatabase,
	id: number,
): Promise<CategoryDeleted> {
	return await db.transaction().execute(async (trx) => {
		// Holds the Category, so a Title put in it at the same time is either in it by now, and
		// comes off it here, or waits for it to go and then fails to save.
		const category = await trx
			.selectFrom("category")
			.select("id")
			.where("id", "=", id)
			.forUpdate()
			.executeTakeFirst();
		if (!category) {
			return { deleted: false, reason: "noSuchCategory" };
		}
		await trx
			.updateTable("title_category")
			.from("title_category as removed")
			.set((eb) => ({ position: eb("title_category.position", "-", 1) }))
			.whereRef("title_category.title_number", "=", "removed.title_number")
			.whereRef("title_category.position", ">", "removed.position")
			.where("removed.category_id", "=", id)
			.execute();
		await trx
			.deleteFrom("title_category")
			.where("category_id", "=", id)
			.execute();
		await trx.deleteFrom("category").where("id", "=", id).execute();
		return { deleted: true };
	});
}

/** Why the database refused a Category's name, from what it threw, or null if it threw for anything else. */
function nameRefusal(error: unknown): NameRefusal | null {
	if (!(error instanceof pg.DatabaseError)) {
		return null;
	}
	switch (error.constraint) {
		case "category_name_is_not_blank":
			return "blankName";
		case "category_name_is_unique":
			return "nameTaken";
		default:
			return null;
	}
}
