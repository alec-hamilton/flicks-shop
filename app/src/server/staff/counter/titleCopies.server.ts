import { sql } from "kysely";
import type { ShopStaffDatabase } from "../connection.server";

/** A Format's name, as Staff read it. */
export const formatName = sql<string>`coalesce(format.description, format.code)`;

/** One of a Title's Copies, as Staff pick the right one from them. */
export type TitleCopy = {
	copyLabel: string;
	format: string;
	/** Its Copy state, as Staff read it. */
	copyState: string;
	/** Whether it's On the shelf, Out, or neither, since its Copy state isn't in stock. */
	is: "onTheShelf" | "out" | "notInStock";
};

/**
 * The Copies of these Titles the shop still has, every one but Retired ones, by Title number, each
 * Title's by Copy label. A Title with none has no entry.
 */
export async function titleCopies(
	db: ShopStaffDatabase,
	titleNumbers: number[],
): Promise<Map<number, TitleCopy[]>> {
	if (titleNumbers.length === 0) {
		return new Map();
	}
	const copies = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("format", "format.code", "release.format_code")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.leftJoin("shop.rental as out", (join) =>
			join.onRef("out.copy_id", "=", "copy.id").on("out.ending", "is", null),
		)
		.select([
			"release.title_number",
			"copy.label",
			"copy.copy_state_code",
			formatName.as("format"),
			"copy_state.description as copy_state",
			"out.id as out_id",
		])
		.where("release.title_number", "in", titleNumbers)
		.where("copy.copy_state_code", "<>", "retired")
		.orderBy("copy.label")
		.execute();
	const byTitle = new Map<number, TitleCopy[]>();
	for (const copy of copies) {
		const ofTitle = byTitle.get(copy.title_number) ?? [];
		ofTitle.push({
			copyLabel: copy.label,
			format: copy.format,
			copyState: copy.copy_state,
			is:
				copy.out_id !== null
					? "out"
					: copy.copy_state_code === "in_stock"
						? "onTheShelf"
						: "notInStock",
		});
		byTitle.set(copy.title_number, ofTitle);
	}
	return byTitle;
}
