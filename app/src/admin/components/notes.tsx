import { formatDay } from "#/admin/lib/format";
import type { Note } from "#/admin/server/staff/notes.server";

/** The day a note was written, as Staff read it. */
export function writtenOn(note: Note): string {
	return note.writtenDate ? formatDay(note.writtenDate) : "Date unknown";
}
