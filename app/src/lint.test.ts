import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, test } from "vitest";

const appRoot = path.resolve(import.meta.dirname, "..");

/**
 * What `npm run lint` makes of `source` as the file at `file`, a path in the app: whether it
 * passed, and the problems it reported. The file is written to a folder of its own in the app,
 * removed afterwards, since Biome doesn't report unfixable problems in source read from stdin.
 */
async function lint(
	file: string,
	source: string,
): Promise<{ passed: boolean; problems: string }> {
	const probe = await mkdtemp(path.join(appRoot, ".lint-probe-"));
	try {
		await mkdir(path.dirname(path.join(probe, file)), { recursive: true });
		await writeFile(path.join(probe, file), source);
		return await new Promise((resolve) => {
			execFile(
				path.join(appRoot, "node_modules", ".bin", "biome"),
				["lint", path.join(probe, file)],
				{ cwd: appRoot },
				(error, stdout, stderr) =>
					resolve({
						passed: error === null,
						problems: error ? `${stdout}${stderr}` : "",
					}),
			);
		});
	} finally {
		await rm(probe, { recursive: true, force: true });
	}
}

const importConnection = (from: string) =>
	`import { connectAsShopStaff } from "${from}";\nexport const connect = connectAsShopStaff;\n`;

describe("the shop_staff connection", () => {
	test.each([
		[
			"a route",
			"src/admin/routes/index.tsx",
			"#/admin/server/staff/connection.server",
		],
		[
			"a component",
			"src/admin/components/members.tsx",
			"../server/staff/connection.server.ts",
		],
		[
			"other server code",
			"src/admin/server/catalogue.ts",
			"./staff/connection.server",
		],
		[
			"a route, by its built name",
			"src/admin/routes/index.tsx",
			"#/admin/server/staff/connection.server.js",
		],
	])("can't be imported by %s", async (_, file, from) => {
		const { passed, problems } = await lint(file, importConnection(from));

		expect(passed).toBe(false);
		expect(problems).toContain("lint/style/noRestrictedImports");
	});

	test.each([
		["src/admin/server/staff/memberDirectory.server.ts", "./connection.server"],
		["src/admin/server/staff/lists/overdue.server.ts", "../connection.server"],
		[
			"src/admin/server/staff/members.ts",
			"#/admin/server/staff/connection.server",
		],
	])("can be imported by Staff server code in %s", async (file, from) => {
		expect(await lint(file, importConnection(from))).toEqual({
			passed: true,
			problems: "",
		});
	});
});

const importFrom = (from: string) =>
	`import { thing } from "${from}";\nexport const used = thing;\n`;

describe("the zones", () => {
	test.each([
		[
			"public code",
			"admin code",
			"src/public/routes/index.tsx",
			"#/admin/lib/format",
		],
		[
			"public code",
			"admin code, relatively",
			"src/public/server/catalogue.ts",
			"../../admin/server/staff/titles",
		],
		[
			"public code",
			"the shop_staff connection",
			"src/public/server/catalogue.ts",
			"#/admin/server/staff/connection.server",
		],
		[
			"public code",
			"code in no zone",
			"src/public/routes/index.tsx",
			"#/server/catalogue",
		],
		[
			"public code",
			"the admin's test helpers",
			"src/public/server/catalogue.ts",
			"#/admin/testing/shop",
		],
		[
			"a public test",
			"admin code but its test helpers",
			"src/public/server/catalogue.test.ts",
			"#/admin/server/staff/titles",
		],
		[
			"a public test",
			"the shop_staff connection",
			"src/public/server/catalogue.test.ts",
			"#/admin/server/staff/connection.server",
		],
		[
			"an admin route",
			"public code",
			"src/admin/routes/index.tsx",
			"#/public/server/catalogue",
		],
		[
			"Staff server code",
			"public code",
			"src/admin/server/staff/members.ts",
			"#/public/server/catalogue",
		],
		[
			"an admin component",
			"public code, relatively",
			"src/admin/components/poster.tsx",
			"../../public/components/poster",
		],
		[
			"admin code",
			"code in no zone",
			"src/admin/routes/index.tsx",
			"#/server/catalogue",
		],
		[
			"shared code",
			"admin code",
			"src/shared/format.ts",
			"#/admin/lib/balance",
		],
		[
			"shared code",
			"admin code, relatively",
			"src/shared/format.ts",
			"../admin/lib/balance",
		],
		[
			"shared code",
			"public code",
			"src/shared/titleNumber.ts",
			"#/public/server/catalogue",
		],
		[
			"shared code",
			"public code, relatively",
			"src/shared/titleNumber.ts",
			"../public/server/catalogue",
		],
		[
			"shared code",
			"code in no zone",
			"src/shared/titleNumber.ts",
			"#/server/catalogue",
		],
	])("%s can't import %s", async (_importer, _imported, file, from) => {
		const { passed, problems } = await lint(file, importFrom(from));

		expect(passed).toBe(false);
		expect(problems).toContain("lint/style/noRestrictedImports");
	});

	test.each([
		[
			"public code",
			"other public code",
			"src/public/routes/index.tsx",
			"#/public/server/catalogue",
		],
		[
			"public code",
			"shared code",
			"src/public/routes/index.tsx",
			"#/shared/titleNumber",
		],
		[
			"public code",
			"shared code, relatively",
			"src/public/server/catalogue.ts",
			"../../shared/format",
		],
		[
			"a public test",
			"the admin's test helpers, which build its shop",
			"src/public/server/catalogue.test.ts",
			"#/admin/testing/shop",
		],
		[
			"admin code",
			"other admin code",
			"src/admin/routes/index.tsx",
			"#/admin/lib/format",
		],
		[
			"admin code",
			"shared code",
			"src/admin/routes/index.tsx",
			"#/shared/titleNumber",
		],
		[
			"Staff server code",
			"shared code",
			"src/admin/server/staff/titles.ts",
			"#/shared/sortTitle",
		],
		[
			"shared code",
			"other shared code",
			"src/shared/format.ts",
			"./titleNumber",
		],
	])("%s can import %s", async (_importer, _imported, file, from) => {
		expect(await lint(file, importFrom(from))).toEqual({
			passed: true,
			problems: "",
		});
	});
});

describe("type definitions", () => {
	test("are written with type, not interface", async () => {
		const { passed, problems } = await lint(
			"src/admin/server/staff/members.ts",
			"export interface Shape {\n\tname: string;\n}\n",
		);

		expect(passed).toBe(false);
		expect(problems).toContain("lint/style/useConsistentTypeDefinitions");
	});

	test("pass the lint as types", async () => {
		expect(
			await lint(
				"src/admin/server/staff/members.ts",
				"export type Shape = {\n\tname: string;\n};\n",
			),
		).toEqual({ passed: true, problems: "" });
	});
});
