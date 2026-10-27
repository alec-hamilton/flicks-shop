import { describe, expect, test } from "vitest";
import { rowArrows } from "./rowArrows";

describe("which of a sideways row's arrows can move it", () => {
	test("at its start, only forward", () => {
		expect(
			rowArrows({ scrollLeft: 0, clientWidth: 500, scrollWidth: 1500 }),
		).toEqual({ back: false, forward: true });
	});

	test("partway along, both ways", () => {
		expect(
			rowArrows({ scrollLeft: 500, clientWidth: 500, scrollWidth: 1500 }),
		).toEqual({ back: true, forward: true });
	});

	test("at its end, only back", () => {
		expect(
			rowArrows({ scrollLeft: 1000, clientWidth: 500, scrollWidth: 1500 }),
		).toEqual({ back: true, forward: false });
	});

	// A zoomed page scrolls by fractions of a pixel but rounds the widths to whole ones.
	test("within a pixel of its end, as a zoomed page reports it, only back", () => {
		expect(
			rowArrows({ scrollLeft: 999.33, clientWidth: 500, scrollWidth: 1500 }),
		).toEqual({ back: true, forward: false });
	});

	test("with every card in view, neither", () => {
		expect(
			rowArrows({ scrollLeft: 0, clientWidth: 500, scrollWidth: 500 }),
		).toEqual({ back: false, forward: false });
	});
});
