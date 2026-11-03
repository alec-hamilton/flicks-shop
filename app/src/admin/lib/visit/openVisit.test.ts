import { describe, expect, test } from "vitest";
import {
	copy,
	copyOut,
	damaged,
	endedAsNeverReturned,
	found,
	lineLabels,
	memberNote,
	noCopy,
	returnLabels,
	ticked,
	today,
	visitAfterAll,
	visiting,
} from "#/admin/testing/visit";
import {
	holdsAnything,
	type MembersPageEvent,
	openVisitAfter,
	type Visit,
	type VisitEvent,
	type VisitMember,
	visitOn,
	visitOnMembersPage,
} from "../visit";

/** A Member other than the one at the counter, as when Staff answer the phone. */
const someoneElse: VisitMember = {
	memberNumber: 4412,
	forenames: "Alex",
	surname: "Madeupson",
};

/** Something happening on a Member's page, on a day: today, unless given otherwise. */
function onPageOf(
	member: VisitMember,
	event: VisitEvent,
	day = today,
): MembersPageEvent {
	return { member, today: day, event };
}

describe("whose the visit is", () => {
	test("is the Member whose page started it, whatever happens to it", () => {
		expect(
			visitAfterAll(found(copy("1234-XA")), ticked(copyOut("1234-XB"))).member,
		).toEqual(visiting);
	});

	test("with no visit open, a Member's page starts theirs, on the page's day", () => {
		expect(visitOnMembersPage(null, someoneElse, "2026-10-16")).toEqual(
			visitOn(someoneElse, "2026-10-16"),
		);
	});

	test("their page shows their open visit as Staff left it, on the day it started", () => {
		const open = visitAfterAll(found(copy("1234-XA")));

		expect(visitOnMembersPage(open, visiting, "2026-10-16")).toBe(open);
	});

	test("their page shows their visit holding nothing as Staff left it the same day, with the labels no Copy has", () => {
		const open = visitAfterAll(found(noCopy("1234-XQ")));

		expect(visitOnMembersPage(open, visiting, today)).toBe(open);
	});

	test("their page starts a new visit on the page's day in place of theirs holding nothing from an earlier day, as after a confirm the evening before", () => {
		const open = visitAfterAll(found(noCopy("1234-XQ")));

		expect(visitOnMembersPage(open, visiting, "2026-10-16")).toEqual(
			visitOn(visiting, "2026-10-16"),
		);
	});

	test("another Member's page starts theirs in place of a visit holding nothing", () => {
		const open = visitAfterAll(found(noCopy("1234-XQ")));

		expect(visitOnMembersPage(open, someoneElse, today)).toEqual(
			visitOn(someoneElse, today),
		);
	});

	test("another Member's page has none while a visit holding something is open, as it shows the banner", () => {
		const open = visitAfterAll(found(copy("1234-XA")));

		expect(visitOnMembersPage(open, someoneElse, today)).toBeNull();
	});
});

describe("the window's open visit", () => {
	test("is the one a Member's page starts when something happens on it", () => {
		const open = openVisitAfter(
			null,
			onPageOf(someoneElse, found(copy("1234-XA")), "2026-10-16"),
		);

		expect(open).toMatchObject({ member: someoneElse, today: "2026-10-16" });
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
	});

	test("takes what happens on its Member's page, wherever Staff have gone since, as when a lookup finishes after they've left", () => {
		const open = openVisitAfter(
			visitAfterAll(found(copy("1234-XA"))),
			onPageOf(visiting, found(copy("1234-XB")), "2026-10-16"),
		);

		expect(open).toMatchObject({ member: visiting, today });
		expect(open && lineLabels(open)).toEqual(["1234-XA", "1234-XB"]);
	});

	test("holding something, doesn't change for what happens on another Member's page", () => {
		const open = visitAfterAll(found(copy("1234-XA")));

		expect(
			openVisitAfter(open, onPageOf(someoneElse, ticked(copyOut("1234-XB")))),
		).toBe(open);
	});

	test("discarded from another Member's page, leaves it free to start their own, with the Copy Return a Copy opened it with ticked back in", () => {
		const returning = copyOut("1234-XB");
		const open = [
			onPageOf(visiting, found(copy("1234-XA"))),
			// Return a Copy opens their page, which shows the banner instead.
			onPageOf(someoneElse, ticked(returning)),
			// Discard visit, on the banner.
			onPageOf(visiting, { type: "discarded" }),
			onPageOf(someoneElse, ticked(returning)),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.member).toEqual(someoneElse);
		expect(open && returnLabels(open)).toEqual(["1234-XB"]);
		expect(open && lineLabels(open)).toEqual([]);
	});
});

describe("a visit", () => {
	test.each<[string, VisitEvent[]]>([
		["nothing", []],
		["only labels no Copy has", [found(noCopy("1234-XQ"))]],
		[
			"only spaces typed for its payment and note",
			[
				{ type: "paymentChanged", change: { amount: " ", note: " " } },
				{ type: "memberNoteChanged", note: "  " },
			],
		],
		[
			"everything taken off again",
			[
				found(copy("1234-XA")),
				ticked(copyOut("1234-XB")),
				{ type: "lineRemoved", copyLabel: "1234-XA" },
				{ type: "returnUnticked", copyLabel: "1234-XB" },
			],
		],
	])("holding %s isn't open", (_, events) => {
		expect(holdsAnything(visitAfterAll(...events))).toBe(false);
	});

	test.each<[string, VisitEvent]>([
		["a line", found(copy("1234-XA"))],
		["a refused line", found(copy("1234-XA", { refusal: damaged }))],
		["a return", ticked(copyOut("1234-XA"))],
		["a Never returned ending", endedAsNeverReturned(copyOut("1234-XA"))],
		["a payment", { type: "paymentChanged", change: { amount: "5" } }],
		[
			"a payment's note",
			{ type: "paymentChanged", change: { note: "Online top-up. JB" } },
		],
		[
			"an adjustment",
			{ type: "adjusted", adjustment: { amountPence: 100, note: "Lost. JB" } },
		],
		[
			"a note about the Member",
			{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
		],
		[
			"a change to the Member's notes",
			{ type: "noteDeleted", note: memberNote(7) },
		],
	])("holding %s is open", (_, event) => {
		expect(holdsAnything(visitAfterAll(event))).toBe(true);
	});
});

describe("discarding the visit", () => {
	test("leaves no visit open, as a new one for its Member on the day it started", () => {
		const discarded = visitAfterAll(
			found(copy("1234-XA"), noCopy("1234-XQ")),
			ticked(copyOut("1234-XB")),
			endedAsNeverReturned(copyOut("1234-XC")),
			{ type: "paymentChanged", change: { amount: "5", note: "Cash. JB" } },
			{ type: "adjusted", adjustment: { amountPence: 100, note: "Lost. JB" } },
			{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
			{ type: "noteDeleted", note: memberNote(7) },
			{ type: "failed", problem: "No Copy has label 1234-XA any more." },
			{ type: "discarded" },
		);

		expect(discarded).toEqual(visitOn(visiting, today));
		expect(holdsAnything(discarded)).toBe(false);
	});
});

describe("confirming the visit", () => {
	const typed: VisitEvent[] = [
		found(copy("1234-XA")),
		ticked(copyOut("1234-XB")),
		endedAsNeverReturned(copyOut("1234-XC")),
		{ type: "paymentChanged", change: { amount: "5", note: "Cash. JB" } },
		{ type: "adjusted", adjustment: { amountPence: 100, note: "Lost. JB" } },
		{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
		{ type: "noteDeleted", note: memberNote(7) },
		{ type: "confirming" },
	];
	const confirmed: VisitEvent = {
		type: "confirmed",
		sent: {
			returns: ["1234-XB"],
			neverReturned: ["1234-XC"],
			rentals: ["1234-XA"],
		},
	};

	test("recorded, closes it, as discarding does", () => {
		expect(holdsAnything(visitAfterAll(...typed, confirmed))).toBe(false);
	});

	test("recorded, leaves it open with what was added while it was under way, for the next confirm", () => {
		const visit = visitAfterAll(...typed, found(copy("1234-XD")), confirmed);

		expect(holdsAnything(visit)).toBe(true);
		expect(lineLabels(visit)).toEqual(["1234-XD"]);
	});
});
