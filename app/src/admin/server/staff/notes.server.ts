import { sql } from "kysely";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";

/** Something Staff wrote about a Member, a Rental or a Copy. */
export type Note = {
	text: string;
	/** The day it was written in Bristol, as YYYY-MM-DD, if known. */
	writtenDate: string | null;
};

/** A note about a Member, which Staff can change or delete in a visit. */
export type MemberNote = Note & {
	/** Its identity: its internal key, which a visit sends back to change it, never shown. */
	id: number;
	/** The day Staff last edited it in Bristol, as YYYY-MM-DD, or null if they never have. */
	editedDate: string | null;
};

/**
 * The notes about a Copy, newest first, then imported notes whose date isn't known, which are the
 * oldest. Every note, whatever expiry date it was imported with.
 */
export async function copyNotes(
	db: ShopStaffDatabase,
	copyId: number,
): Promise<Note[]> {
	const notes = await newestFirst(db, { copy_id: copyId })
		.select(["text", dayInBristolOf("created_at").as("written_date")])
		.execute();
	return notes.map(noteFrom);
}

/**
 * The notes about a Member, newest written first, then imported notes whose date isn't known,
 * which are the oldest: an edit doesn't move a note. Every note, whatever expiry date it was
 * imported with.
 */
export async function memberNotes(
	db: ShopStaffDatabase,
	memberId: number,
): Promise<MemberNote[]> {
	const notes = await newestFirst(db, { member_id: memberId })
		.select([
			"id",
			"text",
			dayInBristolOf("created_at").as("written_date"),
			dayInBristolOf("edited_at").as("edited_date"),
		])
		.execute();
	return notes.map((note) => ({
		id: note.id,
		...noteFrom(note),
		editedDate: note.edited_date,
	}));
}

/** The notes about a Member or a Copy, newest written first, then those whose date isn't known. */
function newestFirst(
	db: ShopStaffDatabase,
	about: { member_id: number } | { copy_id: number },
) {
	return db
		.selectFrom("shop.note")
		.where((eb) =>
			"member_id" in about
				? eb("member_id", "=", about.member_id)
				: eb("copy_id", "=", about.copy_id),
		)
		.orderBy("created_at", sql`desc nulls last`)
		.orderBy("id", "desc");
}

/** A note as a page has it, from its text and the day it was written. */
export function noteFrom(note: {
	text: string;
	written_date: string | null;
}): Note {
	return { text: note.text, writtenDate: note.written_date };
}
