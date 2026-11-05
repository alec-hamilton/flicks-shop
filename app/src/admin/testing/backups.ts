import type { BackupsBucket } from "#/admin/server/context";

/**
 * A Backups bucket holding a Backup uploaded at each of these times, each named by its time as the
 * nightly job names them, listed in order of name as R2 lists them. Nothing here reaches R2.
 */
export function backupsBucket(uploaded: Date[]): BackupsBucket {
	const objects = uploaded
		.map((at) => ({
			key: `${at.toISOString().slice(0, 19).replaceAll(":", "-")}Z.dump.age`,
			uploaded: at,
		}))
		.sort((a, b) => a.key.localeCompare(b.key));
	return {
		async list() {
			return { objects };
		},
	};
}

/** A Backups bucket that can't be read, as when R2 is down. */
export function unreadableBackupsBucket(): BackupsBucket {
	return {
		async list() {
			throw new Error("Made-up R2 failure: the bucket couldn't be listed");
		},
	};
}
