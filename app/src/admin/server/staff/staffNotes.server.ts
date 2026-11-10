import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, timeInBristol } from "./days";

/** A moment as the counter shows it, in Bristol. */
export type MomentInBristol = {
	/** As YYYY-MM-DD. */
	date: string;
	/** As HH:MM on the 24-hour clock. */
	time: string;
};

/**
 * A note Staff left each other on the counter, about the shop rather than one Member, Rental or
 * Copy, signed with initials in its text.
 */
export type StaffNote = {
	/** Its identity: its internal key, which Staff send back to edit or delete it, never shown. */
	id: number;
	/** As Staff wrote it, or last edited it. */
	text: string;
	written: MomentInBristol;
	/** When Staff last edited it, or null if they never have. */
	edited: MomentInBristol | null;
};

/** Every Staff note, newest written first. */
export async function staffNotes(db: ShopStaffDatabase): Promise<StaffNote[]> {
	const notes = await db
		.selectFrom("shop.staff_note")
		.select(["id", "text", "created_at", "edited_at"])
		.orderBy("created_at", "desc")
		.orderBy("id", "desc")
		.execute();
	return notes.map((note) => ({
		id: note.id,
		text: note.text,
		written: inBristol(note.created_at),
		edited: note.edited_at && inBristol(note.edited_at),
	}));
}

/** Adds a Staff note with this text, as written at `now`. */
export async function addStaffNote(
	db: ShopStaffDatabase,
	text: string,
	now: Date,
): Promise<{ id: number }> {
	return db
		.insertInto("shop.staff_note")
		.values({ text, created_at: now })
		.returning("id")
		.executeTakeFirstOrThrow();
}

/** Why a Staff note couldn't be edited or deleted: it's been deleted, perhaps on another till. */
export type StaffNoteRefusal = "noSuchStaffNote";

/** What editing a Staff note did. */
export type StaffNoteEdited =
	| { edited: true }
	| { edited: false; reason: StaffNoteRefusal };

/**
 * Replaces the text of the Staff note with this id, keeping no earlier wording (ADR-0012), as
 * edited at `now`. It keeps its place and when it was written.
 */
export async function editStaffNote(
	db: ShopStaffDatabase,
	{ id, text }: { id: number; text: string },
	now: Date,
): Promise<StaffNoteEdited> {
	const edited = await db
		.updateTable("shop.staff_note")
		.set({ text, edited_at: now })
		.where("id", "=", id)
		.executeTakeFirst();
	return edited.numUpdatedRows > 0n
		? { edited: true }
		: { edited: false, reason: "noSuchStaffNote" };
}

/** What deleting a Staff note did. */
export type StaffNoteDeleted =
	| { deleted: true }
	| { deleted: false; reason: StaffNoteRefusal };

/** Deletes the Staff note with this id, which is then gone, as a deleted Member note is (ADR-0012). */
export async function deleteStaffNote(
	db: ShopStaffDatabase,
	id: number,
): Promise<StaffNoteDeleted> {
	const deleted = await db
		.deleteFrom("shop.staff_note")
		.where("id", "=", id)
		.executeTakeFirst();
	return deleted.numDeletedRows > 0n
		? { deleted: true }
		: { deleted: false, reason: "noSuchStaffNote" };
}

function inBristol(at: Date): MomentInBristol {
	return { date: dayInBristol(at), time: timeInBristol(at) };
}
