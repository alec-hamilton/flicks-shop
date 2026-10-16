import { describe, expect, test } from "vitest";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/server/staff/counter.server";
import type { CopyOut } from "#/server/staff/memberDirectory.server";
import {
	confirmationOf,
	copiesListed,
	type Line,
	lineRefusal,
	newVisit,
	type Return,
	type ReturnChange,
	returnFee,
	summaryOf,
	type Visit,
	type VisitEvent,
	type VisitStatus,
	visitAfter,
} from "./visit";

/** The visit after each of these happens to a new one, in turn. */
function visitAfterAll(...events: VisitEvent[]): Visit {
	return events.reduce(visitAfter, newVisit);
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

const outToSomeoneElse: Refusal = {
	refused: "out",
	member: { memberNumber: 4412, forenames: "Alex", surname: "Madeupson" },
	outDate: "2026-10-10",
};

const damaged: Refusal = { refused: "notInStock", copyState: "Damaged" };

const balance = { state: "owing", pence: 600 } as const;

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
			sent: { returns: [], rentals: ["1234-XA"] },
			refusals: {
				returns: [],
				rentals: [
					{ copyLabel: "1234-XA", refusal: { refused: "dueBeforeToday" } },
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
			{ copy, returnedDate: today, fee: null, note: "", refusal: null },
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

describe("confirming", () => {
	test("refused, says why on each line sent that was refused, clears it from those that weren't, and leaves lines added since as they were", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			{ type: "confirming" },
			// Typed while the confirm was under way.
			found(copy("1234-XC", { refusal: damaged })),
			{
				type: "refused",
				sent: { returns: [], rentals: ["1234-XA", "1234-XB"] },
				refusals: {
					returns: [],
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

	test("recorded, takes the lines sent off, keeps lines added since for the next confirm, and clears the labels no Copy has", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB"), noCopy("1234-XQ")),
			{ type: "confirming" },
			// Typed while the confirm was under way.
			found(copy("1234-XC")),
			{
				type: "confirmed",
				sent: { returns: [], rentals: ["1234-XA", "1234-XB"] },
				balance,
			},
		);

		expect(lineLabels(visit)).toEqual(["1234-XC"]);
		expect(visit.notFound).toEqual([]);
		expect(visit.status).toEqual({
			is: "confirmed",
			returns: 0,
			rentals: 2,
			balance,
		});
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
				sent: { returns: ["1234-XA", "1234-XB"], rentals: [] },
				refusals: {
					returns: [{ copyLabel: "1234-XA", refusal: { refused: "notOut" } }],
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
				sent: { returns: ["1234-XA", "1234-XB"], rentals: [] },
				refusals: {
					returns: [
						{ copyLabel: "1234-XB", refusal: { refused: "returnBeforeOut" } },
					],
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
				sent: { returns: ["1234-XA", "1234-XB"], rentals: ["1234-XD"] },
				balance,
			},
		);

		expect(returnLabels(visit)).toEqual(["1234-XC"]);
		expect(lineLabels(visit)).toEqual([]);
		expect(visit.status).toEqual({
			is: "confirmed",
			returns: 2,
			rentals: 1,
			balance,
		});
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
				sent: { returns: ["1234-XA"], rentals: [] },
				refusals: { returns: [{ copyLabel: "1234-XA", refusal }], rentals: [] },
			},
			{ type: "returnChanged", copyLabel: "1234-XA", change },
		);

		expect(visit.returns[0]?.refusal).toEqual(after);
	});
});

describe("the visit's status", () => {
	test("starts open", () => {
		expect(newVisit.status).toEqual({ is: "open" });
	});

	test.each<[string, VisitEvent[], VisitStatus]>([
		[
			"what failed replaces what was recorded",
			[
				found(copy("1234-XA")),
				{
					type: "confirmed",
					sent: { returns: [], rentals: ["1234-XA"] },
					balance,
				},
				{ type: "failed", problem: "Couldn't look up 1234-XB. Type it again." },
			],
			{ is: "failed", problem: "Couldn't look up 1234-XB. Type it again." },
		],
		[
			"labels found clear what was recorded",
			[
				found(copy("1234-XA")),
				{
					type: "confirmed",
					sent: { returns: [], rentals: ["1234-XA"] },
					balance,
				},
				found(copy("1234-XB")),
			],
			{ is: "open" },
		],
		[
			"labels found clear what failed",
			[
				{ type: "failed", problem: "Couldn't look up 1234-XA. Type it again." },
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
			sent: { returns: ["1234-XH"], rentals: [] },
			refusals: {
				returns: [{ copyLabel: "1234-XH", refusal: { refused: "notOut" } }],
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
			...newVisit,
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
		expect(summaryOf(after)).toEqual({
			feesPence: 400,
			pricesPence: 300,
			totalPence: 400 + 300,
			anyRefused: false,
			ready: true,
		});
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
