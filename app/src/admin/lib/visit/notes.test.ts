import { describe, expect, test } from "vitest";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import { copy, found, visitAfterAll } from "#/admin/testing/visit";
import {
	confirmationOf,
	noteChangeProblem,
	notesListed,
	summaryOf,
	type VisitEvent,
	visitAfter,
} from "../visit";

/**
 * A note about the Member, as their page lists it: "Can rent Alien free, delete when taken. JT",
 * written on 12 March 2025 and never edited, unless given otherwise.
 */
function memberNote(id: number, fields: Partial<MemberNote> = {}): MemberNote {
	return {
		id,
		text: "Can rent Alien free, delete when taken. JT",
		writtenDate: "2025-03-12",
		editedDate: null,
		...fields,
	};
}

describe("a change to a note about the Member", () => {
	test("edited, is sent with the text Staff saw, even with nothing else to confirm", () => {
		const visit = visitAfterAll({
			type: "noteEdited",
			note: memberNote(7),
			text: "Can rent Alien free, delete when taken. JT\nEdit: rented it 24 Oct. JT",
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			noteChanges: [
				{
					noteId: 7,
					seenText: "Can rent Alien free, delete when taken. JT",
					newText:
						"Can rent Alien free, delete when taken. JT\nEdit: rented it 24 Oct. JT",
				},
			],
		});
	});

	test("deleted, is sent as a deletion, until Staff undo it", () => {
		const visit = visitAfterAll({ type: "noteDeleted", note: memberNote(7) });

		expect(confirmationOf(visit)?.noteChanges).toEqual([
			{
				noteId: 7,
				seenText: "Can rent Alien free, delete when taken. JT",
				newText: null,
			},
		]);
		expect(
			confirmationOf(
				visitAfter(visit, { type: "noteChangeUndone", noteId: 7 }),
			),
		).toBeNull();
	});

	test("edited again, is sent with the text last typed", () => {
		const visit = visitAfterAll(
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alein free" },
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alien free" },
		);

		expect(confirmationOf(visit)?.noteChanges).toEqual([
			{
				noteId: 7,
				seenText: "Can rent Alien free, delete when taken. JT",
				newText: "Can rent Alien free",
			},
		]);
	});

	test.each<[string, VisitEvent]>([
		[
			"edited again",
			{
				type: "noteEdited",
				note: memberNote(7, { text: "Changed on another till. AB" }),
				text: "Can rent Alien free",
			},
		],
		[
			"deleted",
			{
				type: "noteDeleted",
				note: memberNote(7, { text: "Changed on another till. AB" }),
			},
		],
	])("%s once the page has it as changed on another till since, still carries the text Staff first saw, so confirming refuses it rather than overwrite that", (_, event) => {
		const visit = visitAfterAll(
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alein free" },
			event,
		);

		expect(confirmationOf(visit)?.noteChanges).toMatchObject([
			{ noteId: 7, seenText: "Can rent Alien free, delete when taken. JT" },
		]);
	});

	test("deleted after it was edited, is sent as a deletion alone", () => {
		const visit = visitAfterAll(
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alien free" },
			{ type: "noteDeleted", note: memberNote(7) },
		);

		expect(confirmationOf(visit)?.noteChanges).toEqual([
			{
				noteId: 7,
				seenText: "Can rent Alien free, delete when taken. JT",
				newText: null,
			},
		]);
	});

	test.each([
		["as it is", "Can rent Alien free, delete when taken. JT"],
		[
			"and spaces, as it's saved trimmed",
			"Can rent Alien free, delete when taken. JT\n ",
		],
	])("edited back to its text %s, is no change, so there's nothing to confirm", (_, text) => {
		const visit = visitAfterAll(
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alien free" },
			{ type: "noteEdited", note: memberNote(7), text },
		);

		expect(visit.noteChanges).toEqual([]);
		expect(confirmationOf(visit)).toBeNull();
	});

	test.each([
		["nothing", ""],
		["only spaces", " \n "],
	])("edited to %s, keeps the visit from being confirmed, as it's deleted instead", (_, text) => {
		const visit = visitAfterAll(found(copy("1234-XA")), {
			type: "noteEdited",
			note: memberNote(7),
			text,
		});

		expect(visit.noteChanges.map(noteChangeProblem)).toEqual(["noText"]);
		expect(summaryOf(visit).ready).toBe(false);
		expect(confirmationOf(visit)).toBeNull();
	});

	test.each<[string, VisitEvent]>([
		[
			"edited",
			{ type: "noteEdited", note: memberNote(7), text: "Can rent Alien free" },
		],
		["deleted", { type: "noteDeleted", note: memberNote(7) }],
	])("%s, has nothing wrong with it", (_, event) => {
		expect(visitAfterAll(event).noteChanges.map(noteChangeProblem)).toEqual([
			null,
		]);
	});
});

describe("confirming note changes", () => {
	const bluRay = memberNote(8, {
		text: "Prefers Blu-ray. AB",
		writtenDate: "2026-10-01",
	});
	const typed = visitAfterAll(
		found(copy("1234-XA")),
		{ type: "noteDeleted", note: memberNote(7) },
		{
			type: "noteEdited",
			note: bluRay,
			text: "Prefers Blu-ray. Edit: or 4K. JB",
		},
		{ type: "confirming" },
	);

	test("recorded, clears them, which it sent", () => {
		const visit = visitAfter(typed, {
			type: "confirmed",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
		});

		expect(visit.noteChanges).toEqual([]);
	});

	test.each<[string, VisitEvent]>([
		[
			"an edit",
			{ type: "noteEdited", note: memberNote(9), text: "Typed late. JB" },
		],
		["a deletion", { type: "noteDeleted", note: memberNote(9) }],
		["an undo", { type: "noteChangeUndone", noteId: 7 }],
	])("under way, leaves them as they were sent, despite %s, so a confirm recorded clears only what it sent", (_, change) => {
		expect(visitAfter(typed, change)).toBe(typed);
	});

	test("refused, marks each refused one with why, and keeps the rest as they were, so the visit can't be confirmed until Staff undo it", () => {
		const visit = visitAfter(typed, {
			type: "refused",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [],
				noteChanges: [{ noteId: 8, refusal: { refused: "changed" } }],
			},
		});

		expect(visit.noteChanges).toEqual([
			{ note: memberNote(7), newText: null, refusal: null },
			{
				note: bluRay,
				newText: "Prefers Blu-ray. Edit: or 4K. JB",
				refusal: { refused: "changed" },
			},
		]);
		expect(summaryOf(visit)).toMatchObject({ anyRefused: true, ready: false });
		expect(
			summaryOf(visitAfter(visit, { type: "noteChangeUndone", noteId: 8 })),
		).toMatchObject({ anyRefused: false, ready: true });
	});
});

describe("what This visit lists of note changes", () => {
	test("is each change, in the order made, by the day its note was written, or that it isn't known, and not its text", () => {
		const visit = visitAfterAll(
			{ type: "noteDeleted", note: memberNote(7) },
			{
				type: "noteEdited",
				note: memberNote(8, { text: "Card lost.", writtenDate: null }),
				text: "Card lost. Edit: found it. JT",
			},
		);

		expect(summaryOf(visit).notesToChange).toEqual([
			{ noteId: 7, deleting: true, writtenDate: "2025-03-12" },
			{ noteId: 8, deleting: false, writtenDate: null },
		]);
	});
});

describe("the notes listed", () => {
	test("are the Member's, as their page has them, then any changed that have left it since, so what confirming said of them shows", () => {
		const gone = memberNote(7);
		const bluRay = memberNote(8, { text: "Prefers Blu-ray. AB" });
		const cardLost = memberNote(9, { text: "Card lost.", writtenDate: null });
		const visit = visitAfterAll(
			{ type: "noteDeleted", note: gone },
			{ type: "noteDeleted", note: bluRay },
		);

		expect(notesListed([bluRay, cardLost], visit)).toEqual([
			bluRay,
			cardLost,
			gone,
		]);
	});
});
