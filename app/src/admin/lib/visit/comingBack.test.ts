import { describe, expect, test } from "vitest";
import {
	copy,
	copyOut,
	endedAsNeverReturned,
	found,
	lineLabels,
	returnLabels,
	ticked,
	today,
	visitAfterAll,
} from "#/admin/testing/visit";
import {
	confirmationOf,
	copiesListed,
	type ReturnChange,
	returnedDateProblem,
	returnFee,
	summaryOf,
	type Visit,
	type VisitEvent,
	visitAfter,
} from "../visit";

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
					dueDateMoves: [],
					noteChanges: [],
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
					dueDateMoves: [],
					noteChanges: [],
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
					dueDateMoves: [],
					noteChanges: [],
				},
			},
			{ type: "returnChanged", copyLabel: "1234-XA", change },
		);

		expect(visit.returns[0]?.refusal).toEqual(after);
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
