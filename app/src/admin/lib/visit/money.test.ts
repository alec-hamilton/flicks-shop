import { describe, expect, test } from "vitest";
import {
	copy,
	damaged,
	found,
	today,
	visitAfterAll,
	visiting,
} from "#/admin/testing/visit";
import {
	adjustmentFrom,
	confirmationOf,
	draftOf,
	summaryOf,
	type VisitEvent,
	visitAfter,
	visitOn,
} from "../visit";

describe("a payment", () => {
	test("starts with nothing typed, and is sent in pence with its note, even with nothing rented or returned", () => {
		expect(visitOn(visiting, today).payment).toMatchObject({
			amount: "",
			note: "",
		});

		const visit = visitAfterAll({
			type: "paymentChanged",
			change: { amount: "£5", note: "Online top-up, 14 Oct. JB" },
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			payment: { amountPence: 500, note: "Online top-up, 14 Oct. JB" },
			dueDateMoves: [],
			noteChanges: [],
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
		expect(visitOn(visiting, today).adjustment).toBeNull();

		const added = visitAfterAll({ type: "adjusted", adjustment });
		const removed = visitAfter(added, { type: "adjusted", adjustment: null });

		expect(confirmationOf(added)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			adjustment,
			dueDateMoves: [],
			noteChanges: [],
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
		expect(visitOn(visiting, today).memberNote).toBe("");

		const visit = visitAfterAll({
			type: "memberNoteChanged",
			note: "Moving house in November: check the address. JB",
		});

		expect(confirmationOf(visit)).toEqual({
			returns: [],
			neverReturned: [],
			rentals: [],
			memberNote: "Moving house in November: check the address. JB",
			dueDateMoves: [],
			noteChanges: [],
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
			payment: visitOn(visiting, today).payment,
			adjustment: visitOn(visiting, today).adjustment,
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
				dueDateMoves: [],
				noteChanges: [],
			},
		});

		expect(visit).toMatchObject({
			payment: typed.payment,
			adjustment: typed.adjustment,
			memberNote: typed.memberNote,
		});
	});
});
