import { z } from "zod";

/** A Staff note's text as Staff typed it, without spaces at either end, and not blank. */
export const staffNoteText = z.string().trim().min(1, "Type the note.");
