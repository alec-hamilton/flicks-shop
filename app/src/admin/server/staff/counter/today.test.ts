import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { today } from "../counter";

describe("today", () => {
	test("is the day it is in Bristol by the shop's clock", async () => {
		const shop = await testShop();

		// Thursday 15 October, in the afternoon.
		expect(await shop.call(() => today())).toBe("2026-10-15");
	});

	test("is the next day in Bristol once it's past midnight there, while it's still the day before in UTC", async () => {
		const shop = await testShop();

		expect(
			await shop.call(() => today(), {
				now: new Date("2026-10-15T23:30:00Z"),
			}),
		).toBe("2026-10-16");
	});
});
