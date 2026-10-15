import { describe, expect, test } from "vitest";
import type {
	LabelFound,
	Refusal,
	RentalLine,
} from "#/server/staff/counter.server";
import {
	newVisit,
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

	/** A visit whose line for 1234-XA confirming refused, as due before today. */
	const dueBeforeToday: VisitEvent[] = [
		found(copy("1234-XA")),
		{ type: "confirming" },
		{
			type: "refused",
			sent: ["1234-XA"],
			refusals: [
				{ copyLabel: "1234-XA", refusal: { refused: "dueBeforeToday" } },
			],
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

describe("confirming", () => {
	test("refused, says why on each line sent that was refused, clears it from those that weren't, and leaves lines added since as they were", () => {
		const visit = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB")),
			{ type: "confirming" },
			// Typed while the confirm was under way.
			found(copy("1234-XC", { refusal: damaged })),
			{
				type: "refused",
				sent: ["1234-XA", "1234-XB"],
				refusals: [{ copyLabel: "1234-XB", refusal: outToSomeoneElse }],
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
			{ type: "confirmed", sent: ["1234-XA", "1234-XB"], balance },
		);

		expect(lineLabels(visit)).toEqual(["1234-XC"]);
		expect(visit.notFound).toEqual([]);
		expect(visit.status).toEqual({ is: "confirmed", rentals: 2, balance });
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
				{ type: "confirmed", sent: ["1234-XA"], balance },
				{ type: "failed", problem: "Couldn't look up 1234-XB. Type it again." },
			],
			{ is: "failed", problem: "Couldn't look up 1234-XB. Type it again." },
		],
		[
			"labels found clear what was recorded",
			[
				found(copy("1234-XA")),
				{ type: "confirmed", sent: ["1234-XA"], balance },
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

	test("totals the prices typed of the lines that can go out", () => {
		expect(summaryOf(lines).totalPence).toBe(750);
	});

	test("says whether any line was refused", () => {
		expect(summaryOf(lines).anyRefused).toBe(true);
		expect(summaryOf(lines.slice(0, 3)).anyRefused).toBe(false);
	});

	test("can be confirmed when every line can go out at a price on a day", () => {
		expect(summaryOf(lines.slice(0, 2)).ready).toBe(true);
	});

	test.each([
		["no lines", []],
		["a refused line", [lines[0], lines[3]]],
		["a price that isn't one", [lines[0], lines[2]]],
		[
			"a line with no Due date",
			[lines[0], lines[1] && { ...lines[1], dueDate: "" }],
		],
	])("can't be confirmed with %s", (_, someLines) => {
		expect(
			summaryOf(someLines.filter((line) => line !== undefined)).ready,
		).toBe(false);
	});
});
