import { describe, expect, test } from "vitest";
import {
	copyOut,
	endedAsNeverReturned,
	movedDueDate,
	ticked,
	visitAfterAll,
} from "#/admin/testing/visit";
import {
	confirmationOf,
	dueDateMoveDraftOf,
	dueDateMoveProblem,
	summaryOf,
	toSettle,
	type Visit,
	visitAfter,
} from "../visit";

/** The Copy labels of a visit's due date moves, each with the day it's moved to, in order. */
function moves(visit: Visit): [string, string][] {
	return visit.dueDateMoves.map((move) => [move.copy.copyLabel, move.dueDate]);
}

describe("a Copy Out whose Due date Staff move", () => {
	test("is sent with its new Due date, even with nothing else to confirm, until Staff undo it", () => {
		const copy = copyOut("1234-XA");

		const moved = visitAfterAll(movedDueDate(copy, "2026-10-29"));
		const undone = visitAfter(moved, {
			type: "dueDateMoveUndone",
			copyLabel: "1234-XA",
		});

		expect(moved.dueDateMoves).toEqual([
			{ copy, dueDate: "2026-10-29", refusal: null },
		]);
		expect(confirmationOf(moved)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			dueDateMoves: [{ copyLabel: "1234-XA", dueDate: "2026-10-29" }],
			noteChanges: [],
		});
		expect(undone.dueDateMoves).toEqual([]);
		expect(summaryOf(undone).ready).toBe(false);
	});

	test("moved again stays where it was, on the day Staff chose last, and moved back to its own Due date isn't moved", () => {
		const visit = visitAfterAll(
			movedDueDate(copyOut("1234-XA"), "2026-10-29"),
			movedDueDate(copyOut("1234-XB"), "2026-10-30"),
			movedDueDate(copyOut("1234-XA"), "2026-11-05"),
		);
		const back = visitAfter(
			visit,
			movedDueDate(copyOut("1234-XA", { dueDate: "2026-10-20" }), "2026-10-20"),
		);

		expect(moves(visit)).toEqual([
			["1234-XA", "2026-11-05"],
			["1234-XB", "2026-10-30"],
		]);
		expect(moves(back)).toEqual([["1234-XB", "2026-10-30"]]);
	});

	test.each([
		["ticked back in", ticked(copyOut("1234-XA"))],
		["ended as Never returned", endedAsNeverReturned(copyOut("1234-XA"))],
	])("isn't moved once %s, and can't be moved while it is", (_, ending) => {
		const ended = visitAfterAll(
			movedDueDate(copyOut("1234-XA"), "2026-10-29"),
			movedDueDate(copyOut("1234-XB"), "2026-10-30"),
			ending,
		);
		const movedAgain = visitAfter(
			ended,
			movedDueDate(copyOut("1234-XA"), "2026-10-31"),
		);

		expect(moves(ended)).toEqual([["1234-XB", "2026-10-30"]]);
		expect(movedAgain).toEqual(ended);
	});

	test("is listed for Staff to settle, with the Due date it had", () => {
		const visit = visitAfterAll(
			movedDueDate(copyOut("1234-XA"), "2026-10-29"),
			movedDueDate(copyOut("1234-XB", { dueDate: null }), "2026-10-30"),
		);

		expect(toSettle(visit, { state: "clear", pence: 0 }).moveDueDates).toEqual([
			{
				titleName: "Imaginary Picture",
				copyLabel: "1234-XA",
				dueDate: "2026-10-12",
				newDueDate: "2026-10-29",
			},
			{
				titleName: "Imaginary Picture",
				copyLabel: "1234-XB",
				dueDate: null,
				newDueDate: "2026-10-30",
			},
		]);
	});
});

describe("a Due date typed in the Move due date dialog", () => {
	test.each([
		["today", "2026-10-15"],
		["a year from today", "2027-10-15"],
	])("can be %s", (_, dueDate) => {
		expect(dueDateMoveProblem(visitAfterAll(), dueDate)).toBeNull();
	});

	test.each([
		["blank", "", "noDueDate"],
		["before today", "2026-10-14", "dueBeforeToday"],
		["more than a year from today", "2027-10-16", "dueOverAYearAhead"],
	])("can't be %s", (_, dueDate, problem) => {
		expect(dueDateMoveProblem(visitAfterAll(), dueDate)).toBe(problem);
	});

	test.each([
		[
			"one loan period after its Due date, if that's today",
			"2026-10-15",
			"2026-10-22",
		],
		[
			"one loan period after its Due date, if that's to come",
			"2026-10-20",
			"2026-10-27",
		],
		[
			"one loan period after today, if it's Overdue",
			"2026-10-12",
			"2026-10-22",
		],
		["one loan period after today, if it has no Due date", null, "2026-10-22"],
	])("starts %s", (_, dueDate, starts) => {
		expect(
			dueDateMoveDraftOf(
				visitAfterAll(),
				copyOut("1234-XA", { dueDate, loanPeriodDays: 7 }),
			),
		).toBe(starts);
	});

	test("starts on the day it's moved to, once it's moved", () => {
		const copy = copyOut("1234-XA");

		expect(
			dueDateMoveDraftOf(visitAfterAll(movedDueDate(copy, "2026-11-01")), copy),
		).toBe("2026-11-01");
	});
});

describe("confirming due date moves", () => {
	test("refused, says why on each move refused, until Staff move it again", () => {
		const visit = visitAfterAll(
			movedDueDate(copyOut("1234-XA"), "2026-10-29"),
			movedDueDate(copyOut("1234-XB"), "2026-10-30"),
			{ type: "confirming" },
			{
				type: "refused",
				sent: { returns: [], neverReturned: [], rentals: [] },
				refusals: {
					returns: [],
					neverReturned: [],
					rentals: [],
					dueDateMoves: [
						{ copyLabel: "1234-XA", refusal: { refused: "notOut" } },
					],
					noteChanges: [],
				},
			},
		);
		const movedAgain = visitAfter(
			visit,
			movedDueDate(copyOut("1234-XA"), "2026-10-31"),
		);

		expect(
			visit.dueDateMoves.map((move) => [move.copy.copyLabel, move.refusal]),
		).toEqual([
			["1234-XA", { refused: "notOut" }],
			["1234-XB", null],
		]);
		expect(summaryOf(visit)).toMatchObject({ anyRefused: true, ready: false });
		expect(movedAgain.dueDateMoves[0]?.refusal).toBeNull();
	});

	test("holds them still while it's under way, and recorded, takes them off", () => {
		const confirming = visitAfterAll(
			movedDueDate(copyOut("1234-XA"), "2026-10-29"),
			{ type: "confirming" },
			movedDueDate(copyOut("1234-XB"), "2026-10-30"),
			{ type: "dueDateMoveUndone", copyLabel: "1234-XA" },
		);
		const confirmed = visitAfter(confirming, {
			type: "confirmed",
			sent: { returns: [], neverReturned: [], rentals: [] },
		});

		expect(moves(confirming)).toEqual([["1234-XA", "2026-10-29"]]);
		expect(confirmed.dueDateMoves).toEqual([]);
	});
});
