import { describe, expect, test } from "vitest";
import {
	copyOut,
	endedAsNeverReturned,
	returnLabels,
	ticked,
	visitAfterAll,
} from "#/admin/testing/visit";
import {
	confirmationOf,
	type NeverReturnedEnding,
	neverReturnedDraftOf,
	neverReturnedFrom,
	summaryOf,
	type Visit,
	visitAfter,
} from "../visit";

/** The Copy labels of a visit's Never returned endings, in order. */
function neverReturnedLabels(visit: Visit): string[] {
	return visit.neverReturned.map((ending) => ending.copy.copyLabel);
}

describe("a Copy Out whose Rental is ended as Never returned", () => {
	test("is sent with what Staff chose, even with nothing else to confirm, until Staff undo it", () => {
		const copy = copyOut("1234-XA");
		const ending: NeverReturnedEnding = {
			chargePence: 1_500,
			note: "Replacement. JB",
			copyState: "missing",
		};

		const ended = visitAfterAll(endedAsNeverReturned(copy, ending));
		const undone = visitAfter(ended, {
			type: "neverReturnedUndone",
			copyLabel: "1234-XA",
		});

		expect(ended.neverReturned).toEqual([{ copy, ...ending, refusal: null }]);
		expect(confirmationOf(ended)).toEqual({
			returns: [],
			neverReturned: [{ copyLabel: "1234-XA", ...ending }],
			rentals: [],
			dueDateMoves: [],
			noteChanges: [],
		});
		expect(undone.neverReturned).toEqual([]);
		expect(summaryOf(undone).ready).toBe(false);
	});

	test("takes the place of the Copy's return, as a return ticked takes its place", () => {
		const ended = visitAfterAll(
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XB")),
			endedAsNeverReturned(copyOut("1234-XA")),
		);
		const back = visitAfter(ended, ticked(copyOut("1234-XA")));

		expect(returnLabels(ended)).toEqual(["1234-XB"]);
		expect(neverReturnedLabels(ended)).toEqual(["1234-XA"]);
		expect(returnLabels(back)).toEqual(["1234-XB", "1234-XA"]);
		expect(neverReturnedLabels(back)).toEqual([]);
	});

	test("ended again, as when Staff change how, stays where it was, as they chose last", () => {
		const visit = visitAfterAll(
			endedAsNeverReturned(copyOut("1234-XA")),
			endedAsNeverReturned(copyOut("1234-XB")),
			endedAsNeverReturned(copyOut("1234-XA"), { chargePence: 500 }),
		);

		expect(
			visit.neverReturned.map((ending) => [
				ending.copy.copyLabel,
				ending.chargePence,
			]),
		).toEqual([
			["1234-XA", 500],
			["1234-XB", 0],
		]);
	});
});

describe("a Never returned ending typed in its dialog", () => {
	test.each([
		["a charge, with its note", "15", "Replacement. JB", 1_500],
		["a charge with no note", "£2.50", "", 250],
		["nothing to charge", "", "", 0],
		["a charge of £0", "0", "", 0],
	])("with %s is one, in pence", (_, charge, note, chargePence) => {
		expect(neverReturnedFrom({ charge, note, copyState: "stolen" })).toEqual({
			ending: { chargePence, note, copyState: "stolen" },
			problem: null,
		});
	});

	test.each([
		["a charge that isn't an amount", "fifteen", "", "notAnAmount"],
		["a negative charge", "-15", "", "notAnAmount"],
		[
			"a note but nothing to charge",
			"",
			"No charge, agreed with Dave. JB",
			"noAmount",
		],
		[
			"a note but a charge of £0",
			"0",
			"No charge, agreed with Dave. JB",
			"noAmount",
		],
	])("with %s isn't one, and says why", (_, charge, note, problem) => {
		expect(neverReturnedFrom({ charge, note, copyState: "retired" })).toEqual({
			ending: null,
			problem,
		});
	});

	test("starts Retired with nothing typed, or as the ending it changes", () => {
		expect(neverReturnedDraftOf(null)).toEqual({
			charge: "",
			note: "",
			copyState: "retired",
		});
		expect(
			neverReturnedDraftOf({
				chargePence: 1_500,
				note: "Replacement. JB",
				copyState: "missing",
			}),
		).toEqual({
			charge: "15.00",
			note: "Replacement. JB",
			copyState: "missing",
		});
		expect(
			neverReturnedDraftOf({ chargePence: 0, note: "", copyState: "stolen" }),
		).toEqual({ charge: "", note: "", copyState: "stolen" });
	});
});

describe("confirming Never returned endings", () => {
	test("refused, says why on each ending sent that was refused, even once Staff change how it ends, and leaves those ended since as they were", () => {
		const visit = visitAfterAll(
			endedAsNeverReturned(copyOut("1234-XA")),
			endedAsNeverReturned(copyOut("1234-XB")),
			{ type: "confirming" },
			// Ended while the confirm was under way.
			endedAsNeverReturned(copyOut("1234-XC")),
			{
				type: "refused",
				sent: {
					returns: [],
					neverReturned: ["1234-XA", "1234-XB"],
					rentals: [],
				},
				refusals: {
					returns: [],
					neverReturned: [
						{ copyLabel: "1234-XA", refusal: { refused: "notOut" } },
					],
					rentals: [],
					dueDateMoves: [],
					noteChanges: [],
				},
			},
			endedAsNeverReturned(copyOut("1234-XA"), { chargePence: 500 }),
		);

		expect(
			visit.neverReturned.map((ending) => [
				ending.copy.copyLabel,
				ending.refusal,
			]),
		).toEqual([
			["1234-XA", { refused: "notOut" }],
			["1234-XB", null],
			["1234-XC", null],
		]);
		expect(summaryOf(visit)).toMatchObject({ anyRefused: true, ready: false });
	});

	test("recorded, takes the endings sent off, and keeps those ended since for the next confirm", () => {
		const visit = visitAfterAll(
			endedAsNeverReturned(copyOut("1234-XA")),
			{ type: "confirming" },
			endedAsNeverReturned(copyOut("1234-XB")),
			{
				type: "confirmed",
				sent: { returns: [], neverReturned: ["1234-XA"], rentals: [] },
			},
		);

		expect(neverReturnedLabels(visit)).toEqual(["1234-XB"]);
	});
});
