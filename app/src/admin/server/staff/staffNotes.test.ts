import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import {
	addStaffNote,
	deleteStaffNote,
	editStaffNote,
	staffNotes,
} from "./staffNotes";

describe("adding a Staff note", () => {
	test("lists it with its text and when it was written, in Bristol, never edited", async () => {
		const shop = await testShop();

		const added = await shop.call(() =>
			addStaffNote({ data: { text: "Back door sticks, give it a shove. AB" } }),
		);

		expect(await shop.call(() => staffNotes())).toEqual([
			{
				id: added.id,
				text: "Back door sticks, give it a shove. AB",
				written: { date: "2026-10-15", time: "14:30" },
				edited: null,
			},
		]);
	});

	test("lists it without spaces or new lines at either end", async () => {
		const shop = await testShop();

		await shop.call(() =>
			addStaffNote({ data: { text: "  \tKettle's fixed. CD \n" } }),
		);

		expect(await shop.call(() => staffNotes())).toMatchObject([
			{ text: "Kettle's fixed. CD" },
		]);
	});

	test.each([
		["no text", ""],
		["text of spaces", "   "],
		["text of tabs, new lines and non-breaking spaces", "\t\n "],
	])("refuses %s, adding nothing", async (_, text) => {
		const shop = await testShop();

		await expect(
			shop.call(() => addStaffNote({ data: { text } })),
		).rejects.toThrow();

		expect(await shop.call(() => staffNotes())).toEqual([]);
	});
});

test("the counter lists every Staff note, newest written first, in Bristol's time", async () => {
	const shop = await testShop();
	await shop.call(() => addStaffNote({ data: { text: "Tuesday's" } }), {
		now: new Date("2026-10-13T09:05:00+01:00"),
	});
	await shop.call(() => addStaffNote({ data: { text: "Thursday's" } }), {
		now: new Date("2026-10-15T14:30:00+01:00"),
	});
	await shop.call(
		() => addStaffNote({ data: { text: "Wednesday night's" } }),
		// 23:40 in Bristol, on summer time, though it's already Thursday in UTC+2.
		{ now: new Date("2026-10-14T22:40:00Z") },
	);

	expect(await shop.call(() => staffNotes())).toMatchObject([
		{ text: "Thursday's", written: { date: "2026-10-15", time: "14:30" } },
		{
			text: "Wednesday night's",
			written: { date: "2026-10-14", time: "23:40" },
		},
		{ text: "Tuesday's", written: { date: "2026-10-13", time: "09:05" } },
	]);
});

describe("editing a Staff note", () => {
	test("lists its new text in its place, with when it was written and when it was edited", async () => {
		const shop = await testShop();
		const tile = await shop.call(
			() => addStaffNote({ data: { text: "Kitchen step tile cracked. EF" } }),
			{ now: new Date("2026-10-13T10:00:00+01:00") },
		);
		await shop.call(
			() => addStaffNote({ data: { text: "Till roll in the drawer. GH" } }),
			{ now: new Date("2026-10-14T11:00:00+01:00") },
		);

		const edited = await shop.call(() =>
			editStaffNote({
				data: {
					id: tile.id,
					text: " Kitchen step tile cracked, taped up for now. EF ",
				},
			}),
		);

		expect(edited).toEqual({ edited: true });
		expect(await shop.call(() => staffNotes())).toMatchObject([
			{ text: "Till roll in the drawer. GH", edited: null },
			{
				id: tile.id,
				text: "Kitchen step tile cracked, taped up for now. EF",
				written: { date: "2026-10-13", time: "10:00" },
				edited: { date: "2026-10-15", time: "14:30" },
			},
		]);
	});

	test("refuses blank text, keeping what it said", async () => {
		const shop = await testShop();
		const note = await shop.call(() =>
			addStaffNote({ data: { text: "Kitchen step tile cracked. EF" } }),
		);

		await expect(
			shop.call(() => editStaffNote({ data: { id: note.id, text: " \t" } })),
		).rejects.toThrow();

		expect(await shop.call(() => staffNotes())).toMatchObject([
			{ text: "Kitchen step tile cracked. EF", edited: null },
		]);
	});

	test("says when the note has been deleted", async () => {
		const shop = await testShop();
		const note = await shop.call(() =>
			addStaffNote({ data: { text: "Kitchen step tile cracked. EF" } }),
		);
		await shop.call(() => deleteStaffNote({ data: { id: note.id } }));

		expect(
			await shop.call(() =>
				editStaffNote({ data: { id: note.id, text: "Fixed now. EF" } }),
			),
		).toEqual({ edited: false, reason: "noSuchStaffNote" });
		expect(await shop.call(() => staffNotes())).toEqual([]);
	});
});

describe("deleting a Staff note", () => {
	test("lists the others, without it", async () => {
		const shop = await testShop();
		const tile = await shop.call(() =>
			addStaffNote({ data: { text: "Kitchen step tile cracked. EF" } }),
		);
		const till = await shop.call(() =>
			addStaffNote({ data: { text: "Till roll in the drawer. GH" } }),
		);

		const deleted = await shop.call(() =>
			deleteStaffNote({ data: { id: tile.id } }),
		);

		expect(deleted).toEqual({ deleted: true });
		expect(await shop.call(() => staffNotes())).toMatchObject([
			{ id: till.id, text: "Till roll in the drawer. GH" },
		]);
	});

	test("says when the note has already been deleted", async () => {
		const shop = await testShop();
		const note = await shop.call(() =>
			addStaffNote({ data: { text: "Kitchen step tile cracked. EF" } }),
		);
		await shop.call(() => deleteStaffNote({ data: { id: note.id } }));

		expect(
			await shop.call(() => deleteStaffNote({ data: { id: note.id } })),
		).toEqual({ deleted: false, reason: "noSuchStaffNote" });
	});
});
