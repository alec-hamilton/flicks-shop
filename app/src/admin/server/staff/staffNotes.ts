import { z } from "zod";
import { staffNoteText } from "#/admin/lib/staffNotes";
import { staffFn } from "./staffFn";
import * as staffNotesServer from "./staffNotes.server";

/** Every Staff note, newest written first, for the counter. */
export const staffNotes = staffFn({ method: "GET" }).handler(({ context }) =>
	staffNotesServer.staffNotes(context.db),
);

/** Adds a Staff note with the text Staff typed, as written now. */
export const addStaffNote = staffFn({ method: "POST" })
	.validator(z.object({ text: staffNoteText }))
	.handler(({ data, context }) =>
		staffNotesServer.addStaffNote(context.db, data.text, context.now()),
	);

/**
 * Replaces the text of the Staff note with this id with what Staff typed, as edited now. It keeps
 * its place and when it was written, and no earlier wording. Says so if it's been deleted.
 */
export const editStaffNote = staffFn({ method: "POST" })
	.validator(z.object({ id: z.int32(), text: staffNoteText }))
	.handler(({ data, context }) =>
		staffNotesServer.editStaffNote(context.db, data, context.now()),
	);

/** Deletes the Staff note with this id, which is then gone. Says so if it already was. */
export const deleteStaffNote = staffFn({ method: "POST" })
	.validator(z.object({ id: z.int32() }))
	.handler(({ data, context }) =>
		staffNotesServer.deleteStaffNote(context.db, data.id),
	);
