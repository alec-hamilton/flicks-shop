import { z } from "zod";

/**
 * The check the Categories page makes before it sends a Category's name, adding a Category or
 * renaming one, and the server makes again when it saves.
 */

/**
 * A Category's name, cleaned up: each run of spaces, tabs, non-breaking spaces or other spacing in
 * it one space, and none at either end, so names that look the same are the same. It can't be
 * blank. Whether another Category has it, whatever its case, is the database's to say.
 */
export const categoryName = z
	.string()
	.overwrite((name) => name.replace(/\s+/g, " "))
	.trim()
	.min(1, "Type the Category's name.");
