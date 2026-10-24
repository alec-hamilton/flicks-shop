import { describe, expect, test, vi } from "vitest";
import { accessToken } from "#/admin/testing/access";
import { staffEmail, testNow, testShop } from "#/admin/testing/shop";
import { moveToBackCatalogueTerms } from "./backCatalogueMove.server";
import { currentStaff } from "./currentStaff";

/** A server function, as Start compiles one for the server. */
type ServerFunction = (options: { data?: unknown }) => Promise<unknown>;

/**
 * The source of every module in the app, by path, but tests, test helpers and the Worker's entry,
 * which imports the Workers runtime's own module and defines no server function.
 */
const sources = import.meta.glob<string>(
	[
		"/src/**/*.{ts,tsx}",
		"!/src/**/*.test.ts",
		"!/src/admin/testing/**",
		"!/src/admin/server.ts",
	],
	{ query: "?raw", import: "default", eager: true },
);

/**
 * Every server function the app exports, found by importing each of its modules, so a Staff
 * function added later is covered without listing it here. All of them are Staff functions:
 * the public website's come later.
 */
async function findServerFunctions(): Promise<[string, ServerFunction][]> {
	const found: [string, ServerFunction][] = [];
	for (const file of Object.keys(sources)) {
		const module: Record<string, unknown> = await import(
			/* @vite-ignore */ file
		);
		for (const [name, value] of Object.entries(module)) {
			if (
				typeof value === "function" &&
				Symbol.for("TSS_SERVER_FUNCTION") in value
			) {
				found.push([`${name} in ${file}`, value as ServerFunction]);
			}
		}
	}
	return found;
}

const staffFunctions = await findServerFunctions();

/** The status of the response a call was refused with, or what it settled with otherwise. */
async function outcome(call: Promise<unknown>): Promise<unknown> {
	try {
		return { resolved: await call };
	} catch (error) {
		return error instanceof Response ? error.status : { rejected: error };
	}
}

const unauthenticated = 401;
const forbidden = 403;

test("finds the Staff functions", () => {
	expect(staffFunctions.map(([name]) => name)).toContain(
		"findMember in /src/admin/server/staff/members.ts",
	);
});

test("finds no server function in the weekly move to back-catalogue terms, so only the Worker's trigger runs it", () => {
	expect(Symbol.for("TSS_SERVER_FUNCTION") in moveToBackCatalogueTerms).toBe(
		false,
	);
});

test("can find every server function, since each is exported", () => {
	const declared = Object.entries(sources).flatMap(([file, source]) =>
		[
			...source.matchAll(
				/^(export\s+)?const\s+(\w+)\s*=\s*(?:staffFn|createServerFn)\b/gm,
			),
		].map(([, exported, name]) => ({ name: `${name} in ${file}`, exported })),
	);

	expect(declared.filter(({ exported }) => !exported)).toEqual([]);
});

describe.each(staffFunctions)("%s", (_, staffFunction) => {
	const call = () => staffFunction({ data: undefined });

	test("is refused without an Access token", async () => {
		const shop = await testShop();

		expect(await outcome(shop.call(call, { accessToken: null }))).toBe(
			unauthenticated,
		);
	});

	test("is refused with a token Access didn't sign", async () => {
		const shop = await testShop();
		const forged = await accessToken({
			email: staffEmail,
			issuedAt: testNow,
			forged: true,
		});

		expect(await outcome(shop.call(call, { accessToken: forged }))).toBe(
			unauthenticated,
		);
	});

	test("is refused with a token for another Access application", async () => {
		const shop = await testShop();
		const elsewhere = await accessToken({
			email: staffEmail,
			issuedAt: testNow,
			audience: "another-access-application",
		});

		expect(await outcome(shop.call(call, { accessToken: elsewhere }))).toBe(
			unauthenticated,
		);
	});

	test("is refused with an expired token", async () => {
		const shop = await testShop();
		const yesterday = await accessToken({
			email: staffEmail,
			issuedAt: new Date(testNow.getTime() - 25 * 60 * 60 * 1000),
		});

		expect(await outcome(shop.call(call, { accessToken: yesterday }))).toBe(
			unauthenticated,
		);
	});

	test("is refused for someone Access signed in who isn't Staff", async () => {
		const shop = await testShop();
		const stranger = await accessToken({
			email: "stranger@example.com",
			issuedAt: testNow,
		});

		expect(await outcome(shop.call(call, { accessToken: stranger }))).toBe(
			forbidden,
		);
	});

	test("is refused for a Staff sign-in that isn't active", async () => {
		const shop = await testShop();
		await shop.staff("former@example.com", { active: false });
		const former = await accessToken({
			email: "former@example.com",
			issuedAt: testNow,
		});

		expect(await outcome(shop.call(call, { accessToken: former }))).toBe(
			forbidden,
		);
	});

	test("isn't refused for an active Staff sign-in", async () => {
		const shop = await testShop();

		expect(await outcome(shop.call(call))).not.toBeOneOf([
			unauthenticated,
			forbidden,
		]);
	});
});

describe("signing in", () => {
	test("matches the Staff sign-in whatever case Access gives its email in", async () => {
		const shop = await testShop();
		const shouted = await accessToken({
			email: staffEmail.toUpperCase(),
			issuedAt: testNow,
		});

		expect(
			await shop.call(() => currentStaff(), { accessToken: shouted }),
		).toEqual({ name: "Shop counter" });
	});
});

describe("local sign-in", () => {
	/** The dev server's settings: no Cloudflare Access in front, so no Access application. */
	const devServer = {
		CF_ACCESS_TEAM_DOMAIN: undefined,
		CF_ACCESS_AUD: undefined,
	};

	test("on the dev server, signs in as one of the Staff file's emails without Access", async () => {
		const shop = await testShop();

		expect(
			await shop.call(() => currentStaff(), {
				accessToken: null,
				env: { ...devServer, LOCAL_STAFF_EMAIL: staffEmail },
			}),
		).toEqual({ name: "Shop counter" });
	});

	test("is refused for an email that isn't an active Staff sign-in", async () => {
		const shop = await testShop();

		expect(
			await outcome(
				shop.call(() => currentStaff(), {
					accessToken: null,
					env: { ...devServer, LOCAL_STAFF_EMAIL: "stranger@example.com" },
				}),
			),
		).toBe(forbidden);
	});

	test("can't be switched on in a build", async () => {
		const shop = await testShop();
		vi.stubEnv("DEV", false);
		try {
			expect(
				await outcome(
					shop.call(() => currentStaff(), {
						accessToken: null,
						env: { ...devServer, LOCAL_STAFF_EMAIL: staffEmail },
					}),
				),
			).toBe(unauthenticated);
		} finally {
			vi.unstubAllEnvs();
		}
	});

	test("is off wherever an Access application is set up, even in a development build", async () => {
		const shop = await testShop();

		expect(
			await outcome(
				shop.call(() => currentStaff(), {
					accessToken: null,
					env: { LOCAL_STAFF_EMAIL: staffEmail },
				}),
			),
		).toBe(unauthenticated);
	});
});
