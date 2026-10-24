import { describe, expect, test, vi } from "vitest";
import { accessToken } from "#/admin/testing/access";
import { isPublic, serverFunctionsIn } from "#/admin/testing/serverFunctions";
import { staffEmail, testNow, testShop } from "#/admin/testing/shop";
import { moveToBackCatalogueTerms } from "./backCatalogueMove.server";
import { currentStaff } from "./currentStaff";

/**
 * The source of every module in the app, by path, but tests, test helpers and the Workers'
 * entries, which import the Workers runtime's own module and define no server function.
 */
const sources = import.meta.glob<string>(
	[
		"/src/**/*.{ts,tsx}",
		"!/src/**/*.test.ts",
		"!/src/admin/testing/**",
		"!/src/*/server.ts",
	],
	{ query: "?raw", import: "default", eager: true },
);

/**
 * Every server function the app exports, found by importing each of its modules, so a function
 * added later is covered without listing it here: the public website's, in src/public/, and
 * everywhere else Staff functions.
 */
const serverFunctions = serverFunctionsIn(
	Object.fromEntries(
		await Promise.all(
			Object.keys(sources).map(async (file) => [
				file,
				await import(/* @vite-ignore */ file),
			]),
		),
	),
);

const staffFunctions = serverFunctions.filter((found) => !isPublic(found));

const publicFunctions = serverFunctions.filter(isPublic);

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
	expect(staffFunctions.map(({ label }) => label)).toContain(
		"findMember in /src/admin/server/staff/members.ts",
	);
});

test("finds the public functions", () => {
	expect(publicFunctions.map(({ label }) => label)).toContain(
		"titlePage in /src/public/server/titles.ts",
	);
});

test("finds no server function in the weekly move to back-catalogue terms, so only the Worker's trigger runs it", () => {
	expect(Symbol.for("TSS_SERVER_FUNCTION") in moveToBackCatalogueTerms).toBe(
		false,
	);
});

/** Every server function or factory the app's modules declare, and what it's built from. */
const declared = Object.entries(sources).flatMap(([file, source]) =>
	[
		...source.matchAll(
			/^(export\s+)?const\s+(\w+)\s*=\s*(staffFn|publicFn|createServerFn)\b/gm,
		),
	].map(([, exported, name, builtFrom]) => ({
		label: `${name} in ${file}`,
		file,
		exported,
		builtFrom,
	})),
);

test("can find every server function, since each is exported", () => {
	expect(declared.filter(({ exported }) => !exported)).toEqual([]);
});

test("finds every public function built from publicFn, so it reads with catalogue_reader alone", () => {
	expect(
		declared.filter(
			({ label, file, builtFrom }) =>
				file.startsWith("/src/public/") &&
				builtFrom !== "publicFn" &&
				label !== "publicFn in /src/public/server/publicFn.ts",
		),
	).toEqual([]);
});

describe.each(staffFunctions)("$label", ({ serverFunction: staffFunction }) => {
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

describe.each(publicFunctions)("$label", ({
	serverFunction: publicFunction,
}) => {
	test("answers a visitor, who has no Access token", async () => {
		const shop = await testShop();

		expect(
			await outcome(
				shop.callAsVisitor(() => publicFunction({ data: undefined })),
			),
		).not.toBeOneOf([unauthenticated, forbidden]);
	});

	test("is GET, so an edge cache can serve it later", () => {
		expect(publicFunction.method).toBe("GET");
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
