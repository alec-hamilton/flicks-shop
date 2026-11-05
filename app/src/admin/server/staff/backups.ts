import * as backups from "./backups.server";
import { staffFn } from "./staffFn";

/** When the last Backup was taken, and whether one is overdue now, for the status bar. */
export const backupStatus = staffFn({ method: "GET" }).handler(({ context }) =>
	backups.backupStatus(context.env.BACKUPS, context.now()),
);
