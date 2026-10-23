import { sql } from "kysely";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";

/** Something Staff wrote about a Member, a Rental or a Copy. */
export type Note = {
	text: string;
	/** The day it was written in Bristol, as YYYY-MM-DD, if known. */
	writtenDate: string | null;
};

/**
 * The notes about a Member or a Copy, newest first, then imported notes whose date isn't known,
 * which are the oldest. Every note, whatever expiry date it was imported with.
 */
export async function notesAbout(
	db: ShopStaffDatabase,
	about: { member_id: number } | { copy_id: number },
): Promise<Note[]> {
	const notes = await db
		.selectFrom("shop.note")
		.select(["text", dayInBristolOf("created_at").as("written_date")])
		.where((eb) =>
			"member_id" in about
				? eb("member_id", "=", about.member_id)
				: eb("copy_id", "=", about.copy_id),
		)
		.orderBy("created_at", sql`desc nulls last`)
		.orderBy("id", "desc")
		.execute();
	return notes.map(noteFrom);
}

/** A note as a page has it, from its text and the day it was written. */
export function noteFrom(note: {
	text: string;
	written_date: string | null;
}): Note {
	return { text: note.text, writtenDate: note.written_date };
}
