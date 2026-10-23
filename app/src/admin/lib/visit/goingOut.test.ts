import { describe, expect, test } from "vitest";
import type { Balance } from "#/admin/lib/balance";
import type { LabelFound, Refusal } from "#/admin/server/staff/counter.server";
import {
	copy,
	copyOut,
	damaged,
	endedAsNeverReturned,
	found,
	lineLabels,
	ticked,
	today,
	visitAfterAll,
} from "#/admin/testing/visit";
import {
	amountToPay,
	balanceAfter,
	confirmationOf,
	dueDateProblem,
	isGoingOut,
	lineRefusal,
	returnFee,
	summaryOf,
	type Visit,
	type VisitEvent,
	visitAfter,
} from "../visit";

/** A label no Copy has, whose Title number names no Title. */
function noCopy(copyLabel: string): LabelFound {
	return { found: "none", copyLabel, title: null };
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
				noteChanges: [],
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
				noteChanges: [],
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

describe("a Copy a search by Title offers", () => {
	test("is going out while it's a line, so Staff can't pick it again, and isn't once the line is removed", () => {
		const added = visitAfterAll(found(copy("1234-XA")));
		const removed = visitAfter(added, {
			type: "lineRemoved",
			copyLabel: "1234-XA",
		});

		expect(isGoingOut(added, "1234-XA")).toBe(true);
		expect(isGoingOut(added, "1234-XB")).toBe(false);
		expect(isGoingOut(removed, "1234-XA")).toBe(false);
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
					noteChanges: [],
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
			noteChanges: [],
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
