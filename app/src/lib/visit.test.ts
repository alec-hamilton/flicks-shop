import { describe, expect, test } from "vitest";
import type { Balance } from "#/lib/balance";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import {
	adjustmentFrom,
	amountToPay,
	balanceAfter,
	confirmationOf,
	copiesListed,
	draftOf,
	dueDateProblem,
	type Line,
	lineRefusal,
	type NeverReturnedEnding,
	neverReturnedDraftOf,
	neverReturnedFrom,
	type Return,
	type ReturnChange,
	returnedDateProblem,
	returnFee,
	summaryOf,
	toSettle,
	type Visit,
	type VisitEvent,
	type VisitStatus,
	visitAfter,
	visitOn,
} from "./visit";

/** The visit after each of these happens to a new one today, in turn. */
function visitAfterAll(...events: VisitEvent[]): Visit {
	return events.reduce(visitAfter, visitOn(today));
}

/** A Copy as the label box finds it: in stock, £3 and due back on 22 October unless given otherwise. */
function copy(copyLabel: string, fields: Partial<RentalLine> = {}): LabelFound {
	return {
		found: "copy",
		line: {
			copyLabel,
			titleNumber: 1234,
			titleName: "Imaginary Picture",
			format: "DVD",
			rentalPricePence: 300,
			dueDate: "2026-10-22",
			refusal: null,
			...fields,
		},
	};
}

/** A label no Copy has, whose Title number names no Title. */
function noCopy(copyLabel: string): LabelFound {
	return { found: "none", copyLabel, title: null };
}

function found(...labels: LabelFound[]): VisitEvent {
	return { type: "found", labels };
}

/**
 * Out to Member 4412 since 10 October, due back on the 12th at £2 a day overdue: three days
 * Overdue today, the 15th.
 */
const outToSomeoneElse: Refusal = {
	refused: "out",
	member: { memberNumber: 4412, forenames: "Alex", surname: "Madeupson" },
	outDate: "2026-10-10",
	dueDate: "2026-10-12",
	overdueRatePence: 200,
};

const damaged: Refusal = { refused: "notInStock", copyState: "Damaged" };

/**
 * A Copy the Member has Out, as their page lists it: out on 5 October, due back on the 12th, at
 * £2 a day overdue, unless given otherwise. Today, the 15th, it's three days Overdue.
 */
function copyOut(copyLabel: string, fields: Partial<CopyOut> = {}): CopyOut {
	return {
		titleNumber: 1234,
		titleName: "Imaginary Picture",
		copyLabel,
		outDate: "2026-10-05",
		dueDate: "2026-10-12",
		overdueRatePence: 200,
		overdue: { days: 3, feePence: 400 },
		...fields,
	};
}

const today = "2026-10-15";

function ticked(copy: CopyOut, returnedDate = today): VisitEvent {
	return { type: "returnTicked", copy, returnedDate };
}

/** The Copy labels of a visit's returns, in order. */
function returnLabels(visit: Visit): string[] {
	return visit.returns.map((ret) => ret.copy.copyLabel);
}

/** The Copy labels of a visit's Never returned endings, in order. */
function neverReturnedLabels(visit: Visit): string[] {
	return visit.neverReturned.map((ending) => ending.copy.copyLabel);
}

/** The Copy labels of a visit's lines, in order. */
function lineLabels(visit: Visit): string[] {
	return visit.lines.map((line) => line.copy.copyLabel);
}

describe("finding labels", () => {
	test("adds each Copy found as a line, at its price in pounds and its Due date, in the order found", () => {
		const visit = visitAfterAll(
			found(
				copy("1234-XA", { rentalPricePence: 400, dueDate: "2026-10-18" }),
				copy("21001-A", { rentalPricePence: 0 }),
			),
		);

		expect(
			visit.lines.map((line) => [
				line.copy.copyLabel,
				line.price,
				line.dueDate,
				line.refusal,
			]),
		).toEqual([
			["1234-XA", "4.00", "2026-10-18", null],
			["21001-A", "0.00", "2026-10-22", null],
		]);
	});

	test("adds a Copy already in the visit only once, where it was first added", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			found(copy("1234-XB"), copy("1234-XC")),
		);

		expect(lineLabels(visit)).toEqual(["1234-XA", "1234-XB", "1234-XC"]);
	});

	test("keeps why a Copy found can't go out on its line", () => {
		const visit = visitAfterAll(found(copy("1234-XA", { refusal: damaged })));

		expect(visit.lines[0]?.refusal).toEqual(damaged);
	});

	test("lists each label no Copy has once, however often it's typed", () => {
		const visit = visitAfterAll(
			found(noCopy("1234-XQ"), noCopy("9999-XA")),
			found(noCopy("1234-XQ")),
		);

		expect(visit.notFound.map((label) => label.copyLabel)).toEqual([
			"9999-XA",
			"1234-XQ",
		]);
	});

	test("stops listing a label no Copy had once a Copy is found by it", () => {
		const visit = visitAfterAll(
			found(noCopy("1234-XQ"), noCopy("9999-XA")),
			found(copy("9999-XA")),
		);

		expect(visit.notFound.map((label) => label.copyLabel)).toEqual(["1234-XQ"]);
		expect(lineLabels(visit)).toEqual(["9999-XA"]);
	});
});

describe("a line", () => {
	test("takes the price and Due date Staff change it to", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			{ type: "lineChanged", copyLabel: "1234-XA", change: { price: "0" } },
			{
				type: "lineChanged",
				copyLabel: "1234-XA",
				change: { dueDate: "2026-10-29" },
			},
		);

		expect(
			visit.lines.map((line) => [
				line.copy.copyLabel,
				line.price,
				line.dueDate,
			]),
		).toEqual([
			["1234-XA", "0", "2026-10-29"],
			["1234-XB", "3.00", "2026-10-22"],
		]);
	});

	test("starts with no note, and takes the note Staff type", () => {
		const visit = visitAfterAll(found(copy("1234-XA"), copy("1234-XB")), {
			type: "lineChanged",
			copyLabel: "1234-XB",
			change: { note: "Case cracked. JB" },
		});

		expect(visit.lines.map((line) => line.note)).toEqual([
			"",
			"Case cracked. JB",
		]);
	});

	/** A visit whose line for 1234-XA confirming refused, as due before today. */
	const dueBeforeToday: VisitEvent[] = [
		found(copy("1234-XA")),
		{ type: "confirming" },
		{
			type: "refused",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [
					{ copyLabel: "1234-XA", refusal: { refused: "dueBeforeToday" } },
				],
			},
		},
	];

	/** A visit whose line for 1234-XA confirming refused, as due over a year ahead. */
	const dueOverAYearAhead: VisitEvent[] = [
		found(copy("1234-XA")),
		{ type: "confirming" },
		{
			type: "refused",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [
					{ copyLabel: "1234-XA", refusal: { refused: "dueOverAYearAhead" } },
				],
			},
		},
	];

	test.each([
		[
			"a new Due date clears being due before today",
			dueBeforeToday,
			{ dueDate: "2026-10-23" },
			null,
		],
		[
			"a new Due date clears being due over a year ahead",
			dueOverAYearAhead,
			{ dueDate: "2026-10-23" },
			null,
		],
		[
			"a new price leaves it due before today",
			dueBeforeToday,
			{ price: "2.00" },
			{ refused: "dueBeforeToday" },
		],
		[
			"a new Due date leaves its Copy Out to someone else",
			[found(copy("1234-XA", { refusal: outToSomeoneElse }))],
			{ dueDate: "2026-10-23" },
			outToSomeoneElse,
		],
		[
			"a new Due date leaves its Copy not in stock",
			[found(copy("1234-XA", { refusal: damaged }))],
			{ dueDate: "2026-10-23" },
			damaged,
		],
	] as const)("refused: %s", (_, before, change, refusal) => {
		const visit = visitAfterAll(...before, {
			type: "lineChanged",
			copyLabel: "1234-XA",
			change,
		});

		expect(visit.lines[0]?.refusal).toEqual(refusal);
	});

	test("goes when Staff remove it, as does a label no Copy has when they dismiss it", () => {
		const visit = visitAfterAll(
			found(
				copy("1234-XA"),
				copy("1234-XB"),
				noCopy("1234-XQ"),
				noCopy("9999-XA"),
			),
			{ type: "lineRemoved", copyLabel: "1234-XA" },
			{ type: "labelDismissed", copyLabel: "1234-XQ" },
		);

		expect(lineLabels(visit)).toEqual(["1234-XB"]);
		expect(visit.notFound.map((label) => label.copyLabel)).toEqual(["9999-XA"]);
	});
});

describe("a Copy Out ticked back in", () => {
	test("is returned today, with the Overdue fee the rule gives, no note, and nothing refused", () => {
		const copy = copyOut("1234-XA");

		const visit = visitAfterAll(ticked(copy));

		expect(visit.returns).toEqual([
			{
				copy,
				otherMember: null,
				returnedDate: today,
				fee: null,
				note: "",
				refusal: null,
			},
		]);
	});

	test("is returned once, however often it's ticked, and not at all once unticked", () => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XB")),
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XC")),
			{ type: "returnUnticked", copyLabel: "1234-XB" },
		);

		expect(returnLabels(visit)).toEqual(["1234-XA", "1234-XC"]);
	});
});

/**
 * Ends a Copy Out's Rental as Never returned: its Copy Retired, with nothing charged, unless given
 * otherwise.
 */
function endedAsNeverReturned(
	copy: CopyOut,
	ending: Partial<NeverReturnedEnding> = {},
): VisitEvent {
	return {
		type: "endedAsNeverReturned",
		copy,
		ending: { chargePence: 0, note: "", copyState: "retired", ...ending },
	};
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

describe("a return's Overdue fee", () => {
	/** The fee of the visit's first return. */
	function feeOf(visit: Visit) {
		const [ret] = visit.returns;
		return ret && returnFee(ret);
	}

	const changed = (change: ReturnChange): VisitEvent => ({
		type: "returnChanged",
		copyLabel: "1234-XA",
		change,
	});

	test("is the one the rule gives on its return day, today", () => {
		expect(feeOf(visitAfterAll(ticked(copyOut("1234-XA"))))).toEqual({
			overdue: { days: 3, feePence: 400 },
			fee: "4.00",
			feePence: 400,
		});
	});

	test.each([
		["two days Overdue", "2026-10-14", { days: 2, feePence: 200 }, "2.00", 200],
		["one day Overdue", "2026-10-13", { days: 1, feePence: 0 }, "0.00", 0],
		["on its Due date", "2026-10-12", null, "0.00", 0],
	])("is the one the rule gives on an earlier return day, %s", (_, returnedDate, overdue, fee, feePence) => {
		expect(
			feeOf(
				visitAfterAll(ticked(copyOut("1234-XA")), changed({ returnedDate })),
			),
		).toEqual({ overdue, fee, feePence });
	});

	test("is as typed, whatever the return day", () => {
		expect(
			feeOf(
				visitAfterAll(
					ticked(copyOut("1234-XA")),
					changed({ fee: "1.50" }),
					changed({ returnedDate: "2026-10-14" }),
				),
			),
		).toEqual({
			overdue: { days: 2, feePence: 200 },
			fee: "1.50",
			feePence: 150,
		});
	});

	test("waived, is nothing", () => {
		expect(
			feeOf(visitAfterAll(ticked(copyOut("1234-XA")), changed({ fee: "0" }))),
		).toMatchObject({ fee: "0", feePence: 0 });
	});

	test("typed as something that isn't an amount, isn't one", () => {
		expect(
			feeOf(
				visitAfterAll(ticked(copyOut("1234-XA")), changed({ fee: "four" })),
			),
		).toMatchObject({ fee: "four", feePence: null });
	});

	test("with no return day, as when its box is cleared, is nothing until one is set", () => {
		expect(
			feeOf(
				visitAfterAll(
					ticked(copyOut("1234-XA")),
					changed({ returnedDate: "" }),
				),
			),
		).toEqual({ overdue: null, fee: "0.00", feePence: 0 });
	});
});

describe("a return's day", () => {
	const changed = (returnedDate: string): VisitEvent => ({
		type: "returnChanged",
		copyLabel: "1234-XA",
		change: { returnedDate },
	});

	/** Each return's problem with its day. */
	function problemsOf(visit: Visit) {
		return visit.returns.map((ret) => returnedDateProblem(visit, ret));
	}

	test.each([
		["the day its Copy went out", "2026-10-05"],
		["an earlier day", "2026-10-10"],
		["today", "2026-10-15"],
	])("on %s is no problem", (_, returnedDate) => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			changed(returnedDate),
		);

		expect(problemsOf(visit)).toEqual([null]);
		expect(summaryOf(visit).ready).toBe(true);
	});

	test.each([
		["blank, as when its box is cleared,", "", "noReturnedDate"],
		["before the day its Copy went out", "2026-10-04", "returnBeforeOut"],
		["after today", "2026-10-16", "returnAfterToday"],
	])("%s is a problem, and the visit can't be confirmed until Staff change it", (_, returnedDate, problem) => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			changed(returnedDate),
		);
		const fixed = visitAfter(visit, changed(today));

		expect(problemsOf(visit)).toEqual([problem]);
		expect(summaryOf(visit).ready).toBe(false);
		expect(confirmationOf(visit)).toBeNull();
		expect(problemsOf(fixed)).toEqual([null]);
		expect(summaryOf(fixed).ready).toBe(true);
	});
});

describe("a line's Due date", () => {
	const changed = (dueDate: string): VisitEvent => ({
		type: "lineChanged",
		copyLabel: "1234-XA",
		change: { dueDate },
	});

	/** Each line's problem with its Due date. */
	function problemsOf(visit: Visit) {
		return visit.lines.map((line) => dueDateProblem(visit, line));
	}

	test.each([
		["today", "2026-10-15"],
		["a year from today, as long as the longest loan period", "2027-10-15"],
	])("on %s is no problem", (_, dueDate) => {
		const visit = visitAfterAll(found(copy("1234-XA")), changed(dueDate));

		expect(problemsOf(visit)).toEqual([null]);
		expect(summaryOf(visit).ready).toBe(true);
	});

	test.each([
		["blank, as when its box is cleared,", "", "noDueDate"],
		["before today", "2026-10-14", "dueBeforeToday"],
		[
			"more than a year from today, as a typo in its year would be,",
			"2027-10-16",
			"dueOverAYearAhead",
		],
	])("%s is a problem, and the visit can't be confirmed until Staff change it", (_, dueDate, problem) => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			changed(dueDate),
		);
		const fixed = visitAfter(visit, changed("2026-10-22"));

		expect(problemsOf(visit)).toEqual([problem, null]);
		expect(summaryOf(visit).ready).toBe(false);
		expect(confirmationOf(visit)).toBeNull();
		expect(problemsOf(fixed)).toEqual([null, null]);
		expect(summaryOf(fixed).ready).toBe(true);
	});
});

describe("confirming", () => {
	test("refused, says why on each line sent that was refused, clears it from those that weren't, and leaves lines added since as they were", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			{ type: "confirming" },
			// Typed while the confirm was under way.
			found(copy("1234-XC", { refusal: damaged })),
			{
				type: "refused",
				sent: {
					returns: [],
					neverReturned: [],
					rentals: ["1234-XA", "1234-XB"],
				},
				refusals: {
					returns: [],
					neverReturned: [],
					rentals: [{ copyLabel: "1234-XB", refusal: outToSomeoneElse }],
				},
			},
		);

		expect(
			visit.lines.map((line) => [line.copy.copyLabel, line.refusal]),
		).toEqual([
			["1234-XA", null],
			["1234-XB", outToSomeoneElse],
			["1234-XC", damaged],
		]);
		expect(visit.status).toEqual({ is: "open" });
	});

	test("recorded, takes the lines sent off, keeps lines added since for the next confirm, clears the labels no Copy has, and is open again", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB"), noCopy("1234-XQ")),
			{ type: "confirming" },
			// Typed while the confirm was under way.
			found(copy("1234-XC")),
			{
				type: "confirmed",
				sent: {
					returns: [],
					neverReturned: [],
					rentals: ["1234-XA", "1234-XB"],
				},
			},
		);

		expect(lineLabels(visit)).toEqual(["1234-XC"]);
		expect(visit.notFound).toEqual([]);
		expect(visit.status).toEqual({ is: "open" });
	});
});

describe("confirming returns", () => {
	test("refused, says why on each return sent that was refused, clears it from those that weren't, and leaves returns ticked since as they were", () => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XB")),
			{ type: "confirming" },
			{
				type: "refused",
				sent: {
					returns: ["1234-XA", "1234-XB"],
					neverReturned: [],
					rentals: [],
				},
				refusals: {
					returns: [{ copyLabel: "1234-XA", refusal: { refused: "notOut" } }],
					neverReturned: [],
					rentals: [],
				},
			},
			{
				type: "returnChanged",
				copyLabel: "1234-XB",
				change: { returnedDate: "2026-10-01" },
			},
			{ type: "confirming" },
			// Ticked while the confirm was under way.
			ticked(copyOut("1234-XC")),
			{
				type: "refused",
				sent: {
					returns: ["1234-XA", "1234-XB"],
					neverReturned: [],
					rentals: [],
				},
				refusals: {
					returns: [
						{ copyLabel: "1234-XB", refusal: { refused: "returnBeforeOut" } },
					],
					neverReturned: [],
					rentals: [],
				},
			},
		);

		expect(
			visit.returns.map((ret) => [ret.copy.copyLabel, ret.refusal]),
		).toEqual([
			["1234-XA", null],
			["1234-XB", { refused: "returnBeforeOut" }],
			["1234-XC", null],
		]);
		expect(visit.status).toEqual({ is: "open" });
	});

	test("recorded, takes the returns and lines sent off, and keeps those added since for the next confirm", () => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XB")),
			found(copy("1234-XD")),
			{ type: "confirming" },
			ticked(copyOut("1234-XC")),
			{
				type: "confirmed",
				sent: {
					returns: ["1234-XA", "1234-XB"],
					neverReturned: [],
					rentals: ["1234-XD"],
				},
			},
		);

		expect(returnLabels(visit)).toEqual(["1234-XC"]);
		expect(lineLabels(visit)).toEqual([]);
		expect(visit.status).toEqual({ is: "open" });
	});

	test.each([
		[
			"a new return day clears being before the day it went out",
			{ refused: "returnBeforeOut" },
			{ returnedDate: "2026-10-06" },
			null,
		],
		[
			"a new return day clears being after today",
			{ refused: "returnAfterToday" },
			{ returnedDate: "2026-10-15" },
			null,
		],
		[
			"a new fee leaves it before the day it went out",
			{ refused: "returnBeforeOut" },
			{ fee: "1.00" },
			{ refused: "returnBeforeOut" },
		],
		[
			"a new return day leaves it not Out",
			{ refused: "notOut" },
			{ returnedDate: "2026-10-14" },
			{ refused: "notOut" },
		],
	] as const)("refused: %s", (_, refusal, change, after) => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			{ type: "confirming" },
			{
				type: "refused",
				sent: { returns: ["1234-XA"], neverReturned: [], rentals: [] },
				refusals: {
					returns: [{ copyLabel: "1234-XA", refusal }],
					neverReturned: [],
					rentals: [],
				},
			},
			{ type: "returnChanged", copyLabel: "1234-XA", change },
		);

		expect(visit.returns[0]?.refusal).toEqual(after);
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

describe("the visit's status", () => {
	test("starts open", () => {
		expect(visitOn(today).status).toEqual({ is: "open" });
	});

	test.each<[string, VisitEvent[], VisitStatus]>([
		[
			"a confirm recorded leaves it open, as Staff are told what it recorded apart from it",
			[
				found(copy("1234-XA")),
				{ type: "confirming" },
				{
					type: "confirmed",
					sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
				},
			],
			{ is: "open" },
		],
		[
			"a confirm that failed for a reason nobody planned for leaves it open to confirm again, as the error toast tells Staff",
			[
				found(copy("1234-XA")),
				{ type: "confirming" },
				{ type: "confirmFailed" },
			],
			{ is: "open" },
		],
		[
			"what failed replaces what was there",
			[
				found(copy("1234-XA")),
				{ type: "failed", problem: "No Copy has label 1234-XA any more." },
			],
			{ is: "failed", problem: "No Copy has label 1234-XA any more." },
		],
		[
			"labels found clear what failed",
			[
				{ type: "failed", problem: "No Copy has label 1234-XA any more." },
				found(copy("1234-XA")),
			],
			{ is: "open" },
		],
		[
			"labels found leave a confirm under way",
			[found(copy("1234-XA")), { type: "confirming" }, found(copy("1234-XB"))],
			{ is: "confirming" },
		],
	])("shows one thing at a time: %s", (_, events, status) => {
		expect(visitAfterAll(...events).status).toEqual(status);
	});
});

describe("what a visit comes to", () => {
	/**
	 * Lines at £3.00, £4.50 typed with its £, a price that isn't one, and a refused line at
	 * £3.00.
	 */
	const lines = visitAfterAll(
		found(
			copy("1234-XA"),
			copy("1234-XB"),
			copy("1234-XC"),
			copy("1234-XD", { refusal: damaged }),
		),
		{ type: "lineChanged", copyLabel: "1234-XB", change: { price: "£4.50" } },
		{ type: "lineChanged", copyLabel: "1234-XC", change: { price: "four" } },
	).lines;

	/**
	 * Returns with Overdue fees of £4.00 by the rule, £1.50 typed and one that isn't an amount,
	 * and a refused return with £4.00 by the rule.
	 */
	const returns = visitAfterAll(
		ticked(copyOut("1234-XE")),
		ticked(copyOut("1234-XF")),
		ticked(copyOut("1234-XG")),
		ticked(copyOut("1234-XH")),
		{ type: "returnChanged", copyLabel: "1234-XF", change: { fee: "1.50" } },
		{ type: "returnChanged", copyLabel: "1234-XG", change: { fee: "four" } },
		{ type: "confirming" },
		{
			type: "refused",
			sent: { returns: ["1234-XH"], neverReturned: [], rentals: [] },
			refusals: {
				returns: [{ copyLabel: "1234-XH", refusal: { refused: "notOut" } }],
				neverReturned: [],
				rentals: [],
			},
		},
	).returns;

	/** A visit with these returns and lines, of those above. */
	function visitWith(
		someReturns: (Return | undefined)[],
		someLines: (Line | undefined)[] = [],
	): Visit {
		return {
			...visitOn(today),
			returns: someReturns.filter((ret) => ret !== undefined),
			lines: someLines.filter((line) => line !== undefined),
		};
	}

	test("totals the Overdue fees of the returns that can be booked in, and the prices typed of the lines that can go out, apart and together", () => {
		expect(summaryOf(visitWith(returns, lines))).toMatchObject({
			feesPence: 550,
			pricesPence: 750,
			totalPence: 550 + 750,
		});
	});

	test("adds the charges for the Rentals ended as Never returned that can be ended", () => {
		const visit = visitAfterAll(
			endedAsNeverReturned(copyOut("1234-XA"), { chargePence: 1_500 }),
			endedAsNeverReturned(copyOut("1234-XB"), { chargePence: 700 }),
			{ type: "confirming" },
			{
				type: "refused",
				sent: { returns: [], neverReturned: ["1234-XB"], rentals: [] },
				refusals: {
					returns: [],
					neverReturned: [
						{ copyLabel: "1234-XB", refusal: { refused: "notOut" } },
					],
					rentals: [],
				},
			},
			// £4.00 by the rule, and £3.00.
			ticked(copyOut("1234-XC")),
			found(copy("1234-XD")),
		);

		expect(summaryOf(visit)).toMatchObject({
			neverReturnedPence: 1_500,
			totalPence: 400 + 1_500 + 300,
		});
	});

	test("says whether any return or line was refused", () => {
		expect(summaryOf(visitWith(returns, lines)).anyRefused).toBe(true);
		expect(summaryOf(visitWith(returns)).anyRefused).toBe(true);
		expect(summaryOf(visitWith([], lines)).anyRefused).toBe(true);
		expect(
			summaryOf(visitWith(returns.slice(0, 3), lines.slice(0, 3))).anyRefused,
		).toBe(false);
	});

	test.each([
		["returns", returns.slice(0, 2), []],
		["lines", [], lines.slice(0, 2)],
		["both", returns.slice(0, 2), lines.slice(0, 2)],
	])("can be confirmed with %s, when each return can be booked in on a day for a fee, and each line can go out at a price on a day", (_, someReturns, someLines) => {
		expect(summaryOf(visitWith(someReturns, someLines)).ready).toBe(true);
	});

	test.each([
		["nothing", [], []],
		["a refused line", [], [lines[0], lines[3]]],
		["a price that isn't one", [], [lines[0], lines[2]]],
		[
			"a line with no Due date",
			[],
			[lines[0], lines[1] && { ...lines[1], dueDate: "" }],
		],
		["a refused return", [returns[0], returns[3]], []],
		["a fee that isn't one", [returns[0], returns[2]], []],
		[
			"a return with no return day",
			[returns[0], returns[1] && { ...returns[1], returnedDate: "" }],
			[],
		],
	])("can't be confirmed with %s", (_, someReturns, someLines) => {
		expect(summaryOf(visitWith(someReturns, someLines)).ready).toBe(false);
	});
});

describe("a line for a Copy the Member has Out", () => {
	const outToThisMember: Refusal = {
		refused: "out",
		member: { memberNumber: 4411, forenames: "Robin", surname: "Testerton" },
		outDate: "2026-10-05",
		dueDate: "2026-10-12",
		overdueRatePence: 200,
	};

	test("is refused until its Copy is ticked back in, and can go out again once it is", () => {
		const before = visitAfterAll(
			found(copy("1234-XA", { refusal: outToThisMember })),
		);
		const after = visitAfter(before, ticked(copyOut("1234-XA")));

		expect(before.lines.map((line) => lineRefusal(before, line))).toEqual([
			outToThisMember,
		]);
		expect(summaryOf(before)).toMatchObject({ anyRefused: true, ready: false });
		expect(after.lines.map((line) => lineRefusal(after, line))).toEqual([null]);
		expect(summaryOf(after)).toMatchObject({
			feesPence: 400,
			pricesPence: 300,
			totalPence: 400 + 300,
			anyRefused: false,
			ready: true,
		});
	});

	test("stays refused when its Rental is ended as Never returned instead, as that retires the Copy", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA", { refusal: outToThisMember })),
			endedAsNeverReturned(copyOut("1234-XA")),
		);

		expect(visit.lines.map((line) => lineRefusal(visit, line))).toEqual([
			outToThisMember,
		]);
	});

	test("Out to someone else stays refused, whatever's ticked back in", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA", { refusal: outToSomeoneElse })),
			ticked(copyOut("1234-XB")),
		);

		expect(visit.lines.map((line) => lineRefusal(visit, line))).toEqual([
			outToSomeoneElse,
		]);
	});
});

describe("a line for a Copy Out to another Member", () => {
	const refused = found(copy("1234-XA", { refusal: outToSomeoneElse }));
	const bookedIn: VisitEvent = {
		type: "bookedInFromOtherMember",
		copyLabel: "1234-XA",
		returnedDate: today,
	};

	test("booked in from them, is returned today on their Rental, with the Overdue fee the rule gives, and can go out", () => {
		const visit = visitAfterAll(refused, bookedIn);

		expect(visit.returns).toEqual([
			{
				copy: {
					titleNumber: 1234,
					titleName: "Imaginary Picture",
					copyLabel: "1234-XA",
					outDate: "2026-10-10",
					dueDate: "2026-10-12",
					overdueRatePence: 200,
					overdue: { days: 3, feePence: 400 },
				},
				otherMember: {
					memberNumber: 4412,
					forenames: "Alex",
					surname: "Madeupson",
				},
				returnedDate: today,
				fee: null,
				note: "",
				refusal: null,
			},
		]);
		expect(visit.returns.map((ret) => returnFee(ret).feePence)).toEqual([400]);
		expect(visit.lines.map((line) => lineRefusal(visit, line))).toEqual([null]);
		expect(summaryOf(visit)).toMatchObject({ anyRefused: false, ready: true });
	});

	test("booked in from them, has its Overdue fee on their Balance, apart from what this Member's visit comes to, pays and leaves them with", () => {
		const visit = visitAfterAll(
			refused,
			bookedIn,
			// £4.00 by the rule, on this Member's Balance.
			ticked(copyOut("1234-XB")),
		);
		const owingOne: Balance = { state: "owing", pence: 100 };

		expect(summaryOf(visit)).toMatchObject({
			feesPence: 400,
			otherMembersFeesPence: 400,
			pricesPence: 300,
			totalPence: 400 + 300,
		});
		expect(amountToPay(visit, owingOne)).toBe(100 + 400 + 300);
		expect(balanceAfter(visit, owingOne)).toEqual({
			state: "owing",
			pence: 100 + 400 + 300,
		});
	});

	test("booked in from them, is sent as their return, before the line that rents it", () => {
		const visit = visitAfterAll(refused, bookedIn, {
			type: "returnChanged",
			copyLabel: "1234-XA",
			change: { fee: "1.00", note: "Found on the shelf. JB" },
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [
				{
					copyLabel: "1234-XA",
					returnedDate: today,
					overdueFeePence: 100,
					note: "Found on the shelf. JB",
					otherMemberNumber: 4412,
				},
			],
			neverReturned: [],
			rentals: [
				{
					copyLabel: "1234-XA",
					rentalPricePence: 300,
					dueDate: "2026-10-22",
					note: "",
				},
			],
		});
	});

	test("unticked once booked in from them, is refused again as Out to them", () => {
		const visit = visitAfterAll(refused, bookedIn, {
			type: "returnUnticked",
			copyLabel: "1234-XA",
		});

		expect(visit.returns).toEqual([]);
		expect(visit.lines.map((line) => lineRefusal(visit, line))).toEqual([
			outToSomeoneElse,
		]);
	});
});

describe("a line for a Copy not in stock", () => {
	test("put back in stock, can go out, though one Out stays refused", () => {
		const visit = visitAfterAll(
			found(
				copy("1234-XA", { refusal: damaged }),
				copy("1234-XB", { refusal: outToSomeoneElse }),
			),
			{ type: "putInStock", copyLabel: "1234-XA" },
			{ type: "putInStock", copyLabel: "1234-XB" },
		);

		expect(visit.lines.map((line) => lineRefusal(visit, line))).toEqual([
			null,
			outToSomeoneElse,
		]);
	});
});

describe("the Copies listed as Out", () => {
	test("are those the Member has Out, then any ticked back in that have left that list since, so what confirming says of them shows", () => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XC")),
			ticked(copyOut("1234-XA")),
		);

		expect(
			copiesListed([copyOut("1234-XA"), copyOut("1234-XB")], visit).map(
				(copy) => copy.copyLabel,
			),
		).toEqual(["1234-XA", "1234-XB", "1234-XC"]);
	});

	test("include any whose Rentals are ended as Never returned that have left that list since, as returns do", () => {
		const visit = visitAfterAll(
			endedAsNeverReturned(copyOut("1234-XC")),
			endedAsNeverReturned(copyOut("1234-XA")),
			ticked(copyOut("1234-XD")),
		);

		expect(
			copiesListed([copyOut("1234-XA"), copyOut("1234-XB")], visit).map(
				(copy) => copy.copyLabel,
			),
		).toEqual(["1234-XA", "1234-XB", "1234-XD", "1234-XC"]);
	});
});

describe("what confirming a visit sends", () => {
	test("is each return's day, Overdue fee if Staff typed one, so the rule gives it otherwise, and note; then each line's price in pence, Due date and note", () => {
		const visit = visitAfterAll(
			ticked(copyOut("1234-XA")),
			ticked(copyOut("1234-XB")),
			ticked(copyOut("1234-XC")),
			{
				type: "returnChanged",
				copyLabel: "1234-XA",
				change: { returnedDate: "2026-10-14", note: "Scratched. JB" },
			},
			{ type: "returnChanged", copyLabel: "1234-XB", change: { fee: "1.50" } },
			{ type: "returnChanged", copyLabel: "1234-XC", change: { fee: "0" } },
			found(copy("1234-XD")),
			{
				type: "lineChanged",
				copyLabel: "1234-XD",
				change: { price: "£2.50", note: "Case cracked. JB" },
			},
		);

		expect(confirmationOf(visit)).toEqual({
			returns: [
				{
					copyLabel: "1234-XA",
					returnedDate: "2026-10-14",
					note: "Scratched. JB",
				},
				{
					copyLabel: "1234-XB",
					returnedDate: today,
					overdueFeePence: 150,
					note: "",
				},
				{
					copyLabel: "1234-XC",
					returnedDate: today,
					overdueFeePence: 0,
					note: "",
				},
			],
			neverReturned: [],
			rentals: [
				{
					copyLabel: "1234-XD",
					rentalPricePence: 250,
					dueDate: "2026-10-22",
					note: "Case cracked. JB",
				},
			],
		});
	});

	test("is nothing until the visit can be confirmed", () => {
		const visit = visitAfterAll(ticked(copyOut("1234-XA")), {
			type: "returnChanged",
			copyLabel: "1234-XA",
			change: { fee: "four" },
		});

		expect(confirmationOf(visit)).toBeNull();
	});
});

describe("a payment", () => {
	test("starts with nothing typed, and is sent in pence with its note, even with nothing rented or returned", () => {
		expect(visitOn(today).payment).toMatchObject({ amount: "", note: "" });

		const visit = visitAfterAll({
			type: "paymentChanged",
			change: { amount: "£5", note: "Online top-up, 14 Oct. JB" },
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			payment: { amountPence: 500, note: "Online top-up, 14 Oct. JB" },
		});
	});

	test.each([
		["-3.50", -350],
		["-£3.50", -350],
		[" -3 ", -300],
	])("typed negative, as %s, is sent as a refund", (amount, amountPence) => {
		const visit = visitAfterAll({ type: "paymentChanged", change: { amount } });

		expect(confirmationOf(visit)?.payment).toEqual({ amountPence, note: "" });
	});

	test.each([
		["isn't an amount", "four"],
		["has two minus signs", "--3"],
	])("that %s can't be confirmed", (_, amount) => {
		const visit = visitAfterAll(found(copy("1234-XA")), {
			type: "paymentChanged",
			change: { amount },
		});

		expect(summaryOf(visit)).toMatchObject({
			paymentPence: null,
			paymentProblem: "notAnAmount",
			ready: false,
		});
		expect(confirmationOf(visit)).toBeNull();
	});

	test.each([
		["nothing typed", ""],
		["£0", "0.00"],
	])("with a note but %s as its amount can't be confirmed, so the note isn't lost", (_, amount) => {
		const visit = visitAfterAll(found(copy("1234-XA")), {
			type: "paymentChanged",
			change: { amount, note: "Online top-up. JB" },
		});

		expect(summaryOf(visit)).toMatchObject({
			paymentProblem: "noAmount",
			ready: false,
		});
	});

	test.each([
		["£400", 40000],
		["a refund of £90.01", -9001],
	])("of more than £90, as %s, isn't sent until Staff say it's right, and asks again once its amount changes", (_, amountPence) => {
		const typed = visitAfterAll({
			type: "paymentChanged",
			change: { amount: (amountPence / 100).toFixed(2) },
		});
		const checked = visitAfter(typed, {
			type: "paymentChecked",
			checked: true,
		});

		expect(summaryOf(typed)).toMatchObject({
			largePayment: true,
			largePaymentChecked: false,
			ready: false,
		});
		expect(confirmationOf(typed)).toBeNull();
		expect(summaryOf(checked)).toMatchObject({
			largePayment: true,
			largePaymentChecked: true,
			ready: true,
		});
		expect(confirmationOf(checked)?.payment).toEqual({ amountPence, note: "" });
		expect(
			confirmationOf(
				visitAfter(checked, {
					type: "paymentChanged",
					change: { amount: "500.00" },
				}),
			),
		).toBeNull();
		expect(
			confirmationOf(
				visitAfter(checked, { type: "paymentChecked", checked: false }),
			),
		).toBeNull();
		expect(
			confirmationOf(
				visitAfter(checked, {
					type: "paymentChanged",
					change: { note: "Paying ahead for the month. JB" },
				}),
			),
		).not.toBeNull();
	});

	test.each([
		["£90", "90"],
		["a refund of £90", "-90"],
	])("of £90 or less, as %s, needs no check", (_, amount) => {
		const visit = visitAfterAll({ type: "paymentChanged", change: { amount } });

		expect(summaryOf(visit)).toMatchObject({
			largePayment: false,
			ready: true,
		});
	});
});

describe("an adjustment typed in its dialog", () => {
	test.each([
		["credit", 250],
		["charge", -250],
	] as const)("as a %s is one in pence, with why", (kind, amountPence) => {
		expect(
			adjustmentFrom({
				kind,
				amount: "2.50",
				note: "Lost case, agreed with Dave. JB",
			}),
		).toEqual({
			adjustment: { amountPence, note: "Lost case, agreed with Dave. JB" },
			problem: null,
		});
	});

	test.each([
		["an amount but no note", "2.50", "  ", "noNote"],
		["no amount", "", "Lost case. JB", "noAmount"],
		["£0", "0", "Lost case. JB", "noAmount"],
		["an amount that isn't one", "two", "Lost case. JB", "notAnAmount"],
		[
			"a minus sign, as its credit or charge gives its sign",
			"-2.50",
			"Lost case. JB",
			"notAnAmount",
		],
	])("with %s isn't one, and says why", (_, amount, note, problem) => {
		expect(adjustmentFrom({ kind: "credit", amount, note })).toEqual({
			adjustment: null,
			problem,
		});
	});

	test("starts as a credit with nothing typed, or as the adjustment it changes", () => {
		expect(draftOf(null)).toEqual({ kind: "credit", amount: "", note: "" });
		expect(draftOf({ amountPence: -250, note: "Lost case. JB" })).toEqual({
			kind: "charge",
			amount: "2.50",
			note: "Lost case. JB",
		});
	});
});

describe("an adjustment added to the visit", () => {
	const adjustment = { amountPence: -250, note: "Lost case. JB" };

	test("is sent, even with nothing else to confirm, until Staff remove it", () => {
		expect(visitOn(today).adjustment).toBeNull();

		const added = visitAfterAll({ type: "adjusted", adjustment });
		const removed = visitAfter(added, { type: "adjusted", adjustment: null });

		expect(confirmationOf(added)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			adjustment,
		});
		expect(summaryOf(removed).ready).toBe(false);
		expect(
			confirmationOf(visitAfter(removed, found(copy("1234-XA")))),
		).not.toHaveProperty("adjustment");
	});

	test.each([
		["a credit of £400", 40000],
		["a charge of £90.01", -9001],
	])("of more than £90, as %s, isn't sent until Staff say it's right, and asks again once its amount changes", (_, amountPence) => {
		const note = "Agreed with Dave. JB";
		const added = visitAfterAll({
			type: "adjusted",
			adjustment: { amountPence, note },
		});
		const checked = visitAfter(added, {
			type: "adjustmentChecked",
			checked: true,
		});

		expect(summaryOf(added)).toMatchObject({
			largeAdjustment: true,
			largeAdjustmentChecked: false,
			ready: false,
		});
		expect(confirmationOf(added)).toBeNull();
		expect(summaryOf(checked)).toMatchObject({
			largeAdjustment: true,
			largeAdjustmentChecked: true,
			ready: true,
		});
		expect(confirmationOf(checked)?.adjustment).toEqual({ amountPence, note });
		expect(
			confirmationOf(
				visitAfter(checked, {
					type: "adjusted",
					adjustment: { amountPence: 50000, note },
				}),
			),
		).toBeNull();
		expect(
			confirmationOf(
				visitAfter(checked, { type: "adjustmentChecked", checked: false }),
			),
		).toBeNull();
		expect(
			confirmationOf(
				visitAfter(checked, {
					type: "adjusted",
					adjustment: { amountPence, note: "Agreed with Sam. JB" },
				}),
			),
		).not.toBeNull();
	});

	test.each([
		["a credit of £90", 9000],
		["a charge of £90", -9000],
	])("of £90 or less, as %s, needs no check", (_, amountPence) => {
		const visit = visitAfterAll({
			type: "adjusted",
			adjustment: { amountPence, note: "Agreed with Dave. JB" },
		});

		expect(summaryOf(visit)).toMatchObject({
			largeAdjustment: false,
			ready: true,
		});
	});
});

describe("a note about the Member", () => {
	test("starts with nothing typed, and is sent as typed, even with nothing else to confirm", () => {
		expect(visitOn(today).memberNote).toBe("");

		const visit = visitAfterAll({
			type: "memberNoteChanged",
			note: "Moving house in November: check the address. JB",
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			memberNote: "Moving house in November: check the address. JB",
		});
	});

	test("of only spaces is nothing to confirm, and isn't sent", () => {
		const blank = visitAfterAll({ type: "memberNoteChanged", note: "  " });

		expect(summaryOf(blank).ready).toBe(false);
		expect(
			confirmationOf(visitAfter(blank, found(copy("1234-XA")))),
		).not.toHaveProperty("memberNote");
	});
});

describe("confirming money and a note", () => {
	const typed = visitAfterAll(
		found(copy("1234-XA")),
		{ type: "paymentChanged", change: { amount: "100", note: "Cash. JB" } },
		{ type: "paymentChecked", checked: true },
		{
			type: "adjusted",
			adjustment: { amountPence: -100, note: "Lost case. JB" },
		},
		{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
		{ type: "confirming" },
	);

	test("recorded, clears the payment, adjustment and note, which it sent", () => {
		const visit = visitAfter(typed, {
			type: "confirmed",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
		});

		expect(visit).toMatchObject({
			payment: visitOn(today).payment,
			adjustment: visitOn(today).adjustment,
			memberNote: "",
		});
	});

	test.each<[string, VisitEvent]>([
		["payment", { type: "paymentChanged", change: { amount: "50" } }],
		["payment's check", { type: "paymentChecked", checked: false }],
		["adjustment", { type: "adjusted", adjustment: null }],
		["adjustment's check", { type: "adjustmentChecked", checked: true }],
		["note", { type: "memberNoteChanged", note: "Typed late. JB" }],
	])("under way, leaves the %s as it was sent, so a confirm recorded clears only what it sent", (_, change) => {
		expect(visitAfter(typed, change)).toBe(typed);
	});

	test("refused, keeps them as they were, for the next confirm", () => {
		const visit = visitAfter(typed, {
			type: "refused",
			sent: { returns: [], neverReturned: [], rentals: ["1234-XA"] },
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [{ copyLabel: "1234-XA", refusal: damaged }],
			},
		});

		expect(visit).toMatchObject({
			payment: typed.payment,
			adjustment: typed.adjustment,
			memberNote: typed.memberNote,
		});
	});
});

describe("the amount to pay", () => {
	/** 1234-XA brought back three days Overdue, £4 by the rule, and 1234-XB going out at £3. */
	const charges: VisitEvent[] = [
		ticked(copyOut("1234-XA")),
		found(copy("1234-XB")),
	];

	test.each<[string, Balance, VisitEvent[], number]>([
		[
			"brings a Member who owes back to zero after the visit's charges",
			{ state: "owing", pence: 200 },
			charges,
			900,
		],
		[
			"is what the visit's charges leave owing after a Member's credit",
			{ state: "inCredit", pence: 200 },
			charges,
			500,
		],
		[
			"is nothing for a Member in credit by more than the visit's charges",
			{ state: "inCredit", pence: 1000 },
			charges,
			0,
		],
		[
			"is nothing for a Member in credit with nothing charged",
			{ state: "inCredit", pence: 1000 },
			[],
			0,
		],
		[
			"is what a Member owes with nothing charged",
			{ state: "owing", pence: 200 },
			[],
			200,
		],
		[
			"is lowered by an adjustment that's a credit",
			{ state: "clear", pence: 0 },
			[
				...charges,
				{
					type: "adjusted",
					adjustment: { amountPence: 150, note: "Goodwill. JB" },
				},
			],
			550,
		],
		[
			"is raised by an adjustment that's a charge",
			{ state: "clear", pence: 0 },
			[
				...charges,
				{
					type: "adjusted",
					adjustment: { amountPence: -150, note: "Lost case. JB" },
				},
			],
			850,
		],
		[
			"is raised by the charge for a Rental ended as Never returned",
			{ state: "clear", pence: 0 },
			[
				...charges,
				endedAsNeverReturned(copyOut("1234-XC"), { chargePence: 1_500 }),
			],
			2_200,
		],
		[
			"leaves out a line that's refused",
			{ state: "clear", pence: 0 },
			[...charges, found(copy("1234-XC", { refusal: damaged }))],
			700,
		],
		[
			"leaves out a payment already typed",
			{ state: "owing", pence: 200 },
			[...charges, { type: "paymentChanged", change: { amount: "5" } }],
			900,
		],
	])("%s", (_, balance, events, pence) => {
		expect(amountToPay(visitAfterAll(...events), balance)).toBe(pence);
	});
});

describe("the Balance after the visit", () => {
	/** 1234-XA brought back three days Overdue, £4 by the rule, and 1234-XB going out at £3. */
	const charges: VisitEvent[] = [
		ticked(copyOut("1234-XA")),
		found(copy("1234-XB")),
	];

	test.each<[string, Balance, VisitEvent[], Balance]>([
		[
			"is what the Member had with nothing typed",
			{ state: "owing", pence: 200 },
			[],
			{ state: "owing", pence: 200 },
		],
		[
			"adds the visit's charges to what they owe",
			{ state: "owing", pence: 200 },
			charges,
			{ state: "owing", pence: 900 },
		],
		[
			"adds the charge for a Rental ended as Never returned",
			{ state: "owing", pence: 200 },
			[endedAsNeverReturned(copyOut("1234-XC"), { chargePence: 1_500 })],
			{ state: "owing", pence: 1_700 },
		],
		[
			"is clear after paying the amount to pay",
			{ state: "owing", pence: 200 },
			[...charges, { type: "paymentChanged", change: { amount: "9" } }],
			{ state: "clear", pence: 0 },
		],
		[
			"is in credit after paying more than that",
			{ state: "owing", pence: 200 },
			[...charges, { type: "paymentChanged", change: { amount: "10" } }],
			{ state: "inCredit", pence: 100 },
		],
		[
			"is in credit after an adjustment that's a credit of more than they owe",
			{ state: "owing", pence: 500 },
			[
				{
					type: "adjusted",
					adjustment: { amountPence: 1000, note: "Goodwill. JB" },
				},
			],
			{ state: "inCredit", pence: 500 },
		],
		[
			"owes after an adjustment that's a charge of more than their credit",
			{ state: "inCredit", pence: 500 },
			[
				{
					type: "adjusted",
					adjustment: { amountPence: -1000, note: "Lost case. JB" },
				},
			],
			{ state: "owing", pence: 500 },
		],
		[
			"is lowered by a refund",
			{ state: "inCredit", pence: 500 },
			[{ type: "paymentChanged", change: { amount: "-5" } }],
			{ state: "clear", pence: 0 },
		],
		[
			"leaves out a payment that isn't an amount",
			{ state: "owing", pence: 200 },
			[{ type: "paymentChanged", change: { amount: "five" } }],
			{ state: "owing", pence: 200 },
		],
	])("%s", (_, balance, events, after) => {
		expect(balanceAfter(visitAfterAll(...events), balance)).toEqual(after);
	});
});

describe("what Staff settle with the Member", () => {
	/** 1234-XA brought back three days Overdue, £4 by the rule, and 1234-XB going out at £3. */
	const charges: VisitEvent[] = [
		ticked(copyOut("1234-XA")),
		found(copy("1234-XB")),
	];

	test("hands over each Copy going out, with its Due date, and takes back each Copy brought back, in the order added, but not one ended as Never returned", () => {
		const visit = visitAfterAll(
			found(copy("1234-XB"), copy("5678-XA", { titleName: "Pretend Film" })),
			{
				type: "lineChanged",
				copyLabel: "5678-XA",
				change: { dueDate: "2026-10-18" },
			},
			ticked(copyOut("1234-XA")),
			endedAsNeverReturned(copyOut("1234-XC")),
			ticked(copyOut("9012-XA", { titleName: "Invented Movie" })),
		);

		const settle = toSettle(visit, { state: "clear", pence: 0 });

		expect(settle.handOver).toEqual([
			{
				titleName: "Imaginary Picture",
				copyLabel: "1234-XB",
				dueDate: "2026-10-22",
			},
			{
				titleName: "Pretend Film",
				copyLabel: "5678-XA",
				dueDate: "2026-10-18",
			},
		]);
		expect(settle.takeBack).toEqual([
			{ titleName: "Imaginary Picture", copyLabel: "1234-XA" },
			{ titleName: "Invented Movie", copyLabel: "9012-XA" },
		]);
	});

	test.each<[string, Balance, VisitEvent[], number, number]>([
		[
			"with no payment typed, leaves them owing what they had to pay",
			{ state: "owing", pence: 200 },
			charges,
			0,
			900,
		],
		[
			"with no payment typed and nothing to pay, leaves them owing nothing",
			{ state: "inCredit", pence: 1_000 },
			charges,
			0,
			0,
		],
		[
			"takes the payment typed, leaving them owing nothing once it's what they had to pay",
			{ state: "owing", pence: 200 },
			[...charges, { type: "paymentChanged", change: { amount: "9" } }],
			900,
			0,
		],
		[
			"takes part of what they had to pay, leaving them owing the rest",
			{ state: "owing", pence: 200 },
			[...charges, { type: "paymentChanged", change: { amount: "5" } }],
			500,
			400,
		],
		[
			"gives back a refund, as a negative payment",
			{ state: "inCredit", pence: 500 },
			[{ type: "paymentChanged", change: { amount: "-5" } }],
			-500,
			0,
		],
	])("%s", (_, balance, events, paymentPence, owedAfterPence) => {
		expect(toSettle(visitAfterAll(...events), balance)).toMatchObject({
			paymentPence,
			owedAfterPence,
		});
	});
});
