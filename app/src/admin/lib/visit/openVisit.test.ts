import { describe, expect, test } from "vitest";
import type { LabelFound } from "#/admin/server/staff/counter.server";
import {
	copy,
	copyOut,
	damaged,
	endedAsNeverReturned,
	found,
	lineLabels,
	memberNote,
	noCopy,
	outToSomeoneElse,
	returnLabels,
	someoneElse,
	ticked,
	today,
	visitAfterAll,
	visiting,
} from "#/admin/testing/visit";
import {
	droppedByMove,
	holdsAnything,
	isOpenWithNoMember,
	openVisitAfter,
	type PageEvent,
	type Visit,
	type VisitEvent,
	type VisitMember,
	visitAfter,
	visitOn,
	visitOnMembersPage,
} from "../visit";

/** Something happening on a Member's page, on a day: today, unless given otherwise. */
function onPageOf(
	member: VisitMember,
	event: VisitEvent,
	day = today,
): PageEvent {
	return { member, today: day, event };
}

/**
 * Add to visit on a page other than a Member's, such as the search, finding what the label box
 * finds for the Copy's label, on a day: today, unless given otherwise.
 */
function addedElsewhere(label: LabelFound, day = today): PageEvent {
	return { member: null, today: day, event: found(label) };
}

/** The Member visiting's page taking over a visit with no Member yet, as it opens. */
const takenOver: VisitEvent = { type: "takenOver", member: visiting };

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

describe("a visit with no Member yet", () => {
	test("is what Add to visit starts with no visit open, on the day it is, with the Copy found", () => {
		const open = openVisitAfter(
			null,
			addedElsewhere(copy("1234-XA"), "2026-10-16"),
		);

		expect(open).toMatchObject({ member: null, today: "2026-10-16" });
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
	});

	test("is what Add to visit starts in place of a Member's visit holding nothing, as that isn't open", () => {
		const open = openVisitAfter(
			visitAfterAll(found(noCopy("1234-XQ"))),
			addedElsewhere(copy("1234-XA")),
		);

		expect(open?.member).toBeNull();
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
	});

	test("takes each Copy Add to visit finds once, and the labels no Copy has, as the label box does", () => {
		const open = [
			addedElsewhere(copy("1234-XA")),
			addedElsewhere(copy("1234-XB")),
			addedElsewhere(copy("1234-XA")),
			addedElsewhere(noCopy("1234-XQ")),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.member).toBeNull();
		expect(open && lineLabels(open)).toEqual(["1234-XA", "1234-XB"]);
		expect(open?.notFound.map((label) => label.copyLabel)).toEqual(["1234-XQ"]);
	});

	test("keeps why a Copy can't go out, refusals and all, as the label box does", () => {
		const open = openVisitAfter(
			null,
			addedElsewhere(copy("1234-XA", { refusal: outToSomeoneElse })),
		);

		expect(open?.lines.map((line) => line.refusal)).toEqual([outToSomeoneElse]);
	});
});

describe("being taken over", () => {
	/** A visit with no Member yet, holding a Copy added from the search on the 15th. */
	const noMemberYet = openVisitAfter(null, addedElsewhere(copy("1234-XA")));

	test("by the next Member's page opened, a visit with no Member becomes theirs, keeping everything in it and the day it started on", () => {
		expect(
			openVisitAfter(noMemberYet, onPageOf(visiting, takenOver, "2026-10-16")),
		).toEqual({ ...noMemberYet, member: visiting });
	});

	test("makes a visit with no Member the Member's, keeping everything in it", () => {
		expect(noMemberYet && visitAfter(noMemberYet, takenOver)).toEqual({
			...noMemberYet,
			member: visiting,
		});
	});

	test.each<[string, boolean, Visit | null]>([
		["no visit", false, null],
		[
			"a visit with no Member yet holding nothing",
			false,
			openVisitAfter(null, addedElsewhere(noCopy("1234-XQ"))),
		],
		["a visit with no Member yet holding a Copy", true, noMemberYet],
		["a Member's visit", false, visitAfterAll(found(copy("1234-XA")))],
	])("as a Member's page opens with %s open: %s", (_, takesOver, open) => {
		expect(isOpenWithNoMember(open)).toBe(takesOver);
	});

	test("their page shows it as theirs straight away, as it opens", () => {
		expect(visitOnMembersPage(noMemberYet, visiting, "2026-10-16")).toEqual({
			...noMemberYet,
			member: visiting,
		});
	});

	test("by whatever happens first on a Member's page, as when a lookup finishes there", () => {
		const open = openVisitAfter(
			noMemberYet,
			onPageOf(visiting, found(copy("1234-XB"))),
		);

		expect(open?.member).toEqual(visiting);
		expect(open && lineLabels(open)).toEqual(["1234-XA", "1234-XB"]);
	});

	test("leaves it theirs, so another Member's page opened next has none, as it shows the banner", () => {
		const open = openVisitAfter(noMemberYet, onPageOf(visiting, takenOver));

		expect(visitOnMembersPage(open, someoneElse, today)).toBeNull();
	});

	test("doesn't happen to a Member's visit, which stays theirs", () => {
		const open = visitAfterAll(found(copy("1234-XA")));

		expect(
			openVisitAfter(
				open,
				onPageOf(visiting, { type: "takenOver", member: someoneElse }),
			),
		).toBe(open);
	});

	test("doesn't happen to a visit with no Member holding nothing, which gives way to the Member's own on their page's day", () => {
		const open = openVisitAfter(null, addedElsewhere(noCopy("1234-XQ")));

		expect(visitOnMembersPage(open, visiting, "2026-10-16")).toEqual(
			visitOn(visiting, "2026-10-16"),
		);
	});

	test("keeps an Out Copy's line, for the Member taking it over to book it in from whoever has it", () => {
		const open = [
			addedElsewhere(copy("1234-XA", { refusal: outToSomeoneElse })),
			onPageOf(visiting, takenOver),
			onPageOf(visiting, {
				type: "bookedInFromOtherMember",
				copyLabel: "1234-XA",
				returnedDate: today,
			}),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.returns).toMatchObject([
			{ copy: { copyLabel: "1234-XA" }, otherMember: someoneElse },
		]);
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
	});
});

describe("a Copy ticked back in after a takeover", () => {
	test("is ticked in on the visit the Member's page took over, as Return a Copy opens it, on the day it started", () => {
		const open = [
			addedElsewhere(copy("1234-XA")),
			// Return a Copy opens their page, which takes the visit over and ticks the Copy in on it.
			onPageOf(visiting, ticked(copyOut("1234-XB")), "2026-10-16"),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open).toMatchObject({ member: visiting, today });
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
		expect(open && returnLabels(open)).toEqual(["1234-XB"]);
	});

	test("is ticked in on it once it's taken over, too", () => {
		const open = [
			addedElsewhere(copy("1234-XA")),
			onPageOf(visiting, takenOver),
			onPageOf(visiting, ticked(copyOut("1234-XB"))),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.member).toEqual(visiting);
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
		expect(open && returnLabels(open)).toEqual(["1234-XB"]);
	});
});

describe("being moved", () => {
	/** Move it here, on another Member's page's banner, moving the visit to them. */
	const movedHere: VisitEvent = { type: "moved", member: someoneElse };

	test("makes it the other Member's, keeping its lines with their prices, Due dates and notes, the labels no Copy has and the day it started on", () => {
		const moved = visitAfterAll(
			found(copy("1234-XA"), copy("1234-XB"), noCopy("1234-XQ")),
			{ type: "lineChanged", copyLabel: "1234-XA", change: { price: "2.50" } },
			{
				type: "lineChanged",
				copyLabel: "1234-XB",
				change: { dueDate: "2026-10-29", note: "Two weeks, as agreed. JB" },
			},
			movedHere,
		);

		expect(moved).toMatchObject({ member: someoneElse, today });
		expect(moved.lines).toMatchObject([
			{
				copy: { copyLabel: "1234-XA" },
				price: "2.50",
				dueDate: "2026-10-22",
				note: "",
			},
			{
				copy: { copyLabel: "1234-XB" },
				price: "3.00",
				dueDate: "2026-10-29",
				note: "Two weeks, as agreed. JB",
			},
		]);
		expect(moved.notFound.map((label) => label.copyLabel)).toEqual(["1234-XQ"]);
	});

	test("drops what was the first Member's own: returns, Never returned endings, note changes, payment, adjustment and note about them, and Copies booked in from another Member, whose lines are refused again", () => {
		const lines = [
			copy("1234-XA"),
			copy("1234-XD", { refusal: outToSomeoneElse }),
		];
		const moved = visitAfterAll(
			found(...lines),
			{
				type: "bookedInFromOtherMember",
				copyLabel: "1234-XD",
				returnedDate: today,
			},
			ticked(copyOut("1234-XB")),
			endedAsNeverReturned(copyOut("1234-XC")),
			{ type: "paymentChanged", change: { amount: "5", note: "Cash. JB" } },
			{ type: "adjusted", adjustment: { amountPence: 100, note: "Lost. JB" } },
			{ type: "adjustmentChecked", checked: true },
			{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
			{ type: "noteDeleted", note: memberNote(7) },
			movedHere,
		);

		expect(moved).toEqual({
			...visitOn(someoneElse, today),
			lines: visitAfterAll(found(...lines)).lines,
		});
	});

	test("leaves behind what was said about confirming it for the first Member", () => {
		const moved = visitAfterAll(
			found(copy("1234-XA")),
			{
				type: "failed",
				problem: "No Member has number 4411 any more, so nothing was recorded.",
			},
			movedHere,
		);

		expect(moved.status).toEqual({ is: "open" });
	});

	test("doesn't happen while a confirm is under way, which sends it as the first Member's", () => {
		const confirming = visitAfterAll(found(copy("1234-XA")), {
			type: "confirming",
		});

		expect(visitAfter(confirming, movedHere)).toBe(confirming);
	});

	test("from the banner, makes the window's open visit the other Member's, which their page shows as theirs and the first Member's as someone else's", () => {
		const open = [
			onPageOf(visiting, found(copy("1234-XA"))),
			// Move it here, on the other Member's page's banner, moves the open visit.
			onPageOf(visiting, movedHere),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.member).toEqual(someoneElse);
		expect(visitOnMembersPage(open, someoneElse, today)).toBe(open);
		expect(visitOnMembersPage(open, visiting, today)).toBeNull();
	});

	test("to the Member it's for already changes nothing", () => {
		const open = visitAfterAll(
			found(copy("1234-XA")),
			ticked(copyOut("1234-XB")),
		);

		expect(visitAfter(open, { type: "moved", member: visiting })).toBe(open);
	});
});

describe("what moving the visit drops", () => {
	test("is all but its lines, with whom a Copy booked in from another Member was booked in from, as Move it here lists it before moving it", () => {
		expect(
			droppedByMove(
				visitAfterAll(
					found(
						copy("1234-XA"),
						copy("1234-XD", { refusal: outToSomeoneElse }),
					),
					ticked(copyOut("1234-XB")),
					{
						type: "bookedInFromOtherMember",
						copyLabel: "1234-XD",
						returnedDate: today,
					},
					endedAsNeverReturned(copyOut("1234-XC")),
					{
						type: "paymentChanged",
						change: { amount: "-5", note: "Cash. JB" },
					},
					{
						type: "adjusted",
						adjustment: { amountPence: 100, note: "Lost. JB" },
					},
					{ type: "memberNoteChanged", note: "Prefers Blu-ray. JB" },
					{ type: "noteDeleted", note: memberNote(7) },
					{
						type: "noteEdited",
						note: memberNote(8),
						text: "Can rent Alien free.",
					},
				),
			),
		).toMatchObject([
			{ dropped: "return", copy: copyOut("1234-XB"), otherMember: null },
			{
				dropped: "return",
				copy: { copyLabel: "1234-XD" },
				otherMember: someoneElse,
			},
			{ dropped: "neverReturned", copy: copyOut("1234-XC") },
			{ dropped: "payment", amountPence: -500 },
			{ dropped: "adjustment", amountPence: 100 },
			{ dropped: "memberNote" },
			{ dropped: "noteChanges", count: 2 },
		]);
	});

	test.each<[string, VisitEvent[]]>([
		["only lines", [found(copy("1234-XA"))]],
		[
			"lines and labels no Copy has",
			[found(copy("1234-XA"), noCopy("1234-XQ"))],
		],
		[
			"lines and only spaces typed for its payment and note",
			[
				found(copy("1234-XA")),
				{ type: "paymentChanged", change: { amount: " ", note: " " } },
				{ type: "memberNoteChanged", note: "  " },
			],
		],
	])("is nothing for a visit holding %s, so Move it here moves it straight away", (_, events) => {
		expect(droppedByMove(visitAfterAll(...events))).toEqual([]);
	});
});

describe("a Copy ticked back in after a move", () => {
	test("is ticked in on the moved visit, as Return a Copy opened the Member's page with it while someone else's was open", () => {
		const returning = copyOut("1234-XB");
		const open = [
			onPageOf(visiting, found(copy("1234-XA"))),
			// Return a Copy opens their page, which shows the banner instead.
			onPageOf(someoneElse, ticked(returning)),
			// Move it here, on the banner.
			onPageOf(visiting, { type: "moved", member: someoneElse }),
			onPageOf(someoneElse, ticked(returning)),
		].reduce<Visit | null>(openVisitAfter, null);

		expect(open?.member).toEqual(someoneElse);
		expect(open && lineLabels(open)).toEqual(["1234-XA"]);
		expect(open && returnLabels(open)).toEqual(["1234-XB"]);
	});
});

describe("Add to visit with a Member's visit open", () => {
	test("adds the Copy found to it, on the day it started", () => {
		const open = openVisitAfter(
			visitAfterAll(found(copy("1234-XA"))),
			addedElsewhere(copy("1234-XB"), "2026-10-16"),
		);

		expect(open).toMatchObject({ member: visiting, today });
		expect(open && lineLabels(open)).toEqual(["1234-XA", "1234-XB"]);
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

	test("with no Member yet, from the status bar, leaves no visit open", () => {
		const open = openVisitAfter(null, addedElsewhere(copy("1234-XA")));
		const discarded = openVisitAfter(open, {
			member: null,
			today,
			event: { type: "discarded" },
		});

		expect(discarded?.member).toBeNull();
		expect(discarded && holdsAnything(discarded)).toBe(false);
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
