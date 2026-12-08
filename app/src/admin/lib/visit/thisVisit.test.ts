import { describe, expect, test } from "vitest";
import type { Balance } from "#/admin/lib/balance";
import {
	copy,
	copyOut,
	damaged,
	endedAsNeverReturned,
	found,
	ticked,
	today,
	visitAfterAll,
	visiting,
} from "#/admin/testing/visit";
import {
	amountToPay,
	balanceAfter,
	confirmationOf,
	type Line,
	type Return,
	summaryOf,
	toSettle,
	type Visit,
	type VisitEvent,
	type VisitStatus,
	visitOn,
} from "../visit";

describe("the visit's status", () => {
	test("starts open", () => {
		expect(visitOn(visiting, today).status).toEqual({ is: "open" });
	});

	test.each<[string, VisitEvent[], VisitStatus]>([
		[
			"a confirm recorded shows nothing, as Staff are told what it recorded apart from it",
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
				dueDateMoves: [],
				noteChanges: [],
			},
		},
	).returns;

	/** A visit with these returns and lines, of those above. */
	function visitWith(
		someReturns: (Return | undefined)[],
		someLines: (Line | undefined)[] = [],
	): Visit {
		return {
			...visitOn(visiting, today),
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
					dueDateMoves: [],
					noteChanges: [],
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
			dueDateMoves: [],
			noteChanges: [],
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
