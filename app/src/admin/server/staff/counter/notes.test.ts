import { describe, expect, test } from "vitest";
import {
	type TestMember,
	type TestNote,
	type TestShop,
	testShop,
} from "#/admin/testing/shop";
import { confirmVisit } from "../counter";
import { memberPage } from "../members";

/** Member 4411, with notes written on 12 Mar 2025, 1 Oct 2026 and an unknown day. */
async function withNotes() {
	const shop = await testShop();
	const member = await shop.member({ member_number: 4411 });
	const older = await shop.note(
		{ member },
		{
			text: "Can rent Alien free, delete when taken. JT",
			created_at: new Date("2025-03-12T17:00:00Z"),
		},
	);
	const newer = await shop.note(
		{ member },
		{
			text: "Prefers Blu-ray. AB",
			created_at: new Date("2026-10-01T18:00:00+01:00"),
		},
	);
	const imported = await shop.note(
		{ member },
		{ text: "Card lost, new one given.", created_at: null },
	);
	return { shop, member, older, newer, imported };
}

describe("changing a Member's notes", () => {
	test("edited, has the text typed, trimmed, keeps the day it was written and its place, and shows the day it was edited", async () => {
		const { shop, older, newer, imported } = await withNotes();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: older.id,
							seenText: "Can rent Alien free, delete when taken. JT",
							newText:
								" Can rent Alien free, delete when taken. JT\nEdit: and Aliens. AB ",
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({ confirmed: true });
		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		expect(page?.notes).toEqual([
			{
				id: newer.id,
				text: "Prefers Blu-ray. AB",
				writtenDate: "2026-10-01",
				editedDate: null,
			},
			{
				id: older.id,
				text: "Can rent Alien free, delete when taken. JT\nEdit: and Aliens. AB",
				writtenDate: "2025-03-12",
				editedDate: "2026-10-15",
			},
			{
				id: imported.id,
				text: "Card lost, new one given.",
				writtenDate: null,
				editedDate: null,
			},
		]);
	});

	test("deleted, is gone", async () => {
		const { shop, older, newer, imported } = await withNotes();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: older.id,
							seenText: "Can rent Alien free, delete when taken. JT",
							newText: null,
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({ confirmed: true });
		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		expect(page?.notes.map((note) => note.id)).toEqual([newer.id, imported.id]);
	});

	test("imported, with no day written, can be edited, then deleted", async () => {
		const { shop, imported } = await withNotes();

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: imported.id,
							seenText: "Card lost, new one given.",
							newText: "Card lost, new one given. Edit: found it. JT",
						},
					],
				},
			}),
		);
		const edited = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: imported.id,
							seenText: "Card lost, new one given. Edit: found it. JT",
							newText: null,
						},
					],
				},
			}),
		);
		const deleted = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(edited?.notes.at(-1)).toEqual({
			id: imported.id,
			text: "Card lost, new one given. Edit: found it. JT",
			writtenDate: null,
			editedDate: "2026-10-15",
		});
		expect(deleted?.notes.map((note) => note.id)).not.toContain(imported.id);
	});

	test.each([
		["nothing", ""],
		["only spaces", " \n "],
	])("edited to %s is refused, pointing to Delete, and nothing of the visit is recorded", async (_, newText) => {
		const { shop, newer } = await withNotes();
		await shop.copy({ label: "1234-XA" });

		await expect(
			shop.call(() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						rentals: [
							{
								copyLabel: "1234-XA",
								rentalPricePence: 300,
								dueDate: "2026-10-22",
							},
						],
						noteChanges: [
							{ noteId: newer.id, seenText: "Prefers Blu-ray. AB", newText },
						],
					},
				}),
			),
		).rejects.toThrow("Type the note's new text, or delete the note.");
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [],
			notes: [{ id: newer.id, text: "Prefers Blu-ray. AB" }, {}, {}],
		});
	});

	test("are recorded with the rest of the visit: its Rentals, its money and its new note", async () => {
		const { shop, older, newer, imported } = await withNotes();
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 0,
							dueDate: "2026-10-22",
						},
					],
					payment: { amountPence: 500 },
					memberNote: "Asked about the director's cut. JB",
					noteChanges: [
						{
							noteId: older.id,
							seenText: "Can rent Alien free, delete when taken. JT",
							newText: null,
						},
						{
							noteId: newer.id,
							seenText: "Prefers Blu-ray. AB",
							newText: "Prefers Blu-ray. Edit: or 4K. JB",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "inCredit", pence: 500 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balanceEntries: [{ kind: "payment", amountPence: 500 }],
			copiesOut: [{ copyLabel: "1234-XA" }],
			notes: [
				{ text: "Asked about the director's cut. JB", editedDate: null },
				{
					id: newer.id,
					text: "Prefers Blu-ray. Edit: or 4K. JB",
					editedDate: "2026-10-15",
				},
				{ id: imported.id },
			],
		});
	});
});

describe("a note change refused", () => {
	test.each<
		[string, (shop: TestShop, member: TestMember) => Promise<TestNote>]
	>([
		[
			"deleted since",
			async (shop, member) => {
				const note = await shop.note(
					{ member },
					{ text: "Can rent Alien free, delete when taken. JT" },
				);
				await shop.call(() =>
					confirmVisit({
						data: {
							memberNumber: 4411,
							noteChanges: [
								{
									noteId: note.id,
									seenText: "Can rent Alien free, delete when taken. JT",
									newText: null,
								},
							],
						},
					}),
				);
				return note;
			},
		],
		[
			"another Member's",
			async (shop) =>
				shop.note(
					{ member: await shop.member({ member_number: 4412 }) },
					{ text: "Can rent Alien free, delete when taken. JT" },
				),
		],
		[
			"a Rental's",
			async (shop, member) =>
				shop.note(
					{ rental: await shop.rental(member, await shop.copy()) },
					{ text: "Can rent Alien free, delete when taken. JT" },
				),
		],
	])("as gone, when the note is %s", async (_, noteOf) => {
		const { shop, member } = await withNotes();
		const note = await noteOf(shop, member);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: note.id,
							seenText: "Can rent Alien free, delete when taken. JT",
							newText: "Can rent Alien free. JT",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [],
				dueDateMoves: [],
				noteChanges: [{ noteId: note.id, refusal: { refused: "gone" } }],
			},
		});
	});

	test("as changed, when the note was edited since", async () => {
		const { shop, newer } = await withNotes();
		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: newer.id,
							seenText: "Prefers Blu-ray. AB",
							newText: "Prefers Blu-ray. Edit: or 4K. AB",
						},
					],
				},
			}),
		);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					noteChanges: [
						{
							noteId: newer.id,
							seenText: "Prefers Blu-ray. AB",
							newText: null,
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [],
				dueDateMoves: [],
				noteChanges: [{ noteId: newer.id, refusal: { refused: "changed" } }],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			notes: [
				{ id: newer.id, text: "Prefers Blu-ray. Edit: or 4K. AB" },
				{},
				{},
			],
		});
	});

	test("records nothing of the visit", async () => {
		const { shop, older, newer, imported } = await withNotes();
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 0,
							dueDate: "2026-10-22",
						},
					],
					payment: { amountPence: 500 },
					memberNote: "Asked about the director's cut. JB",
					noteChanges: [
						{
							noteId: older.id,
							seenText: "Can rent Alien free, delete when taken. JT",
							newText: null,
						},
						{
							noteId: newer.id,
							seenText: "Prefers DVD. AB",
							newText: "Prefers DVD. Edit: no, Blu-ray. AB",
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({
			confirmed: false,
			refusals: {
				dueDateMoves: [],
				noteChanges: [{ noteId: newer.id, refusal: { refused: "changed" } }],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balanceEntries: [],
			copiesOut: [],
			notes: [{ id: newer.id }, { id: older.id }, { id: imported.id }],
		});
	});
});
