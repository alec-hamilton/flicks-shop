import { describe, expect, test } from "vitest";
import {
	backupsBucket,
	unreadableBackupsBucket,
} from "#/admin/testing/backups";
import { testShop } from "#/admin/testing/shop";
import { backupStatus } from "./backups";

// Each at the test shop's time: 14:30 on Thursday 15 October 2026 in Bristol, 13:30 UTC.
describe("the last Backup", () => {
	test("gives the newest Backup's time in Bristol", async () => {
		const shop = await testShop();

		const status = await shop.call(() => backupStatus(), {
			env: {
				BACKUPS: backupsBucket([
					new Date("2026-10-13T02:19:00Z"),
					new Date("2026-10-15T02:19:00Z"),
					new Date("2026-10-14T02:19:00Z"),
				]),
			},
		});

		expect(status).toEqual({
			newest: { date: "2026-10-15", time: "03:19" },
			today: "2026-10-15",
			overdue: false,
		});
	});

	test("counts a Backup an hour old as not overdue", async () => {
		const shop = await testShop();

		const status = await shop.call(() => backupStatus(), {
			env: { BACKUPS: backupsBucket([new Date("2026-10-15T12:30:00Z")]) },
		});

		expect(status).toEqual({
			newest: { date: "2026-10-15", time: "13:30" },
			today: "2026-10-15",
			overdue: false,
		});
	});

	test("counts a Backup 27 hours old as overdue", async () => {
		const shop = await testShop();

		const status = await shop.call(() => backupStatus(), {
			env: { BACKUPS: backupsBucket([new Date("2026-10-14T10:30:00Z")]) },
		});

		expect(status).toEqual({
			newest: { date: "2026-10-14", time: "11:30" },
			today: "2026-10-15",
			overdue: true,
		});
	});

	test("counts Backups as overdue when there are none", async () => {
		const shop = await testShop();

		const status = await shop.call(() => backupStatus(), {
			env: { BACKUPS: backupsBucket([]) },
		});

		expect(status).toEqual({
			newest: null,
			today: "2026-10-15",
			overdue: true,
		});
	});

	test("counts Backups as overdue when the bucket can't be read", async () => {
		const shop = await testShop();

		const status = await shop.call(() => backupStatus(), {
			env: { BACKUPS: unreadableBackupsBucket() },
		});

		expect(status).toEqual({
			newest: null,
			today: "2026-10-15",
			overdue: true,
		});
	});
});
