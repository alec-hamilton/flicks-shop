import type { BackupsBucket } from "#/admin/server/context";
import { dayInBristol, timeInBristol } from "./days";

/**
 * How old the newest Backup can be before the next is overdue: a night, and two hours more for
 * GitHub starting the nightly job late, as it does with scheduled runs.
 */
const overdueAfterMilliseconds = 26 * 60 * 60 * 1000;

/** When the last Backup was taken, for the status bar to show Staff the shop's data is kept safe. */
export type BackupStatus = {
	/** When the newest Backup was taken, in Bristol, or null if there's none or the bucket couldn't be read. */
	newest: {
		/** As YYYY-MM-DD. */
		date: string;
		/** As HH:MM on the 24-hour clock. */
		time: string;
	} | null;
	/** The day it is in Bristol, as YYYY-MM-DD, by the shop's clock. */
	today: string;
	/** Whether a Backup is overdue: the newest is over 26 hours old, there's none, or the bucket couldn't be read. */
	overdue: boolean;
};

/** When the newest Backup in the bucket was taken, and whether one is overdue at `now`. */
export async function backupStatus(
	bucket: BackupsBucket,
	now: Date,
): Promise<BackupStatus> {
	const newest = await newestBackup(bucket);
	return {
		newest: newest && {
			date: dayInBristol(newest),
			time: timeInBristol(newest),
		},
		today: dayInBristol(now),
		overdue:
			newest === null ||
			now.getTime() - newest.getTime() > overdueAfterMilliseconds,
	};
}

/**
 * When the newest Backup in the bucket was uploaded, moments after it was taken, or null if there's
 * none. A bucket that can't be read counts as holding none, so it never fails a page.
 */
async function newestBackup(bucket: BackupsBucket): Promise<Date | null> {
	try {
		const { objects } = await bucket.list();
		return objects.reduce<Date | null>(
			(newest, { uploaded }) =>
				newest === null || uploaded > newest ? uploaded : newest,
			null,
		);
	} catch (error) {
		console.error(error);
		return null;
	}
}
